"""Independent, validated health and congressional disclosures refresh.
Retain last good snapshots; each feed can fail independently."""
import csv
import datetime as dt
import io
import json
import math
import pathlib
import re
import statistics
import time
import urllib.parse
import urllib.request
from collections import defaultdict

NOW = dt.datetime.now(dt.timezone.utc)
TODAY = NOW.date()
STAMP = NOW.isoformat()
ROOT = pathlib.Path("data")
BLUE = set("California|Colorado|Connecticut|Delaware|Hawaii|Illinois|Maine|Maryland|Massachusetts|Minnesota|New Hampshire|New Jersey|New Mexico|New York|Oregon|Rhode Island|Vermont|Virginia|Washington".split("|"))
RED = set("Alabama|Alaska|Arizona|Arkansas|Florida|Georgia|Idaho|Indiana|Iowa|Kansas|Kentucky|Louisiana|Michigan|Mississippi|Missouri|Montana|Nebraska|Nevada|North Carolina|North Dakota|Ohio|Oklahoma|Pennsylvania|South Carolina|South Dakota|Tennessee|Texas|Utah|West Virginia|Wisconsin|Wyoming".split("|"))
STATES=RED|BLUE
PEERS={"GBR":"United Kingdom","CAN":"Canada","DEU":"Germany","JPN":"Japan","FRA":"France","AUS":"Australia"}
OWID="https://ourworldindata.org/grapher/"
CDC="https://data.cdc.gov/resource/489q-934x.json"
TRADES="https://www.capitolstockwatch.com/data/open-data/congress_trades_latest.csv"
def get(url):
    for retry in range(3):
        try:
            request=urllib.request.Request(url,headers={"User-Agent":"The Reporters public data research","Accept":"*/*"})
            with urllib.request.urlopen(request,timeout=60) as r:
                return r.read().decode("utf-8-sig")
        except Exception:
            if retry==2:raise
            time.sleep(2**retry)
def norm(s):
    return re.sub(r"[^a-z0-9]+","",str(s).lower())
def csvdata(url):
    return list(csv.DictReader(io.StringIO(get(url))))
def band(s):
    # OWID long names include age labels, e.g. "Population - Sex: all - Age: 5-9".
    s=s.lower().replace("–","-").replace("—","-")
    if re.search(r"\b(?:under.?5|before age 5|0\s*-\s*4)\b",s):return 0
    if re.search(r"\b100\s*(?:years?\s*)?(?:\+|and over|plus)",s):return 100
    m=re.search(r"(?<!\d)(\d{1,2})\s*-\s*(\d{1,2})(?!\d)",s)
    if m and int(m[2])==int(m[1])+4 and int(m[1])%5==0:return int(m[1])
def age_table(slug):
    rows=csvdata(OWID+slug+".csv?v=1&csvType=full&useColumnShortNames=false")
    if not rows:raise ValueError("Empty OWID data")
    fields={}
    for col in rows[0]:
        age=band(col)
        if age is not None:
            if age in fields:raise ValueError("Duplicate age column")
            fields[age]=col
    if set(fields)!=set(range(0,101,5)):raise ValueError("Unexpected OWID age bands: "+repr(list(rows[0])))
    out={}
    for row in rows:
        if row.get("Code") not in {"USA",*PEERS}:continue
        y=int(row["Year"])
        if y>TODAY.year-1 or y<2000:continue
        try:vals=[float(row[fields[a]]) for a in range(0,101,5)]
        except (ValueError,TypeError,KeyError):continue
        if all(math.isfinite(v) and v>=0 for v in vals):out[row["Code"],y]=vals
    return out
