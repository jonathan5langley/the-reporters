// Run with node tests/headline-rotation.test.cjs [optional current feed snapshot].
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8").split("let lastNewsRender=0;")[0];
const input=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):null;
const now=input?Date.parse(input.updated_at)+60000:Date.parse("2026-12-30T15:00:00Z");
const context={document:{documentElement:{dataset:{}}},window:{addEventListener(){}},URL,Intl,Date:class extends Date{static now(){return now}},assert,console,input,now};
vm.createContext(context);
vm.runInContext(source+`
const report=(title,source,host,age=.25,summary="The United States and Congress are affected.",category="Politics")=>({title,source,link:"https://"+host+"/news/"+encodeURIComponent(title),summary,published:new Date(now-age*3600000).toISOString(),category});
const health=report("Trump signs sweeping bipartisan health package into law","The Hill","thehill.com");
const courts=report("Supreme Court blocks federal immigration law","ABC News","abcnews.com");
const economy=report("U.S. Stock Futures Fall","CNBC","cnbc.com");
const ordinary=[health,courts,economy];
const first=selectRotatingHeadline(ordinary,now);
assert.ok(first&&!first.pinned);
const state={slot:headlineSlot(now),a:first.a,pinned:false};
assert.equal(selectRotatingHeadline(ordinary,now+10000,[],null,state).a,first.a,"Stable within each hourly edition");
const next=selectRotatingHeadline(ordinary,now+HEADLINE_ROTATION_MS,[],null,state);
assert.ok(next&&time(next.a)>=time(first.a),"Rotation never goes backwards");
const newer={...health,published:new Date(now-5*60000).toISOString()};
const older={...courts,published:new Date(now-2*3600000).toISOString()};
const watermark={slot:headlineSlot(now),a:newer,pinned:false};
assert.equal(selectRotatingHeadline([older,newer],now,[],null,watermark).a,newer,"A stronger but older story must not return");
assert.equal(selectRotatingHeadline([older],now,[],null,watermark),null,"Missing newer story cannot resurrect older one");
assert.equal(selectRotatingHeadline([newer],now+4*3600000,[],null,watermark),null,"Expired headline disappears");
assert.ok(selectRotatingHeadline([health],now+HEADLINE_ROTATION_MS,[],null,{slot:headlineSlot(now),a:health}).a===health,"Do not force ineligible alternatives");
const old={...courts,published:new Date(now-25*3600000).toISOString()};
assert.equal(selectRotatingHeadline([old,health],now).a,health,"Never choose expired story");
const major1=report("Supreme Court blocks federal immigration law","ABC News","abcnews.com");
const major2=report("Supreme Court blocks federal immigration law","The Hill","thehill.com");
const major3=report("Supreme Court blocks federal immigration law","Associated Press","apnews.com");
const crowd=[major1,major2,major3,health,economy];
const pinned=selectRotatingHeadline(crowd,now,[],null,state);
assert.equal(pinned.pinned,true,"Three independently sourced major reports override ordinary rotation");
assert.equal(headlineCoverage(pinned,crowd,now).publishers,3);
assert.equal(selectRotatingHeadline(crowd,now+HEADLINE_ROTATION_MS,[],null,{slot:headlineSlot(now),a:pinned.a,pinned:true}).pinned,true,"Major story retains lead while fresh independent coverage persists");
const duplicates=[major1,{...major1,link:major1.link+"?copy=1"},{...major1,link:major1.link+"?copy=2"},health];
assert.equal(isMajorHeadline({a:major1},duplicates,now),false,"Copies from one publisher do not establish broad coverage");
assert.equal(isMajorHeadline({a:major1},crowd,now+5*3600000),false,"Major hold expires without fresh coverage");
assert.ok(!selectRotatingHeadline([health],now,[],null,{slot:headlineSlot(now),a:major1,pinned:true}).pinned,"Lost corroboration releases hold immediately");
if(input){
 const articles=input.articles.map(a=>({...a,category:a.category==="World"?"International":a.category,link:safeExternalURL(a.link)}));
 let prior=null;
 for(let i=0;i<3;i++){
  const t=now+i*HEADLINE_ROTATION_MS,pick=selectResilientHeadline(articles,t,prior);
  if(!pick){assert.ok(i>0,"Current snapshot must select a headline");continue;}
  assert.ok(validBannerHeadline(pick.headline)||(pick.mode==="source-fallback"&&pick.headline===pick.a.title.trim()),"Banner must be compact or faithfully reproduce a source headline");
  assert.ok(freshFrontPage(pick.a,t,HEADLINE_MAX_AGE/3600000),"Snapshot headline cannot expire");assert.ok(nationalSignificance(pick.a),"Every rotating headline must be nationally significant");
  if(prior&&pick.mode!=="fresh-recovery"&&pick.mode!=="source-fallback")assert.ok(time(pick.a)>=time(prior.a),"Ordinary snapshot cannot regress to earlier publication");
  console.log(new Date(t).toISOString(),pick.pinned?"major":"rotation",pick.headline,pick.a.source);
  prior={slot:headlineSlot(t),a:pick.a,pinned:!!pick.pinned};
 }
}
console.log("Rotation, same-slot stability, independent coverage, hold expiry and stale-story tests passed.");
`,context);
