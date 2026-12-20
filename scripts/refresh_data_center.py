"""Refresh official Data Center time series; never synthesize observations."""
import csv
import io
import json
import math
import pathlib
import urllib.request
import concurrent.futures
import datetime
import time

CATALOG = [["AHETPI","Economy","Production and nonsupervisory hourly earnings","dollars per hour","BLS","Seasonally adjusted private-sector earnings"],["PAYEMS","Economy","Nonfarm payroll employment","thousands","BLS","Monthly payroll jobs, seasonally adjusted"],["BOPGSTB","Economy","U.S. trade deficit","millions of dollars","BEA / Census","Monthly goods and services balance, seasonally adjusted; negative balance means deficit"],["UNRATE","Economy","Unemployment rate","%","BLS","Civilian unemployment, seasonally adjusted"],["MANEMP","Economy","Manufacturing employment","thousands","BLS","Manufacturing payroll jobs"],["GDPC1","Economy","Real GDP","billions of chained dollars","BEA","Inflation-adjusted output, annualized"],["CPIAUCSL","Household costs","Consumer prices","index","BLS","All-items CPI, seasonally adjusted"],["CES0500000003","Economy","Average hourly earnings","$","BLS","Private-sector payroll earnings, nominal"],["GFDEBTN","Government","Federal debt","millions of dollars","U.S. Treasury","Gross federal debt, quarterly"],["GFDEGDQ188S","Government","Federal debt relative to GDP","%","U.S. Treasury / BEA","Gross debt as share of GDP"],["FYFSD","Government","Federal surplus or deficit","millions of dollars","U.S. Treasury","Fiscal-year balance; negative means deficit"],["A091RC1Q027SBEA","Government","Federal interest payments","billions of dollars","BEA","Quarterly annualized interest payments"],["WFRBST01134","Wealth","Wealth held by top 1%","%","Federal Reserve","Share of household net worth"],["WFRBSB50215","Wealth","Wealth held by bottom 50%","%","Federal Reserve","Share of household net worth"],["WFRBLT01026","Wealth","Net worth held by top 1%","millions of dollars","Federal Reserve","Household net worth"],["WFRBLB50107","Wealth","Net worth held by bottom 50%","millions of dollars","Federal Reserve","Household net worth"],["CCLACBW027SBOG","Household costs","Bank credit card and revolving loans","billions of dollars","Federal Reserve","Commercial bank balances; not total household card debt"],["CUSR0000SAF11","Household costs","Grocery prices","index","BLS","Food at home CPI"],["CUSR0000SEHF01","Household costs","Electricity prices","index","BLS","Electricity CPI"],["CUSR0000SETE","Household costs","Motor vehicle insurance prices","index","BLS","Motor vehicle insurance CPI"],["CSUSHPINSA","Household costs","Home prices","index","S&P Dow Jones Indices","National home price index, not seasonally adjusted"],["SPDYNLE00INUSA","Health","U.S. life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNTFRTINUSA","Society","U.S. fertility rate","births per woman","World Bank","Total fertility rate"],["SPDYNIMRTINUSA","Health","U.S. infant mortality","per 1,000 live births","World Bank","Infant mortality rate"],["SPDYNIMRTINGBR","Health","UK infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINCAN","Health","Canada infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINDEU","Health","Germany infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINJPN","Health","Japan infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNLE00INGBR","Health","UK life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INCAN","Health","Canada life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INDEU","Health","Germany life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INJPN","Health","Japan life expectancy","years","World Bank","Life expectancy at birth"]]
PATH = pathlib.Path("data/data-center.json")
TODAY = datetime.datetime.now(datetime.timezone.utc).date()
CHECKED_AT = datetime.datetime.now(datetime.timezone.utc).isoformat()
START = datetime.date(1980, 1, 1)
OLD = json.loads(PATH.read_text()) if PATH.exists() else {}

def request(url):
    error = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "The Reporters Data Center/1.0 (public statistical series)", "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=45) as response:
                return response.read().decode("utf-8-sig")
        except Exception as exc:
            error = exc
            if attempt < 2:
                time.sleep(2 ** attempt)
    raise error

def fred(key):
    url = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + key + "&cosd=1980-01-01"
    rows = list(csv.reader(io.StringIO(request(url))))
    if not rows or len(rows[0]) < 2 or rows[0][1].strip() != key:
        raise ValueError("Unexpected FRED series header")
    return [(row[0], row[1]) for row in rows[1:] if len(row) >= 2]

def bls(key):
    # Public BLS API permits up to ten calendar years per request without a key.
    result = []
    for start in range(1980, TODAY.year + 1, 10):
        end = min(start + 9, TODAY.year)
        url = f"https://api.bls.gov/publicAPI/v2/timeseries/data/{key}?startyear={start}&endyear={end}"
        obj = json.loads(request(url))
        if obj.get("status") != "REQUEST_SUCCEEDED":
            raise ValueError(str(obj.get("message")))
        for series in obj["Results"]["series"]:
            if series["seriesID"] != key:
                raise ValueError("Unexpected BLS series identifier")
            for row in series["data"]:
                if row["period"] in [f"M{i:02d}" for i in range(1,13)]:
                    result.append((row["year"] + "-" + row["period"][1:] + "-01", row["value"]))
    return result

def retrieve(key):
    raw = bls(key) if key == "CUSR0000SETE" else fred(key)
    points = {}
    for date, value in raw:
        try:
            d = datetime.date.fromisoformat(date)
            v = float(value)
            if START <= d <= TODAY and math.isfinite(v) and abs(v) < 1e15:
                if str(d) in points and points[str(d)] != v:
                    raise RuntimeError("Conflicting duplicate observation")
                points[str(d)] = v
        except (ValueError, TypeError):
            continue
    if len(points) < 2:
        raise ValueError("Insufficient observations")
    previous = OLD.get(key, {}).get("points", [])
    if previous and not set(d for d, _ in previous).issubset(points):
        raise ValueError("Source omitted previously stored observation dates")
    return [[d, v] for d, v in sorted(points.items())]

def fetch(row):
    key = row[0]
    previous = OLD.get(key, {})
    # Retry full retrieval/validation once, including successful HTTP responses
    # with malformed or incomplete content. Transport retries are bounded separately.
    for attempt in range(2):
        try:
            values = retrieve(key)
            print(f"{key}: {len(values)} observations through {values[-1][0]}", flush=True)
            return key, {"points": values, "refresh": {
                "status": "ok", "last_attempt": CHECKED_AT,
                "last_success": CHECKED_AT}}
        except Exception as exc:
            print(f"{key}: attempt {attempt + 1}: {exc!s}", flush=True)
            if attempt == 0:
                time.sleep(4)
    points = previous.get("points", [])
    print(f"::warning::{key}: source refresh failed; retaining {len(points)} stored observations", flush=True)
    return key, {**previous, "points": points, "refresh": {
        "status": "retained" if points else "missing", "last_attempt": CHECKED_AT,
        "last_success": previous.get("refresh", {}).get("last_success")}}

def main():
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        result = {k: v for k, v in pool.map(fetch, CATALOG)}
    PATH.parent.mkdir(exist_ok=True)
    temporary = PATH.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    temporary.replace(PATH)
    failed = [k for k, v in result.items() if v["refresh"]["status"] != "ok"]
    print(f"Successfully checked {len(result)-len(failed)}/{len(CATALOG)} series", flush=True)
    return 1 if failed else 0

if __name__ == "__main__":
    raise SystemExit(main())
