"""Build 50 fiscal-year debt changes from official Treasury annual observations.
Run from repository root. No output is replaced unless all 51 boundaries validate.
"""
import json
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen

SOURCE = "https://fiscaldata.treasury.gov/datasets/historical-debt-outstanding/"
API = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_outstanding"
TARGET = Path("data/historical-debt.json")
# Fiscal year ending during each presidency; not a claim about budget authorship.
TERMS = [(1977, "Jimmy Carter", "Democratic"), (1981, "Ronald Reagan", "Republican"),
         (1989, "George H. W. Bush", "Republican"), (1993, "Bill Clinton", "Democratic"),
         (2001, "George W. Bush", "Republican"), (2009, "Barack Obama", "Democratic"),
         (2017, "Donald Trump (first term)", "Republican"), (2021, "Joe Biden", "Democratic"),
         (2025, "Donald Trump (second term)", "Republican")]

def build(rows, now):
    values = {}
    for row in rows:
        d = date.fromisoformat(row["record_date"])
        if (d.month, d.day) != (9, 30):
            continue
        amount = Decimal(row["debt_outstanding_amt"])
        if d > now.date() or not amount.is_finite() or amount <= 0 or d.year in values:
            raise ValueError("Invalid or duplicate fiscal boundary")
        values[d.year] = amount
    end = max(values)
    start = end - 50
    if start < 1976 or end > 2028 or any(y not in values for y in range(start, end+1)):
        raise ValueError("Missing boundaries or presidential mapping requires review")
    annual = []
    administrations = {}
    parties = {}
    for y in range(start+1, end+1):
        _, president, party = max(t for t in TERMS if t[0] <= y)
        delta = values[y] - values[y-1]
        annual.append({"fiscal_year": y, "president": president, "party": party,
                       "opening_debt": str(values[y-1]), "closing_debt": str(values[y]),
                       "change": str(delta)})
        a = administrations.setdefault(president, {"party": party, "first_fiscal_year": y,
                                                  "last_fiscal_year": y, "change": Decimal(0)})
        a["last_fiscal_year"] = y
        a["change"] += delta
        parties[party] = parties.get(party, Decimal(0)) + delta
    assert sum(parties.values()) == values[end] - values[start]
    return {"source": SOURCE, "currency": "USD", "record_date": f"{end}-09-30",
            "last_successful_update": now.isoformat(), "stale_after_calendar_days": 400,
            "start_boundary": f"{start}-09-30", "end_boundary": f"{end}-09-30",
            "methodology": "Nominal gross federal debt changes between consecutive September 30 observations, assigned to the president in office at the closing boundary. Transition years are not split; attribution is not causation. Congress, inherited budgets, economic conditions and prior policies affect debt. Not deficits or inflation-adjusted amounts. Partial administrations are included only for observed fiscal years.",
            "annual": annual, "administrations": administrations, "parties": parties}

def refresh():
    now = datetime.now(timezone.utc)
    url = API + "?filter=record_date:gte:1976-09-30&fields=record_date,debt_outstanding_amt&sort=record_date&page%5Bsize%5D=100"
    with urlopen(url, timeout=30) as response:
        payload = json.load(response)
    if payload["meta"]["total-pages"] != 1:
        raise ValueError("Unexpected pagination")
    result = build(payload["data"], now)
    if TARGET.exists() and result["record_date"] < json.loads(TARGET.read_text())["record_date"]:
        raise ValueError("Observation regressed")
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    temporary = TARGET.with_suffix(".tmp")
    temporary.write_text(json.dumps(result, indent=2, default=str) + "\n")
    temporary.replace(TARGET)

if __name__ == "__main__":
    refresh()
