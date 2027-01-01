const FRONT_ORDER=["U.S. News","Opinion","Politics","Business","International","Health","Technology","Entertainment","Sports"];
const sectionRoutes={"U.S. News":"/category/us-news/","Opinion":"/category/opinion/","Politics":"/category/politics/","Business":"/category/business/","International":"/category/international/","Health":"/category/health/","Technology":"/category/technology/","Entertainment":"/category/entertainment/","Sports":"/category/sports/","Lifestyle":"/category/lifestyle/"};
const routeCategory=document.documentElement.dataset.pageCategory;
let all=[],active=Object.hasOwn(sectionRoutes,routeCategory)?routeCategory:"All";
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Only ordinary external HTTP(S) URLs may enter the rendered news feed.
function safeExternalURL(value){
 if(typeof value!=="string"||!/^https?:\/\//i.test(value)||/[\u0000-\u0020\u007f]/.test(value))return "";
 try{const u=new URL(value);return (u.protocol==="http:"||u.protocol==="https:")&&u.hostname&&!u.username&&!u.password?value:"";}catch{return "";}
}
function safeHeadline(a){return a.link?`<a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a>`:esc(a.title);}
const dateFormatter=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",year:"numeric"});
const fmt=d=>{if(!d)return "Date unavailable";const x=new Date(d);return isNaN(x)?"Date unavailable":dateFormatter.format(x)};
const timeCache=new WeakMap();
const time=a=>{if(!timeCache.has(a)){const t=Date.parse(a.published||"");timeCache.set(a,Number.isFinite(t)?t:0);}return timeCache.get(a);};
function card(a,lead=false){if(a.image&&a.image.includes("reason-logo-featured-placeholder"))a={...a,image:""};return `<article class="${lead?"lead-card":"story-card"}"><div class="story-image ${a.image?"has-image":"no-image"}">${a.image?`<img loading="${lead?"eager":"lazy"}" decoding="async" referrerpolicy="no-referrer" ${lead?'fetchpriority="high"':""} src="${esc(a.image)}" alt="">`:`<div class="image-placeholder"><span>THE REPORTERS</span><small>${esc(a.category||"NEWS")}</small></div>`}</div><div class="story-body">${active==="All"||a.category!==active?`<div class="category category-${String(a.category||"news").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}">${esc(a.category)}</div>`:""}<h2 class="story-title">${safeHeadline(a)}</h2><p class="story-summary">${esc(a.summary||"Read the original report from "+a.source+".")}</p>${a.link?`<a class="read-more" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">Read More →</a>`:`<span class="read-more">Source link unavailable</span>`}<div class="meta"><span>${esc(a.source)}</span><span>•</span><span>${fmt(a.published)}</span></div></div>${coverageMarkup(a)}</article>`}
// Compact cross-publisher coverage; conservative event matching.
let coverageCache=new Map(),coverageSource=null,coverageByCategory=new Map();
function prepareCoverageIndex(){
 if(coverageSource===all)return;
 coverageSource=all;coverageByCategory=new Map();
 for(const row of all){
  if(!coverageByCategory.has(row.category))coverageByCategory.set(row.category,[]);
  coverageByCategory.get(row.category).push(row);
 }
 // Headline-word cache is bounded by the current news snapshot.
 wordCache.clear();numberCache.clear();bigWordCache.clear();
}
function coverageMatch(a,b){
 if(a.category!==b.category||a.category==="Opinion"||!a.link||!b.link||a.link===b.link||!time(a)||!time(b)||Math.abs(time(a)-time(b))>24*3600000)return false;
 if(!/^https?:\/\//i.test(b.link)||!notFeatured(b))return false;
 if(sameStory(a,b))return true;
 if(!bigStoryMatch(a,b))return false;
 const x=headlineWords(a.title),y=headlineWords(b.title),common=[...x].filter(w=>y.has(w));
 return common.length>=5&&common.length/(x.size+y.size-common.length)>=.5&&headlineNumbers(a.title)===headlineNumbers(b.title);
}
function coverageFor(a){
 if(coverageCache.has(a.link))return coverageCache.get(a.link);
 const seen=new Set([publisherKey(a)]),out=[];
 for(const b of (coverageByCategory.get(a.category)||[]).filter(b=>coverageMatch(a,b)).sort((x,y)=>time(y)-time(x))){
 const key=publisherKey(b);if(!key||seen.has(key)||!out.every(c=>coverageMatch(c,b)))continue;
 seen.add(key);out.push(b);
 }
 coverageCache.set(a.link,out);return out;
}
function coverageMarkup(a){
 const rows=coverageFor(a);if(!rows.length)return "";
 return '<details class="story-coverage"><summary>'+rows.length+' more '+(rows.length===1?'source':'sources')+'</summary><div class="coverage-links">'+rows.map(b=>'<a href="'+esc(b.link)+'" target="_blank" rel="noopener noreferrer"><strong>'+esc(b.source)+'</strong> '+esc(b.title)+'</a>').join("")+'</div></details>';
}
// Conservative display-only deduplication; original feed data is retained.
const wordCache=new Map(),numberCache=new Map(),bigWordCache=new Map();
function headlineNumbers(s){if(!numberCache.has(s))numberCache.set(s,(String(s).match(/\b\d+\b/g)||[]).sort().join(","));return numberCache.get(s);}
const headlineWordsRaw=s=>new Set(String(s||"").toLowerCase().replace(/[’']/g,"").match(/[a-z0-9]+/g)?.filter(w=>!["the","a","an","of","to","in","on","for","and","at","by","with","from","as","is","are","says","said"].includes(w))||[]);
function headlineWords(s){if(!wordCache.has(s))wordCache.set(s,headlineWordsRaw(s));return wordCache.get(s);}
function sameStory(a,b){
 if(a.link&&a.link===b.link)return true;
 if(a.category==="Opinion"||b.category==="Opinion")return false;
 const x=headlineWords(a.title),y=headlineWords(b.title);
 if(!x.size||!y.size)return false;
 if(Math.min(x.size,y.size)/Math.max(x.size,y.size)<.82)return false;
 let common=0;for(const w of x)if(y.has(w))common++;
 if(common===x.size&&common===y.size&&common>=3)return true;
 if(!time(a)||!time(b)||Math.abs(time(a)-time(b))>36*3600000)return false;
 if(common<6||common/(x.size+y.size-common)<.82)return false;
 return headlineNumbers(a.title)===headlineNumbers(b.title);
}
// Yield the identical deduplicated sequence on demand. Lead selection normally
// consumes only a few entries, rather than comparing every candidate pair.
function* distinctStories(rows,across=false){
 const out=[];
 for(const a of rows)if(!out.some(b=>(across||a.category===b.category)&&sameStory(a,b))){out.push(a);yield a;}
}
function uniqueStories(rows,across=false){return [...distinctStories(rows,across)];}
const publisherCache=new WeakMap();
function publisherKey(a){if(!publisherCache.has(a))publisherCache.set(a,String(a.source||"").toLowerCase().split(" - ")[0].replace(/^bbc\b.*/,"bbc").replace(/^npr\b.*/,"npr"));return publisherCache.get(a);}
const scoreCache=new WeakMap();
function leadScore(a){if(scoreCache.has(a))return scoreCache.get(a);
 const c=a.category||"",h=(a.title||"").toLowerCase(),t=h+" "+(a.summary||"").toLowerCase();
 let s=({"Top Stories":96,"U.S. News":85,"Politics":82,"Business":68,"Health":67,"International":57,"Technology":49,"Entertainment":30,"Opinion":-30,"Sports":-100}[c]??35);
 const signals=[[/president|white house|trump|biden|congress|senate|supreme court|federal court|governor|election|voting|cabinet|administration|government shutdown/,16],[/war |war:|invasion|missile|airstrike|ceasefire|terror|hostage|military|troops|nuclear|peace deal/,13],[/shooting|shot dead|killed|death toll|murder|homicide|massacre|attack|explosion|bombing|disaster|wildfire|hurricane|flood|tornado|earthquake/,15],[/investigation|indictment|charged|arrested|verdict|ruling|lawsuit|convicted|sentenced|resignation|impeach|fraud/,12],[/inflation|interest rates|federal reserve|fed |tariff|trade war|recession|unemployment|layoffs|bankruptcy|economic crisis|jobs report/,10]];
 for(const [re,n] of signals)if(re.test(t))s+=n;
 const age=(Date.now()-time(a))/3600000;
 if(age>=0&&age<=6&&signals.some(([re])=>re.test(h)))s+=12*(1-age/6);
 if(age>=0&&age<=3&&/\b(breaking|urgent)\b/.test(h)&&signals.some(([re])=>re.test(h)))s+=5;
 if(/\b(explainer|what we know|what to know|week in review|year in review)\b/.test(h))s-=8;
 s-=homepagePenalty(a);
 if(/\b(best deals|shopping deals|coupon|gift guide|sponsored|buy now|black friday|cyber monday)\b/.test(h))s-=45;
 if(/\b(what to watch|daily horoscope|quiz|wordle|crossword)\b/.test(h))s-=30;
 if(/\b(public health|outbreak|drug approval|clinical trial|medicare|medicaid|health insurance|hospital closure|recall)\b/.test(h))s+=12;
 if(/\b(passes|signs into law|orders|rules|approves|announces|resigns|declares)\b/.test(h))s+=7;
 if(/\b(how to watch|preview|recap|highlights|box score|schedule|prediction|inactives|lineup|transfer rumors)\b/.test(h))s-=18;
 if(/live updates|live:/.test(h)&&!(age>=0&&age<=6&&signals.some(([re])=>re.test(h))))s-=18;
 if(/opinion|editorial|column|op-ed/.test(h))s-=35;
 if(c==="International"&&!/united states|u\.s\.|american|washington|white house|trump|canada|mexico/.test(t))s-=9;
 s-=Math.min(30,Math.max(0,(Date.now()-time(a))/3600000)*.9);
 scoreCache.set(a,s);return s;
}

const relatedCache=new WeakMap();
function homepageRelated(a,b){let m=relatedCache.get(a);if(!m){m=new WeakMap();relatedCache.set(a,m);}if(!m.has(b))m.set(b,computeRelated(a,b));return m.get(b);}
function computeRelated(a,b){
 if(sameStory(a,b))return true;
 if(a.category==="Opinion"||b.category==="Opinion")return false;
 if(!time(a)||!time(b)||Math.abs(time(a)-time(b))>24*3600000)return false;
 const names=s=>[...String(s||"").matchAll(/\b(?:Rep\.|Sen\.|Gov\.|President|Senator|Governor|Representative)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g)].map(m=>m[1].split(" ").pop().toLowerCase());
 const x=names(a.title+" "+a.summary),y=names(b.title+" "+b.summary);
 const subjectA=headlineWords(a.title+" "+a.summary),subjectB=headlineWords(b.title+" "+b.summary);
 if((x.some(n=>n.length>3&&subjectB.has(n))||y.some(n=>n.length>3&&subjectA.has(n)))&&bigStoryMatch(a,b))return true;
 const firstName=s=>String(s).match(/^([A-Z][a-z]+ [A-Z][a-z]+)\b/)?.[1];
 const na=firstName(a.title),nb=firstName(b.title);
 if(na&&na===nb&&/\b(dies|died|dead|death)\b/i.test(a.title+" "+a.summary)&&/\b(dies|died|dead|death)\b/i.test(b.title+" "+b.summary))return true;
 const wordsA=headlineWords(a.title),wordsB=headlineWords(b.title);
 if(publisherKey(a)===publisherKey(b)&&(x.some(n=>wordsB.has(n))||y.some(n=>wordsA.has(n))))return true;
 const shows=["face the nation","meet the press","this week with george stephanopoulos","state of the union"];
 return publisherKey(a)===publisherKey(b)&&shows.some(s=>a.title.toLowerCase().includes(s)&&b.title.toLowerCase().includes(s));
}
function homepagePenalty(a){return /\b(transcript|full interview|full episode|watch the full)\b/i.test(a.title)?40:0;}
function diverseHomepage(rows,previous,limit){
 const out=[],counts=new Map();
 for(const a of previous){const p=publisherKey(a);counts.set(p,(counts.get(p)||0)+1);}
 for(const a of [...rows].sort((a,b)=>leadScore(b)-leadScore(a)||time(b)-time(a))){
  const p=publisherKey(a);
  if((counts.get(p)||0)>=4||previous.concat(out).some(b=>homepageRelated(a,b)))continue;
  out.push(a);counts.set(p,(counts.get(p)||0)+1);
  if(out.length>=limit)break;
 }
 return out;
}

function leadPhoto(a){return /^https?:\/\//i.test(a.image||"")&&!/placeholder|logo|pixel|default[-_]?image|spacer/i.test(a.image);}
function leadRelated(a,b){
 if(dominantOverlap(a,b))return true;
 const pairs=t=>new Set([...String(t||"").matchAll(/\b([A-Z][a-z]{2,})\s+([A-Z][a-z]{2,})\b/g)].map(m=>m[0].toLowerCase()).filter(n=>! /^(the |united states|white house|associated press|top stories|first thing|donald trump)/.test(n)));
 const x=pairs(a.title),y=pairs(b.title);
 const event=/\b(charged|charge|murder|death|shooting|killed|trial|indicted|arrested|lawsuit|verdict)\b/i;
 return [...x].some(n=>y.has(n))&&event.test(a.title)&&event.test(b.title);
}
// Lead surfaces are news, not recaps, video promos, service journalism or live-blog wrappers.
function frontPageNews(a){
 const h=String(a.title||"").trim(),url=String(a.link||"");
 return !!h&&!!a.source&&!!safeExternalURL(url)&&!homepagePenalty(a)&&
 !/^(?:watch|video|live updates|live:|first thing|catch up|eye opener|newsletter|analysis|opinion|fact check|how to|how potential|what to know|what to watch|a year of|the year[’']s|year in review)\b/i.test(h)&&
 !/\b(?:year in (?:review|pictures)|in pictures|biggest stories of|year-end roundup|best of 20\d\d|raises? stakes for|possible .{0,35} bid|sponsored|gift guide|horoscope|quiz|shopping deals)\b/i.test(h)&&
 !/\/(?:video|videos|opinion|commentisfree|liveblog|live-updates)\//i.test(url)&&!/\?$/.test(h);
}
// Give distinct current developments room in the top boxes. One story about
// a military event per lead/briefing group; more coverage remains below.
function frontPageEventTopic(a){
 const h=String(a.title||"");
 if(!/\b(?:air\s*strikes?|strikes?|attack(?:s|ed)?|invasion|drones?|war powers|military action)\b/i.test(h))return "";
 const countries=new RegExp("(?:^|\\W)("+MILITARY_TARGETS+")(?:n|an|ian)?(?=\\W|$)","ig");
 const targets=[...h.matchAll(countries)].map(m=>m[1].toLowerCase()).filter(x=>!["us","u.s.","united states"].includes(x));
 return targets.length===1?"military:"+targets[0]:"";
}
function frontPageRelated(a,b){const topic=frontPageEventTopic(a);return leadRelated(a,b)||!!topic&&topic===frontPageEventTopic(b);}
function frontPageAge(a,now=Date.now()){return (now-time(a))/3600000;}
function freshFrontPage(a,now=Date.now(),hours=24){const age=frontPageAge(a,now);return age>=-0.0834&&age<hours;}
function chooseLeads(rows){
 // Top Stories is a US-first editorial box, not a mirror of publisher categories.
 const now=Date.now(),pool=rows.filter(a=>["U.S. News","Politics","Business","International","Health","Technology","Top Stories"].includes(a.category)&&freshFrontPage(a,now)&&frontPageNews(a));
 const domestic=pool.filter(a=>dominantGeography(a)==="domestic");
 const rank=a=>leadScore(a)+(leadPhoto(a)?12:0)-Math.max(0,frontPageAge(a,now))*9;
 const nationalBest=domestic.reduce((best,a)=>Math.max(best,rank(a)),-Infinity);
 const exceptions=pool.filter(a=>dominantGeography(a)==="exception"&&rank(a)>=nationalBest+20&&new Set(pool.filter(b=>a===b||sameStory(a,b)||bigStoryMatch(a,b)).map(publisherKey)).size>=2);
 // Unqualified overseas coverage remains available in its regular sections.
 const ordered=[...domestic,...exceptions].sort((a,b)=>(freshFrontPage(b,now,8)?1:0)-(freshFrontPage(a,now,8)?1:0)||rank(b)-rank(a)||time(b)-time(a));
 const out=[],sources=new Set(),candidates=[];
 for(const photo of [true,false])for(const diverse of [true,false]){
  const first=photo&&diverse;
  for(const a of first?distinctStories(ordered,true):candidates){
   if(first)candidates.push(a);
   if(photo&&!leadPhoto(a)||out.includes(a)||diverse&&sources.has(publisherKey(a))||out.some(b=>frontPageRelated(a,b)))continue;
   out.push(a);sources.add(publisherKey(a));
   if(out.length===3)return out;
  }
 }
 return out;
}
function sectionLeads(rows){
 const ranked=uniqueStories([...rows].sort((a,b)=>{
  const score=x=>leadScore(x)+(x.image?8:0)+(x.category==="Sports"&&/championship|playoffs|final|record|injury|wins|defeats/i.test(x.title)?18:0);
  return score(b)-score(a)||time(b)-time(a);
 }));
 const out=[],keys=new Set(),sources=new Set();
 for(const diverse of [true,false])for(const a of ranked){
  const key=a.link||a.title;
  if(out.length===3)break;
  if(keys.has(key)||(diverse&&sources.has(publisherKey(a))))continue;
  out.push(a);keys.add(key);sources.add(publisherKey(a));
 }
 return out;
}

let bigStoryCache=null;
const bigGenericWords=new Set(["trump","president","government","people","could","would","after","before","about","latest","breaking","report","reports","news","today","amid","over","united","states","house","white","donald"]);
function bigStoryWords(title){
 if(!bigWordCache.has(title))bigWordCache.set(title,[...headlineWords(title)].filter(w=>w.length>3&&!bigGenericWords.has(w)));
 return bigWordCache.get(title);
}
function bigStoryMatch(a,b){
 if(a.link===b.link||!time(a)||!time(b)||Math.abs(time(a)-time(b))>24*3600000)return false;
 const x=headlineWords(a.title),y=headlineWords(b.title);
 let common=0;
 for(const w of bigStoryWords(a.title))if(y.has(w))common++;
 return common>=3&&common/Math.min(x.size,y.size)>=.45&&common/(x.size+y.size-common)>=.25;
}
function chooseBigStory(rows,picks){
 const now=Date.now(),age=a=>(now-time(a))/3600000;
 const pool=rows.filter(a=>!["Opinion","Sports","Entertainment"].includes(a.category)&&!a.category.startsWith("Local:")&&age(a)>=-0.083&&age(a)<=12&&frontPageNews(a)&&!picks.some(b=>frontPageRelated(a,b)));
 const rank=(a,b)=>(leadScore(b)-age(b)*5)-(leadScore(a)-age(a)*5);
 const ranked=["domestic","exception"].flatMap(geo=>pool.filter(a=>dominantGeography(a)===geo).sort(rank).slice(0,120));
 const newest=pool.slice().sort((a,b)=>time(b)-time(a));
 let domestic=null,exception=null;
 for(const a of ranked){
 if(!leadPhoto(a)||age(a)>8)continue;
 const members=[a],sources=new Set([publisherKey(a)]);
 for(const b of newest){if(!sources.has(publisherKey(b))&&members.every(m=>bigStoryMatch(m,b))){members.push(b);sources.add(publisherKey(b));}}
 if(members.length<2||members.filter(b=>age(b)<=8).length<2)continue;
 const score=leadScore(a)+Math.min(members.length,5)*6-age(a)*5+Math.max(0,12-Math.min(...members.map(age)))*4;
 const geo=dominantGeography(a),candidate={a,members:members.slice(0,6),score};
 if(geo==="domestic"&&(!domestic||score>domestic.score))domestic=candidate;
 if(geo==="exception"&&(!exception||score>exception.score))exception=candidate;
 }
 return exception&&(!domestic||exception.score>=domestic.score+25)?exception:domestic;
}
function renderBigStory(group){
 const el=document.querySelector("#big-story");
 el.hidden=!group;
 if(!group){el.innerHTML="";return;}
 const a=group.a;
 el.innerHTML='<header class="big-header"><h2>THE <em>BIG</em> STORY</h2><div><strong>ONE MAJOR STORY. MULTIPLE PERSPECTIVES.</strong><p>See how different news organizations are covering the same event.</p></div></header><div class="big-content"><a class="big-photo" href="'+esc(a.link)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" src="'+esc(a.image)+'" alt=""><span>'+esc(a.title)+'</span></a><div class="big-coverage">'+group.members.map(b=>'<a class="big-source" href="'+esc(b.link)+'" target="_blank" rel="noopener noreferrer"><strong>'+esc(b.source)+'</strong><span>'+esc(b.title)+'</span><small>Read coverage →</small></a>').join("")+'</div></div>';
}

function renderMorningBriefing(){
 const el=document.querySelector("#morning-briefing");if(!el)return;
 const pool=all.filter(a=>notFeatured(a)&&["U.S. News","Politics","Business","International","Health","Technology","Top Stories"].includes(a.category)&&freshFrontPage(a)&&frontPageNews(a));
 const hour=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",hourCycle:"h23"}).format(new Date()));
 const edition=hour<12?"Morning":hour<17?"Afternoon":"Evening";
 el.querySelector("h2").textContent="THE "+edition.toUpperCase()+" BRIEFING";
 el.setAttribute("aria-label","The "+edition+" Briefing");
 const rank=a=>leadScore(a)+(["U.S. News","Politics"].includes(a.category)?18:0)-Math.max(0,(Date.now()-time(a))/3600000)*9;
 const ranked=pool.slice().sort((a,b)=>(freshFrontPage(b,Date.now(),8)?1:0)-(freshFrontPage(a,Date.now(),8)?1:0)||rank(b)-rank(a)||time(b)-time(a)),out=[],sources=new Set();
 for(const distinct of [true,false])for(const a of ranked){if(out.length>=5)break;if(out.includes(a)||(distinct&&sources.has(publisherKey(a)))||out.some(b=>frontPageRelated(a,b)))continue;out.push(a);sources.add(publisherKey(a));}
 document.querySelector("#briefing-list").innerHTML=out.map(a=>'<li><div><a href="'+esc(a.link)+'" target="_blank" rel="noopener noreferrer">'+esc(a.title)+'</a><small>'+esc(a.source)+' · '+fmt(a.published)+'</small></div></li>').join("");
 el.querySelector("h3").textContent=out.length===5?"Five Things to Know Today":out.length?"Today's Top Headlines":"Briefing awaiting fresh headlines";
 document.querySelector("#briefing-time").textContent=out.length?"Updated "+new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(new Date())+" · Recent reports, prioritized by freshness and importance.":"No eligible recent headlines available.";
}

const overlapCache=new WeakMap();
function dominantOverlap(a,b){
 let m=overlapCache.get(a);if(!m){m=new WeakMap();overlapCache.set(a,m);}
 if(!m.has(b))m.set(b,computeDominantOverlap(a,b));
 return m.get(b);
}
function computeDominantOverlap(a,b){
 if(a===b||a.link===b.link||homepageRelated(a,b)||bigStoryMatch(a,b))return true;
 const ua=urgentDirectEvent(a),ub=urgentDirectEvent(b);if(ua&&ub&&ua.key&&ua.key===ub.key)return true;
 const generic=new Set(["trump","president","donald","washington","united","states","house","white","latest","after","before","about","could","would","judge","blocks","news"]);
 const words=x=>[...headlineWords(x.title)].filter(w=>w.length>=4&&!generic.has(w));
 const x=words(a),y=new Set(words(b)),common=x.filter(w=>y.has(w));
 if(common.length>=2&&common.length/Math.max(1,Math.min(x.length,y.size))>=.25)return true;
 const golf=x=>/\bgolf\b/i.test(x.title+" "+(x.summary||""))&&/\b(course|potomac|renovation|redo|redevelop|revamp)\b/i.test(x.title+" "+(x.summary||""));
 return golf(a)&&golf(b);
}
function fitDominantHeadline(){
 const el=document.querySelector("#dominant-headline");if(!el||el.hidden)return;
 const heading=el.querySelector("h2");
 heading.style.fontSize="";heading.style.webkitLineClamp="unset";
 // Rare verbatim source fallback must remain fully readable, never clipped.
 if(el.dataset.headlineState==="source-fallback"){heading.style.fontSize=window.matchMedia("(max-width:700px)").matches?"clamp(23px,6vw,32px)":"clamp(30px,4vw,52px)";return;}
 if(window.matchMedia("(max-width:700px)").matches){
  let size=parseFloat(getComputedStyle(heading).fontSize);
  // Preserve the entire headline; prefer two lines without making text unreadably small.
  while(size>20&&heading.getBoundingClientRect().height>parseFloat(getComputedStyle(heading).lineHeight)*2+1){
   size=Math.max(20,size-1);heading.style.fontSize=size+"px";
  }
  return;
 }
 const max=parseFloat(getComputedStyle(heading).fontSize);
 let size=max;
 while(size>10&&heading.getBoundingClientRect().height>size*1.04*2+1){
 size=Math.max(10,size-1);heading.style.fontSize=size+"px";
 }
 heading.style.webkitLineClamp="2";
}
window.addEventListener("resize",fitDominantHeadline);
let featuredStory=null,featuredUrgent=false;
function validBannerHeadline(title){
 const t=String(title||"").trim();return t.length<=54&&t.split(/\s+/).length<=6&&t.split(/\s+/).length>=3&&!/[?…]$/.test(t);
}
function shortHeadline(title){
 const full=String(title||"").trim(),count=t=>t.split(/\s+/).length;
 if(!full)return "";
 if(validBannerHeadline(full))return full;
 // Faithful editorial rewrites for clearly identified, recurring news patterns.
 // Preserve uncertainty, attribution and the subject; never mechanically truncate.
 const rewrites=[
  [/^China vows to retaliate after U\.S\. bans Chinese cars until 2042/i,"China Vows U.S. Auto Ban Retaliation"],
  [/^Trump[’']s New Canada Tariffs Spark a Backlash on Both Sides of the Border/i,"Trump Tariffs Spark U.S.-Canada Backlash"],
  [/^US intel officials say Cuba is ['‘]moving forward rapidly['’] with drone capabilities/i,"U.S. Officials Warn of Cuban Drones"],
  [/^UK withdraws embassy staff from Iran as Trump weighs major military strikes/i,"UK Withdraws Embassy Staff From Iran"],
  [/^Trump raises (?:U\.S\. )?tariffs on Canadian cars and auto parts to 35%/i,"Trump Sets Canadian Auto Tariffs: 35%"],
  [/^White House lowers Canadian auto tariffs, backing off 50 percent threat/i,"White House Lowers Canadian Auto Tariffs"],
  [/^Cuban military increases Havana presence days after Trump ordered strikes/i,"Cuba Increases Havana Military Presence"],
  [/^Trump says US working to get stranded Americans out of Cuba/i,"Trump: U.S. Seeking Cuba Evacuations"],
  [/^Key Republicans condemn Trump[’']s latest vetoes, eye overrides/i,"Republicans Condemn Trump Vetoes"],
  [/^Trump names Zeldin acting UN ambassador in addition to EPA role/i,"Trump Names Zeldin Acting UN Ambassador"],
  [/^These 5 states have declared emergencies over AI-driven cyberattacks/i,"Five States Declare Cyberattack Emergencies"],
  [/^Virginia is 5th state to declare emergency over cyberattacks/i,"Virginia Declares Cyberattack Emergency"],
  [/^Trump bans money transfers to Somalia in latest crackdown/i,"Trump Bans Somalia Money Transfers"],
  [/^Trump levels 15 percent tariffs on refined copper imports/i,"Trump Imposes 15% Copper Tariffs"],
  [/^Trump signs bill banning Chinese autos from US for at least 15 years/i,"Trump Signs Chinese Car Ban"],
  [/^Trump signs aviation safety bill based on lessons from 2025 midair collision/i,"Trump Signs Aviation Safety Bill"],
  [/^Potentially catastrophic New Year[’']s storm threatens southern California/i,"Dangerous Storm Threatens Southern California"],
  [/^Major earthquake hits California(?:,| and triggers emergency response)/i,"Major Earthquake Hits California"],
  [/landmark report condemns failures to investigate abuse at Epstein[’']s New Mexico ranch/i,"Epstein Report Exposes Investigative Failures"],
  [/^Trump has formally notified Congress of Cuba strikes\b/i,"Trump Notifies Congress of Cuba Strikes"],
  [/^Trump calls Cuba strikes .*formal notification to Congress/i,"Trump Notifies Congress of Cuba Strikes"],
  [/^Cuban president vows never to surrender as world leaders condemn Trump[’']s airstrikes/i,"Cuba Vows Never to Surrender"],
  [/^Powerful storm forces unprecedented postponement of California[’']s Rose Parade/i,"California Storm Postpones Rose Parade"],
  [/^Trump designates site of Tulsa race massacre as a national monument/i,"Trump Designates Tulsa Massacre Monument"],
  [/^Trump signs ban on prediction market gambling involving war and death/i,"Trump Bans War, Death Prediction Bets"],
  [/^Trump['’]s D\.?C\.? National Guard mission is poised to rely on fewer Republican-run states for troops\b/i,"Fewer States May Staff D.C. Guard"],
  [/^A massive storm threatens travel ahead of Christmas across the Eastern half of the US\b/i,"Storm Threatens U.S. Christmas Travel"],
  [/^CDC reports sharp increase in .*measles-related cases, deaths\b/i,"CDC Reports Rising Measles Cases"],
  [/^Oklahoma AG sues DOJ to release additional Epstein documents\b/i,"Oklahoma Sues DOJ Over Epstein Files"],
  [/^US soldier convicted of wire fraud in case involving Polymarket bets\b/i,"U.S. Soldier Convicted of Wire Fraud"],
  [/^(?:U\.S\.|US) stock futures fall(?:;|,|\s+as\b)/i,"U.S. Stock Futures Fall"],
  [/^(?:U\.S\.|US) stock futures rise(?:;|,|\s+as\b)/i,"U.S. Stock Futures Rise"],
  [/^Trump says he (?:won't|will not) sign (?:AI )?(?:chips?|chip) export(?:[ -]control)? bill but (?:will let it become law|it will become law without him)\b/i,"Trump: Chip-Export Bill Will Become Law"],
  [/^Trump says he will let export-control bill become law without his signature\b/i,"Trump: Export-Control Bill Will Become Law"],
  [/^Trump says he plans to ban US cash transfers to Somalia\b/i,"Trump Plans U.S.-Somalia Cash Transfer Ban"],
  [/^(?:U\.S\.\s+|US\s+)?lawmakers warn Trump (?:not to attack Cuba|against military action in Cuba)\b/i,"Lawmakers Warn Trump Against Cuba Attack"],
  [/^Lawmakers recoil from potential war with Cuba, as Trump intensifies threats\b/i,"Lawmakers Oppose Potential Cuba War"],
  [/^Democrats lay groundwork for investigating Trump from every angle\b/i,"Democrats Prepare To Investigate Trump"],
  [/^Trump announces plan to ban money transfers from US to Somalia\b/i,"Trump Plans U.S.-Somalia Money Transfer Ban"],
  [/^Trump signs sweeping bipartisan health package into law\b/i,"Trump Signs Bipartisan Health Package"],
  [/^U\.S\. flu cases on the rise amid holiday gatherings\b/i,"U.S. Flu Cases Are Rising"],
  [/^Google[’']s Gemini AI code breach is being investigated by the FBI\b/i,"FBI Investigates Gemini AI Breach"],
  [/^Trump says U\.S\. is having ["“]extremely good talks["”] with Cuba\b/i,"Trump: U.S.-Cuba Talks Going Well"],
  [/^Reckitt to pay up to \$425 million to settle over 15,000 U\.S\. baby formula claims\b/i,"Reckitt To Settle Baby Formula Claims"],
  [/^Monster storm brings torrential rain, blizzard to West Coast\b/i,"Major Storm Hits West Coast"]
 ];
 for(const [pattern,headline] of rewrites)if(pattern.test(full)&&validBannerHeadline(headline))return headline;
 // A complete, stand-alone opening clause may be used when the rest is
 // supplemental rather than a contradiction or qualification.
 const parts=full.split(/\s+[–—]\s+|;\s+/);
 const first=parts[0].trim();
 if(parts.length>1&&validBannerHeadline(first)&&count(first)>=4&&!/\?$/.test(full)&&!/\b(?:but|however|not|denies|alleged|unclear|may|could|might|claimed|if|unless|reportedly)\b/i.test(parts.slice(1).join(" ")))return first;
 // Safe lexical compression keeps the entire proposition and its modifiers.
 const compact=full.replace(/\b(?:U\.S\. )?President Donald Trump\b/g,"Trump").replace(/\bPresident Trump\b/g,"Trump").replace(/\bThe U\.S\. Supreme Court\b/gi,"Supreme Court").replace(/\bDepartment of Justice\b/g,"DOJ").replace(/\bFederal Bureau of Investigation\b/g,"FBI").replace(/\bHouse of Representatives\b/g,"House").replace(/\bTrump says he plans to\b/i,"Trump Plans to").replace(/\bUnited States\b/g,"U.S.").replace(/\bUnited Kingdom\b/g,"UK").replace(/\bNational Guard\b/g,"Guard").replace(/\bis poised to\b/g,"may").replace(/\b(?:in order to)\b/g,"to").replace(/\b(?:a total of)\b/g,"").replace(/\s+/g," ").trim();
 if(validBannerHeadline(compact))return compact;
 // If a title cannot be safely condensed, consider another eligible story.
 return "";
}
function notFeatured(a){return !featuredStory||!dominantOverlap(a,featuredStory);}
// Eligibility comes before headline length or source rank. A US publisher,
// category label, or lowercase pronoun "us" is not evidence of US relevance.
function dominantGeography(a){
 const h=String(a.title||""),t=h+" "+String(a.summary||"");
 const usName=s=>/\bUS\b|\bU\.S\.(?![a-z])/.test(s)||/\b(?:United States|America(?:n|ns)?)\b/i.test(s);
 const usInstitution=s=>/\b(?:White House|Capitol Hill|Trump|Biden|Congress|Senate|House of Representatives|Supreme Court|Federal Reserve|the Fed|Pentagon|Medicare|Medicaid|Social Security|Wall Street|Dow Jones|Nasdaq|S&P 500)\b/i.test(s)||/\b(?:FBI|CDC|FDA|DOJ|ICE|DHS)\b/.test(s);
 const places="Washington,? D\\.?C\\.?|Washington state|New York(?: City)?|NYC|Los Angeles|Chicago|Houston|Dallas|Austin|Miami|Boston|Philadelphia|San Francisco|Seattle|Atlanta|Detroit|Baltimore|Minneapolis|California|Texas|Florida|Alabama|Alaska|Arizona|Arkansas|Colorado|Connecticut|Delaware|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Utah|Vermont|Virginia|West Virginia|Wisconsin|Wyoming";
 const usPlace=s=>new RegExp("\\b(?:"+places+")\\b","i").test(s);
 const domesticLocation=new RegExp("\\b(?:in|at|near|across|inside)\\s+(?:the\\s+)?(?:"+places+")\\b","i");
 const foreign=/\b(?:Ukraine|Ukrainian|Kyiv|Kiev|Zaporizhzhia|Crimea|Russia|Russian|Moscow|Putin|China|Chinese|Beijing|Hong Kong|Taiwan|Taiwanese|Israel|Israeli|Gaza|Palestine|Palestinian|Iran|Iranian|Tehran|Syria|Syrian|Lebanon|Lebanese|Iraq|Iraqi|Afghanistan|Afghan|Pakistan|Pakistani|India|Indian|Japan|Japanese|Tokyo|Korea|Korean|Europe|European|Britain|British|UK|U\.K\.|London|France|French|Paris|Germany|German|Berlin|Canada|Canadian|Ottawa|Mexico|Mexican|Mexico City|Australia|Australian|New Zealand|Brazil|Brazilian|Argentina|Argentine|Venezuela|Venezuelan|Colombia|Colombian|South Africa|Sudan|Nigeria|Somalia|Indonesia|Philippines|Thailand|Vietnam|Myanmar|Saudi Arabia|Turkey|Turkish)\b/i;
 const foreignText=s=>foreign.test(s.replace(/\bNew Mexico\b/gi,""))||/\b(?:South America|Latin America|Central America)\b/i.test(s);
 const foreignFocus=foreignText(h)||a.category==="International";
 // U.S. tariffs are domestic economic policy regardless of the affected country.
 if(/^(?:Trump|White House|U\.S\.|US|United States)\s+(?:raises?|lowers?|cuts?|sets?|imposes?|levels?|levies|announces?)\b.{0,50}\btariffs?\b/i.test(h))return "domestic";
 const explicitDomestic=usPlace(h)||usName(h)||usInstitution(h);
 const majorWorld=/\b(?:global financial crisis|global markets crash|world markets plunge|nuclear war|nuclear attack|world war|global pandemic)\b/i.test(h)||
 /\b(?:British|UK|U\.K\.|Canadian|French|German|Australian|Japanese)\s+(?:prime minister|PM|president|chancellor)\b.{0,65}\b(?:resigns|resigned|resignation|dies|dead|ousted|overthrown|assassinated)\b/i.test(h)||
 /\b(?:King Charles|Queen Camilla|British monarch|the pope|Pope [A-Z][a-z]+)\b.{0,60}\b(?:dies|dead|death|abdicates|resigns)\b/i.test(h);
 const directAction=/\b(?:launch(?:es|ed)?|strike(?:s)?|attack(?:s|ed)?|deploy(?:s|ed)?|invad(?:es|ed)|declare(?:s|d)? war|impose(?:s|d)? sanctions|sanction(?:s|ed)?|impose(?:s|d)? tariffs|tariffs?|sign(?:s|ed)? (?:a )?(?:peace|trade) (?:deal|agreement)|withdraw(?:s|n)? troops|evacuate(?:s|d)?|rescue(?:s|d)?|detain(?:s|ed)?|release(?:s|d)? hostages?|kill(?:s|ed)?|injur(?:es|ed)|kidnap(?:s|ped)?|threaten(?:s|ed)?|ban(?:s|ned)?|block(?:s|ed)?|intercept(?:s|ed)?|shoot(?:s)? down)\b/i;
 const explicit= h.replace(/\bus\b/g,"");
 const usImpact=/\b(?:American|U\.S\.|US)\s+(?:troops|soldiers|citizens|hostages|military|forces|service members|embassy|bases?|aircraft|ships?|markets|economy|workers|consumers|oil supplies|companies)\b/i.test(explicit);
 const usActor=/\b(?:Trump|White House|Pentagon|U\.S\.|US|United States)\s+(?:military\s+|forces\s+|troops\s+|government\s+|administration\s+)?(?:launch(?:es|ed)?|strike(?:s)?|attack(?:s|ed)?|deploy(?:s|ed)?|impose(?:s|d)?|sanction(?:s|ed)?|withdraw(?:s|n)?|evacuate(?:s|d)?|rescue(?:s|d)?|intercept(?:s|ed)?|shoot(?:s)? down|sign(?:s|ed)?)\b/i.test(explicit);
 if(foreignFocus){
  if(domesticLocation.test(h)||(/^\s*(?:US|U\.S\.|American|United States)\s+(?:stocks|stock futures|markets|economy|inflation|jobs|unemployment)\b/i.test(explicit))||/^\s*(?:Congress|U\.S\. Congress|US Congress|White House|Supreme Court|Federal Reserve)\s+(?:passes|votes|approves|blocks|authorizes|rules|orders|raises|cuts|signs)\b/i.test(h))return "domestic";
  // Routine foreign reporting with incidental US mentions is not eligible.
  if(majorWorld||((usName(h)||usInstitution(h))&&directAction.test(h)&&(usImpact||usActor)))return "exception";
  return "";
 }
 if(majorWorld&&!explicitDomestic)return "exception";
 if(explicitDomestic)return "domestic";
 // Context may identify an otherwise location-free US headline, but never
 // assume geographic relevance from the feed's category.
 if(["U.S. News","Politics","Top Stories","Business","Health","Technology"].includes(a.category)&&!foreignText(t)&&(usName(t)||usInstitution(t)||usPlace(t)))return "domestic";
 return "";
}
// The banner is reserved for substantive current events, not a publisher's
// programming, retrospective panels, advice, or speculation. Evaluate the
// full headline for a concrete development before applying the short format.
function dominantNewsImpact(a){
 const h=String(a.title||"").trim(),geo=dominantGeography(a);
 // Keep routine market wraps and ticker lists in Business, not the national banner.
 if(/\b(?:S&P 500|Nasdaq|Dow Jones|stocks?|Wall Street|markets?|equity futures)\b/i.test(h)&&/\b(?:drop(?:s|ped)?|fall(?:s|en)?|fell|rise(?:s|n)?|rose|gain(?:s|ed)?|slip(?:s|ped)?|close(?:s|d)?|session|trading|in focus|ticker|wrap|seesaw|rally)\b/i.test(h)&&!/\b(?:crash(?:es|ed)?|plunge(?:s|d)?|recession|bank failure|circuit breaker|record (?:low|loss|high)|historic)\b/i.test(h))return -Infinity;
 if(!geo||!h||/\b(?:recipe|gift guide|celebrity|horoscope|review|opinion|op-ed|shopping|sports betting|should you buy|stocks to buy|best stocks|post mortem|show schedule|correspondents? panel|correspondents? share|roundtable|full interview|full episode|watch the full|transcript|face the nation|meet the press|sunday morning|year in (?:review|slang)|biggest stories of|notable deaths|what's ahead|what history says|could be a smart buy|what to know|what are the|what to expect|week ahead|where to watch|how to watch)\b/i.test(h)||/\?$/.test(h)||/^\s*\d{1,2}\/\d{1,2}:/i.test(h))return -Infinity;
 const institution=/\b(?:White House|Trump|Biden|president|Congress|lawmakers|Senate|Supreme Court|federal court|Federal Reserve|Pentagon|DOJ|FBI|CDC|FDA|DHS|ICE)\b/i.test(h);
 const governmentAction=/\b(?:signs?|signing|veto(?:es|ed)?|passes|votes?|approves?|blocks?|orders?|rules?|issues?|authorizes?|bans?|sanctions?|imposes?|levels?|levies|deploys?|withdraws?|sues?|resigns?|impeach(?:es|ed|ment)?|indict(?:s|ed|ment)?|subpoena(?:s|ed)?|investigat(?:es|ed|ion|ing)|warns?|threatens?|plans?|announces?|declares?|repeals?|halts?|suspends?|cuts?|raises?)\b/i.test(h);
 const policyObject=/\b(?:law|bill|legislation|tariffs?|tax(?:es)?|debt|budget|funding|shutdown|immigration|border|deportation|court|case|election|voting|investigation|subpoena|files|military|war|attack|invasion|troops|aid|healthcare|health care|Medicare|Medicaid|Social Security|ban|sanctions?|remittances|exports?|export-control|export control|cash transfers|money transfers|security|emergency|national guard|Cuba|Iran|Taiwan)\b/i.test(h);
 const crisis=/\b(?:market crash|markets? plunge|stocks? (?:plunge|tumble)|recession|bank failure|mass layoffs|economic crisis|rate cut|rate hike|government shutdown|national emergency|major earthquake|hurricane|wildfire|outbreak|mass evacuation|nuclear attack|ceasefire|warship|airstrike|air strike|missile strike|military attack|invasion|terrorist attack|public health emergency)\b/i.test(h);
 const publicHealth=/\b(?:CDC|FDA|public health|health officials)\b/i.test(h)&&/\b(?:reports?|confirms?|declares?|warns?|recalls?|approves?|surges?|rise|increase|outbreak|epidemic)\b/i.test(h)&&/\b(?:measles|outbreak|epidemic|pandemic|recall|vaccine|deaths|disease|hospitalizations)\b/i.test(h);
 const accountabilityReport=/\b(?:Epstein|government|police|law enforcement|federal agency)\b/i.test(h)&&/\b(?:report|commission|inquiry|investigation)\b/i.test(h)&&/\b(?:failures?|failed|missed chances|exposes?|condemns?|finds?|documents?)\b/i.test(h);
 const consequentialLegal=/\b(?:Supreme Court|federal court|DOJ|FBI|president|Trump|Congress|governor|senator|attorney general|federal judge)\b/i.test(h)&&/\b(?:indict(?:ed|ment|s)?|convict(?:ed|ion|s)?|impeach(?:ed|ment|es)?|verdict|ruling|resign(?:s|ed|ation)?|fraud|corruption|scandal|subpoena|lawsuit|rules|orders|sues)\b/i.test(h);
 const materialEconomy=/\b(?:inflation|unemployment|jobs report|GDP|consumer prices|interest rates|Federal Reserve|economic growth|tariffs?|stock futures|markets?|stocks?)\b/i.test(h)&&/\b(?:surges?|falls?|rises?|drops?|plunges?|tumbles?|cuts?|raises?|slows?|accelerates?|jumps?|contracts?|expands?|hits?|imposes?|levels?|levies|announce(?:s|d)?)\b/i.test(h);
 const verifiedInvestigation=/\b(?:code breach|cyberattack|data breach|fraud|corruption|criminal case)\b/i.test(h)&&/\b(?:FBI|DOJ|federal prosecutors)\b/i.test(h)&&/\b(?:investigates?|investigated|investigation)\b/i.test(h);
 const disruptiveWeather=/\b(?:major|massive|monster|powerful|severe|winter)\s+storm\b/i.test(h)&&/\b(?:hits?|brings?|bears down|blizzard|flooding|evacuation|torrential rain)\b/i.test(h);
 const majorSettlement=/\b(?:to pay|agrees? to pay|will pay|settles?|settlement)\b/i.test(h)&&/\b(?:million|billion)\b/i.test(h)&&/\b(?:claims?|lawsuits?|fraud|baby formula|consumer protection|antitrust)\b/i.test(h);
 const directNational=institution&&governmentAction&&policyObject;
 if(!directNational&&!crisis&&!consequentialLegal&&!materialEconomy&&!publicHealth&&!verifiedInvestigation&&!disruptiveWeather&&!majorSettlement&&!accountabilityReport)return -Infinity;
 // Prefer confirmed developments, consequential decisions and fresh reporting
 // ahead of warnings, proposals or hypothetical commentary.
 let n=geo==="domestic"?55:45;
 if(directNational)n+=42;
 if(consequentialLegal)n+=39;
 if(crisis)n+=45;
 if(materialEconomy)n+=34;
 if(publicHealth)n+=42;
 if(verifiedInvestigation)n+=42;
 if(disruptiveWeather)n+=45;
 if(majorSettlement)n+=44;
 if(accountabilityReport)n+=62;
 if(/\b(?:signs into law|become law|passes|orders|rules|approves|indicted|convicted|resigns|declares|launches|deploys|imposes|bans)\b/i.test(h))n+=18;
 if(/\b(?:warns?|threatens?|plans?|potential|possible|could|might|may|would|preparing|groundwork)\b/i.test(h))n-=17;
 if(/\b(?:if|what history says|prediction|theory|forecast|explainer|preview|recap|local)\b/i.test(h))n-=26;
 return n;
}
// A confirmed, material development must not lose the lead because its source
// uses a long headline. Escalate events, not keywords, and require distinct
// publishers. Do not elevate predictions, threats, commentary or video panels.
const URGENT_HOURS=8;
const MILITARY_TARGETS="Cuba|Iran|Venezuela|China|Taiwan|Russia|Ukraine|Israel|Gaza|Lebanon|Syria|Iraq|Yemen|North Korea|South Korea|Afghanistan|Pakistan|India|Somalia|Sudan|Libya|Canada|Mexico|Greenland|Panama|Colombia|Nicaragua|Haiti|Philippines|Japan|United States|U\\.S\\.|US";
const MILITARY_ACTORS="U\\.S\\.|US|United States|American forces|American military|Trump|Russia|Ukraine|Israel|Iran|China|Taiwan|North Korea|South Korea|India|Pakistan|Turkey|NATO";
const urgentMilitaryRE=new RegExp("^(?:(?:President )?Trump says |(?:The )?Pentagon says )?("+MILITARY_ACTORS+")(?:\\s+(?:military|forces|troops|jets|warplanes))?\\s+(?:has\\s+|have\\s+)?(launch(?:es|ed)?\\s+(?:(?:a|an|new|major|large-scale|precision|military|missile|drone|air|naval)\\s+)*[‘’'“”\"]?(?:air\\s*strikes?|strikes?|attacks?)\\s+(?:on|against|in|at)\\s+|(?:air\\s*strikes?|strikes?|struck|attacks?|attacked|bombs?|bombed|invades?|invaded)\\s+|declares?\\s+war\\s+on\\s+|(?:hits?|hit)\\s+)("+MILITARY_TARGETS+")(?=\\b|[’'])","i");
function urgentSource(a){
 const raw=String(a.source||"").toLowerCase(),intro=String(a.summary||"").slice(0,160);
 let host;try{host=new URL(a.link).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}
 if(!host||host==="news.google.com"||/google news|yahoo finance|flipboard/i.test(raw))return "";
 // Don't count copies of the same wire story as independent reporting.
 if(/associated press|^ap news\b/.test(raw)||host==="apnews.com"||/\(AP\)\s*[—–-]|^by the associated press\b/i.test(intro))return "ap";
 if(/reuters/.test(raw)||host.endsWith("reuters.com")||/\(Reuters\)\s*[-—–]|^by Reuters\b/i.test(intro))return "reuters";
 if(/\bAFP\b|Agence France-Presse/i.test(intro))return "afp";
 if(/(?:^|\.)bbc\.(?:co\.uk|com)$/.test(host))return "bbc";
 if(/(?:^|\.)theguardian\.com$/.test(host))return "guardian";
 if(/(?:^|\.)abcnews\.(?:go\.com|com)$/.test(host))return "abc";
 if(/(?:^|\.)cbsnews\.com$/.test(host))return "cbs";
 if(/(?:^|\.)nbcnews\.com$/.test(host))return "nbc";
 if(/(?:^|\.)cnn\.com$/.test(host))return "cnn";
 if(/(?:^|\.)foxnews\.com$/.test(host))return "fox";
 return host.replace(/^amp\.|^m\./,"");
}
const urgentEventCache=new WeakMap();
function urgentDirectEvent(a){
 if(!urgentEventCache.has(a))urgentEventCache.set(a,computeUrgentDirectEvent(a));return urgentEventCache.get(a);
}
function computeUrgentDirectEvent(a){
 const h=String(a.title||"").trim(),geo=dominantGeography(a);
 if(!h||!safeExternalURL(a.link)||!urgentSource(a)||!["Top Stories","U.S. News","Politics","International","Business","Health","Technology"].includes(a.category))return null;
 const core=h.split(/\s+(?:and|as)\s+(?=(?:Trump|the president|the Pentagon|officials|lawmakers|Cuba|Iran|Russia|Israel)\s+(?:suggests?|hints?|says?|warns?|vows?|threatens?|claims?|weighs?|faces?)\b)/i)[0];
 if(/\.\s+And,|newsletter|news roundup|\?$|^(?:watch|live updates|live:|video|analysis|opinion|first thing|eye opener|explainer|what|why|how|a timeline|history of)\b|\b(?:could|might|may|would|possible|potential|plans to|threatens to|warns of|prepares to|expected to|denies|false claim|simulation|drill|exercise|fictional|satire)\b/i.test(core)||/\b(?:denies|denied|did not (?:happen|occur)|never happened|fake|false claim|simulation|drill|satire)\b/i.test(h))return null;
 const clean=core.replace(/[‘’'“”"]/g,"");
 const m=urgentMilitaryRE.exec(clean);
 if(m){
  const actor=/^(?:U\.S\.|US|United States|American forces|American military|Trump)$/i.test(m[1])?"U.S.":m[1].replace(/\b\w/g,x=>x.toUpperCase());
  const target=/^(?:U\.S\.|US|United States)$/i.test(m[3])?"U.S.":m[3].replace(/\b\w/g,x=>x.toUpperCase());
  if(actor===target)return null;
  const action=m[2],invasion=/invad/.test(action.toLowerCase()),war=/declares?\s+war/i.test(action),major=invasion||war||/\b(?:major|large-scale|unprecedented|first-ever|full-scale)\b/i.test(h);
  // A new US military operation takes domestic priority. Other countries'
  // routine conflict reporting does not automatically override national news.
  if(actor!=="U.S."&&target!=="U.S."&&!major)return null;
  const family=war?"war":invasion?"invasion":"strike";
  const attributed=/^(?:President )?Trump says |^(?:The )?Pentagon says |[,;]\s*(?:Trump|Pentagon|officials?|president|military)\s+(?:says?|announces?|claims?)\b/i.test(clean)||/^Trump\s/i.test(clean);
  const after=clean.slice(m[0].length);
  // Ordinary economic, rhetorical or sports uses of "strike/hit/attack"
  // are not military action. Require military context for ambiguous verbs.
  if(!war&&!invasion&&!/\b(?:air\s*strikes?|military|missiles?|bomb(?:s|ed|ing)?|warplanes?|armed forces|troops|naval|drones?|combat|military operation)\b/i.test(h+" "+String(a.summary||"")))return null;
  if(/^\s*(?:with|over|for)\s+(?:new\s+)?(?:tariffs?|sanctions?|policy|human rights|criticism|trade)\b/i.test(after))return null;
  if(/^\s*(?:plans?|proposal|threat|policy|economic|trade|tariff|deal|agreement|talks|sanctions?|ballot|election)\b/i.test(after))return null;
  let headline=war?actor+" Declares War on "+target:invasion?actor+" Invades "+target:actor+" Launches Strikes on "+target;
  if(attributed)headline=shortHeadline(h); // retain attribution if selected
  return {kind:"military",key:family+":"+actor+":"+target,headline,attributed,tier:actor==="U.S."||target==="U.S."?4:3};
 }
 // Other high-impact events must be direct reported developments. Use
 // existing conservative event clustering rather than grouping by keyword.
 const direct=/\b(?:major|powerful|devastating|catastrophic|deadly|massive)\s+(?:earthquake|hurricane|tornado|wildfire|flood|tsunami|explosion|terrorist attack)\b.{0,75}\b(?:strikes?|hits?|hit|struck|destroys?|forces?|prompts?|kills?|leaves?|triggers?|sweeps?)\b|\b(?:earthquake|hurricane|tornado|wildfire|flood|tsunami)\b.{0,55}\b(?:triggers? (?:a )?(?:national|statewide) emergency|forces? mass evacuations?)\b|\b(?:government|president|governor|authorities)\b.{0,65}\bdeclares? (?:a )?(?:national|statewide|public health) emergency\b|\b(?:stock market|global markets?|Wall Street)\b.{0,35}\b(?:crashes?|plunges?)\b|\b(?:U\.S\. president|US president|President Trump|President Biden|prime minister|the pope)\b.{0,45}\b(?:resigns?|resigned|dies|died|assassinated)\b|\b(?:CDC|WHO)\b.{0,45}\bdeclares?\b.{0,35}\b(?:pandemic|public health emergency)\b/i;
 if(!direct.test(h))return null;
 if(!geo&&!/\b(?:catastrophic|devastating|massive|major earthquake|powerful earthquake|global markets?|pandemic)\b/i.test(h))return null;
 return {kind:"emergency",key:null,headline:shortHeadline(h),attributed:false,tier:geo==="domestic"?3:2};
}
function selectUrgentHeadline(pool,now){
 const candidates=pool.filter(a=>time(a)>now-URGENT_HOURS*3600000&&time(a)<=now+300000)
  .map(a=>({a,event:urgentDirectEvent(a),source:urgentSource(a)})).filter(x=>x.event&&x.source);
 let winner=null;
 for(const x of candidates){
  const matching=candidates.filter(y=>x.event.kind===y.event.kind&&(x.event.key?x.event.key===y.event.key:x.a===y.a||sameStory(x.a,y.a)||bigStoryMatch(x.a,y.a)));
  const sources=new Set(matching.map(y=>y.source));
  if(sources.size<2||!matching.some(y=>!y.event.attributed))continue;
  const latest=Math.max(...matching.map(y=>time(y.a)));
  // Prioritize corroborated urgency, then freshness and breadth of coverage.
  // Source selection prefers a direct account over attributed or video-only
  // headlines, even when a reaction to the same event is newer.
  const score=x.event.tier*1000+Math.min(sources.size,6)*15+Math.max(0,12-(now-latest)/3600000)*7
   +(x.event.attributed?0:35)+(/\/(?:video|videos|liveblog|live-updates)\//i.test(x.a.link)?0:15)
   +Math.max(0,12-(now-time(x.a))/3600000);
  if(validBannerHeadline(x.event.headline)&&(!winner||score>winner.score))winner={a:x.a,headline:x.event.headline,score,urgent:true};
 }
 return winner;
}

// A breaking event can remain the lead after publishers turn first reports
// into follow-ups. Never start a new event from a reaction or speculation.
// Keep a proven event eligible only while independent current coverage continues.
const ONGOING_HOURS=36,ONGOING_COVERAGE_HOURS=6;
function urgentContinuation(a,event){
 if(!a||!urgentSource(a)||!safeExternalURL(a.link)||!["Top Stories","U.S. News","Politics","International","World","Health","Technology"].includes(a.category))return false;
 const h=String(a.title||""),s=String(a.summary||"");
 if(/\/(?:commentisfree|opinion)\//i.test(a.link)||/\b(?:opinion|editorial|satire|fictional|histor(?:y|ical)|timeline|anniversary|what if|simulation|drill|exercise)\b/i.test(h))return false;
 if(event.kind!=="military")return false; // non-military follow-ups use direct event clustering below
 const [,actor,target]=event.key.split(":");
 const escRE=x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const country=escRE(target),actorPattern=actor==="U.S."?"(?:U\\.S\\.|US|United States|American(?: military| forces)?|Trump(?:’s|'s)?)":escRE(actor);
 const targetRE=new RegExp("(?:^|\\W)"+country+"(?:n|an|ian)?(?=\\W|$)","i");
 const actorRE=new RegExp("(?:^|\\W)"+actorPattern+"(?=\\W|$)","i");
 // Match a literal description of the already-confirmed event, in the
 // direction established by the anchor. A country name alone is insufficient.
 const action=event.key.startsWith("invasion:")?"(?:invasion|invad(?:es|ed))":event.key.startsWith("war:")?"(?:declaration of war|declares? war|declared war)":"(?:air\\s*strikes?|strikes?|military (?:attacks?|strikes?)|attack(?:s|ed)?|struck|bomb(?:s|ed|ing)?)";
 const phrase=new RegExp("(?:"+actorPattern+")\\s+(?:(?:military|forces|has|have|launched|conducted|precision|naval|a|new)\\s+){0,5}"+action+"\\s+(?:(?:on|against|in|of|at)\\s+)?"+country+"(?=\\W|$)","i");
 // Publishers also use possessive country-first forms in follow-up reporting.
 const countryFirst=new RegExp("(?:"+actorPattern+")(?:[’']s)?\\s+"+country+"\\s+(?:military\\s+)?"+action+"(?=\\W|$)","i");
 const actual=new RegExp("\\b(?:after|following|since|condemn(?:s|ed|ation)?|denounc(?:es|ed)|criticiz(?:es|ed)|criticis(?:es|ed)|defend(?:s|ed)|justif(?:ies|ied)|react(?:s|ed|ion)?|aftermath|respond(?:s|ed)|response|retaliat(?:es|ed|ion)|disrupt(?:s|ed)|sever(?:s|ed)|live updates|brief(?:s|ed|ing))\\b","i");
 if(!targetRE.test(h)||!actorRE.test(h+" "+s)||!actual.test(h))return false;
 if(!phrase.test(h+" "+s)&&!countryFirst.test(h+" "+s))return false;
 // A prospective, denied or hypothetical first strike is not follow-up
 // reporting even when the title mentions the same countries.
 if(/\b(?:potential|possible|hypothetical|planned|proposed|threatened)\s+(?:(?:U\.S\.|US|American|military)\s+){0,3}(?:air\s*strikes?|strikes?|attacks?|invasion)\b|\b(?:could|might|may|would)\s+(?:still\s+)?(?:launch|attack|strike|invade)\b|\b(?:denies|denied)\s+(?:that\s+)?(?:the\s+)?(?:U\.S\.|US|Trump)\s+(?:attacked|struck|launched)\b/i.test(h))return false;
 return true;
}
function selectContinuingHeadline(pool,now,history=[]){
 const fresh=pool.filter(a=>time(a)>now-ONGOING_COVERAGE_HOURS*3600000&&time(a)<=now+300000);
 const candidates=[...pool,...history].filter(a=>time(a)>now-ONGOING_HOURS*3600000&&time(a)<=now+300000)
  .map(a=>({a,event:urgentDirectEvent(a),source:urgentSource(a)})).filter(x=>x.event&&x.source);
 let winner=null;
 for(const x of candidates){
  if(x.event.attributed)continue; // a direct, unqualified anchor is mandatory
  if(time(x.a)<=now-URGENT_HOURS*3600000)continue; // Never resurrect the original breaking wording from an old anchor.
  const related=(a,event)=>event&&event.kind===x.event.kind&&(x.event.key?event.key===x.event.key:a===x.a||sameStory(a,x.a)||bigStoryMatch(a,x.a));
  const matching=candidates.filter(y=>related(y.a,y.event));
  const recent=fresh.filter(a=>related(a,urgentDirectEvent(a))||urgentContinuation(a,x.event));
  const sources=new Set(recent.map(urgentSource).filter(Boolean));
  const corroboration=new Set([...matching.map(y=>y.source),...sources]);
  if(sources.size<2||corroboration.size<2)continue;
  // Prefer a fresh competing confirmed event in selectDominantHeadline;
  // this is only a fallback over routine news, never a permanent pin.
  const latest=Math.max(...recent.map(time)),age=(now-time(x.a))/3600000;
  const score=x.event.tier*1000+Math.min(sources.size,6)*15+Math.max(0,6-(now-latest)/3600000)*7+Math.max(0,36-age)/3
    +(/\/(?:video|videos|liveblog|live-updates)\//i.test(x.a.link)?0:15);
  if(validBannerHeadline(x.event.headline)&&(!winner||score>winner.score))winner={a:x.a,headline:x.event.headline,score,urgent:true,continuing:true};
 }
 return winner;
}

function selectDominantHeadline(pool,now,history=[]){
 // Archived reports are context, not candidates for the red headline.
 const urgent=selectUrgentHeadline(pool,now);if(urgent)return urgent;
 const eligible=pool.map(a=>({a,geo:dominantGeography(a),impact:dominantNewsImpact(a)})).filter(x=>Number.isFinite(x.impact)&&shortHeadline(x.a.title));
 // Newsworthiness dominates source/category score; reward freshness and corroboration.
 const rank=x=>x.impact+0.35*leadScore(x.a)+Math.max(0,24-(now-time(x.a))/3600000)*1.6;
 const bestIn=geo=>{
  let best=null;
  for(const x of eligible.filter(x=>x.geo===geo).sort((a,b)=>rank(b)-rank(a)).slice(0,100)){
   const a=x.a,sources=new Set([publisherKey(a)]),fresh=new Set();
   for(const b of pool){if(a===b||sameStory(a,b)||bigStoryMatch(a,b)){sources.add(publisherKey(b));if(time(b)>now-3*3600000)fresh.add(publisherKey(b));}}
   // A foreign exception must have coverage by at least two publishers.
   if(geo==="exception"&&sources.size<2)continue;
   const score=rank(x)+Math.min(sources.size-1,6)*12+Math.min(fresh.size,4)*3;
   if(!best||score>best.score||(score===best.score&&time(a)>time(best.a)))best={a,score};
  }
  return best;
 };
 const domestic=bestIn("domestic"),exception=bestIn("exception");
 return exception&&(!domestic||exception.score>=domestic.score+25)?exception:domestic;
}
const HEADLINE_MAX_AGE=4*3600000,HEADLINE_FEED_MAX_AGE=90*60000;
let lastFeedSnapshot="";
function feedTimestamp(value,now=Date.now()){const t=Date.parse(value||"");return Number.isFinite(t)&&t<=now+300000?t:0;}
function freshHeadlineFeed(value,now){const t=feedTimestamp(value,now);return t>0&&now-t<HEADLINE_FEED_MAX_AGE;}
function newerFeedSnapshot(value,previous,now){const next=feedTimestamp(value,now),prior=feedTimestamp(previous,now);return next>0&&next>=prior;}
// Editorial gate: national impact must be shown by the development, not
// inferred from a publisher, famous person, U.S. location or mere popularity.
// Its reason is exposed on the rendered banner for monitoring.
function nationalSignificance(a){
 const h=String(a?.title||"").trim();
 if(!h||!frontPageNews(a)||/\b(?:look back|retrospective|year in review|year-end|top \d+|most viewed|celebrity|box office|horoscope|personal finance|price targets?|stocks? to buy|millionaire|what to watch|what to know|shopping|travel deals|recipe|opinion|commentary)\b/i.test(h))return "";
 // Verified major crises and direct military actions already have an independent
 // corroboration requirement in the breaking-news selector.
 if(urgentDirectEvent(a))return "major-emergency-or-security";
 const federal=/\b(?:Trump|Biden|White House|Congress|U\.S Congress|US Congress|U\.S Senate|Senate|House of Representatives|federal (?:government|judge|court|appeals court|agency|officials?|prosecutors?)|U\.S Supreme Court|Supreme Court|Pentagon|Federal Reserve|the Fed|DOJ|FBI|CDC|FDA|DHS|EPA|IRS|FCC|State Department)\b/i.test(h);
 const action=/\b(?:signs?|passes?|votes?|approves?|blocks?|orders?|rules?|issues?|authorizes?|bans?|sanctions?|imposes?|raises?|lowers?|cuts?|sets?|levels?|levies|veto(?:es|ed)?|deploys?|withdraws?|extends?|repeals?|halts?|suspends?|names?|appoints?|resigns?|indict(?:s|ed|ment)?|convict(?:s|ed|ion)?|investigat(?:es|ed|ion|ing)|announces?|declares?|notifies|briefs|defunds?|funds?)\b/i.test(h);
 const majorPolicy=/\b(?:tariffs?|trade (?:deal|agreement|war)|federal (?:law|bill|program|budget|funding|benefits?|policy|regulation|ban|tax|minimum wage)|government shutdown|national debt|debt ceiling|tax(?:es)?|budget|spending|appropriations?|legislation|bill|law|immigration|deportation|border policy|voting rights|election|Medicare|Medicaid|Social Security|health (?:insurance|care|package|policy)|healthcare|unemployment|interest rates?|cash transfers|money transfers|export controls?|military|war|national security|defense|troops|sanctions?|ambassador|national emergency|aviation safety|nationwide)\b/i.test(h);
 // State/city courts, ordinary crimes, and individual personnel stories do not
 // become national merely because a public figure or federal agency is mentioned.
 const stateCourt=/\b(?:state supreme court|(?:California|Texas|Florida|Wisconsin|New York|Georgia|Ohio|Arizona|Pennsylvania|Michigan|Illinois|Virginia|Alabama|Louisiana|Mississippi|Oklahoma|Oregon|Washington|Colorado|New Jersey|Massachusetts|Nevada|Indiana|Tennessee|Iowa|Kansas|Kentucky|Utah|Idaho|Minnesota|Missouri|Montana|Nebraska|Arkansas|Maryland|Delaware|Connecticut|Hawaii|Alaska|Maine|Vermont|New Hampshire|Rhode Island|South Carolina|North Carolina|North Dakota|South Dakota|West Virginia|Wyoming|New Mexico)\s+supreme court)\b/i.test(h);
 const isolated=/\b(?:local police|police officer|district attorney|turned over to DA|box truck|governor.{0,45}(?:commut|pardons?)|life sentence commuted|city council|mayor|local school|school board|individual lawsuit|renames? (?:a |the )?(?:street|post office|building)|ceremonial resolution|honorary resolution|holiday message)\b/i.test(h);
 const wide=/\b(?:nationwide|across (?:the (?:U\.S|US|United States|country|nation)|multiple states)|multi[- ]state|(?:millions|tens of millions) of Americans|national emergency|federal (?:law|policy|program|regulation)|constitutional (?:right|crisis)|interstate)\b/i.test(h);
 if((stateCourt||isolated)&&!wide)return "";
 if(federal&&action&&majorPolicy)return "federal-policy";
 if(/\b(?:Trump|White House|Congress|Supreme Court|federal prosecutors?|DOJ|FBI)\b/i.test(h)&&/\b(?:presidential|congressional|constitutional|federal|government|Epstein)\b/i.test(h)&&/\b(?:impeachment|indictment|indicted|corruption|criminal investigation|investigative failures|report|commission|subpoena|convicted|ruling)\b/i.test(h))return "national-accountability";
 if(/\b(?:U\.S|US|American|Trump|Pentagon|White House)\b/i.test(h)&&/\b(?:Cuba|Iran|China|Russia|Ukraine|Taiwan|NATO|foreign|embassy|hostages?|tariffs?)\b/i.test(h)&&/\b(?:strikes?|attack(?:s|ed)?|retaliat(?:es|ion|ory)|evacuat(?:es|ion|e)|stranded Americans|military|war|sanctions?|tariffs?|trade|bans?|intelligence|intel officials|nuclear|drones?|embassy staff)\b/i.test(h)&&!/\b(?:come at the end|whirlwind year|look back|timeline)\b/i.test(h))return "direct-us-international-impact";
 if(/\b(?:inflation|unemployment|jobs report|GDP|consumer prices|interest rates?|recession|market crash|banking crisis|national debt)\b/i.test(h)&&(/\b(?:U\.S|US|American|Federal Reserve|the Fed|Treasury|national|economy)\b/i.test(h)||wide)&&/\b(?:rises?|falls?|drops?|surges?|cuts?|raises?|hits?|reports?|reaches?|contracts?|expands?|crash(?:es)?|warns?|declares?)\b/i.test(h))return "national-economy";
 if(/\b(?:outbreak|epidemic|pandemic|public health emergency|measles|mass evacuation|wildfire|hurricane|major storm|severe storm|cyberattacks?|cybersecurity emergency|national emergency)\b/i.test(h)&&(/\b(?:CDC|FDA|FEMA|WHO|national|nationwide|multi[- ]state|several states|\d+ states|five states|millions|major|catastrophic|mass evacuation)\b/i.test(h)||wide))return "large-scale-public-risk";
 // A state development needs explicit nationwide/federal ramifications; a mere
 // state location or generic summary mentioning the U.S. is not enough.
 if(wide&&/\b(?:law|policy|court|ruling|rights|emergency|health|security|economy|election|funding|tax|education|schools|cyberattack)\b/i.test(h)&&action)return "documented-national-reach";
 if(/\b(?:Epstein|federal agency|government commission)\b/i.test(h)&&/\b(?:report|inquiry|investigation|commission)\b/i.test(h)&&/\b(?:failures?|failed|exposes?|condemns?|finds?|documents?)\b/i.test(h))return "national-accountability";
 return "";
}
function headlinePool(rows,now){
 return rows.filter(a=>a&&["U.S. News","Politics","Business","International","Health","Technology","Top Stories"].includes(a.category)&&freshFrontPage(a,now,HEADLINE_MAX_AGE/3600000)&&frontPageNews(a)&&nationalSignificance(a));
}
function selectHeadlineWithFallback(rows,now,history=[],cached=null){
 // Search recent windows, but never fall back to a long raw headline.
 const pool=headlinePool(rows,now);
 const breaking=selectUrgentHeadline(pool,now);
 if(breaking)return {...breaking,headline:breaking.headline||shortHeadline(breaking.a.title),mode:"primary"};
 for(const hours of [1,2,4]){
  const tier=pool.filter(a=>freshFrontPage(a,now,hours));
  const primary=selectDominantHeadline(tier,now,history);
  if(primary)return {...primary,headline:primary.headline||shortHeadline(primary.a.title),mode:"primary"};
  const fallback=tier.filter(a=>dominantGeography(a)==="domestic"&&Number.isFinite(dominantNewsImpact(a))&&shortHeadline(a.title));
  const rank=a=>dominantNewsImpact(a)+0.35*leadScore(a)-Math.max(0,frontPageAge(a,now))*8;
  fallback.sort((a,b)=>rank(b)-rank(a)||time(b)-time(a));
  if(fallback.length){const a=fallback[0];return {a,headline:shortHeadline(a.title),mode:"substantive-fallback"};}
 }
 // A missing or stale feed cannot resurrect a previously cached article.
 return null;
}
// Hourly editorial rotation is forward-only; a stale edition can never return.
const HEADLINE_ROTATION_MS=60*60000,HEADLINE_ROTATION_KEY="reporters-headline-rotation-v3";
const headlineSlot=now=>Math.floor(now/HEADLINE_ROTATION_MS);
let lastHeadlineSlot=-1,rotationMemory=null;
function rotationRead(){try{return JSON.parse(localStorage.getItem(HEADLINE_ROTATION_KEY)||"null")||rotationMemory;}catch{return rotationMemory;}}
function rotationWrite(best,now){
 if(!best||best.mode==="cached"||best.mode==="editorial")return;
 const prior=rotationRead();if(prior?.a&&time(prior.a)>time(best.a))return;
 rotationMemory={slot:headlineSlot(now),a:best.a,pinned:!!best.pinned};
 try{localStorage.setItem(HEADLINE_ROTATION_KEY,JSON.stringify(rotationMemory));}catch{}
}
// Count reporting organizations, not article copies, category names, or
// traffic. Coverage must concern the same specific event and be recent.
function headlineCoverage(candidate,pool,now){
 const a=candidate.a,event=urgentDirectEvent(a),sources=new Set(),recent=new Set(),direct=new Set(),copies=new Set();
 for(const b of pool){
  if(!freshFrontPage(b,now,4))continue;
  const publisher=urgentSource(b);if(!publisher)continue;
  const other=urgentDirectEvent(b);
  const exactEvent=!!event&&!!other&&(event.key?event.key===other.key:other.kind===event.kind&&(b===a||sameStory(a,b)||bigStoryMatch(a,b)));
  const same=b===a||sameStory(a,b)||bigStoryMatch(a,b)||exactEvent;
  if(!same)continue;
  // Long verbatim descriptions are likely syndicated copies even if the
  // wrapper publisher omits a wire-service name.
  const fingerprint=String(b.summary||"").toLowerCase().replace(/\s+/g," ").trim();
  if(fingerprint.length>=100&&copies.has(fingerprint))continue;
  if(fingerprint.length>=100)copies.add(fingerprint);
  sources.add(publisher);
  if(freshFrontPage(b,now,2))recent.add(publisher);
  if(exactEvent&&!other.attributed)direct.add(publisher);
 }
 return {publishers:sources.size,recent:recent.size,direct:direct.size};
}
function isMajorHeadline(candidate,pool,now){
 if(!candidate||!freshFrontPage(candidate.a,now,HEADLINE_MAX_AGE/3600000))return false;
 const coverage=headlineCoverage(candidate,pool,now);
 // Fresh confirmed breaking news can interrupt a slot immediately. Continued
 // prominence needs broad independent news coverage, not a sticky archive.
 if(candidate.urgent&&freshFrontPage(candidate.a,now,1)&&coverage.publishers>=2&&coverage.direct>=1)return true;
 return coverage.publishers>=3&&coverage.recent>=2&&(candidate.urgent||dominantNewsImpact(candidate.a)>=95);
}
function rotationRelated(a,b){return a.link===b.link||frontPageRelated(a,b);}
function rotationCandidates(pool,now,history=[]){
 for(const hours of [1,2,4]){
  let remaining=pool.filter(a=>freshFrontPage(a,now,hours)&&
   // Routine stock-market wraps are not a fresh major development.
   !/^(?:stock market today|market update|stocks seesaw|update: .*equity futures)\b/i.test(a.title));
  const choices=[];
  while(remaining.length&&choices.length<3){
   const pick=selectHeadlineWithFallback(remaining,now,history);
   if(!pick)break;
   choices.push(pick);
   const next=remaining.filter(a=>!rotationRelated(a,pick.a));
   if(next.length===remaining.length)break;
   remaining=next;
  }
  // Never add stale alternatives solely to force a rotation.
  if(choices.length){
   const strongest=Math.max(...choices.map(c=>dominantNewsImpact(c.a)));
   return choices.filter(c=>c.urgent||isMajorHeadline(c,pool,now)||dominantNewsImpact(c.a)>=strongest-45);
  }
 }
 return [];
}
function selectRotatingHeadline(rows,now,history=[],cached=null,state=null){
 // The source publication time, not the arrival time or the rotation clock,
 // is the watermark. Never step backward into a prior edition.
 const previous=state?.a?time(state.a):0;
 const floor=previous>0&&previous<=now+300000?previous:0;
 const pool=headlinePool(rows,now).filter(a=>time(a)>=floor);
 if(!pool.length)return null;
 const urgent=selectUrgentHeadline(pool,now);
 if(urgent&&isMajorHeadline(urgent,pool,now))return {...urgent,headline:urgent.headline||shortHeadline(urgent.a.title),mode:"primary",pinned:true};
 const choices=rotationCandidates(pool,now,history);
 if(!choices.length)return selectHeadlineWithFallback(pool,now,history);
 const major=choices.find(c=>isMajorHeadline(c,pool,now));
 if(major)return {...major,pinned:true};
 // Keep the strongest fresh lead. A scheduled rotation may select a different
 // comparable event ONLY when its publication time is the same or later.
 const current=state?.a?choices.find(c=>c.a.link===state.a.link):null;
 const best=choices[0];
 if(current&&state.slot!==headlineSlot(now)){
  const different=choices.find(c=>time(c.a)>=time(current.a)&&!rotationRelated(c.a,current.a));
  if(different)return different;
 }
 return best;
}

 // Availability safety net: if a saved watermark or narrow editorial rules
 // exclude every current compact headline, promote a real fresh news report.
 // Source headlines are retained verbatim when no faithful compact rewrite exists.
function selectResilientHeadline(rows,now,state=null){
 const pool=headlinePool(rows,now);
 const normal=selectRotatingHeadline(pool,now,[],null,state);
 if(normal&&validBannerHeadline(normal.headline))return normal;
 const fresh=selectHeadlineWithFallback(pool,now);
 if(fresh&&validBannerHeadline(fresh.headline))return {...fresh,mode:"fresh-recovery"};
 const candidates=pool.filter(a=>["Top Stories","U.S. News","Politics","Business","Health","Technology","International"].includes(a.category)&&nationalSignificance(a)&&
 !/\b(?:stock market today|market update|stock futures|ticker|stocks to buy|in focus|new year[’']s celebrations|what to know|how to|where to travel)\b/i.test(a.title));
 // Prefer news of material impact, then freshness and established front-page ranking.
 for(const hours of [1,2,4]){
  const tier=candidates.filter(a=>freshFrontPage(a,now,hours));
  const impact=a=>Number.isFinite(dominantNewsImpact(a))?dominantNewsImpact(a):0;
  tier.sort((a,b)=>(impact(b)+leadScore(b)*.35)-(impact(a)+leadScore(a)*.35)||time(b)-time(a));
  if(tier.length){const a=tier[0],compact=shortHeadline(a.title);return {a,headline:compact||String(a.title).trim(),mode:compact?"fresh-recovery":"source-fallback"};}
 }
 return null;
}

function renderDominantHeadline(show){
 const el=document.querySelector("#dominant-headline");if(!el)return;
 featuredStory=null;featuredUrgent=false;
 if(!show){el.hidden=true;return;}
 const now=Date.now(),link=document.querySelector("#dominant-link"),source=document.querySelector("#dominant-source");
 let best=null;
 lastHeadlineSlot=headlineSlot(now);
 try{if(freshHeadlineFeed(lastFeedSnapshot,now))best=selectResilientHeadline(all,now,rotationRead());}catch(e){console.warn("Headline selection unavailable",e);}
 if(best&&nationalSignificance(best.a)&&freshFrontPage(best.a,now,HEADLINE_MAX_AGE/3600000)&&(validBannerHeadline(best.headline)||(best.mode==="source-fallback"&&best.headline===String(best.a.title).trim()))){
  link.href=best.a.link;link.textContent=best.headline;link.title=best.a.title;
  featuredStory=best.a;featuredUrgent=!!best.urgent;
  source.textContent=best.a.source+" · "+(best.mode==="cached"?"Last available report · ":"")+new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(new Date(time(best.a)));
  el.dataset.headlineState=best.mode;el.dataset.nationalSignificance=nationalSignificance(best.a);el.dataset.headlinePriority=best.pinned?"major":"rotation";rotationWrite(best,now);
 }else{
  link.removeAttribute?.("href");link.textContent="";link.title="";source.textContent="";
  el.dataset.headlineState="unavailable";delete el.dataset.nationalSignificance;delete el.dataset.headlinePriority;el.hidden=true;return null;
 }
 el.hidden=false;
 fitDominantHeadline();
 return featuredStory;
}

let lastNewsRender=0;
function render(){
 lastNewsRender=Date.now();
 prepareCoverageIndex();
 coverageCache.clear();
 const q=document.querySelector("#search").value.toLowerCase(),sort=document.querySelector("#sort").value;
 let rows=all.filter(a=>!a.category.startsWith("Local:")&&(active==="All"||a.category===active)&&(`${a.title} ${a.source} ${a.summary||""}`).toLowerCase().includes(q));
 rows.sort(sort==="source"?(a,b)=>a.source.localeCompare(b.source):(a,b)=>time(b)-time(a));
 const lead=document.querySelector("#lead"),stories=document.querySelector("#stories");
 document.querySelector("#big-story").hidden=true;
 document.querySelector("#section-title").textContent=active==="All"?"Top Stories":active;
 lead.style.display="";
 lead.style.gridTemplateRows="";
 const dominant=renderDominantHeadline(active==="All"&&q==="");
 if(active==="All"&&q===""){
  rows=rows.filter(a=>notFeatured(a)&&freshFrontPage(a));
  const picks=chooseLeads(rows),keys=new Set(picks.map(a=>a.link||a.title));
  lead.innerHTML=picks.length?picks.map(a=>card(a,true)).join(""):`<div class="empty">Major headlines will appear here as the feeds update.</div>`;
  const reserved=dominant?rows.filter(a=>dominantOverlap(a,dominant)):[];
  const bigPool=rows.filter(a=>!reserved.some(b=>dominantOverlap(a,b)));
  const big=chooseBigStory(bigPool,picks);
  if(big&&dominant&&big.members.some(a=>dominantOverlap(a,dominant)))big.members.length=0;

 renderBigStory(big&&big.members.length?big:null);
 const rest=rows.filter(a=>!keys.has(a.link||a.title)&&!picks.some(b=>homepageRelated(a,b))&&!(big&&big.members.some(b=>a.link===b.link||bigStoryMatch(a,b))));
  // Keep the original clean, continuous card grid, but order it by editorial priority.
  // Limit each category so high-volume feeds (especially Sports) cannot dominate.
  const frontPage=[];
  for(const category of FRONT_ORDER)frontPage.push(...diverseHomepage(rest.filter(a=>a.category===category),picks.concat(frontPage),category==="Sports"?4:5));
  const spotlight=chooseLeads(rest.filter(a=>a.image&&!picks.some(b=>frontPageRelated(a,b))));
  document.querySelector("#spotlight").innerHTML=spotlight.map(a=>card(a)).join("");
  stories.innerHTML=uniqueStories(frontPage,true).filter(a=>!spotlight.some(b=>homepageRelated(a,b))).map(a=>card(a)).join("");
  document.querySelector(".section-rule h2").textContent="MORE STORIES";
 }else if(active!=="All"&&q===""&&rows.length){
  const picks=sectionLeads(rows),keys=new Set(picks.map(a=>a.link||a.title));
  lead.innerHTML=picks.map(a=>card(a,true)).join("");
  if(picks.length<3)lead.style.gridTemplateRows="auto";
  stories.innerHTML=uniqueStories(rows.filter(a=>!keys.has(a.link||a.title)&&!picks.some(b=>sameStory(a,b)))).map(a=>card(a)).join("");
  document.querySelector(".section-rule h2").textContent="MORE "+active.toUpperCase()+" STORIES";
 }else{
  lead.innerHTML="";
  lead.style.display="none";
  stories.innerHTML=rows.length?rows.map(a=>card(a)).join(""):`<div class="empty">No matching headlines yet. Try another section or search.</div>`;
  document.querySelector(".section-rule h2").textContent=active==="All"?"SEARCH RESULTS":active.toUpperCase();
 }
 document.querySelector("#news-layout")?.classList.toggle("with-sidebar",active==="All"&&q==="");
 document.querySelector("#news-sidebar").hidden=active!=="All"||q!=="";
 const briefing=document.querySelector("#morning-briefing");if(briefing){briefing.hidden=active!=="All"||q!=="";if(!briefing.hidden)renderMorningBriefing();}
 document.querySelector("#spotlight").hidden=active!=="All"||q!=="";
 document.querySelector("#market-strip").hidden=active!=="All"||q!=="";
 document.querySelector("#business-ticker").hidden=active!=="Business";
 const originals=document.querySelector("#original-editorial");
 if(originals){let count=0;for(const item of originals.querySelectorAll("[data-original-category]")){item.hidden=active==="All"||q!==""||item.dataset.originalCategory!==active;if(!item.hidden)count++;}originals.hidden=count===0;}
 document.querySelector("#count").textContent=`${rows.length} HEADLINES`;
}
function updateTicker(){
 const available=all.filter(notFeatured),p=chooseLeads(available),extra=diverseHomepage(available.filter(a=>!["Sports","Opinion"].includes(a.category)&&!a.category.startsWith("Local:")&&time(a)>Date.now()-24*3600000),p,2);
 document.querySelector("#ticker").textContent=(featuredStory&&featuredUrgent?[featuredStory,...p,...extra]:p.concat(extra)).slice(0,5).map(a=>a.title).join("  •  ")||"Headlines from multiple publishers, in one place.";
}
let headlineEvidence=[];
function readHeadlineEvidence(d){return (Array.isArray(d.headline_evidence)?d.headline_evidence:[]).filter(a=>a&&typeof a==="object").map(a=>({...a,category:a.category==="World"?"International":a.category,link:safeExternalURL(a.link),image:""}));}
async function init(){try{const r=await fetch("/data/articles.json?v="+Math.floor(Date.now()/60000),{cache:"no-store"});if(!r.ok)throw Error("News feed unavailable");const d=await r.json();if(!newerFeedSnapshot(d.updated_at,lastFeedSnapshot,Date.now()))throw Error("Invalid news feed timestamp");lastFeedSnapshot=d.updated_at||"";headlineEvidence=readHeadlineEvidence(d);all=(d.articles||[]).map(a=>{
 const h=a.title||"",t=h+" "+(a.summary||"");
 let category=a.category==="World"?"International":a.category;
 if(["U.S. News","Politics","Top Stories","International"].includes(category)){
 if(/\b(NFL|NBA|MLB|NHL|Premier League|Champions League|college football|Super Bowl)\b/i.test(h))category="Sports";
 else if(/\b(British (?:PM|prime minister|government|parliament)|UK (?:PM|prime minister|government|parliament)|Keir Starmer|Downing Street|Canadian prime minister|French president|German chancellor|Australian prime minister)\b/i.test(h)&&!/\b(U\.S\. Congress|US Congress|White House)\b/i.test(h))category="International";
 }
 return {...a,category,link:safeExternalURL(a.link),image:safeExternalURL(a.image)};
 });if(d.updated_at)document.querySelector("#updated").textContent="UPDATED "+fmt(d.updated_at).toUpperCase();document.querySelector("#source-list").innerHTML=[...new Set(all.map(a=>a.source))].sort().map(s=>`<span class="source-pill">${esc(s)}</span>`).join("");}catch(e){document.querySelector("#ticker").textContent="News feed data is not available yet."}try{render();}finally{document.documentElement.classList.remove("news-loading");}requestAnimationFrame(()=>requestAnimationFrame(()=>{updateTicker();renderSidebar();}));}
document.querySelector("#nav").addEventListener("click",e=>{const b=e.target.closest("button[data-category]");if(!b)return;if(routeCategory&&b.dataset.category!==active){location.assign(sectionRoutes[b.dataset.category]||"/");return;}active=b.dataset.category;document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x===b));render();});
let searchTimer;document.querySelector("#search").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,120);});document.querySelector("#sort").addEventListener("change",render);init();
let lastFeedCheck=Date.now(),feedRefreshing=false;
async function refreshOpenHomepage(){
 if(document.hidden||feedRefreshing||active!=="All"||document.querySelector("#search").value)return;
 if(Date.now()-lastFeedCheck<60000)return;
 feedRefreshing=true;lastFeedCheck=Date.now();
 try{const r=await fetch("/data/articles.json?v="+Math.floor(Date.now()/60000),{cache:"no-store"});if(!r.ok)return;const d=await r.json();if(!Array.isArray(d.articles)||!d.articles.length||!newerFeedSnapshot(d.updated_at,lastFeedSnapshot,Date.now()))return;
 if(d.updated_at&&d.updated_at===lastFeedSnapshot){if((Date.now()-lastNewsRender>=5*60000||lastHeadlineSlot!==headlineSlot(Date.now()))&&active==="All"&&!document.querySelector("#search").value){render();updateTicker();}else renderMorningBriefing();return;}
 lastFeedSnapshot=d.updated_at||"";headlineEvidence=readHeadlineEvidence(d);
 all=d.articles.map(a=>{let category=a.category==="World"?"International":a.category;const h=a.title||"";if(["U.S. News","Politics","Top Stories","International"].includes(category)){if(/\b(NFL|NBA|MLB|NHL|Premier League|Champions League|college football|Super Bowl)\b/i.test(h))category="Sports";else if(/\b(British (?:PM|prime minister|government|parliament)|UK (?:PM|prime minister|government|parliament)|Keir Starmer|Downing Street|Canadian prime minister|French president|German chancellor|Australian prime minister)\b/i.test(h)&&!/\b(U\.S\. Congress|US Congress|White House)\b/i.test(h))category="International";}return {...a,category,link:safeExternalURL(a.link),image:safeExternalURL(a.image)};});
 if(d.updated_at)document.querySelector("#updated").textContent="UPDATED "+fmt(d.updated_at).toUpperCase();lastFeedCheck=Date.now();if(active==="All"&&!document.querySelector("#search").value){render();updateTicker();}renderLocalNews();
 }catch(e){}finally{feedRefreshing=false;if(active==="All"&&!document.querySelector("#search").value&&(Date.now()-lastNewsRender>=5*60000||lastHeadlineSlot!==headlineSlot(Date.now()))){render();updateTicker();}}
}
setInterval(refreshOpenHomepage,60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&active==="All"&&!document.querySelector("#search").value){render();lastFeedCheck=0;refreshOpenHomepage();}});
function marketSparkline(q){
 const v=Array.isArray(q.history)?q.history.filter(Number.isFinite):[];
 if(v.length<2)return '<span style="color:#64748b;font-size:10px">—</span>';
 const lo=Math.min(...v),hi=Math.max(...v),range=hi-lo||1;
 const points=v.map((n,i)=>(2+i*66/(v.length-1)).toFixed(1)+","+(hi===lo?13:24-(n-lo)*22/range).toFixed(1)).join(" ");
 const color=v[v.length-1]>=v[0]?"#087638":"#c90024";
 return '<svg viewBox="0 0 70 26" width="58" height="23" role="img" aria-label="Recent daily price trend"><polyline points="'+points+'" fill="none" stroke="'+color+'" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
const LOCAL_NEWS_MAX_AGE=24*60*60*1000;
let localExpiryTimer;
function isFreshLocalNews(article,now=Date.now()){
 const published=time(article);
 return published>0&&published<=now&&now-published<LOCAL_NEWS_MAX_AGE;
}
function renderLocalNews(){
 const select=document.querySelector("#local-area"),list=document.querySelector("#local-list");
 if(!select||!list)return;
 clearTimeout(localExpiryTimer);
 const now=Date.now();
 const rows=all.filter(a=>a.category==="Local:"+select.value&&isFreshLocalNews(a,now)&&notFeatured(a)).sort((a,b)=>time(b)-time(a));
 const visible=uniqueStories(rows).slice(0,4);
 list.innerHTML=visible.map(a=>'<li>'+safeHeadline(a)+'<small>'+esc(a.source)+' · '+esc(new Date(time(a)).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))+'</small></li>').join("")||"<li>No local headlines published in the past 24 hours. Check back after the next refresh.</li>";
 if(visible.length){
  const expires=Math.min(...visible.map(a=>time(a)+LOCAL_NEWS_MAX_AGE));
  localExpiryTimer=setTimeout(renderLocalNews,Math.max(1,expires-Date.now()));
 }
}
function renderSidebar(){
 const select=document.querySelector("#local-area");
 select.addEventListener("change",renderLocalNews);renderLocalNews();
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)renderLocalNews();});
 fetch("data/markets.json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{document.querySelector("#market-time").textContent="Latest available quotes · 7 daily observations where available · "+new Date(d.updated_at).toLocaleString();document.querySelector("#market-strip").innerHTML="<strong>MARKETS:</strong>"+d.quotes.map(q=>'<span><b>'+esc(q.name)+'</b> '+Number(q.price).toLocaleString("en-US",{maximumFractionDigits:2})+' <b class="'+(q.change>=0?"market-up":"market-down")+'">'+(q.change>=0?"+":"")+Number(q.change).toFixed(2)+'%</b></span>').join("");document.querySelector("#market-list").innerHTML=d.quotes.map(q=>'<tr><th>'+esc(q.name)+'</th><td>'+Number(q.price).toLocaleString("en-US",{maximumFractionDigits:2})+'</td><td style="padding:3px 1px">'+marketSparkline(q)+'</td><td class="'+(q.change>=0?"market-up":"market-down")+'">'+(q.change>=0?"+":"")+Number(q.change).toFixed(2)+'%</td></tr>').join("");renderBusinessTicker(d.quotes);if(!d.quotes.length)throw Error();}).catch(()=>{document.querySelector("#market-time").textContent="Quotes temporarily unavailable";document.querySelector("#business-track").textContent="Market quotes temporarily unavailable";});
}

function renderBusinessTicker(quotes){
 const track=document.querySelector("#business-track");
 if(!quotes.length){track.textContent="Market quotes temporarily unavailable";return;}
 const items=quotes.map(q=>'<span class="business-quote"><strong>'+esc(q.name)+'</strong>'+marketSparkline(q)+'<b>'+Number(q.price).toLocaleString("en-US",{maximumFractionDigits:2})+'</b><b class="'+(q.change>=0?"market-up":"market-down")+'">'+(q.change>=0?"+":"")+Number(q.change).toFixed(2)+'%</b></span>').join("");
 const group=items.repeat(3);
 track.innerHTML='<div class="business-group">'+group+'</div><div class="business-group" aria-hidden="true">'+group+'</div>';
 track.classList.add("ready");
}
document.querySelector("#business-pause").addEventListener("click",()=>{
 const el=document.querySelector("#business-ticker"),b=document.querySelector("#business-pause"),paused=el.classList.toggle("paused");
 b.textContent=paused?"▶":"Ⅱ";b.setAttribute("aria-pressed",String(paused));b.setAttribute("aria-label",paused?"Resume market ticker":"Pause market ticker");b.blur();
});

// Replace failed story images with the existing branded fallback.
document.addEventListener("error",event=>{const img=event.target;if(!(img instanceof HTMLImageElement))return;const box=img.closest(".story-image");if(!box)return;const category=box.closest("article")?.querySelector(".category")?.textContent||"NEWS";box.classList.remove("has-image");box.classList.add("no-image");box.innerHTML=`<div class="image-placeholder"><span>THE REPORTERS</span><small>${esc(category)}</small></div>`;},true);

function showCoverStory(){
 if(active!=="All"||document.hidden)return;
 try{if(sessionStorage.getItem("reporters-cover-seen"))return;}catch(e){}
 const dialog=document.querySelector("#cover-story");if(!dialog||typeof dialog.showModal!=="function")return;
 const age=a=>(Date.now()-time(a))/3600000;
 const domestic=a=>["U.S. News","Politics","Top Stories"].includes(a.category)||(["Business","Health","Technology"].includes(a.category)&&/\b(U\.S\.|US|American|America|Federal Reserve|Congress|White House)\b/i.test(a.title));
 const exceptional=a=>a.category==="International"&&/\b(U\.S\.|US|American|White House|Trump)\b/i.test(a.title)&&/\b(war|attack|ceasefire|treaty|sanctions|emergency|invasion)\b/i.test(a.title);
 const rows=all.filter(a=>notFeatured(a)&&(domestic(a)||exceptional(a))&&age(a)>=-0.083&&age(a)<=12&&/^https?:\/\//i.test(a.link||"")&&leadPhoto(a)&&!homepagePenalty(a)&&a.title&&a.title.length<=150&&!/^(first thing|morning briefing|evening briefing|daily briefing|news roundup|takeaways)\b/i.test(a.title)).sort((a,b)=>(leadScore(b)+(domestic(b)?55:0)-age(b)*7)-(leadScore(a)+(domestic(a)?55:0)-age(a)*7));
 const photo=document.querySelector("#cover-photo");let index=0,timer,fadeTimer,stopped=false;
 function close(){stopped=true;clearTimeout(timer);clearTimeout(fadeTimer);if(dialog.open)dialog.close();}
 dialog.addEventListener("close",()=>{stopped=true;clearTimeout(timer);clearTimeout(fadeTimer);});
 document.querySelector("#cover-close").onclick=close;document.querySelector("#cover-link").onclick=close;
 dialog.addEventListener("click",e=>{if(e.target===dialog)close();});
 function next(){if(stopped||index>=Math.min(rows.length,5))return;const a=rows[index++];photo.onload=()=>{if(photo.naturalWidth<480||photo.naturalHeight<250){next();return;}if(stopped||active!=="All"||document.hidden||document.querySelector("#search").value.trim())return;document.querySelector("#cover-title").textContent=a.title;document.querySelector("#cover-source").textContent=a.source+" · Read the story";document.querySelector("#cover-link").href=a.link;dialog.showModal();try{sessionStorage.setItem("reporters-cover-seen","1");}catch(e){}timer=setTimeout(()=>{dialog.classList.add("cover-fade");fadeTimer=setTimeout(close,250);},4750);};photo.onerror=next;photo.src=a.image;}
 next();
}


/* Congressional trading disclosures: prominent money figures and compact mobile layout. */
(()=>{const card=document.getElementById("politics-trading-preview");if(!card)return;
const body=card.querySelector(".pt-body"),note=card.querySelector(".pt-note");if(!body||!note)return;
const css=document.createElement("style");css.textContent=`
#politics-trading-preview .ct-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:13px}
#politics-trading-preview .ct-tabs button{font:inherit;font-size:12px;font-weight:700;min-height:32px;padding:6px 4px;border:1px solid #becfdf;border-radius:3px;background:#f6f9fc;color:#102f50;cursor:pointer}
#politics-trading-preview .ct-tabs button[aria-pressed=true]{background:#e3b665;color:#102f50;border-color:#e3b665}
#politics-trading-preview .ct-label{font-size:11px;line-height:1.3;text-transform:uppercase;letter-spacing:.055em;color:#d5e4f2;font-weight:bold}
#politics-trading-preview .ct-hero{display:block;color:#f5cf83;font-size:clamp(25px,4.5vw,34px)!important;font-weight:800;line-height:1.12;margin:4px 0 3px;letter-spacing:-.025em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#politics-trading-preview .ct-hero.ct-range{font-size:clamp(19px,4.2vw,28px)!important;letter-spacing:-.035em}
#politics-trading-preview .ct-date{margin-top:6px;color:#d5e4f2;font-size:11px;line-height:1.5}
#politics-trading-preview .ct-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 10px}
#politics-trading-preview .ct-stat{border-top:1px solid #607c96;border-bottom:1px solid #607c96;padding:7px 0}
#politics-trading-preview .ct-stat b{display:block;font-size:21px;line-height:1.2;color:#fff;font-variant-numeric:tabular-nums}
#politics-trading-preview .ct-stat small{display:block;color:#d5e4f2;font-size:11px;line-height:1.4}
#politics-trading-preview .ct-list{margin-top:9px}
#politics-trading-preview .ct-list h3{font:700 12px Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#d5e4f2;margin:0 0 2px}
#politics-trading-preview .ct-leader{padding:6px 0;border-bottom:1px solid #456480}
#politics-trading-preview .ct-leader-head{display:flex;justify-content:space-between;gap:8px;font-size:13px;font-weight:700;line-height:1.4}
#politics-trading-preview .ct-leader-head span:last-child{white-space:nowrap;color:#f5cf83;font-variant-numeric:tabular-nums}
#politics-trading-preview .ct-leader small{font-size:11px;color:#d5e4f2;line-height:1.4;display:block}
#politics-trading-preview .ct-leader a{color:#ffdb91;text-decoration:underline}
#politics-trading-preview .ct-meta{margin-top:8px;color:#d5e4f2;font-size:11px;line-height:1.4}
#politics-trading-preview .pt-note{line-height:1.5}
#politics-trading-preview .pt-note a{color:#17365c;text-decoration:underline}
#politics-trading-preview .pt-note details{margin-top:4px}
#politics-trading-preview .pt-note summary{font-weight:700;color:#17365c;cursor:pointer}
#politics-trading-preview .pt-note p{margin:4px 0}
`;document.head.append(css);
const add=(p,tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;p.append(e);return e};
const link=(p,label,url)=>{const a=add(p,"a",label);a.href=url;a.rel="noopener";return a};
const fmt=n=>Number(n).toLocaleString("en-US");
const cash=n=>"$"+Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(n);
const exactCash=n=>"$"+fmt(n);
const range=(lo,hi,format)=>format(lo)+(hi==null?"+":" – "+format(hi));
const status=(d,other)=>{const s=d?.refresh||other?.refresh;if(!s)return "";return (s.status==="ok"?"Source checked ":s.status==="retained"?"Refresh failed; retained data from ":s.status==="seed"?"Source-reviewed snapshot ":"Source check ")+(s.last_success||s.last_attempt||"").slice(0,10)};
const valid=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
const date=s=>typeof s==="string"?s:"";
function stat(parent,n,label){const box=add(parent,"div",undefined,"ct-stat");add(box,"b",fmt(n));add(box,"small",label)}
function leaders(parent,items,rolling){if(!items?.length)return;const list=add(parent,"div",undefined,"ct-list");add(list,"h3","Most active by reported transactions");for(const m of items){const row=add(list,"div",undefined,"ct-leader"),head=add(row,"div",undefined,"ct-leader-head");add(head,"span",m.name);add(head,"span",fmt(m.count)+" trades");if(rolling&&valid(m.low)){const l=add(row,"small",range(m.low,m.high,exactCash));if(m.filing&&/^https:\/\/(disclosures-clerk\.house\.gov|efdsearch\.senate\.gov)\//.test(m.filing)){l.append(" · ");link(l,"Filing",m.filing)}}}}
function render(d){
 const y=valid(d.ytd?.low)&&valid(d.ytd?.count)?d.ytd:null;
 const r=valid(d.rolling?.total?.low)&&valid(d.rolling?.total?.count)?d.rolling:null;
 body.replaceChildren();note.replaceChildren();
 if(!y&&!r){add(body,"strong","Verified data temporarily unavailable");add(body,"small","See official congressional disclosure sources.");link(note,"House filings","https://disclosures-clerk.house.gov/FinancialDisclosure");note.append(" · ");link(note,"Senate filings","https://efdsearch.senate.gov/search/");return}
 const tabs=add(body,"div",undefined,"ct-tabs"),content=add(body,"div");
 const views=[];
 if(y)views.push({label:y.year+" YTD",source:y,draw:()=>{
   add(content,"div","Minimum disclosed trading value","ct-label");
   add(content,"strong",cash(y.low)+"+","ct-hero");
   add(content,"small","At least "+cash(y.low)+" · published lower bound");
   add(content,"div","Trades made in "+y.year+" · filings through "+date(y.end),"ct-date");
   const stats=add(content,"div",undefined,"ct-stats");stat(stats,y.count,"Reported transactions");stat(stats,y.members,"Reporting members");
   if(y.months?.length){const detail=add(content,"details",undefined,"ct-meta");add(detail,"summary","Monthly transaction counts");const chart=add(detail,"div");chart.setAttribute("role","img");chart.setAttribute("aria-label",y.months.map(m=>m.month+": "+fmt(m.count)+" trades").join("; "));chart.style.cssText="display:flex;align-items:end;gap:3px;height:45px;margin:8px 0";const max=Math.max(...y.months.map(m=>m.count),1);for(const m of y.months){const bar=add(chart,"span");bar.title=m.month+": "+fmt(m.count);bar.style.cssText="flex:1;min-width:2px;background:#e3b665;height:"+Math.max(1,m.count/max*100)+"%";}}
   leaders(content,y.most_active,false);
   add(content,"div",status(y,d),"ct-meta");
 }});
 if(r)views.push({label:"Rolling 12 months",source:r,draw:()=>{
   add(content,"div","Disclosed stock & option trading range","ct-label");
   add(content,"strong",range(r.total.low,r.total.high,cash),"ct-hero ct-range");
   add(content,"small",range(r.total.low,r.total.high,exactCash));
   add(content,"div",date(r.start)+" – "+date(r.end)+" · latest filing "+date(r.latest_filing),"ct-date");
   const stats=add(content,"div",undefined,"ct-stats");stat(stats,r.total.count,"Captured transactions");
   const second=add(stats,"div",undefined,"ct-stat");add(second,"b","2");add(second,"small","Chambers covered");
   leaders(content,r.most_active,true);add(content,"div",status(r,d),"ct-meta");
 }});
 function choose(i){
  const view=views[i];content.replaceChildren();view.draw();[...tabs.children].forEach((b,k)=>b.setAttribute("aria-pressed",String(i===k)));
  note.replaceChildren();const src=view.source;if(src.source&&/^https:\/\//.test(src.source)){link(note,src.source_name?.split(" (")[0]||"Data source",src.source);note.append(" · ")}
  link(note,"House filings","https://disclosures-clerk.house.gov/FinancialDisclosure");note.append(" · ");link(note,"Senate filings","https://efdsearch.senate.gov/search/");
  const details=add(note,"details");add(details,"summary","Coverage and methodology");add(details,"p","Official reports disclose dollar ranges, not exact trade amounts. Values are trading volume, not profits. The year-to-date minimum is rounded by its source; the rolling range sums reported bounds. These two feeds cover different security types and may have different coverage.");add(details,"p",src.coverage||"Reporting is subject to filing delays and amendments.");
 }
 views.forEach((v,i)=>{const b=add(tabs,"button",v.label);b.type="button";b.onclick=()=>choose(i)});choose(0);
}
body.replaceChildren();add(body,"strong","Checking congressional disclosures…");
fetch("/data/congress-trading.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(render).catch(()=>{body.replaceChildren();add(body,"strong","Disclosure data temporarily unavailable");add(body,"small","Check the source links below.")});
})();

/* Wealth Divide: render the same Fed snapshot used by Data Center. */
(()=>{
 const card=document.getElementById("wealth-divide");if(!card)return;
 const body=card.querySelector(".pt-body"),note=card.querySelector(".pt-note");
 if(!body||!note)return;
 const make=(p,t,txt)=>{const e=document.createElement(t);if(txt!==undefined)e.textContent=txt;p.append(e);return e};
 const svgNode=(p,t,attrs,txt)=>{const e=document.createElementNS("http://www.w3.org/2000/svg",t);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt!==undefined)e.textContent=txt;p.append(e);return e};
 const link=(p,label,id)=>{const a=make(p,"a",label);a.href="https://fred.stlouisfed.org/series/"+id;a.target="_blank";a.rel="noopener";return a};
 const ids=["WFRBST01134","WFRBSB50215","WFRBLT01026","WFRBLB50107"];
 const pct=n=>n.toFixed(1)+"%";
 const quarter=d=>"Q"+(1+Math.floor((Number(d.slice(5,7))-1)/3))+" "+d.slice(0,4);
 const pointMap=(entry,share)=>new Map((entry?.points||[]).filter(r=>Array.isArray(r)&&/^\d{4}-(01|04|07|10)-01$/.test(r[0])&&Number.isFinite(r[1])&&(share?r[1]>=0&&r[1]<=100:r[1]>=0)));
 function render(d){
  const [top,bottom,topDollars,bottomDollars]=ids.map((id,i)=>pointMap(d[id],i<2));
  const latest=[...top.keys()].sort().at(-1),bottomDate=[...bottom.keys()].sort().at(-1);
  if(!latest)throw Error("No verified top 1% wealth data");
  const t=top.get(latest),b=bottom.get(latest);
  if(Number.isFinite(b)&&t+b>100)throw Error("Invalid wealth shares");
  body.replaceChildren();note.replaceChildren();
  make(body,"small","Share of household net worth owned by richest 1%");
  const headline=make(body,"div");headline.className="pt-top";const lead=make(headline,"div");make(lead,"strong",pct(t));make(lead,"small","Richest 1% · "+quarter(latest));
  const chart=svgNode(body,"svg",{class:"history-chart",viewBox:"0 0 355 160",width:"100%",role:"img","aria-label":"Historical quarterly wealth shares, "+quarter(latest)});
  const first="2007-01-01",s=Date.parse(first),e=Date.parse(latest),xp=d=>32+310*(Date.parse(d)-s)/Math.max(1,e-s),yp=v=>134-2.8*v;
  const bands=[["2007-01-01","2009-01-01","Bush","#f9d9dc","#a51025"],["2009-01-01","2017-01-01","Obama","#dbeafe","#1755a5"],["2017-01-01","2021-01-01","Trump","#f9d9dc","#a51025"],["2021-01-01","2025-01-01","Biden","#dbeafe","#1755a5"],["2025-01-01","2029-01-01","Trump","#f9d9dc","#a51025"]];
  for(const [a,z,label,fill,color] of bands){if(a>latest)continue;const x=xp(a),end=xp(z>latest?latest:z);if(end<=x)continue;svgNode(chart,"rect",{x,y:22,width:end-x,height:112,fill});if(end-x>=22)svgNode(chart,"text",{x:(x+end)/2,y:14,"text-anchor":"middle","font-size":9,fill:color},label)}
  for(const n of [0,10,20,30,40]){const y=yp(n);svgNode(chart,"line",{x1:32,x2:342,y1:y,y2:y,stroke:"#94a3b8",opacity:.45});svgNode(chart,"text",{x:27,y:y+3,"text-anchor":"end","font-size":9,fill:"#526477"},n+"%")}
  for(const [series,c] of [[top,"#17365c"],[bottom,"#a51025"]]){
   const rows=[...series].filter(([k,v])=>k>=first&&k<=latest).sort((a,b)=>a[0].localeCompare(b[0]));
   if(!rows.length)continue;const points=rows.map(([date,v])=>xp(date).toFixed(2)+","+yp(v).toFixed(2)).join(" ");
   if(rows.length>1)svgNode(chart,"polyline",{class:"history-line",pathLength:1,points,fill:"none",stroke:c,"stroke-width":2.6,"stroke-linejoin":"round"});
   const [date,v]=rows.at(-1);svgNode(chart,"circle",{cx:xp(date),cy:yp(v),r:3,fill:c});
  }
  const endYear=Number(latest.slice(0,4));const years=[2007,2014,2017,2021].filter(y=>y<endYear-1);years.push(endYear);
  for(const y of [...new Set(years)]){const date=y===endYear?latest:y+"-01-01";svgNode(chart,"text",{x:xp(date),y:151,"text-anchor":"middle","font-size":9,fill:"#526477"},String(y))}
  make(body,"small","Top 1% (navy) · Bottom 50% (red) · quarterly");
  if(Number.isFinite(b)){
   const middle=100-t-b;
   const bar=make(body,"div");bar.style.cssText="display:flex;height:10px;background:#9bbbd8;margin:8px 0";bar.setAttribute("role","img");bar.setAttribute("aria-label","Top 1% "+pct(t)+", middle 49% "+pct(middle)+", bottom 50% "+pct(b));
   for(const [val,color] of [[t,"#e3b665"],[middle,"#9bbbd8"],[b,"white"]])make(bar,"span").style.cssText="width:"+val+"%;background:"+color;
  }
  const totals=make(body,"div");totals.style.cssText="display:flex;justify-content:space-between;gap:8px";
  function block(label,share,amount,right){const box=make(totals,"div");if(right)box.style.textAlign="right";const name=make(box,"small",label);if(!right)name.style.color="#e3b665";const val=make(box,"b",Number.isFinite(share)?pct(share):"Unavailable");val.style.cssText="font-size:19px;"+(!right?"color:#e3b665":"");if(Number.isFinite(amount))make(box,"small","$"+(amount/1000000).toFixed(2)+" trillion");else make(box,"small","Same-quarter dollars unavailable")}
  block("RICHEST 1%",t,topDollars.get(latest),false);block("BOTTOM 50%",b,bottomDollars.get(latest),true);
  if(!Number.isFinite(b)&&bottomDate)make(body,"small","Bottom 50% data not yet reported for "+quarter(latest)+".");
  link(note,"Federal Reserve · "+quarter(latest),ids[0]);note.append(" · ");link(note,"Bottom 50% source",ids[1]);note.append(" · ");link(note,"Dollar values",ids[2]);note.append(" / ");link(note,"Bottom 50% dollars",ids[3]);
  const checks=ids.slice(0,2).map(id=>d[id]?.refresh);if(checks.some(r=>r?.status==="retained"))make(body,"small","Source refresh incomplete; retained observations.");
 }
 fetch("/data/data-center.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(render).catch(()=>{body.replaceChildren();make(body,"small","Current Federal Reserve wealth data temporarily unavailable.");});
})();


