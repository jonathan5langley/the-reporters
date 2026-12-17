"""Build 50 fiscal-year debt changes from official Treasury annual observations.
Run from repository root. No output is replaced unless all 51 boundaries validate.
"""
import json
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError, URLError
from time import sleep

SOURCE = "https://fiscaldata.treasury.gov/datasets/historical-debt-outstanding/"
API = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_outstanding"
TARGET = Path("data/historical-debt.json")
# Fiscal year ending during each presidency; not a claim about budget authorship.
TERMS = [(1974, "Gerald Ford", "Republican"), (1977, "Jimmy Carter", "Democratic"), (1981, "Ronald Reagan", "Republican"),
         (1989, "George H. W. Bush", "Republican"), (1993, "Bill Clinton", "Democratic"),
         (2001, "George W. Bush", "Republican"), (2009, "Barack Obama", "Democratic"),
         (2017, "Donald Trump (first term)", "Republican"), (2021, "Joe Biden", "Democratic"),
         (2025, "Donald Trump (second term)", "Republican")]

def build(rows, now):
    observations = {}
    for row in rows:
        d = date.fromisoformat(row["record_date"])
        # Some historical observations are reported on the last business day
        # of September (e.g. September 29, 1989), rather than September 30.
        september_close = d.month == 9 and 28 <= d.day <= 30
        june_close = d.year in (1975, 1976) and d.month == 6 and 28 <= d.day <= 30
        if not (september_close or june_close):
            raise ValueError(f"Unexpected fiscal boundary: {d}")
        amount = Decimal(row["debt_outstanding_amt"])
        if d > now.date() or not amount.is_finite() or amount <= 0 or any((x.year, x.month) == (d.year, d.month) for x in observations):
            raise ValueError(f"Invalid or duplicate fiscal boundary: {d}")
        observations[d] = amount
    if not observations:
        raise ValueError("No Treasury observations")
    # Treasury's fiscal-year calendar changed in 1976–77. Select the last
    # published boundary per calendar year, never invent a September value.
    dates = {}
    for d in sorted(observations):
        dates[d.year] = d
    values = {y: observations[d] for y, d in dates.items()}
    end = max(values)
    start = end - 50
    missing = [y for y in range(start, end + 1) if y not in values]
    if start < 1975 or end > 2028 or missing:
        raise ValueError(f"Missing fiscal boundaries {missing} or unsupported presidential mapping ({start}–{end})")
    annual = []
    administrations = {}
    parties = {}
    for y in range(start+1, end+1):
        _, president, party = max(t for t in TERMS if t[0] <= y)
        delta = values[y] - values[y-1]
        annual.append({"fiscal_year": y, "president": president, "party": party,
                       "opening_debt": str(values[y-1]), "closing_debt": str(values[y]),
                       "opening_record_date": dates[y-1].isoformat(), "closing_record_date": dates[y].isoformat(),
                       "change": str(delta)})
        a = administrations.setdefault(president, {"party": party, "first_fiscal_year": y,
                                                  "last_fiscal_year": y, "change": Decimal(0)})
        a["last_fiscal_year"] = y
        a["change"] += delta
        parties[party] = parties.get(party, Decimal(0)) + delta
    assert sum(parties.values()) == values[end] - values[start]
    return {"source": SOURCE, "currency": "USD", "record_date": dates[end].isoformat(),
            "last_successful_update": now.isoformat(), "stale_after_calendar_days": 400,
            "start_boundary": dates[start].isoformat(), "end_boundary": dates[end].isoformat(),
            "period_count": 50,
            "methodology": "Nominal gross federal debt changes across 50 successive calendar-year-labeled official fiscal closing boundaries, assigned to the president in office at each closing boundary. Treasury changed its fiscal year from June 30 to September 30 in 1976–77; the last published boundary in each year is used and actual dates (including end-of-month business-day observations) are retained (a transition interval may be longer than 12 months). No interpolation. Presidential transition years are not split; attribution is not causation. Congress, inherited budgets, economic conditions and prior policies affect debt. Not deficits or inflation-adjusted amounts. Partial administrations are included only for observed fiscal years.",
            "annual": annual, "administrations": administrations, "parties": parties}

def refresh():
    now = datetime.now(timezone.utc)
    url = API + "?filter=record_date:gte:1975-06-01&fields=record_date,debt_outstanding_amt&sort=record_date&page%5Bsize%5D=100"
    for attempt in range(3):
        try:
            with urlopen(url, timeout=30) as response:
                payload = json.load(response)
            break
        except (HTTPError, URLError, TimeoutError) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            sleep(2 ** attempt)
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
