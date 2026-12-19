"""Run without credentials, using a tiny local site and a verified queue fixture."""
import datetime as dt
import io,json,sys,tempfile,unittest
from pathlib import Path
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import publish_originals as p

DAY=dt.date(2026,12,19)
class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.main=Path(self.tmp.name)/"main"
        self.desk=Path(self.tmp.name)/"desk"
        self.slug="test-story"
        body='<p>'+'Original analysis with carefully checked facts. '*100+'</p><p><a href="https://agency.example/source">Primary report</a> and <a href="https://research.example/source">Independent evidence</a>.</p>'
        self.item={"slug":self.slug,"stage":"thumbnail_ready","title":"Test story","dek":"Test description","author":"Editor","role":"Editor role","category":"Lifestyle","series":"The Sunday Read","verified":str(DAY),"manuscript_verified":str(DAY),"word_count":610,"fact_check":{"review":"checked"},
            "sources":[{"url":"https://agency.example/source","claim":"Primary evidence"},{"url":"https://research.example/source","claim":"Independent evidence"}],
            "draft_path":"drafts/test-story.html"}
        p.save(self.desk,self.item["draft_path"],'<article><h1>Test story</h1><p class="dek">Test description</p><p class="meta">Editor | Editor role | Reporters Originals</p>'+body+'</article>')
        out=io.BytesIO();Image.new("RGB",(640,360),"navy").save(out,format="WEBP")
        self.binary=out.getvalue()
        thumb="assets/originals/test-story.webp"
        self.item["thumbnail"]={"stage":"verified","path":thumb,"blob_sha":p.digest(self.binary),"width":640,"height":360,"bytes":len(self.binary),"mime":"image/webp","alt":"Illustration","credit":"Original illustration","provenance":"Test provenance"}
        path=self.desk/thumb;path.parent.mkdir(parents=True);path.write_bytes(self.binary)
        old='<article data-original-category="Politics"><h3><a href="/original/existing.html">Existing article</a></h3><small>By Editor | December 18, 2026</small></article>'
        home='<meta name="robots" content="noindex,nofollow"><div class="original-grid">'+old+'</div>'
        for f in ["index.html",*[f"category/{slug}/index.html" for slug in p.CATEGORIES.values()]]:
            p.save(self.main,f,home)
        p.save(self.main,"original/index.html",'<section class="signature-card"><h3>The Sunday Read</h3><p>Features.</p><p>First feature forthcoming.</p></section>'+old)
        p.save(self.main,"original/features.html",'<section id="sunday-read"><h2>The Sunday Read</h2><p>Features.</p><p>First feature forthcoming.</p></section>')
    def tearDown(self):self.tmp.cleanup()
    def test_schedule(self):
        for n in range(100):
            d=DAY+dt.timedelta(days=n);h=p.daily_hours(d)
            self.assertEqual(h,p.daily_hours(d));self.assertTrue(4<=len(h)<=8)
            self.assertTrue(all(6<=x<=23 for x in h));self.assertTrue(all(b-a>=2 for a,b in zip(h,h[1:])))
    def test_publish_and_reject_repeat(self):
        paths=p.stage_publication(self.main,self.desk,self.item,DAY)
        self.assertEqual(len(paths),15)
        self.assertEqual(set(p.cards(p.read(self.main,"original/index.html"))),{"existing",self.slug})
        self.assertEqual(p.today_slugs(p.cards(p.read(self.main,"original/index.html")),DAY),[self.slug])
        self.assertEqual((self.main/self.item["thumbnail"]["path"]).read_bytes(),self.binary)
        with self.assertRaisesRegex(ValueError,"Already published"):p.stage_publication(self.main,self.desk,self.item,DAY)
    def test_verify_soft_404(self):
        p.stage_publication(self.main,self.desk,self.item,DAY)
        def bad(path):return b"<html><h1>Homepage</h1></html>","text/html"
        with self.assertRaisesRegex(ValueError,"Direct article not deployed"):p.verify_live(self.item,bad)
        def good(path):
            f=path.lstrip("/")
            if f=="" or f.endswith("/"): f+="index.html"
            return (self.main/f).read_bytes(),"image/webp" if f.endswith(".webp") else "text/html"
        self.assertIn("verified",p.verify_live(self.item,good))
    def test_wrong_image_hash(self):
        self.item["thumbnail"]["blob_sha"]="wrong"
        with self.assertRaisesRegex(ValueError,"binary does not match"):p.validate_item(self.item,self.desk,DAY)
    def test_stale_sources(self):
        with self.assertRaisesRegex(ValueError,"editorial recheck"):p.validate_item(self.item,self.desk,DAY+dt.timedelta(days=31))
    def test_unsafe_html(self):
        path=self.desk/self.item["draft_path"]
        path.write_text(path.read_text().replace("</article>","<script>alert(1)</script></article>"))
        with self.assertRaisesRegex(ValueError,"Disallowed draft element"):p.validate_item(self.item,self.desk,DAY)
    def test_missing_category(self):
        (self.main/"category/business/index.html").unlink()
        with self.assertRaises(FileNotFoundError):p.stage_publication(self.main,self.desk,self.item,DAY)
        self.assertFalse((self.main/"original/test-story.html").exists())
if __name__=="__main__":unittest.main()
