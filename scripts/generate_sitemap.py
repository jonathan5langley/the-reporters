"""Generate a launch-only XML sitemap from the local Originals archive.
No network requests, no changes to HTML, robots directives or deployed sitemap.
Run from any directory: python scripts/generate_sitemap.py --output /tmp/sitemap.xml
"""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://thereporters.com"
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"

class Archive(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()
    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        href = dict(attrs).get("href") or ""
        u = urlsplit(href)
        if not u.scheme and not u.netloc and u.path.startswith("/original/") and u.path.endswith(".html"):
            self.paths.add(u.path)

def build():
    parser = Archive()
    parser.feed((ROOT / "original/index.html").read_text(encoding="utf-8"))
    paths = {"/", "/original/", "/original/features.html", "/about.html", "/contact.html", "/editorial-standards.html", "/corrections.html", "/privacy.html"} | parser.paths
    for path in sorted(paths):
        target = (ROOT / path.lstrip("/")).resolve()
        if target.is_dir():
            target = target / "index.html"
        if not target.is_relative_to(ROOT) or not target.is_file():
            raise ValueError("Missing or unsafe sitemap target: " + path)
    ET.register_namespace("", NS)
    tree = ET.Element("{" + NS + "}urlset")
    for path in sorted(paths):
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
