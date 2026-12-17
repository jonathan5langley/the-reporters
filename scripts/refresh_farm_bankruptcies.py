"""Maintain calendar-year Chapter 12 filings and the latest rolling 12-month report."""
import datetime
import json
import pathlib
import re
import subprocess
import urllib.parse
import urllib.request

PATH = pathlib.Path("data/farm-bankruptcies.json")
TODAY = datetime.date.today()
def get(url):
    req=urllib.request.Request(url,headers={"User-Agent":"The Reporters (public statistical data)"})
    with urllib.request.urlopen(req,timeout=45) as r:
        return r.read()

def report(date):
    page=f"https://www.uscourts.gov/data-news/data-tables/{date:%Y/%m/%d}/bankruptcy-filings/f-2"
    html=get(page).decode()
    candidates=[l for l in re.findall(r'href="([^"]+\.pdf)"',html,re.I) if re.search(r"(?:f[-_]?2|f2)",l,re.I) and "guide-" not in l]
    if not candidates: raise ValueError("Expected F-2 PDF missing")
    url=urllib.parse.urljoin(page,candidates[-1])
    text=subprocess.run(["pdftotext","-layout","-","-"],input=get(url),capture_output=True,check=True).stdout.decode()
    if not re.search(fr"{date:%B} {date.day}, {date.year}",text,re.I): raise ValueError("Wrong report date")
    foot=re.search(r"Other Chapters include[s]?.{0,120}?\b12\s*\(([\d,]+)\)",text,re.I)
    if foot:
        n=int(foot[1].replace(",",""))
        # Other chapters breakdown is the published nationwide figure.
    else:
        lines=text.splitlines()
        idx=next(i for i,l in enumerate(lines) if re.match(r"^\s*TOTAL\s+\d",l,re.I))
        if not re.search(r"\b12\b"," ".join(lines[max(0,idx-7):idx])): raise ValueError("No Chapter 12 heading")
        vals=re.findall(r"\d[\d,]*",lines[idx])
        n=int(vals[3].replace(",",""))
        if len(vals)<13 or abs(n-int(vals[8].replace(",","")))>5: raise ValueError("Unexpected Chapter 12 columns")
    if not 0<=n<10000:raise ValueError("Unreasonable chapter count")
    return {"date":str(date),"filings":n,"source":url}

def main():
    data=json.loads(PATH.read_text())
    dates=[datetime.date(y,m,d) for y in range(TODAY.year-1,TODAY.year+1) for m,d in [(3,31),(6,30),(9,30),(12,31)] if datetime.date(y,m,d)<=TODAY]
    annual={r["year"]:r for r in data["annual"]}
    # Only new or recent annual filings; preserve independently verified history.
    for y in range(max(2025,TODAY.year-2),TODAY.year+1):
        date=datetime.date(y,12,31)
        if date>TODAY: continue
        try:
            r=report(date)
            annual[y]={"year":y,"filings":r["filings"],"source":r["source"]}
        except Exception as e: print(date,e)
    rolling=data["rolling"]
    for date in sorted(dates,reverse=True):
        if str(date)<rolling["date"]: break
        try:
            r=report(date)
            prev=report(date.replace(year=date.year-1))
            r["previous"]=prev
            rolling=r
            break
        except Exception as e: print(date,e)
    data["annual"]=sorted(annual.values(),key=lambda r:r["year"])
    data["rolling"]=rolling
    PATH.write_text(json.dumps(data,indent=2)+"\n")
if __name__=="__main__":main()
