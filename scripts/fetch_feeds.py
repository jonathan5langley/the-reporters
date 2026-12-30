import json, hashlib, re, html
from datetime import datetime, timezone, timedelta
from pathlib import Path
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from urllib.parse import urlparse, urljoin
import feedparser
import requests
from headline_evidence import build_headline_evidence
from publication_history import stabilize_publications

ROOT = Path(__file__).resolve().parents[1]
feeds = json.loads((ROOT / "feeds.json").read_text(encoding="utf-8"))
articles, statuses = [], []
session = requests.Session()
session.headers.update({
    "User-Agent": "TheReporters/1.0 (news headline aggregator; contact: editor@thereporters.com)",
    "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*"
})
seen = set()

class ImageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []
        self.meta_image = ""
        self.meta_images = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag.lower() == "img":
            for key in ("src", "data-src", "data-original", "data-lazy-src"):
                value = a.get(key, "")
                if value:
                    self.images.append(value)
            srcset = a.get("srcset", "")
            if srcset:
                self.images.extend(x.strip().split()[0] for x in srcset.split(",") if x.strip())
        if tag.lower() == "meta":
            prop = (a.get("property") or a.get("name") or "").lower()
            if prop in ("og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src") and a.get("content"):
                self.meta_image = a["content"]
                self.meta_images.append(a["content"])

def good_image(value):
    if not value:
        return ""
    value = html.unescape(str(value)).strip()
    if value.startswith("//"):
        value = "https:" + value
    if not value.startswith(("https://", "http://")):
        return ""
    low = value.lower()
    if any(x in low for x in ("pixel", "tracking", "spacer", "1x1", "transparent.gif", "doubleclick", "reason-logo-featured-placeholder")):
        return ""
    return value

def image_from_entry(entry):
    candidates = []
    for key in ("media_content", "media_thumbnail"):
        items = entry.get(key) or []
        if isinstance(items, dict):
            items = [items]
        for item in items:
            if isinstance(item, dict):
                candidates.extend([item.get("url"), item.get("href")])
    for enc in entry.get("enclosures", []) or []:
        if isinstance(enc, dict) and (str(enc.get("type", "")).startswith("image/") or re.search(r"\.(jpg|jpeg|png|webp)(\?|$)", enc.get("href", ""), re.I)):
            candidates.extend([enc.get("href"), enc.get("url")])
    for key in ("summary", "description", "content"):
        value = entry.get(key) or ""
        if isinstance(value, list):
            value = " ".join(str(x.get("value", "")) for x in value if isinstance(x, dict))
        elif isinstance(value, dict):
            value = value.get("value", "")
        parser = ImageParser()
        try:
            parser.feed(str(value))
            candidates.extend(parser.meta_images)
            candidates.extend(parser.images)
        except Exception:
            pass
    for candidate in candidates:
        found = good_image(candidate)
        if found:
            return found
    return ""

def image_from_article(url):
    try:
        response = session.get(url, timeout=6)
        response.raise_for_status()
        parser = ImageParser()
        parser.feed(response.text[:500000])
        for candidate in parser.meta_images:
            found = good_image(urljoin(response.url, candidate))
            if found:
                return found
        # Avoid unrelated logos, consent-page images and Google News thumbnails.
        if "news.google.com" in urlparse(response.url).netloc:
            return ""
        for candidate in parser.images:
            found = good_image(urljoin(response.url, candidate))
            if found:
                return found
    except Exception:
        pass
    return ""

LOCAL_NEWS_MAX_AGE = timedelta(hours=24)

def parse_local_publication(value):
    # An update timestamp alone does not establish when an article was first published.
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
    except (TypeError, ValueError, OverflowError):
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except (AttributeError, TypeError, ValueError, OverflowError):
            return None
    if dt.tzinfo is None or dt.utcoffset() is None:
        return None
    return dt.astimezone(timezone.utc)

def fresh_local_publication(dt, now):
    return dt is not None and timedelta(0) <= now - dt < LOCAL_NEWS_MAX_AGE