def international(old):
    death=age_table("annual-deaths-by-age")
    pop=age_table("population-by-five-year-age-group")
    countries=["USA",*PEERS]
    years=sorted({y for c,y in death if all((k,y) in death and (k,y) in pop and min(pop[k,y])>0 for k in countries)})
    if len(years)<10:raise ValueError("Insufficient comparable years")
    end=years[-1]
    if any(y not in years for y in range(end-9,end+1)):raise ValueError("Missing year")
    if old.get("end",0)>end:raise ValueError("Source regressed")
    rows=[]
    for y in range(end-9,end+1):
        observed=sum(death["USA",y]);uspop=sum(pop["USA",y])
        if not 2e6<observed<5e6 or not 2e8<uspop<5e8:raise ValueError("US units invalid")
        row={"year":y,"us_deaths":round(observed),"peer":{}}
        for c in PEERS:
            expected=sum(p*d/n for p,d,n in zip(pop["USA",y],death[c,y],pop[c,y]))
            if not 0<expected<5e6:raise ValueError("Implausible counterfactual")
            row["peer"][c]=round(observed-expected)
        rows.append(row)
    return {"study":old.get("study"),"study_checked":old.get("study_checked"),"us_latest":old.get("us_latest"),"cause_study":old.get("cause_study"),"oecd":old.get("oecd"),"start":end-9,"end":end,"countries":PEERS,"rows":rows,"source":"UN World Population Prospects via Our World in Data","death_source":OWID+"annual-deaths-by-age","population_source":OWID+"population-by-five-year-age-group"}
HMD_CSV="https://www.mortality.org/File/GetDocument/Public/STMF/Outputs/stmf.csv"
HMD_GROUPS={"GBR":("GBRTENW","GBR_SCO","GBR_NIR"),"CAN":("CAN",),"DEU":("DEUTNP",),"FRA":("FRATNP",),"AUS":("AUS",)}
HMD_AGES=("0_14","15_64","65_74","75_84","85p")
def current_international(old):
    # Use reported weekly deaths and HMD annualized rates, not forecast deaths.
    # For each age group, D/R is proportional to weekly person-time.
    # Infer denominator from the median of valid weekly estimates for each year.
    lines=get(HMD_CSV).splitlines()
    header=next((i for i,line in enumerate(lines[:10]) if line.lstrip("\ufeff").strip().startswith("CountryCode,")),None)
    if header is None:raise ValueError("HMD CSV header not found")
    data=list(csv.DictReader(lines[header:]))
    required={"CountryCode","Year","Week","Sex",*("D"+a for a in HMD_AGES),*("R"+a for a in HMD_AGES)}
    if not data or not required.issubset(data[0]):raise ValueError("Unexpected HMD schema")
    countries={"USA",*(c for cs in HMD_GROUPS.values() for c in cs)}
    year=TODAY.year
    counts={}; exposure_samples=defaultdict(list); flags=defaultdict(bool)
    for row in data:
        c=row["CountryCode"]
        if c not in countries or row["Sex"].lower()!="b":continue
        try:
            y,w=int(row["Year"]),int(row["Week"])
            if y<year-11 or y>year or w<1 or w>53:continue
            if y==year and dt.date.fromisocalendar(y,w,1)>TODAY:continue
            ds=[float(row["D"+a]) for a in HMD_AGES]
            rs=[float(row["R"+a]) for a in HMD_AGES]
            if not all(math.isfinite(x) and x>=0 for x in ds+rs):continue
            if sum(ds)<=0:continue
        except (ValueError,TypeError,KeyError):continue
        key=(c,y,w)
        if key in counts and counts[key]!=ds:raise ValueError("Duplicate weekly HMD records")
        counts[key]=ds
        for i,(d,r) in enumerate(zip(ds,rs)):
            if d>0 and r>0:exposure_samples[c,y,i].append(d/r)
        flags[c,y]=flags[c,y] or any(str(row.get(k,"")).strip() in ("1","1.0") for k in ("Forecast","Split","SplitSex"))
    exposures={k:statistics.median(v) for k,v in exposure_samples.items() if v}
    def valid(c,y,w):
        return (c,y,w) in counts and all((c,y,i) in exposures for i in range(5))
    def comparison(cs,y,partial):
        # Require consecutive matched weeks from week 1; do not impute missing weeks.
        weeks=[]
        for w in range(1,54):
            if not all(valid(c,y,w) for c in ("USA",*cs)):break
            weeks.append(w)
        if not weeks or (not partial and len(weeks)<52):return None
        if len(weeks)==53 and all(valid(c,y,53) for c in ("USA",*cs)):pass
        us=[sum(counts["USA",y,w][i] for w in weeks) for i in range(5)]
        pp=[sum(counts[c,y,w][i] for c in cs for w in weeks) for i in range(5)]
        ue=[exposures["USA",y,i] for i in range(5)]
        pe=[sum(exposures[c,y,i] for c in cs) for i in range(5)]
        od=sum(us); expected=sum(p*u/e for p,u,e in zip(pp,ue,pe))
        if not 30000*len(weeks)<od<110000*len(weeks) or not 0<expected<140000*len(weeks):raise ValueError("Implausible HMD counterfactual")
        return {"year":y,"weeks":len(weeks),"us_deaths":round(od),"expected":round(expected),"excess":round(od-expected),"estimated_components":any(flags[c,y] for c in ("USA",*cs))}
    peers={}
    for c,cs in HMD_GROUPS.items():
        years=[comparison(cs,y,False) for y in range(year-10,year)]
        if any(v is None for v in years):raise ValueError("Incomplete 10-year HMD history for "+c)
        ytd=comparison(cs,year,True)
        if not ytd:raise ValueError("Missing current-year HMD coverage for "+c)
        old_entry=old.get("peers",{}).get(c,{})
        if old.get("current_year")==year and ytd["weeks"]<old_entry.get("ytd",{}).get("weeks",0):raise ValueError("HMD coverage regressed for "+c)
        peers[c]={"name":PEERS[c],"annual":years,"ytd":ytd,"full_total":sum(x["excess"] for x in years),"current_total":sum(x["excess"] for x in years[1:])+ytd["excess"]}
        print("HMD",c,"latest week",ytd["weeks"],"full total",peers[c]["full_total"],"current total",peers[c]["current_total"],flush=True)
    return {"start":year-10,"end":year-1,"current_year":year,"peers":peers,"source":"https://www.mortality.org/Data/STMF","methods":"https://www.mortality.org/File/GetDocument/Public/STMF/Doc/STMFNote.pdf","csv":HMD_CSV}

