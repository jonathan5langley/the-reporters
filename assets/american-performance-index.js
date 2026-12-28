(()=>{"use strict";
const bounds={m:["1994-01-01","2001-01-01","2009-01-01","2017-01-01","2021-01-01","2025-01-01","2027-01-01"],q:["1993-10-01","2000-10-01","2008-10-01","2016-10-01","2020-10-01","2024-10-01","2026-10-01"],a:["1993-01-01","2000-01-01","2008-01-01","2016-01-01","2020-01-01","2024-01-01","2026-01-01"]};
const parties=["D","R","D","R","D","R"], terms=["Clinton","G.W. Bush","Obama","Trump I","Biden","Trump II"];
const years=(a,b)=>((+b.slice(0,4)-+a.slice(0,4))*12+(+b.slice(5,7)-+a.slice(5,7)))/12;
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
function calculate(spec,live){
 const out=spec.metrics.map(m=>{
  const raw=spec.extra[m.id]||live[m.id]?.points||[];
  const cpi=new Map(live.CPIAUCSL?.points||[]);
  const p=raw.filter(x=>Number.isFinite(x[1])&&(!m.deflate||cpi.get(x[0])>0)).map(([d,v])=>[d,m.deflate?v/cpi.get(d):v]).sort((a,b)=>a[0].localeCompare(b[0]));
  const map=new Map(p), b=bounds[m.freq], seg=[];
  for(let i=0;i<6&&p.length;i++){
   const start=b[i]<p[0][0]?p[0][0]:b[i], end=b[i+1]>p.at(-1)[0]?p.at(-1)[0]:b[i+1];
   if(end<=start||!map.has(start)||!map.has(end))continue;
   const x=map.get(start),y=map.get(end),t=years(start,end);
   if(t<=0||((m.method==="growth"||m.method==="target")&&(x<=0||y<=0)))continue;
   seg.push({party:parties[i],term:terms[i],start,end,t,change:m.method==="diff"?y-x:Math.log(y/x)*100,x,y});
  }
  const agg=party=>{let a=seg.filter(s=>s.party===party),t=a.reduce((s,v)=>s+v.t,0); if(!t)return null;let rate=a.reduce((s,v)=>s+v.change,0)/t;return {rate:m.method==="diff"?rate:100*Math.expm1(rate/100),t};};
  const D=agg("D"),R=agg("R"),benefit=a=>m.method==="target"?-Math.abs(a.rate-2):m.dir*a.rate;
  const delta=D&&R?benefit(D)-benefit(R):null;
  const winner=delta===null?null:Math.abs(delta)<(m.unit==="index"?0.0001:0.01)?"T":delta>0?"D":"R";
  return {...m,D,R,winner,seg,first:p[0]?.[0],last:p.at(-1)?.[0]};
 });
 const cats=[...new Set(out.map(m=>m.category))].map(name=>{let metrics=out.filter(m=>m.category===name),valid=metrics.filter(m=>m.winner),d=valid.filter(m=>m.winner==="D").length,r=valid.filter(m=>m.winner==="R").length,t=valid.filter(m=>m.winner==="T").length;return {name,metrics,d,r,t,score:valid.length?(d+t/2)/valid.length:null};});
 const valid=cats.filter(c=>c.score!==null), d=valid.filter(c=>c.score>.5).length,r=valid.filter(c=>c.score<.5).length;
 return {out,cats,score:valid.length?100*mean(valid.map(c=>c.score)):null,d,r,t:valid.length-d-r,valid:out.filter(m=>m.winner).length};
}
if(typeof module!=="undefined"&&module.exports){module.exports=calculate;return;}
const el=document.getElementById("american-performance-index");if(!el)return;
const politics=el.dataset.placement==="politics";
if(politics){const heading=document.getElementById("section-title"), search=document.getElementById("search");const show=()=>{el.hidden=!(heading?.textContent.trim()==="Politics"&&!search?.value);};if(heading)new MutationObserver(show).observe(heading,{childList:true,subtree:true,characterData:true});search?.addEventListener("input",show);show();}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=(v,n=2)=>v==null?"—":(v>0?"+":"")+v.toFixed(n);
const pct=v=>v.toFixed(1);
const result=(m,p)=>m[p]?num(m[p].rate)+" "+m.unit:"—";
Promise.all([fetch("/data/american-performance-index.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("index");return r.json()}),fetch("/data/data-center.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("data");return r.json()})]).then(([spec,data])=>{
 const calc=calculate(spec,data);if(calc.score===null)throw Error("No data");
 const ds=calc.score,rs=100-ds,catCount=calc.cats.filter(c=>c.score!==null).length;
 el.innerHTML='<div class="api-head"><div><div class="api-kicker">THE REPORTERS · DATA CENTER</div><h2>American Performance Index</h2><p>National outcomes under Democratic and Republican presidents · 1994–2026 YTD</p></div><span class="api-count">'+calc.valid+' indicators · '+catCount+' categories</span></div><div class="api-body"><div class="api-scorecards"><div class="api-party api-dem"><div class="api-party-label">DEMOCRATIC</div><strong>'+pct(ds)+'%</strong><span>'+calc.d+' '+(calc.d===1?'category lead':'category leads')+'</span></div><div class="api-party api-rep"><div class="api-party-label">REPUBLICAN</div><strong>'+pct(rs)+'%</strong><span>'+calc.r+' '+(calc.r===1?'category lead':'category leads')+'</span></div></div><div class="api-bar" role="img" aria-label="Democratic '+pct(ds)+' percent, Republican '+pct(rs)+' percent"><i style="width:'+ds+'%"></i><i style="width:'+rs+'%"></i></div><div class="api-score-note">Equal-weighted category shares of indicator wins'+(calc.t?' · '+calc.t+' tied '+(calc.t===1?'category':'categories'):'')+' · not a causal rating</div><div class="api-menu"><label for="api-detail">Explore the results</label><select id="api-detail"><option value="">Category overview</option>'+calc.cats.map((c,i)=>'<option value="'+i+'">'+esc(c.name)+'</option>').join("")+'<option value="all">All indicators and sources</option></select></div><div class="api-detail" aria-live="polite"></div><details class="api-method"><summary>Methodology, coverage & sources</summary><p>Each indicator compares the time-weighted annualized change during presidential-party periods. Level measures use compounded growth; rates use percentage-point or index changes per year. Inflation uses distance from a 2% CPI reference. The better outcome earns one win (ties split, including annualized differences under 0.01 unit or 0.0001 index unit); categories have equal overall weight regardless of indicator count. Scores are shares of wins, not magnitudes, probabilities or grades out of 100.</p><p>Monthly boundaries use January observations; quarterly and annual boundaries use the preceding Q4 or calendar year, respectively. The 1993 baseline measures changes from 1994 onward. Partial histories use available endpoints without extrapolation. Latest observations vary by source, some ending in 2024 or 2025; 2026 is incomplete. Coverage years by party are listed below each observation. A party is assigned by the presidency, not Congress. Starting conditions, global shocks, lagged effects and Congress influence outcomes, so comparisons cannot establish policy causation. Categories and weights are editorial choices. Education and other outcomes are not yet represented; this is a starting index, not an exhaustive measure of national welfare.</p><p>Data Center series refresh with the site; supplemental sources checked '+esc(spec.checked)+'. Select any category to see source links, numbers and coverage. V-Dem v16 data via Pew Research Center, CC BY-SA 4.0.</p></details></div>';
 // Politics is the compact preview. Leave the complete interactive index in Data Center.
 if(politics){
  el.querySelector(".api-menu")?.remove();
  el.querySelector(".api-detail")?.remove();
  const method=el.querySelector(".api-method");
  if(method){method.innerHTML='<summary>Methodology & sources</summary><p>Scores are equal-weighted shares of indicator wins, not causal ratings. <a href="/data-center/#american-performance-index">Full results, coverage and sources in the Data Center.</a></p>';}
  return;
 }
 const detail=el.querySelector(".api-detail"),select=el.querySelector("select");
 const show=()=>{const val=select.value;if(val===""){detail.innerHTML='<div class="api-categories">'+calc.cats.map((c,i)=>'<button type="button" data-cat="'+i+'" class="api-category"><span>'+esc(c.name)+'</span><span class="api-cat-result"><b class="api-d">'+c.d+'</b> – <b class="api-r">'+c.r+'</b>'+(c.t?' · '+c.t+' tie':'')+'</span></button>').join("")+'</div>';detail.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{select.value=b.dataset.cat;show()}));return;}
 const cats=val==="all"?calc.cats:[calc.cats[+val]];detail.innerHTML=cats.map(c=>'<section class="api-group"><h3>'+esc(c.name)+'</h3><div class="api-table-wrap"><table><thead><tr><th>Indicator (annual change)</th><th class="api-d">Democratic</th><th class="api-r">Republican</th><th>Lead</th></tr></thead><tbody>'+c.metrics.map(m=>'<tr><td><a href="'+esc(m.source)+'" target="_blank" rel="noopener noreferrer">'+esc(m.label)+'</a><small>'+esc(m.seg[0]?.start||m.first)+' → '+esc(m.seg.at(-1)?.end||m.last)+(m.note?' · '+esc(m.note):'')+'</small><details><summary>Term observations</summary>'+m.seg.map(s=>'<small>'+esc(s.term)+': '+esc(s.start)+' to '+esc(s.end)+' · '+num(m.method==="diff"?s.change/s.t:100*Math.expm1(s.change/s.t/100))+' '+esc(m.unit)+'/yr</small>').join("")+(spec.additionalSources?.[m.id]||[]).map(u=>'<small><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Additional source</a></small>').join("")+'</details></td><td>'+esc(result(m,"D"))+'<small>'+(m.D?m.D.t.toFixed(1)+' yrs':'No coverage')+'</small></td><td>'+esc(result(m,"R"))+'<small>'+(m.R?m.R.t.toFixed(1)+' yrs':'No coverage')+'</small></td><td class="api-'+(m.winner==="D"?"d":m.winner==="R"?"r":"neutral")+'">'+(m.winner==="D"?"D":m.winner==="R"?"R":m.winner==="T"?"Tie":"N/A")+'</td></tr>').join("")+'</tbody></table></div></section>').join("");};select.addEventListener("change",show);show();
}).catch(()=>{el.innerHTML='<div class="api-head"><h2>American Performance Index</h2></div><div class="api-body">Data temporarily unavailable. Please refresh to retry.</div>';});
})();