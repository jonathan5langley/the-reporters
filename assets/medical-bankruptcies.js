/* One national court-filing series and explicitly fixed-study scenarios for both pages. */
(function(){
"use strict";
const fmt=n=>n.toLocaleString("en-US");
const approx=(n,p)=>Math.round(n*p/1000)*1000;
function calc(n){return {low:approx(n,.18),high:approx(n,.26),contributed:approx(n,.585)}}
const validRow=r=>r&&/^\d{4}-(03-31|06-30|09-30|12-31)$/.test(r.end)&&Number.isInteger(r.filings)&&r.filings>0&&r.filings<10000000&&/^https:\/\/www\.uscourts\.gov\//.test(r.source);
function validate(d){
 if(d?.schema!==1||!Array.isArray(d.annual)||d.annual.length<11||!d.annual.every((r,i)=>validRow(r)&&r.end===(2016+i)+"-09-30")||!validRow(d.latest)||d.latest.end<d.annual.at(-1).end||d.latest.end>new Date().toISOString().slice(0,10)||d.assumptions?.primary_low!==.18||d.assumptions?.primary_high!==.26||d.assumptions?.expenses_contributed!==.585)throw Error("Invalid medical bankruptcy dataset");
 if(d.latest.end===d.annual.at(-1).end&&d.latest.filings!==d.annual.at(-1).filings)throw Error("Inconsistent latest observation");
 return d;
}
let promise;
function load(){return promise||(promise=fetch("/data/medical-bankruptcies.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("Court filings unavailable");return r.json()}).then(validate))}
function node(parent,tag,value,cls){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;parent.append(n);return n}
function link(parent,label,url){const a=node(parent,"a",label);a.href=url;return a}
function date(s){return new Date(s+"T12:00:00Z").toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"})}
function chart(rows){
 const first=+rows[0].end.slice(0,4),last=+rows.at(-1).end.slice(0,4),x=v=>54+(v-first+.5)/(last-first+1)*290;
 const top=Math.max(100000,Math.ceil(Math.max(...rows.map(r=>calc(r.filings).contributed))/100000)*100000);
 const y=v=>143-v/top*118,edge=v=>54+(v-first)/(last-first+1)*290;
 let s='<svg class="mb-chart" viewBox="0 0 355 165" role="img" aria-label="Annual estimated medical bankruptcy filings from '+first+' to '+last+'; background indicates presidents, not causation">';
 for(const [a,b,c] of [[2009,2017,"#dbeafe"],[2017,2021,"#f9d9dc"],[2021,2025,"#dbeafe"],[2025,2029,"#f9d9dc"],[2029,2033,"#edf0f3"]]){const l=Math.max(a,first),h=Math.min(b,last+1);if(h>l)s+='<rect x="'+edge(l)+'" y="25" width="'+(edge(h)-edge(l))+'" height="118" fill="'+c+'"/>'}
 for(let v=0;v<=top;v+=top/5)s+='<line x1="54" x2="344" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#a4b2c0" opacity=".5"/><text x="50" y="'+(y(v)+3)+'" text-anchor="end" font-size="8" fill="#526477">'+fmt(Math.round(v))+'</text>';
 const plot=k=>rows.map(r=>x(+r.end.slice(0,4))+','+y(calc(r.filings)[k]));
 s+='<polygon fill="#a51025" opacity=".15" points="'+plot("low").concat(plot("high").reverse()).join(" ")+'"/>';
 for(const [k,color] of [["low","#a51025"],["high","#a51025"],["contributed","#17365c"]]){s+='<polyline fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round" points="'+plot(k).join(" ")+'"/>';for(const r of rows)s+='<circle cx="'+x(+r.end.slice(0,4))+'" cy="'+y(calc(r.filings)[k])+'" r="2.2" fill="'+color+'"><title>'+r.end.slice(0,4)+' · '+k+': '+fmt(calc(r.filings)[k])+' estimated filings</title></circle>'}
 for(const yr of [first,...[2018,2020,2022,2024,2026,2028,2030,2032].filter(v=>v>first&&v<last),last].filter((v,i,a)=>a.indexOf(v)===i))s+='<text x="'+x(yr)+'" y="158" text-anchor="middle" font-size="9" fill="#526477">'+yr+'</text>';
 return s+'</svg>';
}
function render(card,d,start=2016){
 card.classList.add("medical-bankruptcy-card");card.replaceChildren();
 node(card,"small","HEALTH · THE REPORTERS DATA CENTER");node(card,"h2","America’s Medical Bankruptcy Crisis");
 if(!d){node(card,"p","Verified court filings are temporarily unavailable.");return}
 const last=d.latest,est=calc(last.filings);
 node(card,"small","12 months ending "+date(last.end));
 node(card,"div",fmt(est.low)+"–"+fmt(est.high),"mb-value");node(card,"small","Estimated filings where medical debt was the primary factor (18–26% scenario)");
 node(card,"div",fmt(est.contributed),"mb-stat");node(card,"small","Estimated filings with medical expenses contributing (58.5% scenario)");
 node(card,"div",fmt(last.filings),"mb-stat");node(card,"small","All nonbusiness bankruptcy filings (official count)");
 const rows=d.annual.filter(r=>+r.end.slice(0,4)>=start);
 if(rows.length){card.insertAdjacentHTML("beforeend",chart(rows));const key=node(card,"div",undefined,"mb-key");for(const [label,cls] of [["Primary cause range","mb-range"],["Expenses contributed",""]]){const sp=node(key,"span");node(sp,"i",undefined,cls);sp.append(label)}node(card,"small","Annual periods ending September 30; presidential shading identifies the administration at the period end, not causation. Latest rolling period shown separately above.");}
 else node(card,"small","No annual observations in the selected history range.");
 node(card,"p","Estimates, not measured annual causes. Fixed historical study percentages applied to official filing totals; rounded to the nearest 1,000. Cases can include joint filers; these are not unique people. Categories overlap and must not be added.");
 const details=node(card,"details");node(details,"summary","Annual raw counts and methodology");
 const wrap=node(details,"div",undefined,"mb-table-wrap"),table=node(wrap,"table"),thead=node(table,"thead"),head=node(thead,"tr");for(const h of ["Year ending Sep. 30","All filings (actual)","Primary cause (est.)","Expenses contributed (est.)"])node(head,"th",h);
 const body=node(table,"tbody");for(const r of rows){const a=calc(r.filings),tr=node(body,"tr");for(const v of [r.end.slice(0,4),fmt(r.filings),fmt(a.low)+"–"+fmt(a.high),fmt(a.contributed)])node(tr,"td",v)}
 node(details,"p","The 18–26% range comes from a study of medical debt as the predominant factor (2013 cases); the broader 58.5% is from a survey of 2013–2016 filers reporting medical expenses as a contributor. These scenarios are not confidence intervals, do not establish causation or annual changes in the medical share, and do not count income loss alone. Other research finds different results for hospitalization specifically.");
 const sources=node(details,"p");link(sources,"Austin (medical debt as primary factor)","https://digitalcommons.mainelaw.maine.edu/mlr/vol67/iss1/2/");sources.append(" · ");link(sources,"Himmelstein et al. (medical expenses)","https://pmc.ncbi.nlm.nih.gov/articles/PMC6366487/");sources.append(" · ");link(sources,"Dobkin et al. (hospitalization study)","https://pmc.ncbi.nlm.nih.gov/articles/PMC5865642/");
 const btn=node(details,"button","Download annual CSV");btn.type="button";btn.onclick=()=>{const csv=["period_end,official_nonbusiness_filings,estimated_primary_low,estimated_primary_high,estimated_contributed,source",...rows.map(r=>{const a=calc(r.filings);return [r.end,r.filings,a.low,a.high,a.contributed,r.source].join(",")})].join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const a=document.createElement("a");a.href=url;a.download="medical-bankruptcies.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 const foot=node(card,"small");link(foot,"U.S. Courts: latest official filings",last.source);foot.append(" · ");link(foot,"Historical source data","/data/medical-bankruptcies.json");foot.append(" · ");link(foot,"Data Center","/data-center/#medical-bankruptcies");
}
window.ReportersMedicalBankruptcies={load,render,validate,calc};
})();
