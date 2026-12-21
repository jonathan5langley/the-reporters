import json
from pathlib import Path
import tempfile
import unittest
from accountability_batch import stage, normalize_disclosures

ROSTER = { "A000001": {"id": "A000001", "chamber": "House", "state": "TX"},
           "B000002": {"id": "B000002", "chamber": "House", "state": "CA"},
           "C000003": {"id": "C000003", "chamber": "House", "state": "NY"},
           "D000004": {"id": "D000004", "chamber": "Senate", "state": "WA"} }

HOUSE = """<rollcall-vote><vote-metadata><congress>119</congress><session>1st</session>
<rollcall-num>9</rollcall-num><action-date date="20250103">3-Jan-2025</action-date>
<vote-question>On passage</vote-question></vote-metadata><vote-data>
<recorded-vote><legislator name-id="A000001" state="TX">A</legislator><vote>Aye</vote></recorded-vote>
<recorded-vote><legislator name-id="B000002" state="CA">B</legislator><vote>No</vote></recorded-vote>
<recorded-vote><legislator name-id="C000003" state="NY">C</legislator><vote>Not Voting</vote></recorded-vote>
</vote-data></rollcall-vote>"""
SENATE = """<roll_call_vote><congress>119</congress><session>1</session><vote_number>10</vote_number>
<vote_date>January 3, 2025, 12:00 PM</vote_date><vote_question_text>On cloture</vote_question_text>
<members><member><lis_member_id>S001</lis_member_id><state>WA</state><member_full>D</member_full>
<vote_cast>Yea</vote_cast></member><member><lis_member_id>S002</lis_member_id><state>CA</state>
<member_full>E</member_full><vote_cast>Nay</vote_cast></member></members></roll_call_vote>"""

def commitment(subject):
    return dict(subject=subject, commitment_id="letter-1", position="Test commitment",
                position_date="2025-01-01", source="https://example.house.gov/letter")

class BatchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root/"house.xml").write_text(HOUSE)
        (self.root/"senate.xml").write_text(SENATE)
        self.house = dict(chamber="House", xml="house.xml", action_id="House:119:1:9",
                          action_date="2025-01-03", topic="Healthcare",
                          vote_source="https://clerk.house.gov/Votes/2025009",
                          official_counts={"Yea":1,"Nay":1,"Not voting":1},
                          commitments=[commitment("A000001"),commitment("C000003")])
        self.senate = dict(chamber="Senate", xml="senate.xml", action_id="Senate:119:1:10",
                           action_date="2025-01-03", topic="Taxation",
                           vote_source="https://www.senate.gov/vote", official_counts={"Yea":1,"Nay":1},
                           commitments=[commitment("D000004")])

    def test_multiple_areas_signed_only_and_absent(self):
        result = stage(dict(events=[self.house,self.senate], senate_lis_to_bioguide={"S001":"D000004"}),self.root,ROSTER)
        self.assertEqual(result["actions"],2)
        self.assertEqual(result["candidates"],2)
        self.assertEqual(result["gaps"],1)
        self.assertEqual(result["events"][0]["vote_rows"],3)
        self.assertEqual(result["events"][1]["unmapped_rows"],1)
        self.assertNotIn("score",result["events"][0]["candidates"][0])
        self.assertEqual(result["publication"],"review_only")
        self.assertEqual(result["events"][0]["candidates"][0]["subject"],"A000001")

    def test_reject_partial_tally_and_duplicate(self):
        self.house["official_counts"]["Yea"]=2
        with self.assertRaises(ValueError):
            stage(dict(events=[self.house]),self.root,ROSTER)
        self.house["official_counts"]["Yea"]=1
        with self.assertRaises(ValueError):
            stage(dict(events=[self.house,self.house]),self.root,ROSTER)

    def test_disclosure_ranges_duplicates_and_amendments(self):
        row=dict(subject="A000001",kind="stock_transaction",filing_id="F1",line_id="1",
                 source="https://disclosures-clerk.house.gov/file",filing_date="2025-01-03",
                 asset="Example asset",transaction_type="Purchase",owner="Spouse",
                 transaction_date="2025-01-01",amount_min=1001,amount_max=15000,
                 amount_as_reported="$1,001 - $15,000")
        normalized=normalize_disclosures([row,dict(row,filing_id="F2",amendment_of="F1")],ROSTER)
        self.assertEqual(normalized[0]["owner"],"Spouse")
        self.assertEqual(normalized[1]["amendment_of"],"F1")
        self.assertEqual(normalized[0]["amount_max"],15000)
        self.assertNotIn("score",normalized[0])
        with self.assertRaises(ValueError):
            normalize_disclosures([row,row],ROSTER)

    def test_wrong_date_and_wrong_state(self):
        self.house["action_date"]="2025-01-04"
        with self.assertRaises(ValueError):
            stage(dict(events=[self.house]),self.root,ROSTER)
        self.house["action_date"]="2025-01-03"
        (self.root/"house.xml").write_text(HOUSE.replace('state="TX"','state="FL"'))
        with self.assertRaises(ValueError):
            stage(dict(events=[self.house]),self.root,ROSTER)
    
    def test_full_table_fallback(self):
        (self.root/"table.json").write_text(json.dumps(dict(action_id="House:119:1:9", action_date="2025-01-03",question="On passage",rows=[
            dict(source_id="A000001",state="TX",name="A",vote="Aye"),
            dict(source_id="B000002",state="CA",name="B",vote="No"),
            dict(source_id="C000003",state="NY",name="C",vote="Not voting")])))
        del self.house["xml"]
        self.house["official_table"]="table.json"
        self.assertEqual(stage(dict(events=[self.house]),self.root,ROSTER)["candidates"],1)

if __name__=="__main__":
    unittest.main()