for feed in feeds:
    status = {"source": feed["name"], "category": feed["category"], "ok": False, "items": 0, "with_images": 0, "page_image_lookups": 0, "error": None}
    try:
        response = session.get(feed["url"], timeout=20)
        response.raise_for_status()
        parsed = feedparser.parse(response.content)
        if parsed.bozo and not parsed.entries:
            raise ValueError(str(parsed.bozo_exception))
        status["items"] = len(parsed.entries)
        page_lookups = 0
        is_local = feed["category"].startswith("Local:")
        local_added = 0
        for entry in (parsed.entries if is_local else parsed.entries[:35]):
            title = (entry.get("title") or "").strip()
            link = (entry.get("link") or "").strip()
            if not title or not link:
                continue
            category = feed["category"]
            if is_local:
                local_published = parse_local_publication(entry.get("published"))
                if not fresh_local_publication(local_published, datetime.now(timezone.utc)):
                    continue
            key = hashlib.sha256((re.sub(r"\W+", " ", title.lower()) + "|" + category).encode()).hexdigest()
            if key in seen:
                continue
            seen.add(key)

            raw_summary = entry.get("summary", "") or ""
            if isinstance(raw_summary, dict):
                raw_summary = raw_summary.get("value", "")
            summary = html.unescape(html.unescape(re.sub(r"<[^>]+>", " ", str(raw_summary))))
            summary = re.sub(r"\s+", " ", summary).strip()[:360]

            image = image_from_entry(entry)
            if not image and not category.startswith("Local:") and page_lookups < 35:
                image = image_from_article(link)
                page_lookups += 1
            if image:
                status["with_images"] += 1
            elif feed["name"] in ("Yahoo Finance", "Reuters - Business", "Reason"):
                print(f'Image unavailable: {feed["name"]}: {title[:100]}')

            published = entry.get("published") or entry.get("updated") or ""
            try:
                published = parsedate_to_datetime(published).astimezone(timezone.utc).isoformat()
            except Exception:
                try:
                    published = datetime.fromisoformat(published.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
                except Exception:
                    published = ""

            if is_local:
                published = local_published.isoformat()

            articles.append({
                "title": title, "link": link, "source": feed["name"],
                "category": category, "summary": summary,
                "image": image, "published": published
            })
            if is_local:
                local_added += 1
                if local_added >= 12:
                    break
        if is_local:
            status["fresh_items"] = local_added
        status["page_image_lookups"] = page_lookups
        status["ok"] = True
    except Exception as e:
        status["error"] = str(e)[:240]
    statuses.append(status)

# Apply the cutoff at output time as well, in case collection took a long time.
output_now = datetime.now(timezone.utc)
articles = [a for a in articles if not a["category"].startswith("Local:")
            or fresh_local_publication(parse_local_publication(a["published"]), output_now)]
try:
    prior_snapshot = json.loads((ROOT / "data/articles.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    prior_snapshot = {}
try:
    publication_seed = json.loads((ROOT / "data/headline-publication-seed.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    publication_seed = {}
publication_history = stabilize_publications(prior_snapshot, articles, output_now, publication_seed)
articles.sort(key=lambda a: a.get("published") or "", reverse=True)
balanced = []
category_counts = {}
for article in articles:
    category = article["category"]
    if category_counts.get(category, 0) >= 75:
        continue
    balanced.append(article)
    category_counts[category] = category_counts.get(category, 0) + 1
# Use the preceding feed snapshot to retain event evidence across changing
# publisher headlines. This archive is separate from the regular news grid.

out = {
    "updated_at": datetime.now(timezone.utc).isoformat(),
    "headline_evidence": build_headline_evidence(prior_snapshot, articles, output_now),
    "publication_history": publication_history,
    "articles": balanced,
    "feed_status": statuses
}
(ROOT / "data/articles.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
ok = sum(1 for s in statuses if s["ok"])
print(f"Collected {len(articles)} unique stories from {ok}/{len(statuses)} feeds")
for s in statuses:
    print(f'{s["source"]}: {s["items"]} feed items; {s["with_images"]} images; {s["error"] or "OK"}')

# Quotes are retrieved server-side, never on the reader's critical loading path.
quotes = []
for name, symbol in [("Dow Jones","^DJI"),("S&P 500","^GSPC"),("Nasdaq","^IXIC"),("Oil (WTI)","CL=F"),("Gold","GC=F"),("Bitcoin","BTC-USD")]:
    try:
        from urllib.parse import quote
        response = session.get("https://query1.finance.yahoo.com/v8/finance/chart/" + quote(symbol, safe=""), params={"range":"1mo","interval":"1d"}, timeout=8, headers={"User-Agent":"Mozilla/5.0"})
        response.raise_for_status()
        result = response.json()["chart"]["result"][0]
        meta = result["meta"]
        closes = [v for v in result["indicators"]["quote"][0]["close"] if v is not None]
        price = float(meta["regularMarketPrice"])
        previous = float(closes[-2])
        if previous > 0:
            quotes.append({"name":name,"price":price,"change":100*(price/previous-1),"timestamp":meta.get("regularMarketTime"),"history":[float(v) for v in closes[-7:]]})
    except Exception as e:
        print(f"Market quote unavailable: {name}: {e}")
(ROOT / "data/markets.json").write_text(json.dumps({"updated_at":datetime.now(timezone.utc).isoformat(),"quotes":quotes}),encoding="utf-8")

