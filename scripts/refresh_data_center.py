import csv, io, json, pathlib, urllib.request, concurrent.futures, datetime
catalog = json.loads("[[\"PAYEMS\",\"Economy\",\"Nonfarm payroll employment\",\"thousands\",\"BLS\",\"Monthly payroll jobs, seasonally adjusted\"],[\"UNRATE\",\"Economy\",\"Unemployment rate\",\"%\",\"BLS\",\"Civilian unemployment, seasonally adjusted\"],[\"MANEMP\",\"Economy\",\"Manufacturing employment\",\"thousands\",\"BLS\",\"Manufacturing payroll jobs\"],[\"GDPC1\",\"Economy\",\"Real GDP\",\"billions of chained dollars\",\"BEA\",\"Inflation-adjusted output, annualized\"],[\"CPIAUCSL\",\"Household costs\",\"Consumer prices\",\"index\",\"BLS\",\"All-items CPI, seasonally adjusted\"],[\"CES0500000003\",\"Economy\",\"Average hourly earnings\",\"$\",\"BLS\",\"Private-sector payroll earnings, nominal\"],[\"GFDEBTN\",\"Government\",\"Federal debt\",\"millions of dollars\",\"U.S. Treasury\",\"Gross federal debt, quarterly\"],[\"GFDEGDQ188S\",\"Government\",\"Federal debt relative to GDP\",\"%\",\"U.S. Treasury / BEA\",\"Gross debt as share of GDP\"],[\"FYFSD\",\"Government\",\"Federal surplus or deficit\",\"millions of dollars\",\"U.S. Treasury\",\"Fiscal-year balance; negative means deficit\"],[\"A091RC1Q027SBEA\",\"Government\",\"Federal interest payments\",\"billions of dollars\",\"BEA\",\"Quarterly annualized interest payments\"],[\"WFRBST01134\",\"Wealth\",\"Wealth held by top 1%\",\"%\",\"Federal Reserve\",\"Share of household net worth\"],[\"WFRBSB50215\",\"Wealth\",\"Wealth held by bottom 50%\",\"%\",\"Federal Reserve\",\"Share of household net worth\"],[\"CCLACBW027SBOG\",\"Household costs\",\"Bank credit card and revolving loans\",\"billions of dollars\",\"Federal Reserve\",\"Commercial bank balances; not total household card debt\"],[\"CUSR0000SAF11\",\"Household costs\",\"Grocery prices\",\"index\",\"BLS\",\"Food at home CPI\"],[\"CUSR0000SEHF01\",\"Household costs\",\"Electricity prices\",\"index\",\"BLS\",\"Electricity CPI\"],[\"CUSR0000SETE\",\"Household costs\",\"Motor vehicle insurance prices\",\"index\",\"BLS\",\"Motor vehicle insurance CPI\"],[\"CSUSHPINSA\",\"Household costs\",\"Home prices\",\"index\",\"S&P Dow Jones Indices\",\"National home price index, not seasonally adjusted\"],[\"SPPOPLIFEUSA\",\"Health\",\"U.S. life expectancy\",\"years\",\"World Bank\",\"Life expectancy at birth\"],[\"SPDYNTFRTINUSA\",\"Society\",\"U.S. fertility rate\",\"births per woman\",\"World Bank\",\"Total fertility rate\"],[\"SPDYNIMRTINUSA\",\"Health\",\"U.S. infant mortality\",\"per 1,000 live births\",\"World Bank\",\"Infant mortality rate\"],[\"SPPOPLIFEGBR\",\"Health\",\"UK life expectancy\",\"years\",\"World Bank\",\"Life expectancy at birth\"],[\"SPPOPLIFECAN\",\"Health\",\"Canada life expectancy\",\"years\",\"World Bank\",\"Life expectancy at birth\"],[\"SPPOPLIFEDEU\",\"Health\",\"Germany life expectancy\",\"years\",\"World Bank\",\"Life expectancy at birth\"],[\"SPPOPLIFEJPN\",\"Health\",\"Japan life expectancy\",\"years\",\"World Bank\",\"Life expectancy at birth\"]]")
path = pathlib.Path("data/data-center.json")
old = json.loads(path.read_text()) if path.exists() else {}
def fetch(c):
    key=c[0]
    try:
        url="https://fred.stlouisfed.org/graph/fredgraph.csv?id="+key+"&cosd=1980-01-01"
        with urllib.request.urlopen(url,timeout=35) as r: raw=r.read().decode("utf-8-sig")
        rows=list(csv.reader(io.StringIO(raw)))
        if len(rows)<3 or rows[0][1]!=key: raise ValueError("Unexpected series")
        points=[]
        for row in rows[1:]:
            try:
                d=datetime.date.fromisoformat(row[0]); v=float(row[1])
                if d<=datetime.date.today() and abs(v)<1e15: points.append([str(d),v])
            except (ValueError,IndexError): continue
        if len(points)<2: raise ValueError("Insufficient observations")
        points.sort()
        return key, {"points":points}
    except Exception as e:
        print(key, str(e))
        return key, old.get(key)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
    result={k:v for k,v in ex.map(fetch,catalog) if v}
path.parent.mkdir(exist_ok=True)
path.write_text(json.dumps(result,separators=(",",":"))+"\n")
if not result: raise SystemExit("No data retrieved")
