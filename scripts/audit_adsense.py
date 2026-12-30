"""Static checks for the pre-AdSense launch gates; no live ad requests."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, urljoin, unquote
import re, json

ROOT=Path(__file__).resolve().parents[1]
BASE="https://thereporters.com"
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]; self.canon=[]; self.robots=[]; self.base=None
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag == "base": self.base=a.get("href")
        if tag == "link" and a.get("rel") == "canonical": self.canon.append(a.get("href"))
        if tag=="meta" and a.get("name","").lower()=="robots": self.robots.append(a.get("content",""))
        if tag in ("a","link","script","img"):
            u=a.get("href") if tag in ("a","link") else a.get("src")
            if u: self.links.append(u)

def clean(rel):
    return "/" if rel=="index.html" else "/" + (rel[:-10] if rel.endswith("/index.html") else rel[:-5])

def main():
    paths=sorted(p for p in ROOT.rglob("*.html") if ".git" not in p.parts and "node_modules" not in p.parts)
    missing=[]; flags=[]; count=0
    originals=0
    for path in paths:
        rel=path.relative_to(ROOT).as_posix()
        text=path.read_text(encoding="utf-8")
        page=Page(); page.feed(text)
        if page.canon != [BASE+clean(rel)]: flags.append((rel,"canonical",page.canon))
        if not any("noindex" in a.lower() for a in page.robots): flags.append((rel,"noindex missing"))
        if re.search(r'https?://(?:pagead2\.googlesyndication\.com|www\.googleadservices\.com)/[^"\']*\.js',text): flags.append((rel,"unexpected live ad script"))
        if rel.startswith("original/") and rel not in ("original/index.html","original/features.html"):
            originals+=1
            if not any("/editorial-standards.html" in u for u in page.links): flags.append((rel,"editorial standards missing"))
        base=urljoin(BASE+("/"+rel),page.base or "")
        for u in page.links:
            if any(x in u for x in ("{","}","$")): continue
            parsed=urlsplit(urljoin(base,u))
            if parsed.scheme not in ("http","https") or parsed.netloc!="thereporters.com": continue
            rel_url=unquote(parsed.path).lstrip("/")
            target=ROOT/rel_url
            count+=1
            if not (target.is_file() or (target/"index.html").is_file() or (ROOT/(rel_url+".html")).is_file()):
                missing.append((rel,u))
    print(json.dumps({"html_pages":len(paths),"original_pages":originals,"checked_local_targets":count,"missing_local_targets":missing,"metadata_or_policy_failures":flags},indent=2))
    if missing or flags: raise SystemExit(1)

if __name__=="__main__": main()
