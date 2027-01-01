// Run with node tests/headline-fallback.test.cjs [optional snapshot path].
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8").split("let lastNewsRender=0;")[0];
const input=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):null;
let clock=input?(process.argv.includes("--current-time")?Date.now():Date.parse(input.updated_at)+60000):Date.parse("2026-12-30T04:00:00Z");
const node=()=>({hidden:true,textContent:"",href:"",title:"",dataset:{},style:{},getBoundingClientRect:()=>({height:50})});
const panel=node(),link=node(),label=node();panel.querySelector=()=>node();
const context={document:{documentElement:{dataset:{}},querySelector:s=>({"#dominant-headline":panel,"#dominant-link":link,"#dominant-source":label}[s])},window:{addEventListener(){},matchMedia:()=>({matches:true})},URL,Intl,getComputedStyle:()=>({fontSize:"34px",lineHeight:"36px"}),Date:class extends Date{static now(){return clock}},assert,console,input,panel,link,label,localStorage:{getItem(){return null;},setItem(){}}};
vm.createContext(context);
vm.runInContext(source+`
let headlineEvidence=[];
const now=Date.now();
const report=(title,age=1,category="Politics",url="https://example.org/story")=>({title,source:"Example News",category,link:url,published:new Date(now-age*3600000).toISOString(),summary:"Congress and the United States are affected."});
const major=report("Trump signs sweeping bipartisan health package into law");
assert.equal(selectHeadlineWithFallback([major],now).headline,"Trump Signs Bipartisan Health Package");
const long=report("Congress approves a major new bill to improve rural healthcare access nationwide");
assert.equal(selectDominantHeadline([long],now),null);
assert.equal(selectHeadlineWithFallback([long],now),null,"Unshortenable source titles are ineligible");
assert.equal(selectHeadlineWithFallback([],now,[],{a:long}),null,"Long cache rejected");
const old=report("Trump signs sweeping bipartisan health package into law",4.1);
assert.equal(selectHeadlineWithFallback([old,long],now),null,"Expired short article is never displayed");
assert.equal(selectHeadlineWithFallback([],now,[],{a:major}),null,"A cached article cannot replace a missing feed");
assert.equal(newerFeedSnapshot(new Date(now-60000).toISOString(),new Date(now).toISOString(),now),false,"Reject older feed snapshots");
assert.equal(freshHeadlineFeed(new Date(now-91*60000).toISOString(),now),false,"Old feed snapshots cannot support the banner");
const market=report("S&P 500, Nasdaq Drop For Third Session Amid Broader Tech Weakness, While Fed Minutes Reveal Lingering Inflation — ANT, UBER, INTC, NVDA, SPCX In Focus",.2,"Business","https://stocktwits.com/news/stock-market");
const epstein=report("‘A day of reckoning’: landmark report condemns failures to investigate abuse at Epstein’s New Mexico ranch",.8,"U.S. News","https://theguardian.com/us-news/report");
assert.equal(dominantNewsImpact(market),-Infinity);
assert.equal(selectRotatingHeadline([market,epstein],now).headline,"Epstein Report Exposes Investigative Failures");
const recap=report("A year of US protest in 2026, from ICE Out to No Kings – in pictures",0.1);
assert.equal(frontPageNews(recap),false,"Year-end recap not a lead");
assert.equal(frontPageNews(report("Catch up on the AP coverage of the strikes",0.1)),false,"Roundup not a lead");
assert.equal(frontPageNews(report("Live updates: Trump says something",0.1)),false,"Live wrapper not a new headline");
assert.equal(freshFrontPage(report("Yesterday's article",25),now),false,"24-hour landing page cutoff");

for(const a of [report(long.title,25),report(long.title,-2),report(long.title,1,"Politics","javascript:alert(1)"),report("Congress faces speculation over a possible bill?",1),report("WATCH: Congress passes a healthcare bill in Washington",1,"Politics","https://example.org/video/a")]){
 assert.equal(selectHeadlineWithFallback([a],now),null,a.title);
}
assert.equal(selectHeadlineWithFallback([],now,[],{a:report(long.title,25)}),null,"Expired cached headline rejected");
lastFeedSnapshot=new Date(now).toISOString();
all=[major];renderDominantHeadline(true);assert.equal(link.textContent,"Trump Signs Bipartisan Health Package");
lastFeedSnapshot=new Date(now-91*60000).toISOString();renderDominantHeadline(true);assert.equal(panel.dataset.headlineState,"unavailable","Feed outage must clear headline");assert.equal(panel.hidden,true);assert.equal(link.textContent,"");
lastFeedSnapshot=new Date(now).toISOString();
all=[long];renderDominantHeadline(true);assert.equal(panel.hidden,false);assert.equal(link.textContent,long.title);assert.equal(panel.dataset.headlineState,"source-fallback");
all=[];renderDominantHeadline(true);assert.equal(panel.hidden,true);assert.equal(panel.dataset.headlineState,"unavailable");assert.equal(link.textContent,"");
const cuba=report("Cuban military increases Havana presence days after Trump ordered strikes",1.5,"Top Stories","https://apnews.com/article/cuba");
const tariffs=report("Trump raises tariffs on Canadian cars and auto parts to 35%",.25,"U.S. News","https://abcnews.com/politics/tariffs");
assert.equal(shortHeadline(cuba.title),"Cuba Increases Havana Military Presence");
assert.equal(selectResilientHeadline([cuba,tariffs],now).headline,"Trump Sets Canadian Auto Tariffs: 35%");
const newer=report("Trump Signs Bipartisan Health Package",.1);
assert.equal(selectResilientHeadline([cuba,tariffs],now,{a:newer,slot:headlineSlot(now)}).headline,"Trump Sets Canadian Auto Tariffs: 35%","Fresh recovery must supersede an impossible watermark");
assert.equal(selectResilientHeadline([old],now),null,"Never promote an expired article");
assert.equal(selectResilientHeadline([market],now),null,"No ticker roundup in recovery");
all=[cuba,tariffs];renderDominantHeadline(true);assert.equal(panel.hidden,false);assert.equal(link.textContent,"Trump Sets Canadian Auto Tariffs: 35%");
// National significance is mandatory in both normal and recovery routes.
const lowImpact=[
 report("Investigation into killing of unarmed woman by police officer turned over to DA",.1,"U.S. News","https://abcnews.com/local/story"),
 report("California supreme court blocks Newsom’s mass commutations for death row inmates",.1,"U.S. News","https://theguardian.com/us-news/state-court"),
 report("At least 8 injured after box truck explodes in New York City, FDNY says",.1,"Top Stories","https://cbsnews.com/local/story"),
 report("Governor commutes prisoner’s life sentence",.1,"U.S. News","https://example.org/state"),
 report("Trump sends New Year holiday message",.1),
 report("Every major Wall Street S&P 500 price target for 2027",.1,"Business","https://example.org/market"),
 report("Congress renames local post office in new bill",.1)
];
for(const a of lowImpact){assert.equal(nationalSignificance(a),"",a.title);assert.equal(selectResilientHeadline([a],now),null,"No low-impact recovery: "+a.title);}
const china=report("China vows to retaliate after U.S. bans Chinese cars until 2042",.2,"International","https://cbsnews.com/world/china");
const cyber=report("These 5 states have declared emergencies over AI-driven cyberattacks",.3,"Technology","https://thehill.com/cybersecurity");
assert.ok(nationalSignificance(china));assert.ok(nationalSignificance(cyber));
assert.ok(nationalSignificance(major));assert.ok(nationalSignificance(tariffs));
assert.equal(selectResilientHeadline([...lowImpact,tariffs],now).a,tariffs);
assert.equal(selectResilientHeadline([...lowImpact,china],now).a,china);
all=lowImpact;renderDominantHeadline(true);assert.equal(panel.hidden,true,"Never use minor stories as banner recovery");
all=[...lowImpact,tariffs];renderDominantHeadline(true);assert.ok(panel.dataset.nationalSignificance);
renderDominantHeadline(false);assert.equal(panel.hidden,true,"Category/search hides homepage headline");
if(input){
 const articles=input.articles.map(a=>({...a,category:a.category==="World"?"International":a.category,link:safeExternalURL(a.link)}));
 const best=selectResilientHeadline(articles,now);
 assert.ok(best?.headline,"Actual snapshot must provide a current eligible lead");assert.ok(nationalSignificance(best.a),"Actual snapshot must meet national significance");
 console.log("Snapshot:",best.mode,best.headline,best.a.source,best.a.published);
}
console.log("Headline fallback, cache freshness, invalid link, no-feed and display tests passed.");
`,context);
