import copy
import datetime as dt
import json
import pathlib
import unittest
from refresh_medical_bankruptcies import parse_total, refresh

DATA = json.loads(pathlib.Path("data/medical-bankruptcies.json").read_text())
DATA["annual"] = [r for r in DATA["annual"] if r["end"] <= "2026-09-30"]
DATA["latest"] = DATA["annual"][-1]
SAMPLE = """Bankruptcy Courts—Business and Nonbusiness Cases Commenced,
During the 12-Month Period Ending September 30, 2026
Total     Business     Nonbusiness
Total 621,111 391,386 9,986 219,116 623 27,054 15,602 9,453 1,376 623 594,057 375,784 533 217,740"""
class Tests(unittest.TestCase):
    def test_reconciled(self):
        self.assertEqual(parse_total(SAMPLE,dt.date(2026,9,30)),594057)
    def test_reject_wrong_period(self):
        with self.assertRaises(ValueError): parse_total(SAMPLE,dt.date(2026,12,31))
    def test_reject_wrong_count(self):
        with self.assertRaises(ValueError): parse_total(SAMPLE.replace("594,057","594,058"),dt.date(2026,9,30))
    def test_preserve_when_missing(self):
        def fail(date): raise ValueError("not released")
        self.assertEqual(refresh(copy.deepcopy(DATA),dt.date(2026,12,31),fail),DATA)
    def test_rolling_separate(self):
        def fake(date): return {"end":str(date),"filings":601000,"source":"https://www.uscourts.gov/test"}
        result = refresh(copy.deepcopy(DATA),dt.date(2026,12,31),fake)
        self.assertEqual(result["latest"]["end"],"2026-12-31")
        self.assertEqual(result["annual"],DATA["annual"])
    def test_new_annual(self):
        def fake(date): return {"end":str(date),"filings":601000,"source":"https://www.uscourts.gov/test"}
        result = refresh(copy.deepcopy(DATA),dt.date(2027,9,30),fake)
        self.assertEqual(result["annual"][-1]["end"],"2027-09-30")
        self.assertEqual(len(result["annual"]),12)
if __name__ == "__main__": unittest.main()
