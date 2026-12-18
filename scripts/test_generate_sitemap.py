"""Offline regression tests for the launch-only sitemap generator."""
import tempfile
import unittest
from pathlib import Path
import generate_sitemap as sitemap

class SitemapTests(unittest.TestCase):
    def test_archive_filters_and_deduplicates(self):
        parser = sitemap.Archive()
        parser.feed('<a href="/original/a.html">A</a><a href="/original/a.html?x=1">A</a><a href="https://other.example/original/b.html">B</a>')
        self.assertEqual(parser.paths, {"/original/a.html"})

    def test_current_archive(self):
        tree = sitemap.build()
        urls = [node.text for node in tree.findall(".//{" + sitemap.NS + "}loc")]
        self.assertEqual(len(urls), len(set(urls)))
        self.assertIn(sitemap.BASE + "/", urls)
        self.assertIn(sitemap.BASE + "/editorial-standards", urls)
        self.assertTrue(all(url.startswith(sitemap.BASE + "/") for url in urls))
        for slug, _ in sitemap.CATEGORIES:
            self.assertIn(sitemap.BASE + "/category/" + slug + "/", urls)

    def test_missing_target_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "original").mkdir()
            (root / "original/index.html").write_text('<a href="/original/missing.html">Missing</a>', encoding="utf-8")
            (root / "seo-approved-originals.json").write_text(\'{"approved": ["/original/missing.html"]}\', encoding="utf-8")
            with self.assertRaises(ValueError):
                sitemap.build(root)

if __name__ == "__main__":
    unittest.main()
