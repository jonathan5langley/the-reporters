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

CATALOG = [["AHETPI","Economy","Production and nonsupervisory hourly earnings","dollars per hour","BLS","Seasonally adjusted private-sector earnings"],["PAYEMS","Economy","Nonfarm payroll employment","thousands","BLS","Monthly payroll jobs, seasonally adjusted"],["UNRATE","Economy","Unemployment rate","%","BLS","Civilian unemployment, seasonally adjusted"],["MANEMP","Economy","Manufacturing employment","thousands","BLS","Manufacturing payroll jobs"],["GDPC1","Economy","Real GDP","billions of chained dollars","BEA","Inflation-adjusted output, annualized"],["CPIAUCSL","Household costs","Consumer prices","index","BLS","All-items CPI, seasonally adjusted"],["CES0500000003","Economy","Average hourly earnings","$","BLS","Private-sector payroll earnings, nominal"],["GFDEBTN","Government","Federal debt","millions of dollars","U.S. Treasury","Gross federal debt, quarterly"],["GFDEGDQ188S","Government","Federal debt relative to GDP","%","U.S. Treasury / BEA","Gross debt as share of GDP"],["FYFSD","Government","Federal surplus or deficit","millions of dollars","U.S. Treasury","Fiscal-year balance; negative means deficit"],["A091RC1Q027SBEA","Government","Federal interest payments","billions of dollars","BEA","Quarterly annualized interest payments"],["WFRBST01134","Wealth","Wealth held by top 1%","%","Federal Reserve","Share of household net worth"],["WFRBSB50215","Wealth","Wealth held by bottom 50%","%","Federal Reserve","Share of household net worth"],["CCLACBW027SBOG","Household costs","Bank credit card and revolving loans","billions of dollars","Federal Reserve","Commercial bank balances; not total household card debt"],["CUSR0000SAF11","Household costs","Grocery prices","index","BLS","Food at home CPI"],["CUSR0000SEHF01","Household costs","Electricity prices","index","BLS","Electricity CPI"],["CUSR0000SETE","Household costs","Motor vehicle insurance prices","index","BLS","Motor vehicle insurance CPI"],["CSUSHPINSA","Household costs","Home prices","index","S&P Dow Jones Indices","National home price index, not seasonally adjusted"],["SPDYNLE00INUSA","Health","U.S. life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNTFRTINUSA","Society","U.S. fertility rate","births per woman","World Bank","Total fertility rate"],["SPDYNIMRTINUSA","Health","U.S. infant mortality","per 1,000 live births","World Bank","Infant mortality rate"],["SPDYNIMRTINGBR","Health","UK infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINCAN","Health","Canada infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINDEU","Health","Germany infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNIMRTINJPN","Health","Japan infant mortality","per 1,000 live births","World Bank","Deaths before age one per 1,000 live births"],["SPDYNLE00INGBR","Health","UK life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INCAN","Health","Canada life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INDEU","Health","Germany life expectancy","years","World Bank","Life expectancy at birth"],["SPDYNLE00INJPN","Health","Japan life expectancy","years","World Bank","Life expectancy at birth"]]
PATH = pathlib.Path("data/data-center.json")
TODAY = datetime.date.today()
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

def fetch(row):
    key = row[0]
    try:
        raw = bls(key) if key == "CUSR0000SETE" else fred(key)
        points = {}
        for date, value in raw:
            try:
                d = datetime.date.fromisoformat(date)
                v = float(value)
                if START <= d <= TODAY and math.isfinite(v) and abs(v) < 1e15:
                    points[str(d)] = v
            except (ValueError, TypeError):
                continue
        if len(points) < 2:
            raise ValueError("Insufficient observations")
        # Do not silently regress to an incomplete or older release.
        previous = OLD.get(key, {}).get("points", [])
        if previous and max(points) < previous[-1][0]:
            raise ValueError("Source response older than stored data")
        values = [[d, v] for d, v in sorted(points.items())]
        print(f"{key}: {len(values)} observations through {values[-1][0]}", flush=True)
        return key, {"points": values}
    except Exception as exc:
        print(f"{key}: {exc!s}; retaining previously verified records if present", flush=True)
        return key, OLD.get(key)

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    result = {k: v for k, v in pool.map(fetch, CATALOG) if v}
if not result:
    raise SystemExit("No data retrieved; existing file left unchanged")
PATH.parent.mkdir(exist_ok=True)
PATH.write_text(json.dumps(result, separators=(",", ":")) + "\n")
print(f"Populated {len(result)}/{len(CATALOG)} trackers", flush=True)
