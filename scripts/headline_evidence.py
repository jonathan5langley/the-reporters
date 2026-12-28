"""Bounded cross-refresh evidence for homepage breaking-news continuity.

Records are feed-supplied evidence only; retaining them never republishes them
as new articles, changes their dates, or establishes an event as confirmed.
The browser's independent-source and current-coverage gates remain decisive.
"""
from datetime import datetime, timedelta, timezone
import re
from urllib.parse import urlparse

WINDOW = timedelta(hours=36)
MAX_RECORDS = 240
CATEGORIES = {"Top Stories", "U.S. News", "Politics", "International", "World", "Health", "Technology", "Business"}
MARKERS = re.compile(
    r"\b(?:air\s*strikes?|military (?:action|attack|strike|operation)|"
    r"launch(?:es|ed)?\s+(?:\w+\s+){0,4}(?:strikes?|attacks?)|"
    r"strikes?|struck|attacks?|attacked|invad(?:es|ed)|invasion|declares? war|"
    r"earthquake|hurricane|tornado|wildfire|flood|tsunami|"
    r"national emergency|public health emergency|pandemic|"
    r"(?:stock|global) market(?:s)? (?:crash|plunge)|"
    r"resign(?:s|ed)|assassinated)\b", re.I
)

def timestamp(value):
    try:
        date = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return date.astimezone(timezone.utc) if date.tzinfo else None
    except (ValueError, TypeError, OverflowError):
        return None

def build_headline_evidence(previous, current, now):
    """Retain distinct title/link/source versions even when an RSS title changes."""
    if not isinstance(previous, dict):
        previous = {}
    records = {}
    for group in (previous.get("headline_evidence", []), previous.get("articles", []), current):
        if not isinstance(group, list):
            continue
        for a in group:
            if not isinstance(a, dict) or a.get("category") not in CATEGORIES:
                continue
            title, link, source = (a.get(k) for k in ("title", "link", "source"))
            if not all(isinstance(v, str) and v.strip() for v in (title, link, source)):
                continue
            try:
                url = urlparse(link)
                if url.scheme not in {"https", "http"} or not url.hostname or url.username or url.password:
                    continue
                if "/opinion/" in url.path or "/commentisfree/" in url.path:
                    continue
            except ValueError:
                continue
            if not MARKERS.search(title):
                continue
            dt = timestamp(a.get("published"))
            if dt is None or dt > now + timedelta(minutes=5):
                continue
            # Preserve earliest sighting of the same title and link; refreshed
            # RSS timestamps must not prolong the archive of an old report.
            key = (source.casefold(), link, title.casefold())
            prior = records.get(key)
            if prior is not None and prior[0] <= dt:
                continue
            records[key] = (dt, {k: a.get(k, "") for k in
                                 ("title", "link", "source", "category", "summary", "published")})
    valid = [(dt, row) for dt, row in records.values() if now - WINDOW < dt <= now + timedelta(minutes=5)]
    # Preserve both old anchors and new headlines through busy news cycles;
    # one half is the oldest evidence and one half the latest, without copies.
    valid.sort(key=lambda r: r[0])
    if len(valid) > MAX_RECORDS:
        half = MAX_RECORDS // 2
        valid = valid[:half] + valid[-half:]
    return [row for _, row in reversed(valid)]
