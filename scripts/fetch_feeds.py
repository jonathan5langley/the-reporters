import json, hashlib, re, html
from datetime import datetime, timezone
from pathlib import Path
import feedparser
import requests

ROOT=Path(__file__).resolve().parents[1]
feeds=json.loads((ROOT/"feeds.json").read_text(encoding="utf-8"))
articles=[]; statuses=[]
session=requests.Session()
session.headers.update({"User-Agent":"TheReportersNewsPrototype/0.1 (+RSS feed reader; contact: editor@example.com)"})
seen=set()
for feed in feeds:
    status={"source":feed["name"],"category":feed["category"],"ok":False,"items":0,"error":None}
    try:
        response=session.get(feed["url"],timeout=20)
        response.raise_for_status()
        parsed=feedparser.parse(response.content)
        if parsed.bozo and not parsed.entries:
            raise ValueError(str(parsed.bozo_exception))
        for entry in parsed.entries[:30]:
            title=(entry.get("title") or "").strip()
            link=(entry.get("link") or "").strip()
            if not title or not link: continue
            key=hashlib.sha256(re.sub(r"\W+"," ",title.lower()).encode()).hexdigest()
            if key in seen: continue
            seen.add(key)
            raw_summary=entry.get("summary","") or ""
            summary=html.unescape(re.sub(r"<[^>]+>"," ",raw_summary))
            summary=re.sub(r"\s+"," ",summary).strip()[:360]
            image=""
            media=(entry.get("media_content") or []) + (entry.get("media_thumbnail") or [])
            for item in media:
                candidate=item.get("url") or item.get("href") or ""
                if candidate.startswith(("http://","https://")):
                    image=candidate
                    break
            if not image:
                for enc in entry.get("enclosures",[]):
                    if enc.get("type","").startswith("image/"): image=enc.get("href",""); break
            published=entry.get("published") or entry.get("updated") or ""
            try:
                from email.utils import parsedate_to_datetime
                published=parsedate_to_datetime(published).astimezone(timezone.utc).isoformat()
            except Exception:
                published=""
            articles.append({"title":title,"link":link,"source":feed["name"],"category":feed["category"],"summary":summary,"image":image,"published":published})
        status["ok"]=True; status["items"]=len(parsed.entries)
    except Exception as e:
        status["error"]=str(e)[:240]
    statuses.append(status)
articles.sort(key=lambda a:a.get("published") or "",reverse=True)
out={"updated_at":datetime.now(timezone.utc).isoformat(),"articles":articles[:250],"feed_status":statuses}
(ROOT/"data/articles.json").write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8")
print(f"Collected {len(articles)} unique stories from {sum(1 for s in statuses if s['ok'])}/{len(statuses)} feeds")
