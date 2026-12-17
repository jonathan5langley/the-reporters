"""Refresh public data; preserve last known-good values on failure."""
import csv, datetime as dt, html, io, json, pathlib, re, urllib.request
from html.parser import HTMLParser
P=pathlib.Path("data/accountability-live.json")
TODAY=dt.date.today()
data=json.loads(P.read_text()) if P.exists() else {}
DIRECTORY="https://unitedstates.github.io/congress-legislators/legislators-current.json"
SALARY="https://www.senate.gov/senators/SenateSalariesSince1789.htm"
EARNINGS="https://fred.stlouisfed.org/series/LEU0252881500Q"
def get(url):
    req=urllib.request.Request(url,headers={"User-Agent":"The Reporters Data Center (public statistics and records)","Accept":"*/*"})
    with urllib.request.urlopen(req,timeout=45) as r:
        return r.read().decode("utf-8-sig")
def roster():
    people=[]
    for rec in json.loads(get(DIRECTORY)):
        terms=rec.get("terms",[])
        active=[t for t in terms if t["start"]<=str(TODAY)<t["end"]]
        if not active: continue
        term=active[-1]; i=rec["id"]["bioguide"]
        if not re.fullmatch(r"[A-Z][0-9]{6}",i): continue
        name=rec["name"]; full=name.get("official_full") or " ".join(name[k] for k in ("first","middle","last","suffix") if name.get(k))
        if term["type"] not in ("rep","sen"): continue
        people.append({"id":i,"name":full,"party":term["party"],"state":term["state"],"chamber":"Senate" if term["type"]=="sen" else "House","district":term.get("district"),"term_start":term["start"],"term_end":term["end"],"first_service":terms[0]["start"],"fec":[f for f in rec["id"].get("fec",[]) if re.fullmatch(r"[HSP][0-9A-Z]{8}",f)]})
    if len(people)<500 or len(people)>550 or len({p["id"] for p in people})!=len(people):
        raise ValueError(f"Unexpected roster size {len(people)}")
    sen=sum(p["chamber"]=="Senate" for p in people)
    if not 90<=sen<=100: raise ValueError("Unexpected Senate roster")
    return {"checked":str(TODAY),"source":DIRECTORY,"members":sorted(people,key=lambda p:p["name"].casefold())}
def comp():
    # Keep separately verified source values if either origin is unavailable.
    old=dict(data.get("compensation") or {})
    updated=dict(old)
    if old.get("checked"):
        updated.setdefault("salary_checked",old["checked"])
        updated.setdefault("earnings_checked",old["checked"])
    success=0
    try:
        doc=get(SALARY)
        rows=re.findall(r"<tr\b[^>]*>(.*?)</tr>",doc,re.I|re.S)
        salaries=[]
        for row in rows:
            txt=html.unescape(re.sub(r"<[^>]+>"," ",row))
            years=re.findall(r"\b(?:19|20)\d{2}\b",txt)
            a=re.search(r"\$([0-9,]+)\s+per annum",txt,re.I)
            if years and a:
                yr=int(years[-1]); pay=int(a.group(1).replace(",",""))
                if yr<=TODAY.year and 50000<=pay<=500000:salaries.append((yr,pay))
        if not salaries:raise ValueError("No verified Senate salary row")
        yr,pay=max(salaries)
        if yr<old.get("salary_year",0):raise ValueError("Older salary schedule")
        updated.update(salary=pay,salary_year=yr,salary_source=SALARY,salary_checked=str(TODAY))
        success+=1
        print("Senate salary checked",yr,pay,flush=True)
    except Exception as exc:
        print("Salary source unavailable; preserving verified salary:",exc,flush=True)
    try:
        rows=list(csv.reader(io.StringIO(get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=LEU0252881500Q&cosd=2020-01-01"))))
        if rows[0][1].strip()!="LEU0252881500Q": raise ValueError("Wrong earnings series")
        valid=[]
        for row in rows[1:]:
            try:
                d=dt.date.fromisoformat(row[0]); v=float(row[1])
                if d<=TODAY and 200<=v<=5000:valid.append((str(d),v))
            except (ValueError,IndexError):continue
        if not valid: raise ValueError("No earnings data")
        d,v=max(valid)
        if d<old.get("weekly_date",""):raise ValueError("Older earnings publication")
        updated.update(weekly_date=d,weekly_median=v,earnings_source=EARNINGS,earnings_checked=str(TODAY))
        success+=1
        print("Earnings source checked",d,v,flush=True)
    except Exception as exc:
        print("Earnings source unavailable; preserving verified earnings:",exc,flush=True)
    if not success: raise ValueError("Neither compensation source refreshed")
    if not all(k in updated for k in ("salary","salary_year","weekly_median","weekly_date","salary_source","earnings_source")):
        raise ValueError("Incomplete compensation data")
    return updated

success=0
for key,fn in (("directory",roster),("compensation",comp)):
    try:
        data[key]=fn();success+=1;print(key,"refreshed",len(data[key].get("members",[])),flush=True)
    except Exception as exc:
        print(key,"failed; keeping last verified data:",exc,flush=True)
if not success:raise SystemExit("Neither source could be refreshed")
P.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
