"""Refresh national health expenditure and age-filtered premium outlays from CMS and Census."""
import csv
import datetime
import io
import json
import math
import pathlib
import re
import urllib.request
import urllib.parse
import zipfile

CMS = "https://www.cms.gov/data-research/statistics-trends-and-reports/national-health-expenditure-data/historical"
CPS = "https://www2.census.gov/programs-surveys/cps/datasets"
PATH = pathlib.Path("data/health-costs.json")
TODAY = datetime.date.today()

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "The Reporters Data Center (public statistics)"})
    with urllib.request.urlopen(req, timeout=120) as response:
        return response.read()

def nhe(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        name = next(n for n in z.namelist() if n.lower().endswith("_summary.csv"))
        rows = list(csv.reader(io.StringIO(z.read(name).decode("utf-8-sig"))))
    header = next(r for r in rows if r and r[0].strip() == "Expenditure Amount")
    def row(label):
        return next(r for r in rows if r and r[0].strip() == label)
    total = row("National Health Expenditures (Amount in Billions)")
    gdp = row("National Health Expenditures as a Percent of Gross Domestic Product (Percent)")
    capita = row("National Health Expenditures (Per Capita Amount)")
    def num(v): return float(v.strip().replace(",", "").replace("$", ""))
    points = []
    for i, cell in enumerate(header):
        if not re.fullmatch(r"\d{4}",cell.strip()): continue
        year = int(cell)
        if not 1960 <= year < TODAY.year: continue
        a,b,c = num(total[i]), num(gdp[i]), num(capita[i])
        if not (0<a<20000 and 0<b<100 and 0<c<100000): raise ValueError("Invalid CMS row")
        points.append(dict(year=year,billions=a,gdp_pct=b,per_capita=c))
    if len(points)<40 or [p["year"] for p in points] != list(range(1960,points[-1]["year"]+1)): raise ValueError("Incomplete CMS history")
    return points

def premiums(survey, layout, raw):
    fields = {}
    for line in layout.splitlines():
        parts = line.split()
        if len(parts)>=3 and parts[0] in {"PRECORD","MARSUPWT","A_AGE","PHIP_VAL"}:
            width,start = map(int,parts[1:3])
            fields[parts[0]] = slice(start-1,start-1+width)
    if set(fields)!={"PRECORD","MARSUPWT","A_AGE","PHIP_VAL"}: raise ValueError("Unexpected CPS layout")
    weighted=weight=paid_weight=0
    n=0
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        name=next(n for n in z.namelist() if n.lower().endswith(".dat"))
        with z.open(name) as f:
            for line in f:
                if line[fields["PRECORD"]]!=b"3": continue
                age=int(line[fields["A_AGE"]])
                if not 0<=age<65: continue
                w=int(line[fields["MARSUPWT"]])/100
                p=int(line[fields["PHIP_VAL"]])
                if w<0 or not 0<=p<=999999: raise ValueError("Invalid CPS observation")
                n+=1
                weighted+=w*p
                weight+=w
                if p>0: paid_weight+=w
    if not (n>50000 and 200e6<weight<320e6 and 0<paid_weight<=weight and 100<weighted/weight<10000):
        raise ValueError(f"Unexpected CPS totals: {n}, {weight}, {weighted}")
    return dict(year=survey-1, survey_year=survey, mean=round(weighted/weight,2), payer_mean=round(weighted/paid_weight,2), population=round(weight), sample=n)

def household_series(sid):
    url="https://fred.stlouisfed.org/graph/fredgraph.csv?"+urllib.parse.urlencode({"id":sid})
    rows=list(csv.DictReader(io.StringIO(get(url).decode("utf-8-sig"))))
    if not rows or sid not in rows[0]: raise ValueError("Unexpected FRED series header")
    datefield=next((k for k in ("observation_date","DATE") if k in rows[0]),None)
    if not datefield: raise ValueError("Missing FRED observation date")
    points=[]
    for r in rows:
        if r[sid] in ("","."): continue
        date=datetime.date.fromisoformat(r[datefield])
        value=float(r[sid])
        if date.month!=1 or date.day!=1 or not 1984<=date.year<TODAY.year or not math.isfinite(value) or not 0<value<50000: raise ValueError("Invalid annual BLS consumer expenditure")
        points.append(dict(year=date.year,value=round(value)))
    if len(points)<30 or [p["year"] for p in points]!=list(range(points[0]["year"],points[-1]["year"]+1)): raise ValueError("Incomplete annual consumer expenditure history")
    # FRED may lag BLS. Query the identical annual series directly for new years.
    try:
        api="https://api.bls.gov/publicAPI/v2/timeseries/data/"+sid+"?"+urllib.parse.urlencode({"startyear":points[-1]["year"],"endyear":TODAY.year})
        response=json.loads(get(api))
        series=response["Results"]["series"]
        if response.get("status")!="REQUEST_SUCCEEDED" or len(series)!=1 or series[0]["seriesID"]!=sid: raise ValueError("Unexpected BLS API response")
        values={p["year"]:p["value"] for p in points}
        for r in series[0]["data"]:
            if r.get("period") not in ("A01","M13"): continue
            y=int(r["year"]);v=float(r["value"])
            if 1984<=y<TODAY.year and math.isfinite(v) and 0<v<50000: values[y]=round(v)
        if sorted(values)==list(range(min(values),max(values)+1)): points=[dict(year=y,value=values[y]) for y in sorted(values)]
    except Exception as exc: print("BLS direct check unavailable for "+sid+": "+str(exc),flush=True)
    return points

def refresh_household(result):
    household=result.setdefault("household",{})
    status=household.setdefault("refresh",{})
    for key,sid in (("all","CXUHEALTHLB0101M"),("four","CXUHEALTHLB0506M")):
        previous=household.get(key,[])
        oldstatus=status.get(key,{})
        try:
            points=household_series(sid)
            if previous and points[-1]["year"]<previous[-1]["year"]: raise ValueError("Source regressed")
            household[key]=points
            status[key]=dict(status="ok",last_attempt=str(TODAY),last_success=str(TODAY))
            print("BLS household healthcare",key,points[-1],flush=True)
        except Exception as exc:
            status[key]=dict(status="retained" if previous else "missing",last_attempt=str(TODAY),last_success=oldstatus.get("last_success"))
            print("::warning::BLS household healthcare "+key+": "+str(exc),flush=True)

def refresh():
    old=json.loads(PATH.read_text()) if PATH.exists() else {}
    result=dict(old)
    refresh_household(result)
    try:
        page=get(CMS).decode()
        match=re.search(r'href="([^"]*nhe-summary-including-share-gdp[^"]*\.zip)"',page,re.I)
        if not match: raise ValueError("CMS summary link not found")
        new=nhe(get(urllib.parse.urljoin(CMS,match.group(1))))
        if old.get("national") and new[-1]["year"]<old["national"][-1]["year"]: raise ValueError("Older CMS release")
        result["national"]=new
    except Exception as exc: print("CMS: retaining previous data:",exc)
    values={p["year"]:p for p in old.get("premiums",[])}
    for survey in range(2019,TODAY.year+1):
        # Refresh the latest annual survey monthly to capture revisions; only fill older gaps.
        if survey-1 in values and not (survey==TODAY.year and TODAY.day<=7): continue
        if survey==TODAY.year and TODAY.month<9: continue
        base=f"{CPS}/{survey}/march/"
        try:
            p=premiums(survey,get(base+"persfmt.txt").decode("utf-8-sig"),get(base+f"asec{survey}_pubuse.zip"))
            values[p["year"]]=p
        except Exception as exc: print(f"CPS {survey}: retaining previous data:",exc)
    result["premiums"]=sorted(values.values(),key=lambda p:p["year"])
    if not result.get("national") or not result.get("premiums"): raise SystemExit("Missing required health cost observations")
    PATH.parent.mkdir(exist_ok=True)
    PATH.write_text(json.dumps(result,indent=2)+"\n")

if __name__=="__main__": refresh()
