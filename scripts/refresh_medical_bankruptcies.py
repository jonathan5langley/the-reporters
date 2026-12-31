"""Refresh the official nonbusiness filing denominator, never a measured medical cause.
Annual comparison periods end Sep 30; latest 12-month observation is separately tracked.
"""
import datetime as dt
import json
import pathlib
import re
import subprocess
import urllib.parse
import urllib.request

PATH = pathlib.Path("data/medical-bankruptcies.json")
COURTS = "https://www.uscourts.gov"
QUARTERS = ((3,31),(6,30),(9,30),(12,31))

def get(url):
    request = urllib.request.Request(url, headers={"User-Agent":"The Reporters Data Center (public statistical research)"})
    with urllib.request.urlopen(request, timeout=35) as response:
        if urllib.parse.urlsplit(response.url).hostname != "www.uscourts.gov":
            raise ValueError("Unexpected source host")
        return response.read()

def parse_total(text, date):
    # Modern Table F-2: 5 total, 5 business, 4 nonbusiness columns.
    expected = f"{date:%B} {date.day}, {date.year}"
    if not re.search(r"12.Month Period Ending\s+" + re.escape(expected), text, re.I):
        raise ValueError("Wrong report period")
    if not re.search(r"Nonbusiness", text, re.I) or not re.search(r"Business", text, re.I):
        raise ValueError("Missing filing categories")
    for line in text.splitlines():
        if not re.match(r"^\s*Total\s+\d", line, re.I):
            continue
        vals = [int(v.replace(",","")) for v in re.findall(r"\d[\d,]*", line)]
        if len(vals) != 14:
            continue
        total, business, consumers = vals[0], vals[5], vals[10]
        if (total != business + consumers or sum(vals[1:5]) != total or
            sum(vals[6:10]) != business or sum(vals[11:14]) != consumers or
            not 0 < consumers < 10_000_000 or business > consumers):
            continue
        return consumers
    raise ValueError("National F-2 totals missing or fail reconciliation")

def report(date):
    page = f"{COURTS}/data-news/data-tables/{date:%Y/%m/%d}/bankruptcy-filings/f-2"
    html = get(page).decode()
    links = [urllib.parse.urljoin(page, href) for href in re.findall(r'href=["\x27]([^"\x27]+\.pdf)["\x27]',html,re.I)]
    links = [url for url in links if urllib.parse.urlsplit(url).hostname=="www.uscourts.gov"
             and re.search(r"(?:bf|jb)[_-]f2[_-]",url,re.I)
             and not re.search(r"f2[._-](?:3|1)[._-]",url,re.I)]
    if not links:
        raise ValueError("Expected official annual F-2 PDF missing")
    for url in dict.fromkeys(links):
        try:
            text = subprocess.run(["pdftotext","-layout","-","-"], input=get(url), capture_output=True, check=True).stdout.decode()
            return {"end":str(date),"filings":parse_total(text,date),"source":url}
        except Exception as exc:
            print(url, exc)
    raise ValueError("No reconciled 12-month F-2 national table")

def refresh(data, today, fetch=report):
    last_date = dt.date.fromisoformat(data["latest"]["end"])
    dates = [dt.date(y,m,d) for y in range(last_date.year,today.year+1)
             for m,d in QUARTERS if last_date < dt.date(y,m,d) <= today]
    annual = {r["end"]: r for r in data["annual"]}
    # Backfill September annual points independently even if a prior quarter was unavailable.
    missing = [dt.date(y,9,30) for y in range(2016,today.year+1)
               if dt.date(y,9,30)<=today and str(dt.date(y,9,30)) not in annual]
    for date in sorted(set(dates+missing)):
        try:
            row = fetch(date)
            if row["end"] != str(date) or not 0 < row["filings"] < 10_000_000:
                raise ValueError("Invalid result")
            if date.month == 9:
                annual[row["end"]] = row
            if date > dt.date.fromisoformat(data["latest"]["end"]):
                data["latest"] = row
        except Exception as exc:
            print(f"{date}: report unavailable; retaining verified data: {exc}")
    # Refuse a hole in the annual series; no guessed points.
    rows = sorted(annual.values(),key=lambda r:r["end"])
    while rows and rows[-1]["end"] != f"{2015+len(rows)}-09-30":
        rows.pop()
    data["annual"] = rows
    return data

def main():
    original = PATH.read_text()
    data = refresh(json.loads(original),dt.date.today())
    new = json.dumps(data,indent=2)+"\n"
    if new != original:
        temp = PATH.with_suffix(".tmp")
        temp.write_text(new)
        temp.replace(PATH)

if __name__ == "__main__":
    main()
