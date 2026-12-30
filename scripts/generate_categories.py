"""Generate dedicated category routes from the unchanged visual homepage template.
Run after any homepage HTML change. --check prevents stale copies.
All generated pages remain noindex until separately approved launch.
"""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = [["us-news","U.S. News"],["opinion","Opinion"],["politics","Politics"],["business","Business"],["international","International"],["health","Health"],["technology","Technology"],["entertainment","Entertainment"],["sports","Sports"],["lifestyle","Lifestyle"]]

def render(source, slug, label):
    title = label + " | The Reporters"
    description = "Explore " + label + " headlines from multiple publishers, with source links and relevant Reporters Originals."
    route = "/category/" + slug + "/"
    page = source.replace('<html lang="en">', '<html lang="en" data-page-category="' + label + '">', 1)
    page = page.replace('<head>', '<head><base href="/">', 1)
    page = page.replace('<link rel="canonical" href="https://thereporters.com/">', '<link rel="canonical" href="https://thereporters.com' + route + '">')
    page = page.replace("The Reporters | The News. All in One Place.", title)
    page = page.replace("Discover news from multiple publishers, original analysis, public data and evidence-based accountability coverage.", description)
    schema = {"@context": "https://schema.org", "@type": "CollectionPage", "name": title, "description": description, "publisher": {"@type": "Organization", "name": "The Reporters"}}
    start = page.index('<script type="application/ld+json">') + len('<script type="application/ld+json">')
    end = page.index("</script>", start)
    page = page[:start] + json.dumps(schema, ensure_ascii=False, separators=(",", ":")) + page[end:]
    page = page.replace('class="nav-item active" data-category="All"', 'class="nav-item" data-category="All"', 1)
    page = page.replace('class="nav-item" data-category="' + label + '"', 'class="nav-item active" data-category="' + label + '"', 1)
    page = page.replace('<h1 id="section-title">Top Stories</h1>', '<h1 id="section-title">' + label + '</h1>', 1)
    page = page.replace('Your latest headlines will appear here when the RSS update workflow runs.', description + ' Live headlines load when the feed is available.', 1)
    page = page.replace('href="#search"', 'href="' + route + '#search"').replace('href="#"', 'href="' + route + '#"')
    assert 'name="robots" content="noindex,nofollow"' in page
    return page

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    source = (ROOT / "index.html").read_text(encoding="utf-8")
    for slug, label in CATEGORIES:
        dst = ROOT / "category" / slug / "index.html"
        generated = render(source, slug, label)
        if args.check:
            if not dst.exists() or dst.read_text(encoding="utf-8") != generated:
                raise SystemExit("Stale category page: " + slug)
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(generated, encoding="utf-8")
    print("Validated" if args.check else "Generated", len(CATEGORIES), "category pages")

if __name__ == "__main__":
    main()
