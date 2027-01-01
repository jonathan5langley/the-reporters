"""Publish only verified Originals from editorial-work; no AI or external feed dependency.
GitHub Actions owns publication and live verification, not editorial preparation.
"""
from __future__ import annotations
import argparse, contextlib, datetime as dt, hashlib, html, io, json, os, random, re
import subprocess, tempfile, time, urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
from PIL import Image

CHICAGO = ZoneInfo("America/Chicago")
BASE = "https://the-reporters.pages.dev"
PUBLIC_BASE = "https://thereporters.com"
QUEUE = "editorial-queue.json"
STATUS = "desk/publisher-status.json"
BOOTSTRAP_SLUG = "insurance-overriding-doctors"
CATEGORIES = {"U.S. News":"us-news","Opinion":"opinion","Politics":"politics","Business":"business",
              "International":"international","Health":"health","Technology":"technology",
              "Entertainment":"entertainment","Sports":"sports","Lifestyle":"lifestyle"}
SERIES = {"America by the Numbers":"america-by-the-numbers","Follow the Money":"follow-the-money",
          "The Cost of Being American":"cost-of-being-american","The Accountability Project":"accountability-project",
          "Behind the Billions":"behind-the-billions","The Sunday Read":"sunday-read"}
MIN_WORDS = {"Health":1500,"Business":1200,"Politics":1200,"U.S. News":1200,"Opinion":900}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
CARD = re.compile(r'<article\b[^>]*\bdata-original-category="[^"]+"[^>]*>.*?</article>',re.S)
ARTICLE_LINK = re.compile(r'<h3>\s*<a href="(/original/([a-z0-9-]+)\.html)">(.+?)</a>\s*</h3>',re.S)
UTC=dt.timezone.utc

def gate(ok,msg):
    if not ok: raise ValueError(msg)
def esc(s): return html.escape(str(s),quote=True)
def plain(s): return html.unescape(re.sub(r"<[^>]*>","",s)).strip()
def normalized(s): return re.sub(r"[^a-z0-9]+"," ",plain(s).lower()).strip()
def read(root,path): return (root/path).read_text(encoding="utf-8")
def save(root,path,value):
    p=root/path; p.parent.mkdir(parents=True,exist_ok=True); p.write_text(value,encoding="utf-8")
def load_json(root,path,default=None):
    p=root/path
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default
def write_json(root,path,value): save(root,path,json.dumps(value,indent=2,ensure_ascii=False)+"\n")
def git(root,*args,check=True):
    r=subprocess.run(["git","-C",str(root),*map(str,args)],text=True,capture_output=True)
    if check and r.returncode: raise RuntimeError(f"git {args[0]} failed: {r.stderr.strip()[-900:]}")
    return r
def gitout(root,*args): return git(root,*args).stdout.strip()
def date_label(day): return f"{day.strftime('%B')} {day.day}, {day.year}"
def utcstamp(): return dt.datetime.now(UTC).isoformat()
def daily_hours(day):
    # Independent reproducible random days, 4–8 non-adjacent local hours.
    rng=random.Random("reporters-editorial-cadence-v3:"+str(day))
    count=rng.randint(4,8)
    return [hour+i for i,hour in enumerate(sorted(rng.sample(range(6,24-(count-1)),count)))]
def cards(text):
    out={}
    for match in CARD.finditer(text):
        link=ARTICLE_LINK.search(match[0])
        if not link: continue
        slug=link[2]
        gate(slug not in out, f"Duplicate archive listing: {slug}")
        out[slug]={"title":plain(link[3]),"text":plain(match[0]),"path":link[1]}
    return out
def today_slugs(archive,day):
    label=date_label(day)
    return [slug for slug,c in archive.items() if label in c["text"]]
def digest(data): return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()

