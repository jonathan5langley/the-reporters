"""Fetch official daily debt data; preserve previous snapshot on failure.
Run from repository root: python scripts/refresh_treasury_debt.py
"""
import json
from datetime import datetime, timezone, date
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen

URL = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page%5Bsize%5D=1&fields=record_date,debt_held_public_amt,intragov_hold_amt,tot_pub_debt_out_amt"
SOURCE = "https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/"
TARGET = Path("data/treasury-debt.json")

def refresh():
    with urlopen(URL, timeout=30) as response:
        rows = json.load(response)["data"]
    if len(rows) != 1:
        raise ValueError("Expected one Treasury observation")
    row = rows[0]
    observed = date.fromisoformat(row["record_date"])
    now = datetime.now(timezone.utc)
    if observed > now.date():
        raise ValueError("Future observation")
    keys = ("debt_held_public_amt", "intragov_hold_amt", "tot_pub_debt_out_amt")
    public, intra, total = (Decimal(row[k]) for k in keys)
    if not all(v.is_finite() and v >= 0 for v in (public, intra, total)) or public + intra != total or total <= 0:
        raise ValueError("Invalid Treasury amounts")
    if TARGET.exists():
        previous = json.loads(TARGET.read_text())
        if observed < date.fromisoformat(previous["record_date"]):
            raise ValueError("Observation regressed")
    payload = {"record_date": observed.isoformat(), "last_successful_update": now.isoformat(),
               "source": SOURCE, "currency": "USD", "stale_after_calendar_days": 5,
               **{k: str(Decimal(row[k])) for k in keys}}
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    temporary = TARGET.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, indent=2) + "\n")
    temporary.replace(TARGET)

if __name__ == "__main__":
    refresh()
