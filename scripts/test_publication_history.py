import unittest
from datetime import datetime, timezone, timedelta
from publication_history import key_for, stabilize_publications

class PublicationHistoryTest(unittest.TestCase):
    def test_republished_url_and_tracking_parameters(self):
        now = datetime(2026,12,30,15,tzinfo=timezone.utc)
        original = now-timedelta(hours=35)
        url = 'https://www.example.org/article?id=42&utm_source=feed'
        refreshed = 'https://example.org/article?utm_campaign=again&id=42'
        prev = {'updated_at':(now-timedelta(hours=1)).isoformat(),
                'articles':[{'link':url,'published':original.isoformat(),'category':'Politics'}]}
        incoming = [{'link':refreshed,'published':now.isoformat(),'category':'Politics','title':'New wording'}]
        ledger = stabilize_publications(prev,incoming,now)
        self.assertEqual(key_for(url),key_for(refreshed))
        self.assertEqual(incoming[0]['published'], original.isoformat())
        self.assertEqual(incoming[0]['feed_published'],now.isoformat())
        reappearing = [{'link':url,'published':(now+timedelta(hours=2)).isoformat(),'category':'Politics'}]
        stabilize_publications({'publication_history':ledger,'updated_at':now.isoformat()},reappearing,now+timedelta(hours=2))
        self.assertEqual(reappearing[0]['published'],original.isoformat())
        self.assertNotEqual(key_for(url),key_for('https://example.org/article?id=43'))
    def test_local_and_new_urls_unchanged(self):
        now = datetime(2026,12,30,15,tzinfo=timezone.utc)
        rows = [{'link':'https://example.org/new','published':now.isoformat(),'category':'U.S. News'},
                {'link':'https://example.org/local','published':now.isoformat(),'category':'Local:Texas'}]
        stabilize_publications({},rows,now)
        self.assertTrue(all('feed_published' not in row for row in rows))

if __name__=='__main__':
    unittest.main()