class SafeBody(HTMLParser):
    """Conservative allowlist: no executable/unreviewed embeds in an automatic article."""
    tags={"p","h2","h3","h4","ul","ol","li","blockquote","strong","em","b","i","a","sup","sub",
          "table","thead","tbody","tr","td","th","caption","br","hr","div","span"}
    void={"br","hr"}
    def __init__(self):
        super().__init__(convert_charrefs=True); self.stack=[]; self.words=[]; self.links=[]
    def handle_starttag(self,tag,attrs):
        gate(tag in self.tags,f"Disallowed draft element: {tag}")
        for k,v in attrs:
            if tag=="a" and k=="href":
                u=urlparse(v or "")
                gate((u.scheme=="https" and bool(u.netloc) and not u.username and not u.password) or
                     (v or "")=="/editorial-standards.html", "Unsafe draft link")
                self.links.append(v)
            elif k=="class" and tag=="p":
                gate(v in ("meta","dek"),"Unrecognized draft class")
            elif tag in ("td","th") and k in ("colspan","rowspan","scope"):
                gate(bool(v) and bool(re.fullmatch(r"[a-z0-9]+",v)),"Invalid table attribute")
            else: raise ValueError(f"Disallowed draft attribute: {tag}/{k}")
        if tag not in self.void:self.stack.append(tag)
    def handle_startendtag(self,tag,attrs):
        gate(tag in self.void,"Only void tags may self-close"); self.handle_starttag(tag,attrs)
    def handle_endtag(self,tag):
        gate(self.stack and self.stack[-1]==tag,f"Unbalanced draft markup: {tag}")
        self.stack.pop()
    def handle_data(self,data): self.words.extend(re.findall(r"\b[\w’'-]+\b",data))
    def handle_comment(self,data): raise ValueError("Unexpected embedded draft comment")
    def finish(self,body):
        self.feed(body); self.close(); gate(not self.stack,"Unclosed draft tags"); return self

def validate_item(item,queue_dir,day):
    slug=item.get("slug","")
    gate(SLUG.fullmatch(slug) is not None,"Invalid slug")
    gate(item.get("stage")=="thumbnail_ready","Item is not ready")
    gate(item.get("category") in CATEGORIES,"Unknown category")
    gate(item.get("series") in SERIES,"Unknown series")
    for key in ("title","dek","author","role","manuscript_verified","verified","fact_check"):
        gate(bool(item.get(key)),f"Missing editorial approval: {key}")
    for key in ("title","dek","author","role"):
        gate(isinstance(item[key],str) and "<" not in item[key] and "—" not in item[key],f"Invalid {key}")
    for key in ("manuscript_verified","verified"):
        verified=dt.date.fromisoformat(item[key][:10])
        gate(0<=(day-verified).days<=30,f"{key} needs editorial recheck")
    sources=item.get("sources",[])
    domains={urlparse(s.get("url","")).netloc.lower() for s in sources
             if urlparse(s.get("url","")).scheme=="https" and s.get("claim")}
    gate(len(domains)>=2,"Need at least two distinct evidenced source hosts")
    path=f"drafts/{slug}.html"
    gate(item.get("draft_path")==path,"Draft path does not match slug")
    draft=read(queue_dir,path)
    # Fixed editorial contract: wrapper, title, dek and byline, followed by checked body.
    m=re.fullmatch(r'\s*(?:<!--[^>]*-->\s*)?<article>\s*<h1>(.*?)</h1>\s*'
                   r'<p class="dek">(.*?)</p>\s*<p class="meta">(.*?)</p>\s*(.*?)\s*</article>\s*',draft,re.S)
    gate(m is not None,"Draft must use the approved wrapper/title/dek/byline structure")
    gate(plain(m[1])==item["title"] and plain(m[2])==item["dek"],"Draft and queue metadata disagree")
    gate(item["author"] in plain(m[3]) and item["role"] in plain(m[3]),"Byline and role do not match")
    body=m[4]
    gate("—" not in plain(body),"Draft contains em dash; return to editor")
    parsed=SafeBody().finish(body)
    actual=len(parsed.words)
    minimum=MIN_WORDS.get(item["category"],400)
    gate(actual>=minimum and int(item.get("word_count",0))>=minimum,f"Draft below minimum word count ({actual})")
    gate(abs(actual-int(item["word_count"]))<=max(250,actual*.20),"Recorded word count differs from draft")
    linked_hosts={urlparse(x).netloc.lower() for x in parsed.links if x.startswith("https://")}
    gate(len(linked_hosts & domains)>=2,"Draft lacks links to its verified evidence")
    image=item.get("thumbnail") or {}
    path=f"assets/originals/{slug}.webp"
    gate(image.get("stage")=="verified" and image.get("path")==path,"Missing verified thumbnail")
    gate(all(image.get(k) for k in ("blob_sha","alt","credit","provenance","bytes","mime")),"Incomplete image provenance")
    data=(queue_dir/path).read_bytes()
    gate(digest(data)==image["blob_sha"] and len(data)==image["bytes"],"Thumbnail binary does not match provenance")
    gate(image["mime"]=="image/webp" and (image["width"],image["height"])==(640,360),"Invalid recorded thumbnail dimensions")
    image_ok(data)
    return body,data