def state_rows(records,period,kind,source,old):
    # Records are one rate for each outcome and state. No suppression imputation.
    by=defaultdict(dict)
    for state,cause,rate in records:
        if state not in STATES or not isinstance(cause,str) or not cause.strip():continue
        try:value=float(rate)
        except (TypeError,ValueError):continue
        if not math.isfinite(value) or value<0 or value>2000:continue
        if state in by[cause] and by[cause][state]!=value:raise ValueError("Conflicting state rates")
        by[cause][state]=value
    rows=[];omitted=[]
    for cause,items in by.items():
        r=RED&set(items);d=BLUE&set(items)
        # Prefer all states. Where a CDC suppression prevents that, show an
        # available-state comparison only if at least 80% of BOTH groups remain.
        if len(r)<25 or len(d)<16:
            omitted.append({"cause":cause,"red_n":len(r),"blue_n":len(d)})
            continue
        rows.append({"cause":cause,"red":round(statistics.mean(items[x] for x in r),2),"blue":round(statistics.mean(items[x] for x in d),2),"red_n":len(r),"blue_n":len(d),"unit":"per 100,000 aged 65+" if "fall" in norm(cause) else "per 100,000"})
    all_rows=[r for r in rows if norm(r["cause"]) in ("allcause","allcauses")]
    if len(all_rows)!=1 or len(rows)<10 or all_rows[0]["red_n"]!=31 or all_rows[0]["blue_n"]!=19:raise ValueError("Insufficient complete state cause coverage")
    all_rows[0]["cause"]="All causes"
    if not 400<all_rows[0]["red"]<1400 or not 400<all_rows[0]["blue"]<1400:raise ValueError("Not age-adjusted all-cause death rates")
    if old.get("period","")>period:raise ValueError("Older state mortality source")
    if len(rows)<len(old.get("rows",[]))-1:raise ValueError("Cause coverage declined")
    rows.sort(key=lambda x:(x["cause"]!="All causes",x["cause"]))
    keys={norm(k):k for k in by}
    states=[]
    for st in sorted(STATES):
        vals={}
        for x in rows:
            k=keys.get(norm(x["cause"]),keys.get("allcause") if x["cause"]=="All causes" else None)
            if k and st in by[k]:vals[x["cause"]]=by[k][st]
        states.append({"state":st,"party":"D" if st in BLUE else "R","values":vals})
    return {"period":period,"kind":kind,"source":source,"classification":"https://www.archives.gov/electoral-college/2024","rows":rows,"states":states,"omitted":omitted}
def field(row,*names):
    m={norm(k):v for k,v in row.items()}
    for name in names:
        if norm(name) in m:return m[norm(name)]
    return ""
