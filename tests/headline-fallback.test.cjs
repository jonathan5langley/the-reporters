// Run with node tests/headline-fallback.test.cjs [optional snapshot path].
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8").split("let lastNewsRender=0;")[0];
const input=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):null;
let clock=input?(process.argv.includes("--current-time")?Date.now():Date.parse(input.updated_at)+60000):Date.parse("2026-12-30T04:00:00Z");
const node=()=>({hidden:true,textContent:"",href:"",title:"",dataset:{},style:{},getBoundingClientRect:()=>({height:50})});
const panel=node(),link=node(),label=node();panel.querySelector=()=>node();
const context={document:{documentElement:{dataset:{}},querySelector:s=>({"#dominant-headline":panel,"#dominant-link":link,"#dominant-source":label}[s])},window:{addEventListener(){},matchMedia:()=>({matches:true})},URL,Intl,Date:class extends Date{static now(){return clock}},assert,console,input,panel,link,label,localStorage:{getItem(){return null;},setItem(){}}};
vm.createContext(context);
vm.runInContext(source+`
let headlineEvidence=[];
const now=Date.now();
const report=(title,age=1,category="Politics",url="https://example.org/story")=>({title,source:"Example News",category,link:url,published:new Date(now-age*3600000).toISOString(),summary:"Congress and the United States are affected."});
const major=report("Trump signs sweeping bipartisan health package into law");
assert.equal(selectHeadlineWithFallback([major],now).headline,"Trump Signs Bipartisan Health Package");
const long=report("Congress approves a major new bill to improve rural healthcare access nationwide");
assert.equal(selectDominantHeadline([long],now),null);
assert.equal(selectHeadlineWithFallback([long],now).headline,long.title,"Verbatim fallback never invents or truncates facts");
assert.equal(selectHeadlineWithFallback([],now,[],{a:long}).mode,"cached");
for(const a of [report(long.title,25),report(long.title,-2),report(long.title,1,"Politics","javascript:alert(1)"),report("Congress faces speculation over a possible bill?",1),report("WATCH: Congress passes a healthcare bill in Washington",1,"Politics","https://example.org/video/a")]){
 assert.equal(selectHeadlineWithFallback([a],now),null,a.title);
}
assert.equal(selectHeadlineWithFallback([],now,[],{a:report(long.title,25)}),null,"Expired cached headline rejected");
all=[long];renderDominantHeadline(true);assert.equal(panel.hidden,false);assert.equal(link.textContent,long.title);assert.equal(panel.dataset.headlineState,"substantive-fallback");
all=[];renderDominantHeadline(true);assert.equal(panel.hidden,false);assert.equal(panel.dataset.headlineState,"unavailable");assert.ok(link.textContent);assert.equal(link.href,"/category/us-news/");
renderDominantHeadline(false);assert.equal(panel.hidden,true,"Category/search hides homepage headline");
if(input){
 const articles=input.articles.map(a=>({...a,category:a.category==="World"?"International":a.category,link:safeExternalURL(a.link)}));
 const best=selectHeadlineWithFallback(articles,now,input.headline_evidence||[]);
 assert.ok(best?.headline,"Actual snapshot must provide a current eligible lead");
 console.log("Snapshot:",best.mode,best.headline,best.a.source,best.a.published);
}
console.log("Headline fallback, cache freshness, invalid link, no-feed and display tests passed.");
`,context);
