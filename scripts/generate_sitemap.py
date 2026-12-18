"""Prepare an offline, launch-only sitemap. Does not publish a sitemap or change indexing.
Only public core routes and explicitly human-approved archived Originals are included.
"""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://thereporters.com"
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
from generate_categories import CATEGORIES
CORE = {
    **{"/category/"+slug+"/": "category/"+slug+"/index.html" for slug, _ in CATEGORIES},
    "/": "index.html", "/original/": "original/index.html",
    "/original/features": "original/features.html",
    "/data-center/": "data-center/index.html", "/accountability/": "accountability/index.html",
    **{"/"+name: name+".html" for name in (
        "about", "contact", "editorial-standards", "corrections", "privacy",
        "terms", "copyright", "advertising")},
}

class Archive(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()
    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        u = urlsplit(dict(attrs).get("href") or "")
        if not u.scheme and not u.netloc and u.path.startswith("/original/") and u.path.endswith(".html"):
            self.paths.add(u.path)

def target(root, rel):
    path = (root / rel).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError("Missing or unsafe sitemap target: " + rel)
    return path

def build(root=ROOT):
    root = root.resolve()
    archive = Archive()
    archive.feed(target(root, "original/index.html").read_text(encoding="utf-8"))
    manifest = json.loads(target(root, "seo-approved-originals.json").read_text(encoding="utf-8"))
    approved = manifest["approved"]
    if not isinstance(approved, list) or any(not isinstance(p, str) for p in approved):
        raise ValueError("approved must be a list of archive article paths")
    routes = dict(CORE)
    for path in approved:
        if path not in archive.paths or path == "/original/features.html" or path.count("/") != 2 or ".." in path:
            raise ValueError("Not an eligible archived article: " + path)
        routes[path.removesuffix(".html")] = path.lstrip("/")
    for rel in routes.values():
        target(root, rel)
    ET.register_namespace("", NS)
    tree = ET.Element("{" + NS + "}urlset")
    for path in sorted(routes):
        node = ET.SubElement(tree, "{" + NS + "}url")
        ET.SubElement(node, "{" + NS + "}loc").text = BASE + path
    return ET.ElementTree(tree)

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT):
        ap.error("Preview safety: output must be outside repository until launch approval")
    tree = build()
    ET.indent(tree, space="  ")
    tree.write(output, encoding="utf-8", xml_declaration=True)
    print("Prepared", len(tree.getroot()), "unique URLs in", output)
