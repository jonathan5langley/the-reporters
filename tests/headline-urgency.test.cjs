// Standalone regression test: node tests/headline-urgency.test.cjs
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,"..","app.js"),"utf8").split("function renderDominantHeadline(show)")[0];
const now=Date.parse("2026-12-28T14:49:35Z");
const context={document:{documentElement:{dataset:{}}},window:{addEventListener(){}},URL,Date:class extends Date{static now(){return now}},Intl,now,assert};
vm.createContext(context);
vm.runInContext(source+`
const report=(title,source,host,summary="The military confirmed the operation.",age=1,category="U.S. News")=>({title,source,link:"https://"+host+"/news/"+encodeURIComponent(title),summary,published:new Date(now-age*3600000).toISOString(),category});
const routine=report("Trump: Chip-Export Bill Will Become Law","PBS NewsHour","pbs.org","Congress and the president are considering export legislation.",0.1);
const ap=report("US strikes Cuba in a major escalation after threatening the island for months","Associated Press","apnews.com","The U.S. military attacked a Cuban facility.",3,"Top Stories");
const cbs=report("U.S. launches strikes against Cuba, Trump announces","CBS News","cbsnews.com","U.S. officials confirmed a military strike.",1);
const abc=report("US launches 'precision strike against Cuba,' Trump says","ABC News","abcnews.com","The president announced military action.",0.5);
const chosen=selectDominantHeadline([routine,ap,cbs,abc],now);
assert.equal(chosen.urgent,true);
assert.equal(chosen.a.source,"Associated Press");
assert.equal(chosen.headline,"U.S. Launches Strikes on Cuba");
assert.equal(selectUrgentHeadline([ap],now),null,"No single-source override");
assert.equal(selectUrgentHeadline([cbs,abc],now),null,"Two attributed-only reports do not establish confirmation");
const duplicate={...ap,source:"AP copy",link:"https://apnews.com/news/copy"};
assert.equal(selectUrgentHeadline([ap,duplicate],now),null,"Same publisher is not corroboration");
const syndicated=report(ap.title,"Another outlet","example.org","HAVANA (AP) — U.S. military action confirmed.");
assert.equal(selectUrgentHeadline([ap,syndicated],now),null,"Wire copy is not an independent publisher");
const iran=report("U.S. launches military strikes on Iran in escalating conflict","CBS News","cbsnews.com");
const iran2=report("United States strikes Iran in major escalation","Associated Press","apnews.com","U.S. military operation reported.");
assert.equal(selectUrgentHeadline([iran,iran2],now).headline,"U.S. Launches Strikes on Iran","Not limited to Cuba");
assert.equal(selectUrgentHeadline([ap,iran],now),null,"Different incidents cannot corroborate one another");
assert.equal(selectUrgentHeadline([{...ap,published:new Date(now-9*3600000).toISOString()},{...cbs,published:new Date(now-9*3600000).toISOString()}],now),null,"Old incidents expire");
for(const title of ["Trump threatens to attack Cuba","Lawmakers warn Trump not to attack Cuba","US could launch strikes on Cuba","US strikes Cuba deal","U.S. hits Cuba with sanctions","WATCH: US strikes Cuba","US strikes Cuba: What to know?"]){
 assert.equal(urgentDirectEvent(report(title,"CBS News","cbsnews.com")),null,title);
}
const quake=report("Major earthquake hits California and triggers emergency response","CBS News","cbsnews.com","An earthquake was reported.");
const quake2=report("Major earthquake hits California, emergency response underway","ABC News","abcnews.com","An earthquake was reported.");
assert.equal(selectUrgentHeadline([quake,quake2],now)?.urgent,true,"Major domestic emergency may override");
assert.equal(selectUrgentHeadline([routine],now),null,"Routine policy does not get breaking override");
// Afternoon regression: a completed first clause remains factual even if
// the second clause reports speculation about a future escalation.
const revised=report("US strikes Cuba and Trump suggests 'we may go all the way'","ABC News","abcnews.com","The military confirmed the operation.");
assert.equal(urgentDirectEvent(revised)?.headline,"U.S. Launches Strikes on Cuba");
const lateAnchor={...ap,published:new Date(now-15*3600000).toISOString()};
const follow1=report("World leaders react to U.S. attack on Cuba","NPR News","npr.org","International condemnation followed the U.S. military strike.");
const follow2=report("Trump defends airstrikes on Cuba after US attacks Cuba","The Guardian - US","theguardian.com","The US military attacked Cuba earlier today.");
const timely=report("Trump signs sweeping bipartisan health package into law","The Hill","thehill.com");
const late=selectDominantHeadline([timely,follow1,follow2],now,[lateAnchor]);
assert.equal(late?.continuing,undefined,"Old anchors must not be replayed even with current follow-ups");
assert.equal(late.a,timely,"A current substantive development takes precedence over old breaking wording");
assert.equal(selectContinuingHeadline([follow1,follow2],now,[]),null,"Follow-ups alone cannot originate an event");
assert.equal(selectContinuingHeadline([follow1,{...follow2,source:"NPR News",link:"https://npr.org/another"}],now,[lateAnchor]),null,"Duplicated source cannot keep a lead alive");
assert.equal(selectContinuingHeadline([follow1,follow2],now,[{...lateAnchor,published:new Date(now-37*3600000).toISOString()}]),null,"Archive expires");
assert.equal(selectContinuingHeadline([{...follow1,published:new Date(now-7*3600000).toISOString()},{...follow2,published:new Date(now-7*3600000).toISOString()}],now,[lateAnchor]),null,"Lack of current reporting releases old lead");
assert.equal(selectDominantHeadline([routine,follow1,follow2,quake,quake2],now,[lateAnchor]).continuing,undefined,"A new corroborated emergency can replace a continuing event");
assert.equal(urgentDirectEvent(report("US strikes Cuba and Trump says the attack never happened","CBS News","cbsnews.com")),null,"Contradictory second clause is not treated as fact");
console.log("Urgency tests passed: actual-style Cuba, independent sources, attribution, other events, expiry, unrelated incidents, false positives.");
`,context);