def state_mortality(old):
    # CDC final annual series, when it extends beyond the archived provisional source.
    final_error=None
    try:
        data=json.loads(get("https://data.cdc.gov/resource/bi63-dtpu.json?$limit=50000"))
        years=sorted({int(r["year"]) for r in data if r.get("year")},reverse=True)
        for y in years:
            if str(y)+" Q4"<old.get("period",""):break
            try:
                rec=[(r.get("state"),r.get("cause_name"),r.get("aadr")) for r in data if int(r["year"])==y]
                return state_rows(rec,str(y)+" Q4","Final calendar year","https://data.cdc.gov/d/bi63-dtpu",old)
            except ValueError as exc:final_error=exc
    except Exception as exc:final_error=exc
    print("Final annual series not suitable:",final_error,flush=True)
    # CDC VSRR is a wide table: one row per cause, quarter, rate type and period;
    # the state-specific rates are in rate_<state> fields.
    data=json.loads(get(CDC+"?$limit=50000"))
    periods=defaultdict(list)
    for r in data:
        rate_type=field(r,"rate_type")
        period_type=field(r,"time_period")
        indicator=field(r,"cause_of_death")
        if "ageadjust" not in norm(rate_type) or "12month" not in norm(period_type):continue
        if not indicator:continue
        raw=str(field(r,"year_and_quarter"))
        m=re.search(r"(20\d{2})\D*(?:Q(?:uarter)?\s*)?([1-4])\b",raw,re.I)
        if not m:
            m2=re.search(r"([1-4])(?:st|nd|rd|th)?\s*(?:quarter|q)\D*(20\d{2})",raw,re.I)
            if not m2:continue
            y,q=m2[2],m2[1]
        else:y,q=m[1],m[2]
        if int(y)>TODAY.year or int(y)<2024:continue
        for state in STATES:
            value=r.get("rate_"+state.lower().replace(" ","_"))
            periods[y+" Q"+q].append((state,indicator,value))
    print("CDC periods parsed:",sorted(periods),flush=True)
    for p in sorted(periods,reverse=True):
        try:return state_rows(periods[p],p,"Archived provisional 12-month rate", "https://data.cdc.gov/d/489q-934x",old)
        except ValueError as exc:print(p,exc,flush=True)
    raise ValueError("No complete comparable CDC release; retaining source-backed snapshot")
def trade_date(v):
    for f in ("%Y-%m-%d","%m/%d/%Y"):
        try:return dt.datetime.strptime(v.strip()[:10],f).date()
        except (ValueError,AttributeError):pass
    raise ValueError("Invalid filing date")
