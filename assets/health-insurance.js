/* Shared verified NHIS data and chart renderer for the Health page and Data Center.
   Update data/health-insurance.json only after checking official CDC tables. */
(() => {
  const enc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const keys = ["all_rate","all_millions","child_rate","child_millions"];
  const admins = [[2007,2009,"Bush","#f9d9dc"],[2009,2017,"Obama","#dbeafe"],[2017,2021,"Trump","#f9d9dc"],[2021,2025,"Biden","#dbeafe"],[2025,2029,"Trump","#f9d9dc"]];
  const series = {all_rate:["All ages","#17365c"],child_rate:["Children 0–17","#167044"],all_millions:["All ages","#17365c"],child_millions:["Children 0–17","#17365c"]};
  let cached;
  function load() {
    if(!cached) cached = fetch("/data/health-insurance.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("NHIS data unavailable");return r.json()}).then(d=>{
      const rows=d.observations,latest=d.latest;
      if(!Array.isArray(rows)||rows.length<2||rows[0].year!==2007||
        !rows.every((r,i)=>Number.isInteger(r.year)&&r.year===2007+i&&typeof r.period==="string"&&keys.every(k=>Number.isFinite(r[k])&&r[k]>=0&&(k.endsWith("_rate")?r[k]<=100:true)))||
        latest?.year!==rows.at(-1).year||typeof latest.observation!=="string"||typeof latest.partial!=="boolean"||
        !/^\d{4}-\d{2}-\d{2}$/.test(latest.release_date)||d.methodology_break!==2019)throw Error("Invalid NHIS dataset");
      return d;
    });
    return cached;
  }
  function chart(d, fields, start=2007, lineClass="trace") {
    const rows=d.observations.filter(r=>r.year>=start);
    if(!rows.length)return '<p>No verified observations in the selected period.</p>';
    const first=rows[0].year,last=rows.at(-1).year,rate=fields[0].endsWith("_rate"),suffix=rate?"%":"M";
    const peak=Math.max(...rows.flatMap(r=>fields.map(k=>r[k]))),step=rate?5:fields[0]==="child_millions"?2:15,top=Math.max(step,Math.ceil(peak/step)*step);
    const x=t=>32+(t-first)/(last-first+1)*310,y=v=>134-v/top*112;
    let svg='<svg class="history-chart" viewBox="0 0 355 160" width="100%" role="img" aria-label="'+enc((rate?"Uninsured rates":"Uninsured population in millions")+", "+first+"–"+last)+'">';
    for(const [a,b,name,color] of admins){const l=Math.max(a,first),h=Math.min(b,last+1);if(h>l){svg+='<rect x="'+x(l)+'" y="22" width="'+(x(h)-x(l))+'" height="112" fill="'+color+'"/>';if(x(h)-x(l)>24)svg+='<text x="'+((x(l)+x(h))/2)+'" y="14" text-anchor="middle" font-size="9" fill="#526477">'+name+'</text>'}}
    for(let v=0;v<=top;v+=step)svg+='<line x1="32" x2="342" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#94a3b8" opacity=".45"/><text x="27" y="'+(y(v)+3)+'" text-anchor="end" font-size="9" fill="#526477">'+v+suffix+'</text>';
    if(first<2019&&last>=2019)svg+='<line x1="'+x(2019)+'" x2="'+x(2019)+'" y1="22" y2="134" stroke="#64748b" stroke-dasharray="3 3"><title>2019 NHIS redesign</title></line>';
    for(const k of fields){
      const [name,color]=series[k];
      const full=rows.filter(r=>!(r.year===d.latest.year&&d.latest.partial));
      for(const part of [full.filter(r=>r.year<2019),full.filter(r=>r.year>=2019)]){
        if(part.length>1)svg+='<polyline class="'+lineClass+'" pathLength="1" fill="none" stroke="'+color+'" stroke-width="2.5" stroke-linejoin="round" points="'+part.map(r=>x(r.year+.5)+','+y(r[k])).join(" ")+'"/>';
      }
      const final=rows.at(-1),prior=rows.at(-2);
      if(final.year===d.latest.year&&d.latest.partial&&prior&&prior.year>=2019)svg+='<line x1="'+x(prior.year+.5)+'" y1="'+y(prior[k])+'" x2="'+x(final.year+.5)+'" y2="'+y(final[k])+'" stroke="'+color+'" stroke-width="2" stroke-dasharray="4 3"/>';
      for(const r of rows){const partial=r.year===d.latest.year&&d.latest.partial;svg+='<circle cx="'+x(r.year+.5)+'" cy="'+y(r[k])+'" r="'+(r===final?3.5:2)+'" fill="'+(partial?"white":color)+'" stroke="'+color+'" stroke-width="1.2"><title>'+enc(r.year+" · "+name+": "+r[k].toFixed(1)+suffix+(partial?" (partial year)":""))+'</title></circle>'}
    }
    const ticks=[first,...[2014,2017,2021].filter(t=>t>first+1&&t<last-1),last].filter((t,i,a)=>a.indexOf(t)===i);
    for(const t of ticks)svg+='<text x="'+x(t+.5)+'" y="151" text-anchor="middle" font-size="9" fill="#526477">'+t+'</text>';
    return svg+'</svg>';
  }
  function sourceLinks(d) {
    return d.sources.filter(s=>Number.isInteger(s.from)&&Number.isInteger(s.to)&&/^https:\/\/(www|archive)\.cdc\.gov\//.test(s.url)).map(s=>'<a href="'+enc(s.url)+'">'+s.from+'–'+s.to+'</a>').join(" · ");
  }
  function formatDate(date){return new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"})}
  window.ReportersHealth={load,chart,sourceLinks,formatDate};
})();
