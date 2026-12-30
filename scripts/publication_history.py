"""Prevent republished RSS dates from making the same article new again.

Keep original publication dates for stable article URLs (including live URLs).
A changed title on the same URL remains an update, not a newly published story.
The raw feed date is preserved separately. No dates are fabricated.
"""
from datetime import timedelta
from hashlib import sha256
from urllib.parse import urlsplit, parse_qsl, urlencode
from headline_evidence import timestamp

RETENTION = timedelta(days=14)
LIMIT = 12000

def key_for(url):
    try:
        p = urlsplit(url)
        if p.scheme not in ("http", "https") or not p.hostname or p.username or p.password:
            return None
        query = sorted((k, v) for k, v in parse_qsl(p.query, keep_blank_values=True)
                       if not k.lower().startswith("utm_") and k.lower() not in
                       {"fbclid", "gclid", "at_medium", "at_campaign", "traffic_source"})
        host = p.hostname.lower().removeprefix("www.")
        identity = f"{host}{p.path.rstrip('/')}?{urlencode(query)}"
        return sha256(identity.encode()).hexdigest()
    except (ValueError, TypeError, AttributeError):
        return None

def stabilize_publications(previous, articles, now, seed=None):
    """Return compact date ledger, and correct dates on current articles."""
    records = {}
    def remember(key, published, seen):
        if not key or published is None or seen is None:
            return
        if published > now + timedelta(minutes=5) or seen < now - RETENTION:
            return
        old = records.get(key)
        records[key] = (min(published, old[0]) if old else published,
                        max(seen, old[1]) if old else seen)
    for ledger in (seed or {}, previous.get("publication_history", {})):
        if isinstance(ledger, dict):
            for key, value in ledger.items():
                if isinstance(value, list) and len(value) == 2:
                    remember(key, timestamp(value[0]), timestamp(value[1]))
    previous_seen = timestamp(previous.get("updated_at")) or now
    for group in (previous.get("articles", []), previous.get("headline_evidence", [])):
        for a in group:
            if not a.get("category", "").startswith("Local:"):
                remember(key_for(a.get("link")), timestamp(a.get("published")), previous_seen)
    for a in articles:
        if a.get("category", "").startswith("Local:"):
            continue
        date = timestamp(a.get("published"))
        key = key_for(a.get("link"))
        if not key or date is None:
            continue
        remember(key, date, now)
        if key in records and records[key][0] < date:
            a["feed_published"] = a.get("feed_published") or a["published"]
            a["published"] = records[key][0].isoformat()
    # All copies of the same URL must use the earliest known publication date.
    for a in articles:
        if a.get("category", "").startswith("Local:"):
            continue
        key = key_for(a.get("link"))
        date = timestamp(a.get("published"))
        if key in records and date and records[key][0] < date:
            a["feed_published"] = a.get("feed_published") or a["published"]
            a["published"] = records[key][0].isoformat()
    return {key:[dt.isoformat(), seen.isoformat()] for key,(dt,seen) in
            sorted(records.items(), key=lambda item:item[1][1], reverse=True)[:LIMIT]}