def rolling_trades(old):
    rows=csvdata(TRADES)
    required={"filer_name","chamber","transaction_date","filing_date","transaction_type","amount_min_usd","amount_max_usd","filing_url","security_type"}
    if not rows or not required.issubset(rows[0]):raise ValueError("Unexpected disclosure schema")
    start=TODAY-dt.timedelta(days=365)
    seen=set(); skipped=0; records=[]
    for r in rows:
        try:
            chamber=r["chamber"].strip().lower()
            if chamber not in ("house","senate"):continue
            typ=norm(r["transaction_type"])
            if not (typ.startswith("purchase") or typ.startswith("sale")):continue
            security=norm(r["security_type"])
            if security not in ("stock","option","options","equity","commonstock"):continue
            d,f=trade_date(r["transaction_date"]),trade_date(r["filing_date"])
            if not start<=d<=f<=TODAY:continue
            link=urllib.parse.urlparse(r["filing_url"].strip())
            if link.scheme!="https" or link.hostname not in ("disclosures-clerk.house.gov","efdsearch.senate.gov"):raise ValueError("Missing primary disclosure link")
            name=r["filer_name"].strip()
            if not name or len(name)>120:raise ValueError("Missing name")
            low=float(r["amount_min_usd"].replace(",","").replace("$",""))
            high=None if not r["amount_max_usd"].strip() else float(r["amount_max_usd"].replace(",","").replace("$",""))
            if low<0 or not math.isfinite(low) or (high is not None and (not math.isfinite(high) or high<low)):raise ValueError("Unusable value range")
            key=(chamber,name,str(d),str(f),link.geturl(),r.get("ticker",""),r.get("asset_name",""),typ,low,high,r.get("owner",""))
            if key in seen:continue
            seen.add(key)
            records.append((chamber,name,str(d),str(f),round(low),round(high) if high is not None else None,link.geturl()))
        except (ValueError,KeyError,TypeError):skipped+=1
    if len(records)<50 or {r[0] for r in records}!={"house","senate"}:raise ValueError("Insufficient recent two-chamber coverage")
    latest=max(r[3] for r in records)
    if old.get("latest_filing","")>latest:raise ValueError("Latest filing regressed")
    if (TODAY-dt.date.fromisoformat(latest)).days>60:raise ValueError("Recent disclosure feed stale")
    def total(recs):
        return {"count":len(recs),"low":sum(r[4] for r in recs),"high":None if any(r[5] is None for r in recs) else sum(r[5] for r in recs)}
    groups=defaultdict(list)
    months=defaultdict(list)
    for r in records:
        groups[r[0],r[1]].append(r)
        months[r[2][:7]].append(r)
    leaders=[]
    for (chamber,name),rs in groups.items():
        leaders.append({"chamber":chamber,"name":name,**total(rs),"filing":max(rs,key=lambda r:r[3])[6]})
    leaders.sort(key=lambda r:(-r["count"],-r["low"],r["name"]))
    first=min(r[2] for r in records)
    return {"source":TRADES,"source_name":"CapitolStockWatch (CC BY 4.0); House and Senate PTRs","start":str(start),"end":str(TODAY),"first_transaction":first,"latest_filing":latest,"records_skipped":skipped,"total":total(records),"by_chamber":{c:total([r for r in records if r[0]==c]) for c in ("house","senate")},"most_active":leaders[:2],"months":[{"month":m,**total(v)} for m,v in sorted(months.items())],"coverage":"Feed subset; completeness and amendments not independently reconciled. No claim of full congressional coverage."}
def published_ytd(old):
    from html.parser import HTMLParser
    class Text(HTMLParser):
        def __init__(self):super().__init__(convert_charrefs=True);self.parts=[]
        def handle_data(self,data):self.parts.append(data)
    def plain(html):
        p=Text();p.feed(html);return re.sub(r"\s+"," "," ".join(p.parts)).strip()
    def money(v):
        m=re.fullmatch(r"\$([\d,.]+)([KMB])?",v.strip(),re.I)
        if not m:raise ValueError("Unexpected dollar format")
        return round(float(m[1].replace(",",""))*{"K":1e3,"M":1e6,"B":1e9,None:1}[m[2].upper() if m[2] else None])
    yr=TODAY.year
    url=f"https://www.congressstock.com/reports/congress-stock-trading-{yr}"
    doc=get(url);txt=plain(doc)
    summary=re.search(r"Members of Congress have disclosed ([\d,]+) trades made in (\d{4}).*?by ([\d,]+) members.*?filings through ([A-Za-z]+ \d{1,2}, \d{4})",txt)
    low=re.search(r"at least (\$[\d,.]+[KMB]?) using range lower bounds",txt,re.I)
    mid=re.search(r"Estimated value \(midpoints\)\s*(\$[\d,.]+[KMB]?)",txt,re.I)
    if not (summary and low and mid) or int(summary[2])!=yr:raise ValueError("Published report schema changed")
    end=dt.datetime.strptime(summary[4],"%B %d, %Y").date()
    count=int(summary[1].replace(",",""))
    if end>TODAY or end<dt.date(yr,1,1) or str(end)<old.get("end",""):raise ValueError("Report date regression")
    if money(low[1])>money(mid[1]) or count<1:raise ValueError("Invalid published totals")
    months=[];leaders=[]
    month_map={dt.date(2000,i,1).strftime("%b"):i for i in range(1,13)}
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>",doc,re.I|re.S):
        cells=[plain(c) for c in re.findall(r"<td\b[^>]*>(.*?)</td>",row,re.I|re.S)]
        if len(cells)==2 and cells[0] in month_map and re.fullmatch(r"[\d,]+",cells[1]):
            months.append({"month":f"{yr}-{month_map[cells[0]]:02}","count":int(cells[1].replace(",",""))})
        if len(cells)==7 and cells[0] in ("1","2") and re.fullmatch(r"[\d,]+",cells[2]) and re.fullmatch(r"\$[\d,.]+[KMB]?",cells[5],re.I):
            leaders.append({"name":cells[1],"count":int(cells[2].replace(",","")),"midpoint":money(cells[5])})
    if len(months)!=12 or sum(r["count"] for r in months)!=count:months=[]
    if len(leaders)!=2 or any(r["count"]>count for r in leaders):leaders=[]
    return {"year":yr,"start":f"{yr}-01-01","end":str(end),"source":url,"source_name":"Congress Stock Tracker","count":count,"members":int(summary[3].replace(",","")),"low":money(low[1]),"midpoint":money(mid[1]),"most_active":leaders,"months":months,"coverage":"Published aggregation of House and Senate filings; includes other securities transactions. Not independently reconciled. Recent trades are underreported until filed."}