def image_ok(data):
    with Image.open(io.BytesIO(data)) as im:
        gate(im.format=="WEBP" and im.size==(640,360),"Thumbnail is not a 640×360 WebP")
        im.load()

def insert_after(text,marker,value):
    gate(text.count(marker)==1,"Expected exactly one marker: "+marker)
    return text.replace(marker,marker+value,1)

def listing(item,day):
    slug=item["slug"]; image=item["thumbnail"]
    return (f'<article data-original-category="{esc(item["category"])}"><small>{esc(item["category"])} | In-depth analysis</small>'
            f'<img class="original-thumbnail" src="/assets/originals/{slug}.webp" alt="{esc(image["alt"])}" width="640" height="360" loading="lazy">'
            f'<h3><a href="/original/{slug}.html">{esc(item["title"])}</a></h3><p>{esc(item["dek"])}</p>'
            f'<small>By {esc(item["author"])} | {date_label(day)}</small></article>\n')

def article_page(item,body,day):
    # Existing Originals visual language and editorial standards link.
    slug=item["slug"]; img=item["thumbnail"]
    schema={"@context":"https://schema.org","@type":"Article","headline":item["title"],"description":item["dek"],
            "datePublished":str(day),"image":PUBLIC_BASE+"/"+img["path"],"publisher":{"@type":"Organization","name":"The Reporters"}}
    schema_json=json.dumps(schema,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
    title=esc(item["title"]); dek=esc(item["dek"]); category=esc(item["category"]); series=esc(item["series"])
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="canonical" href="{PUBLIC_BASE}/original/{slug}"><title>{title} | The Reporters</title><meta name="description" content="{dek}"><link rel="stylesheet" href="/styles.css"><style>article.story{{max-width:760px;margin:35px auto;padding:0 20px;font:19px/1.7 Georgia,serif;color:#20252b;overflow-wrap:anywhere}}h1{{font-size:42px;line-height:1.12}}h2{{font-size:27px;line-height:1.3}}.meta{{font:14px system-ui;color:#555}}article.story li{{margin:8px 0}}@media(max-width:600px){{article.story{{font-size:18px;padding:0 16px}}article.story h1{{font-size:34px}}article.story h2{{font-size:24px}}}}</style><meta property="og:type" content="article"><meta property="og:site_name" content="The Reporters"><meta property="og:title" content="{title}"><meta property="og:description" content="{dek}"><meta property="og:image" content="{PUBLIC_BASE}/{img["path"]}"><script type="application/ld+json">{schema_json}</script><link rel="stylesheet" href="/assets/ad-placeholders.css?v=1"><link rel="stylesheet" href="/assets/masthead-editor.css?v=1"></head><body><header class="masthead wrap"><a class="brand" href="/"><span class="brand-name">THE REPORTERS</span><span class="masthead-editor">Editor In Chief J. Langley</span><span class="tagline">FOR CRITICAL THINKERS EVERYWHERE</span></a></header><article class="story"><a href="/original/">The Reporters Originals</a><p class="meta" style="font:13px/1.4 system-ui,sans-serif;color:#555;margin:4px 0 8px">Curated and edited by Editor In Chief J. Langley</p><p class="meta">{category} | In-depth analysis | {series} | {date_label(day)}</p><h1>{title}</h1><p><strong>{dek}</strong></p><p class="meta">By {esc(item["author"])} | {esc(item["role"])}</p><figure style="margin:20px 0"><img src="/{img["path"]}" alt="{esc(img["alt"])}" width="640" height="360" style="width:100%;height:auto;display:block"><figcaption class="meta">{esc(img["credit"])}</figcaption></figure>
{body}
<p class="meta"><a href="/editorial-standards.html">Editorial Standards</a></p>
</article><div class="reporters-ad-slot reporters-ad-slot--article" data-ad-placement="article" role="region" aria-label="Reserved advertisement placement"><span>ADVERTISEMENT</span></div></body></html>
'''

def stage_publication(main,desk,item,day):
    body,binary=validate_item(item,desk,day)
    slug=item["slug"]; path=f"original/{slug}.html"; img=item["thumbnail"]["path"]
    archive=read(main,"original/index.html"); existing=cards(archive)
    gate(slug not in existing and not (main/path).exists(),"Already published (slug)")
    gate(normalized(item["title"]) not in {normalized(x["title"]) for x in existing.values()},"Already published (title)")
    gate(not (main/img).exists(),"Unexpected existing image; do not overwrite")
    card=listing(item,day); href="/"+path
    affected=["index.html"]+[f"category/{s}/index.html" for s in CATEGORIES.values()]
    changes={}
    for p in affected:
        old=read(main,p)
        gate(href not in old,f"Already linked in {p}")
        gate('name="robots" content="noindex,nofollow"' in old,"Unexpected indexing status: "+p)
        changes[p]=insert_after(old,'<div class="original-grid">',card)
    # Add one series link and the one chronological article card, preserving all others.
    m=re.search(r'<section class="signature-card"><h3>'+re.escape(esc(item["series"]))+r'</h3>.*?</section>',archive,re.S)
    gate(m is not None,"Missing signature series card")
    part=m[0]
    label=f'<a href="{href}">{esc(item["title"])}</a>'
    if '<p>First feature forthcoming.</p>' in part:
        newpart=part.replace('<p>First feature forthcoming.</p>',label,1)
    else:
        newpart=part.replace("</section>", "<br>"+label+"</section>",1)
    archive=archive[:m.start()]+newpart+archive[m.end():]
    m=CARD.search(archive); gate(m is not None,"Original archive listing missing")
    archive=archive[:m.start()]+card+archive[m.start():]
    gate(set(cards(archive))==set(existing)|{slug},"Archive reconciliation failed")
    gate(archive.count(href)==2,"Expected exactly two archive links: card and series")
    changes["original/index.html"]=archive
    features=read(main,"original/features.html")
    gate(href not in features,"Feature already links to slug")
    marker='<section id="'+SERIES[item["series"]]+'">'
    gate(features.count(marker)==1,"Feature section missing")
    pos=features.index(marker); end=features.index("</section>",pos)
    panel=features[pos:end]
    first_article=panel.find("<article")
    if first_article<0:
        panel=panel.replace('<p>First feature forthcoming.</p>','').replace('<p>First feature is forthcoming.</p>','')
        panel+=card
    else: panel=panel[:first_article]+card+panel[first_article:]
    changes["original/features.html"]=features[:pos]+panel+features[end:]
    gate(changes["original/features.html"].count(href)==1,"Feature insertion failed")
    changes[path]=article_page(item,body,day)
    for p,new in changes.items():
        save(main,p,new)
        if p in affected: gate(new.count(href)==1,"Duplicate or missing listing in "+p)
    target=main/img; target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(binary)
    return sorted([*changes,img])

def fetch_public(path):
    req=urllib.request.Request(BASE+path+("?verify="+str(int(time.time()))),headers={"User-Agent":"The Reporters publication verifier","Cache-Control":"no-cache"})
    with urllib.request.urlopen(req,timeout=15) as response:
        return response.read(), response.headers.get("Content-Type","")

def verify_live(item,fetch=fetch_public):
    slug=item["slug"]; href="/original/"+slug+".html"; img=item["thumbnail"]["path"]
    raw,typ=fetch(href)
    page=raw.decode("utf-8")
    title_match=re.search(r"<h1\b[^>]*>(.*?)</h1>",page,re.S)
    gate("text/html" in typ and title_match and plain(title_match[1])==item["title"],"Direct article not deployed (possible homepage fallback)")
    gate('src="/'+img+'"' in page and 'name="robots" content="noindex,nofollow"' in page,"Article image or indexing gate absent")
    binary,typ=fetch("/"+img)
    gate("image/webp" in typ and digest(binary)==item["thumbnail"]["blob_sha"],"Live thumbnail not the approved binary")
    image_ok(binary)
    for route in ("/","/original/","/category/"+CATEGORIES[item["category"]]+"/","/original/features.html"):
        raw,typ=fetch(route); content=raw.decode("utf-8")
        gate("text/html" in typ and href in content and 'src="/'+img+'"' in content,"Listing or thumbnail missing on "+route)
        if route=="/original/":gate(slug in cards(content),"Archive article card absent")
    return "Live direct article/title, image hash and decode, homepage, archive, category and signature feature verified."

@contextlib.contextmanager
def worktree(repo,ref):
    with tempfile.TemporaryDirectory(prefix="reporters-originals-") as tmp:
        root=Path(tmp)/"tree"
        git(repo,"worktree","add","--detach",root,ref)
        try: yield root
        finally: git(repo,"worktree","remove","--force",root,check=False)

def refresh(repo):
    git(repo,"fetch","--no-tags","origin","+refs/heads/main:refs/remotes/origin/main","+refs/heads/editorial-work:refs/remotes/origin/editorial-work")

def record(repo,day,hours,result,updates):
    """Write only publisher-owned fields into latest queue and status; merge on concurrent edits."""
    for attempt in range(3):
        refresh(repo)
        with worktree(repo,"origin/editorial-work") as desk:
            q=load_json(desk,QUEUE); gate(isinstance(q,dict) and isinstance(q.get("items"),list),"Editorial queue invalid")
            status=load_json(desk,STATUS,{})
            status.setdefault("version",3); status.setdefault("cadence",{}); status.setdefault("publications",{})
            key=str(day)
            status["cadence"].setdefault(key,{"hours":hours,"timezone":"America/Chicago"})
            status["cadence"]={k:v for k,v in status["cadence"].items() if k>=str(day-dt.timedelta(days=45))}
            status["last_run"]={**result,"checked_at":utcstamp(),"local_date":key}
            for item,publication in updates:
                slug=item["slug"]
                existing=status["publications"].get(slug,{})
                # Do not downgrade a previously verified article.
                if existing.get("state")=="deployment_verified" and publication["state"]!="deployment_verified":continue
                status["publications"][slug]={**existing,**publication}
                for qitem in q["items"]:
                    if qitem.get("slug")!=slug:continue
                    qitem["stage"]=publication["state"]
                    qitem["publication"]={**qitem.get("publication",{}),**publication}
                    qitem["next"]="Do not republish. Retry live verification if deployment is not yet verified."
            q.setdefault("cadence",{}).setdefault(key,{"hours":hours,"timezone":"America/Chicago"})
            q["cadence"][key]["published_count_observed"]=result.get("published_today",q["cadence"][key].get("published_count_observed",0))
            q.setdefault("pipeline",{})["reserve_ready_count"]=sum(i.get("stage")=="thumbnail_ready" for i in q["items"])
            q["pipeline"]["reserve_verified_as_of"]=key
            q["last_publisher_check"]=status["last_run"]
            write_json(desk,STATUS,status); write_json(desk,QUEUE,q)
            git(desk,"add",STATUS,QUEUE)
            git(desk,"commit","-m","Record Originals publication and verification state")
            if git(desk,"push","origin","HEAD:refs/heads/editorial-work",check=False).returncode==0:return
        time.sleep(attempt+1)
    raise RuntimeError("Could not persist publisher state with a non-forced lease")

def publication_record(main,item,day,hour):
    path="original/"+item["slug"]+".html"
    sha=gitout(main,"log","-1","--format=%H","--",path)
    return {"state":"published","path":path,"commit_sha":sha,"published_local_date":str(day),"local_hour":hour,
            "article_url":BASE+"/"+path,"image_url":BASE+"/"+item["thumbnail"]["path"],"verification":"Live deployment pending"}

def publish(repo,main,desk,item,day,hour):
    head=gitout(main,"rev-parse","HEAD")
    changed=stage_publication(main,desk,item,day)
    gate(len(changed)==15,"Expected 15 existing-layout publication paths")
    git(main,"add","--",*changed)
    diff=sorted(gitout(main,"diff","--cached","--name-only").splitlines())
    gate(diff==changed,"Unexpected candidate paths")
    # Exact old-main backup; all pushes non-forced.
    branch=f"backup/main-originals-{day.strftime('%Y%m%d')}-{item['slug']}-{head[:8]}"
    git(main,"push","origin",head+":refs/heads/"+branch)
    ref=gitout(main,"ls-remote","origin","refs/heads/"+branch)
    gate(ref.split()[0]==head,"Backup verification failed")
    git(main,"commit","-m","Publish Reporters Original: "+item["title"])
    sha=gitout(main,"rev-parse","HEAD")
    gate(gitout(main,"rev-parse","HEAD^")==head,"Candidate parent changed")
    if git(main,"push","origin","HEAD:refs/heads/main",check=False).returncode!=0:
        raise RuntimeError("Main advanced or push was rejected; no overwrite")
    refresh(repo)
    gate(git(main,"merge-base","--is-ancestor",sha,"origin/main",check=False).returncode==0,"Main commit not found")
    p=publication_record(main,item,day,hour);p["commit_sha"]=sha;p["backup_branch"]=branch
    return p

def run(repo,bootstrap,publish_now):
    refresh(repo)
    now=dt.datetime.now(CHICAGO); day=now.date(); hour=now.hour
    result={"status":"checked","hour":hour}
    updates=[]
    selected=None
    with worktree(repo,"origin/main") as main,worktree(repo,"origin/editorial-work") as desk:
        q=load_json(desk,QUEUE); gate(isinstance(q,dict) and isinstance(q.get("items"),list),"Editorial queue invalid")
        status=load_json(desk,STATUS,{})
        saved=status.get("cadence",{}).get(str(day),{}).get("hours") or q.get("cadence",{}).get(str(day),{}).get("hours")
        hours=saved or daily_hours(day)
        gate(4<=len(hours)<=8 and len(set(hours))==len(hours) and all(type(x) is int and 0<=x<=23 for x in hours),"Invalid daily cadence")
        archive=cards(read(main,"original/index.html")); todays=today_slugs(archive,day)
        result.update({"published_today":len(todays),"hours":hours,"reserve_ready":sum(i.get("stage")=="thumbnail_ready" for i in q["items"])})
        # Reconcile a successful main push even if the queue update previously failed.
        for item in q["items"]:
            slug=item.get("slug")
            if slug not in archive or not item.get("thumbnail") or not (main/f"original/{slug}.html").exists():continue
            if item.get("stage") not in ("thumbnail_ready","published","deployment_unverified"):continue
            previous=status.get("publications",{}).get(slug) or item.get("publication") or {}
            gate(normalized(archive[slug]["title"])==normalized(item.get("title","")),"Published slug/title mismatch")
            # Never assign an older article today's publication date during recovery.
            if not previous.get("published_local_date"):
                article=read(main,f"original/{slug}.html")
                md=re.search(r'"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})"',article)
                gate(md is not None,"Missing existing publication date")
                prior_day=dt.date.fromisoformat(md[1])
                recovered=publication_record(main,item,prior_day,hour if prior_day==day else None)
            else: recovered=previous
            try:
                verified=verify_live(item)
                upd={**recovered,"state":"deployment_verified","verification":verified,"verified_at":utcstamp()}
            except Exception as e: upd={**recovered,"state":"deployment_unverified","verification":str(e),"last_attempt":utcstamp()}
            updates.append((item,upd))
        used=any(p.get("published_local_date")==str(day) and p.get("local_hour")==hour for p in status.get("publications",{}).values())
        # Include any same-hour article addition from another authorized publisher.
        for slug in todays:
            stamp=gitout(main,"log","--diff-filter=A","-1","--format=%cI","--",f"original/{slug}.html")
            if stamp:
                t=dt.datetime.fromisoformat(stamp).astimezone(CHICAGO)
                used=used or (t.date()==day and t.hour==hour)
        is_bootstrap=bootstrap and BOOTSTRAP_SLUG not in archive
        eligible=((not bootstrap and hour in hours) or is_bootstrap or publish_now)
        if len(todays)>=8: result["status"]="daily_cap_reached"
        elif used: result["status"]="already_published_this_hour"
        elif not eligible: result["status"]="nonselected_hour"
        else:
            errors=[]
            for item in q["items"]:
                if item.get("stage")!="thumbnail_ready" or item["slug"] in archive:continue
                if is_bootstrap and item["slug"]!=BOOTSTRAP_SLUG:continue
                try:validate_item(item,desk,day)
                except Exception as e:
                    errors.append({"slug":item.get("slug"),"reason":str(e)});continue
                selected=item;break
            if selected is None:result.update(status="no_valid_ready_article",invalid=errors)
            else:
                try:
                    p=publish(repo,main,desk,selected,day,hour)
                    result.update(status="published",published_today=len(todays)+1,slug=selected["slug"],commit=p["commit_sha"])
                    # Save publication SHA before waiting on Cloudflare.
                    updates.append((selected,p))
                    record(repo,day,hours,result,updates)
                    updates=[]
                    err=""
                    for i in range(6):
                        try:
                            verified=verify_live(selected)
                            p.update(state="deployment_verified",verification=verified,verified_at=utcstamp())
                            result["status"]="deployment_verified";break
                        except Exception as e:
                            err=str(e); time.sleep(10 if i<5 else 0)
                    else:
                        p.update(state="deployment_unverified",verification=err,last_attempt=utcstamp())
                        result["status"]="deployment_unverified"
                    updates.append((selected,p))
                except Exception as e:
                    result.update(status="publication_error",error=str(e))
    record(repo,day,hours,result,updates)
    print(json.dumps(result,ensure_ascii=False))
    if result["status"]=="publication_error":raise SystemExit(1)

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--bootstrap",action="store_true",help="One-time named article test on installation")
    p.add_argument("--publish-now",action="store_true",help="Explicit operator-initiated one-story run, respecting cap and duplicate guard")
    args=p.parse_args()
    repo=Path(gitout(Path.cwd(),"rev-parse","--show-toplevel"))
    run(repo,args.bootstrap,args.publish_now)
