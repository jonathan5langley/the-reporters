const CATS=["U.S. News","Politics","World","Business","Technology","Health","Entertainment","Sports"];
let all=[],active="All";
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=d=>{if(!d)return "Date unavailable";const x=new Date(d);return isNaN(x)?"Date unavailable":x.toLocaleString(undefined,{month:"short",day:"numeric",year:"numeric"})};
function card(a,lead=false){return `<article class="${lead?"lead-card":"story-card"}"><div class="story-image">${a.image?`<img loading="lazy" src="${esc(a.image)}" alt="">`:"THE REPORTERS"}</div><div class="story-body"><div class="category">${esc(a.category)}</div><h2 class="story-title"><a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a></h2>${lead?`<p class="story-summary">${esc(a.summary||"Read the original report from "+a.source+".")}</p>`:""}<div class="meta"><span>${esc(a.source)}</span><span>•</span><span>${fmt(a.published)}</span></div></div></article>`}
const publishedTime=a=>{const t=Date.parse(a.published||"");return Number.isFinite(t)?t:0};
function leadScore(a){
 const category=String(a.category||"");
 const weights={"Top Stories":92,"U.S. News":78,"Politics":75,"Business":66,"Health":64,"World":56,"Technology":48,"Entertainment":28,"Opinion":22,"Sports":-100};
 let score=weights[category]??35;
 const headline=String(a.title||"").toLowerCase();
 const summary=String(a.summary||"").toLowerCase();
 const text=headline+" "+summary;
 const major=[/president|white house|trump|biden|congress|senate|supreme court|federal court|governor|election|vote|voting|campaign|cabinet|administration/,/war |war:|invasion|missile|airstrike|ceasefire|terror|hostage|military|troops|nuclear/,/shooting|shot dead|killed|dead|death|murder|homicide|massacre|attack|explosion|bombing|crash|disaster|wildfire|hurricane|flood|tornado/,/investigation|indictment|charged|arrested|verdict|ruling|lawsuit|convicted|sentenced|resigns|resignation|impeach/,/inflation|interest rates|federal reserve|fed |tariff|trade war|recession|unemployment|layoffs|bankruptcy|economic crisis|government shutdown/];
 major.forEach((re,i)=>{if(re.test(text))score += [15,12,14,11,9][i]});
 if(/breaking|urgent|exclusive|major development/.test(headline))score+=5;
 if(/live updates|live:|what to know|how to watch|preview|recap|highlights|box score|schedule|prediction/.test(headline))score-=14;
 if(category==="World"&&!/united states|u\.s\.|american|washington|white house|trump|canada|mexico/.test(text))score-=8;
 const ageHours=Math.max(0,(Date.now()-publishedTime(a))/3600000);
 score-=Math.min(24,ageHours*0.8);
 return score;
}
function render(){
 const q=document.querySelector("#search").value.toLowerCase();
 let rows=all.filter(a=>(active==="All"||a.category===active)&&(`${a.title} ${a.source} ${a.summary||""}`).toLowerCase().includes(q));
 const sort=document.querySelector("#sort").value;
 if(sort==="source")rows.sort((a,b)=>a.source.localeCompare(b.source));
 else rows.sort((a,b)=>publishedTime(b)-publishedTime(a));
 let leads=rows.slice(0,3),rest=rows.slice(3);
 if(active==="All"&&sort!=="source"&&q===""){
  const eligible=rows.filter(a=>a.category!=="Sports"&&a.category!=="Opinion"&&(Date.now()-publishedTime(a))<72*3600000);
  leads=eligible.slice().sort((a,b)=>leadScore(b)-leadScore(a)).slice(0,3);
  const leadKeys=new Set(leads.map(a=>a.link||a.title));
  rest=rows.filter(a=>!leadKeys.has(a.link||a.title));
 }
 document.querySelector("#section-title").textContent=active==="All"?"Top Stories":active;
 document.querySelector("#count").textContent=`${rows.length} HEADLINES`;
 document.querySelector("#lead").innerHTML=leads.length?leads.map(a=>card(a,true)).join(""):`<div class="empty">No matching headlines yet. Try another section or search.</div>`;
 document.querySelector("#stories").innerHTML=rest.map(a=>card(a)).join("");
}
async function init(){try{const r=await fetch("data/articles.json",{cache:"no-store"});const d=await r.json();all=d.articles||[];if(d.updated_at)document.querySelector("#updated").textContent="UPDATED "+fmt(d.updated_at).toUpperCase();document.querySelector("#ticker").textContent=all.slice(0,5).map(a=>a.title).join("  •  ")||"Feed updates will appear here after the first scheduled collection.";document.querySelector("#source-list").innerHTML=[...new Set(all.map(a=>a.source))].sort().map(s=>`<span class="source-pill">${esc(s)}</span>`).join("");}catch(e){document.querySelector("#ticker").textContent="News feed data is not available yet."}render();}
document.querySelector("#nav").addEventListener("click",e=>{const b=e.target.closest("button[data-category]");if(!b)return;active=b.dataset.category;document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x===b));render();});
document.querySelector("#search").addEventListener("input",render);document.querySelector("#sort").addEventListener("change",render);init();