def congressional(old):
    result={k:v for k,v in old.items() if k!="refresh"}
    good=0
    for key,fn in (("ytd",published_ytd),("rolling",rolling_trades)):
        previous=old.get(key,{})
        try:
            result[key]=fn(previous)
            result[key]["refresh"]={"status":"ok","last_attempt":STAMP,"last_success":STAMP}
            good+=1
        except Exception as exc:
            print("::warning::Congress "+key+": "+str(exc),flush=True)
            if previous:
                result[key]={**previous,"refresh":{"status":"retained","last_attempt":STAMP,"last_success":previous.get("refresh",{}).get("last_success")}}
    if not good:raise ValueError("Neither disclosure source refreshed")
    return result

# Annual all-cause comparison using 2025 published age/sex-specific rates.
# Frozen year-specific inputs: update from a verified release before changing year.
PEER_2025_SOURCE="https://unstats.un.org/unsd/demographic-social/products/dyb/documents/DYB2025/table19.pdf"
PEER_CENSUS="https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/national/asrh/nc-est2025-agesex-res.csv"
PEER_CDC="https://www.cdc.gov/nchs/products/databriefs/db581.htm"
def latest_peer_mortality(old):
    year=2025
    if int(old.get("year",0))>year:raise ValueError("Refusing benchmark year regression")
    observed=3096843 # NCHS final mortality, December 17, 2026
    rows=csvdata(PEER_CENSUS)
    pop={(int(r["SEX"]),int(r["AGE"])):int(r["POPESTIMATE2025"]) for r in rows}
    if set(pop)!={(s,a) for s in (0,1,2) for a in (*range(101),999)}:raise ValueError("Unexpected Census age/sex coverage")
    if any(pop[0,a]!=pop[1,a]+pop[2,a] for a in (*range(101),999)):raise ValueError("Census sex totals do not reconcile")
    if any(sum(pop[s,a] for a in range(101))!=pop[s,999] for s in (0,1,2)) or pop[0,999]!=341784857:raise ValueError("Census population must match reviewed vintage")
    # Age 100 means 100+. Rates are mortality rates per resident population,
    # not age-standardized headline rates or infant deaths per live birth.
    definitions=[
      ("Australia","https://www.abs.gov.au/statistics/health/causes-death/causes-death-australia/2025",100000,[0,25,45,65,85],
       [(37.4,23.2),(91.0,48.4),(438.4,253.7),(2324.3,1568.8),(13442.6,12169.9)],"ABS, all-cause registration rates, five broad age groups"),
      ("Norway","https://www.ssb.no/en/befolkning/fodte-og-dode/statistikk/dode",100000,list(range(0,91,5)),
       [(50,37),(7,5),(8,6),(34,15),(42,15),(60,24),(70,34),(75,45),(113,57),(146,100),(233,158),(382,241),(651,440),(1089,757),(1893,1314),(3367,2376),(5886,4363),(11306,8606),(24510,22404)],"Statistics Norway, Table 3, five-year age groups through 90+"),
      ("New Zealand",PEER_2025_SOURCE,1000,[0,1,*range(5,91,5)],
       [(5.6,4.0),(.1,.1),(.1,.1),(.1,.1),(.4,.3),(.6,.3),(.7,.3),(.8,.4),(1.0,.6),(1.5,.9),(1.9,1.4),(3.3,2.3),(4.8,3.7),(7.6,5.5),(12.2,8.1),(18.7,12.9),(33.1,22.9),(59.1,42.9),(111.6,83.1),(233.4,203.3)],"UN Demographic Yearbook 2025, Table 19, registered deaths; small-cell estimates flagged by UN"),
      ("Japan","https://www.mhlw.go.jp/toukei/saikin/hw/jinkou/geppo/nengai25/dl/gaikyouR7.pdf",100000,list(range(0,101,5)),
       [(51.9,44.1),(7.8,6.8),(9.7,9.2),(26.6,22.4),(46.6,28.6),(47.9,26.7),(57.7,32.0),(76.9,46.8),(112.4,66.0),(175.5,103.2),(287.0,162.9),(462.2,231.9),(751.1,337.2),(1248.3,524.2),(2152.0,897.4),(3393.2,1501.7),(6148.2,3069.0),(10788.9,6250.6),(18820.6,12508.1),(29702.3,23046.5),(53866.9,47025.6)],"MHLW 2025 annual preliminary vital statistics, Figure 3-3; Japanese nationals; rates subject to census revision")
    ]
    peers=[]
    raw_expected=[]
    for name,source,denom,starts,rates,note in definitions:
        if starts[0]!=0 or len(starts)!=len(rates) or sorted(set(starts))!=starts:raise ValueError("Invalid rate group definition")
        expected=0.0
        bands=[]
        for lo,hi,(male_rate,female_rate) in zip(starts,starts[1:]+[101],rates):
            male=sum(pop[1,a] for a in range(lo,hi))
            female=sum(pop[2,a] for a in range(lo,hi))
            if min(male,female)<=0 or not (0<=male_rate<denom and 0<=female_rate<denom):raise ValueError("Invalid population or rate")
            value=(male*male_rate+female*female_rate)/denom
            expected+=value
            bands.append({"age":str(lo)+"+" if hi==101 else str(lo) if hi==lo+1 else str(lo)+"–"+str(hi-1),"us_male_population":male,"us_female_population":female,"male_rate":male_rate,"female_rate":female_rate,"expected":round(value,2)})
        if not 1e6<expected<4e6:raise ValueError("Implausible peer expected deaths")
        raw_expected.append(expected)
        peers.append({"name":name,"source":source,"note":note,"rate_denominator":denom,"expected":round(expected),"excess":round(observed-expected),"bands":bands})
    benchmark=round(statistics.mean(raw_expected))
    return {"year":year,"observed":observed,"expected":benchmark,"excess":observed-benchmark,"us_population":pop[0,999],"peers":peers,"peer_count":len(peers),"population_source":PEER_CENSUS,"us_source":PEER_CDC,"method":"For each peer, multiply published 2025 age- and sex-specific death rates by matching July 2025 U.S. Census population; sum across all ages, then take the unweighted mean across the four selected countries from the original study. Subtract this expected total from final U.S. resident deaths. Sources have different age bands and registration conventions. The UN rates include under-one deaths per population, not per live births. Published rates are rounded; the difference is an estimated counterfactual, not a count of individually preventable deaths.","comparison_note":"Four original-study peers with verified published 2025 rates, not the full 21-country benchmark; not a like-for-like trend. No 2026 extrapolation.","source_reviewed":"2026-12-19"}

def run(name,fn):
    path=ROOT/(name+".json")
    old=json.loads(path.read_text()) if path.exists() else {}
    try:
        result=fn(old)
        result["refresh"]={"status":"ok","last_attempt":STAMP,"last_success":STAMP}
        print(name,"validated",flush=True)
        ok=True
    except Exception as exc:
        print("::warning::"+name+" failed: "+str(exc),flush=True)
        result=old
        result["refresh"]={"status":"retained" if any(k!="refresh" for k in old) else "missing","last_attempt":STAMP,"last_success":old.get("refresh",{}).get("last_success")}
        ok=False
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n")
    tmp.replace(path)
    return ok
if __name__=="__main__":
    import sys
    # Independent schedules: trading daily; health checks weekly.
    targets={"latest-peer-mortality":latest_peer_mortality,"international-current-mortality":current_international,"international-mortality":international,"state-mortality":state_mortality,"congress-trading":congressional}
    chosen=sys.argv[1:] or list(targets)
    status=[run(name,targets[name]) for name in chosen]
    raise SystemExit(0 if all(status) else 1)
