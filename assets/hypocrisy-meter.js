(() => {
'use strict';
const $=id=>document.getElementById(id), E=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const section=$('hypocrisy-meter');if(!section)return;
const today=new Date().toISOString().slice(0,10),fresh=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=today&&(Date.parse(today)-Date.parse(d))/864e5<=7;
const json=async url=>{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);return r.json();};
const valid=c=>c&&Number.isInteger(c.score)&&c.score>=0&&c.score<=10&&c.title&&c.position&&c.record&&c.context&&c.reason&&c.positionDate<=today&&c.recordDate<=today&&Array.isArray(c.sources)&&c.sources.length>=2&&c.sources.every(s=>Array.isArray(s)&&/^https:\/\//.test(s[1]));
const band=n=>n<=2?'Little documented tension':n<=4?'Limited tension':n<=6?'Material, qualified contradiction':n<=8?'Strong contradiction':'Explicit contradiction';
function gauge(score,aggregate=false){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 144 144');svg.setAttribute('class','hm-gauge');svg.setAttribute('role','img');svg.setAttribute('aria-label',score===null?'Not rated':score+' out of 10, '+(aggregate?'reviewed evidence index':band(score)));function s(tag,a,t){const x=document.createElementNS(svg.namespaceURI,tag);Object.entries(a).forEach(([k,v])=>x.setAttribute(k,v));if(t!==undefined)x.textContent=t;svg.append(x);return x;}s('circle',{cx:72,cy:72,r:59,fill:'none',stroke:'#e3e8ec','stroke-width':12});if(score!==null){s('circle',{cx:72,cy:72,r:59,fill:'none',stroke:score<=2?'#237a63':score<=6?'#af701a':'#a51d32','stroke-width':12,'stroke-dasharray':(score/10*2*Math.PI*59)+' '+(2*Math.PI*59),transform:'rotate(-90 72 72)'});}s('text',{x:72,y:77,'text-anchor':'middle','font-size':score===null?22:aggregate?34:40,'font-weight':'bold',fill:'#193752'},score===null?'N/R':aggregate?score.toFixed(1):String(score));s('text',{x:72,y:98,'text-anchor':'middle','font-size':12,fill:'#586674'},score===null?'Unrated':'out of 10');return svg;}
function caseDetail(c){const a=E('div',undefined,'hm-case');a.append(E('h4',c.title+' · '+c.score+'/10'),E('div',band(c.score),'hm-meta'));for(const [label,body] of [['Position · '+c.positionDate,c.position],['Record · '+c.recordDate,c.record],['Context',c.context],['Why this score',c.reason]]){const p=E('p');p.append(E('strong',label+': '),document.createTextNode(body));a.append(p);}const u=E('ul');for(const [label,url] of c.sources){const li=E('li'),link=E('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';li.append(link);u.append(li);}a.append(u);return a;}
const mean=values=>values.reduce((sum,n)=>sum+n,0)/values.length;
const material=score=>score>=5;
const featured=['exec-donald-trump','exec-jd-vance','exec-marco-rubio','exec-robert-kennedy','C001098','S000148','J000299','T000250','J000294','B001261','S001176','C001101','D000563'];
const priority=id=>featured.includes(id)?featured.indexOf(id):featured.length;
const aliases={S000148:'Chuck Schumer',D000563:'Dick Durbin','exec-robert-kennedy':'RFK Jr. Robert Kennedy'};
function metrics(groups){
  const all=[...groups], qualifying=all.map(scores=>scores.filter(material)).filter(scores=>scores.length);
  return {groups:all.length,contradictions:qualifying.length,severity:qualifying.length?mean(qualifying.map(mean)):null};
}
let audit=null;
const coreArea=topic=>audit?.aliases.get(topic);
function coverageBox(cs){
  const box=E('div',undefined,'hm-audit-coverage');
  if(!audit){box.append(E('div','Audit coverage unavailable','hm-meta'));return box;}
  const n=new Set(cs.map(c=>coreArea(c.topic)).filter(Boolean)).size,total=audit.areas.length;
  const label=n===0?'No verified core-area evidence':n<5?'Limited evidence':n<10?'Developing evidence':'Broader evidence';
  box.append(E('strong',label),E('div',n+' / '+total+' core areas with evidence · '+cs.length+' comparisons','hm-meta'));
  const bar=E('progress');bar.setAttribute('value',n);bar.setAttribute('max',total);bar.setAttribute('aria-label','Core areas with verified evidence');box.append(bar);
  return box;
}
function personIndex(cs){const topics=new Map();for(const c of cs){if(!topics.has(c.topic))topics.set(c.topic,new Map());const groups=topics.get(c.topic),key=JSON.stringify([c.title,c.recordDate]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);}const breakdown=[...topics].map(([topic,groups])=>({topic,score:mean([...groups.values()].map(g=>mean(g.map(c=>c.score)))),cases:[...groups.values()].flat()})).sort((a,b)=>a.topic.localeCompare(b.topic));const evidence=metrics([...topics.values()].flatMap(groups=>[...groups.values()].map(g=>g.map(c=>c.score))));return {breakdown,score:breakdown.length?mean(breakdown.map(t=>t.score)):null,...evidence};}
function card(person,cs,index,selectedTopic){const a=E('article',undefined,'hm-card');a.append(E('div',[person.party,person.role||person.chamber,person.state].filter(Boolean).join(' · '),'hm-meta'));const details=E('details',undefined,'hm-person');const summary=E('summary');summary.append(E('h3',person.id==='S000148'?'Chuck Schumer':person.name),gauge(index.severity,true),E('div',index.severity===null?(cs.length?'No material contradiction established':'Not rated'):'Average severity of documented contradictions','hm-gauge-label'),E('div',index.score===null?'Overall evidence index: not rated':'Overall evidence index (all reviewed topics): '+index.score.toFixed(1)+'/10','hm-gauge-label'),E('div',cs.length?index.breakdown.length+' reviewed topic'+(index.breakdown.length===1?'':'s')+' · '+cs.length+' documented comparison'+(cs.length===1?'':'s'):'No verified comparisons','hm-meta'),E('div',cs.length?index.contradictions+' of '+index.groups+' distinct reviewed groups show material contradiction · '+Math.round(index.contradictions/index.groups*100)+'%':'No rating until evidence is reviewed','hm-meta'),coverageBox(cs),E('div',cs.length?'View issues and sources':'View coverage status','hm-open-label'));details.append(summary);if(!cs.length){details.append(E('p','Not reviewed or insufficient evidence. This is not a score of zero.'));}else{details.append(E('p',index.breakdown.length===1?'Limited coverage: this score reflects just one reviewed topic.':'The overall index weights each reviewed topic equally. The severity gauge averages only material contradictions (5–10); unreviewed issues are excluded from both.'));for(const t of index.breakdown){const topic=E('details',undefined,'hm-topic-detail');topic.open=t.topic===selectedTopic;topic.append(E('summary',t.topic+' · '+t.score.toFixed(1)+'/10 ('+t.cases.length+')'));for(const c of t.cases)topic.append(caseDetail(c));details.append(topic);}}a.append(details);return a;}
// Preserve the legacy evidence file and load declared append-only case shards atomically.
async function evidence(){
  const base=await json('/data/hypocrisy-meter.json');
  if(base.schema!==1||!Array.isArray(base.cases))throw Error('Invalid evidence manifest');
  const specs=base.case_shards===undefined?[]:base.case_shards;
  if(!Array.isArray(specs)||new Set(specs.map(s=>s?.path)).size!==specs.length||specs.some(s=>!s||!/^\/data\/hypocrisy-meter-cases-\d{3}\.json$/.test(s.path)||!Number.isInteger(s.count)||s.count<0))throw Error('Invalid shard list');
  const shards=await Promise.all(specs.map(async s=>{const d=await json(s.path);if(d.schema!==1||!Array.isArray(d.cases)||d.cases.length!==s.count||!/^\d{4}-\d{2}-\d{2}$/.test(d.checked)||d.checked>today||d.cases.some(c=>!valid(c)))throw Error('Invalid or incomplete evidence shard');return d;}));
  const all=[...base.cases,...shards.flatMap(s=>s.cases)];
  if(all.some(c=>!c?.id)||new Set(all.map(c=>c.id)).size!==all.length)throw Error('Duplicate or missing case ID');
  return {...base,cases:all,checked:[base.checked,...shards.map(d=>d.checked)].sort().at(-1)};
}
Promise.allSettled([evidence(),json('/data/accountability-live.json'),json('/data/hypocrisy-audit-plan.json')]).then(([d,r,plan])=>{if(d.status!=='fulfilled')throw Error('Evidence unavailable');const data=d.value,dir=r.status==='fulfilled'?r.value.directory:null,congressOK=fresh(dir?.checked)&&Array.isArray(dir?.members),execOK=fresh(data.executive?.checked)&&Array.isArray(data.executive?.members),cases=(data.cases||[]).filter(valid),members=[...(congressOK?dir.members.filter(m=>m.id&&m.term_start<=today&&m.term_end>today):[]),...(execOK?data.executive.members:[])];
const people=new Set(members.map(m=>m.id));const activeCases=cases.filter(c=>people.has(c.subject));const reviewed=new Set(activeCases.map(c=>c.subject));const count=(list)=>list.filter(m=>reviewed.has(m.id)).length+'/'+list.length;const congress=members.filter(m=>m.chamber!=='Executive'),executive=members.filter(m=>m.chamber==='Executive');const group=p=>count(congress.filter(m=>m.party===p));$('hm-status').textContent=members.length+' current officials · '+reviewed.size+' with at least one verified comparison · Congress '+count(congress)+' (Democrats '+group('Democrat')+', Republicans '+group('Republican')+', Independents '+group('Independent')+') · Executive '+count(executive)+' · '+activeCases.length+' individual comparisons. Evidence checked '+data.checked+'. Congress roster '+(congressOK?dir.checked:'missing or stale; withheld')+' · White House roster '+(execOK?data.executive.checked:'missing or stale; withheld')+'. Shared signed statements and roll calls count as one comparison per named official. Each official has an overall index across reviewed topics, plus contradiction severity and frequency; coverage is incomplete and not a representative sample. Click a name to see topic scores and source evidence.';
// A fixed framework is shared across the parties; missing configuration never means zero evidence.
if(plan.status==='fulfilled'){
  const a=plan.value,areas=a.areas||[],aliases=new Map();
  if(a.schema===1&&areas.length>=30&&areas.every(t=>typeof t.name==='string'&&Array.isArray(t.aliases))&&Number.isInteger(a.minimum_groups_per_party)&&a.minimum_groups_per_party>=2){
    let unique=true;for(const t of areas)for(const label of t.aliases){if(aliases.has(label))unique=false;aliases.set(label,t.name);}
    if(unique&&new Set(areas.map(t=>t.name)).size===areas.length)audit={areas,aliases,min:a.minimum_groups_per_party,log:Array.isArray(a.screening_records)?a.screening_records:[],targets:a.targets,depth:a.depth_standard};
  }
}
// Shared votes/letters are counted once per comparison group, per party.
// Qualifying severity uses only material comparisons, not unreviewed issues or consistent cases.
const partyDefs=[{id:'party-democrat',name:'Democratic Party',party:'Democrat'},{id:'party-republican',name:'Republican Party',party:'Republican'}];
// Congress-only matched evidence is a separate diagnostic; it excludes executive and party-level cases.
const matched=new Map();
if(audit&&congressOK){
  const ids=new Map(congress.map(m=>[m.id,m.party]));
  for(const area of audit.areas)matched.set(area.name,{Democrat:new Map(),Republican:new Map()});
  for(const c of activeCases){const party=ids.get(c.subject),area=coreArea(c.topic);if(!area||!['Democrat','Republican'].includes(party))continue;
    const groups=matched.get(area)[party],key=JSON.stringify([c.title,c.recordDate]);
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c.score);
  }
}
// Depth v1: audited common actions only. Legacy title/date counts remain breadth diagnostics.
const breadth=[...matched].filter(([,g])=>g.Democrat.size>=audit.min&&g.Republican.size>=audit.min);
function depthAudit(standard,areas,officials,records,resolveArea,asOf){
  const parties=['Democrat','Republican'];
  const empty=new Map(areas.map(x=>[x.name,{Democrat:new Map(),Republican:new Map(),shared:0,counts:{Democrat:0,Republican:0},concentration:{Democrat:0,Republican:0},pass:false}]));
  const result={valid:false,areas:empty,comparable:[]};
  // Fail closed if policy configuration is absent, relaxed or malformed.
  if(!standard||standard.version!==1||standard.minimum_shared_independent_groups!==5||standard.minimum_officials_per_party_per_group!==3||standard.minimum_party_caucus_fraction!==0.10||standard.maximum_single_group_share!==0.40||standard.minimum_qualified_areas_for_preliminary!==30||standard.minimum_meaningful_coverage_fraction!==0.90||!Array.isArray(standard.comparison_groups))return result;
  const people=new Map(officials.map(m=>[m.id,m.party])),byId=new Map(records.map(c=>[c.id,c]));
  const sizes=Object.fromEntries(parties.map(p=>[p,officials.filter(m=>m.party===p).length]));
  if(parties.some(p=>!sizes[p]))return result;
  const ids=new Set(),assigned=new Set();
  const staged=[];
  for(const g of standard.comparison_groups){
    if(!g||typeof g.action_id!=='string'||!g.action_id.trim()||ids.has(g.action_id)||!empty.has(g.area)||!Array.isArray(g.case_ids)||!g.case_ids.length||!Array.isArray(g.sources)||new Set(g.sources).size<2||g.sources.some(u=>typeof u!=='string'||!/^https:\/\//.test(u))||typeof g.note!=='string'||!g.note.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(g.checked)||g.checked>asOf)return result;
    ids.add(g.action_id);
    const b={Democrat:new Map(),Republican:new Map()};
    for(const id of g.case_ids){
      if(assigned.has(id)||!byId.has(id)||resolveArea(byId.get(id).topic)!==g.area)return result;
      assigned.add(id);
      const c=byId.get(id),party=people.get(c.subject);if(!parties.includes(party))continue;
      // Each official contributes once per independent action.
      if(b[party].has(c.subject))return result;
      b[party].set(c.subject,c.score);
    }
    staged.push([g,b]);
  }
  for(const [g,b] of staged){
    if(parties.some(p=>b[p].size<standard.minimum_officials_per_party_per_group))continue;
    const area=empty.get(g.area);area.shared++;
    for(const p of parties)area[p].set(g.action_id,b[p]);
  }
  for(const area of empty.values()){
    for(const p of parties){
      const all=[...area[p].values()],unique=new Set(all.flatMap(b=>[...b.keys()]));
      const n=all.reduce((s,b)=>s+b.size,0);
      area.counts[p]=unique.size;area.concentration[p]=n?Math.max(...all.map(b=>b.size))/n:0;
    }
    area.pass=area.shared>=standard.minimum_shared_independent_groups&&parties.every(p=>area.counts[p]>=Math.ceil(sizes[p]*standard.minimum_party_caucus_fraction)&&area.concentration[p]<=standard.maximum_single_group_share);
  }
  result.valid=true;
  result.comparable=[...empty].filter(([,g])=>g.pass).map(([name,g])=>[name,Object.fromEntries(parties.map(p=>[p,new Map([...g[p]].map(([id,b])=>[id,[...b.values()]]))]))]);
  return result;
}
const depth=depthAudit(audit?.depth,audit?.areas||[],congress,cases,coreArea,today);
const comparable=depth.comparable;
const auditedSharedActions=depth.valid?[...depth.areas.values()].reduce((n,g)=>n+g.shared,0):null;
const auditStatus=$('hm-audit-status'),auditDetails=$('hm-audit-details');
if(audit&&congressOK){
  const distinctScreened=new Set(audit.log.filter(x=>people.has(x.subject)&&matched.has(x.area)&&typeof x.checked==='string'&&x.checked<=today&&['evidence_found','no_comparable_evidence','not_applicable','source_unavailable'].includes(x.outcome)&&Array.isArray(x.sources)&&x.sources.length&&x.sources.every(u=>typeof u==='string'&&/^https:\/\//.test(u))&&x.note).map(x=>JSON.stringify([x.subject,x.area])));
  auditStatus.textContent=(depth.valid?comparable.length+' / '+audit.areas.length+' core areas meet the deeper evidence standard':'Depth audit unavailable; ratings withheld')+' · '+breadth.length+' / '+audit.areas.length+' areas meet the earlier breadth-only floor · '+(auditedSharedActions===null?'Audited actions unavailable':auditedSharedActions+' independently audited common actions')+' · '+reviewed.size+' of '+members.length+' current officials have verified evidence · '+activeCases.length+' individual comparisons (research target '+(audit.targets?.individual_comparisons||5000).toLocaleString('en-US')+') · '+distinctScreened.size+' official–area screening records logged separately. Coverage is not a statistical confidence level.';
  const list=E('ul');for(const [area,g] of matched){const q=depth.areas.get(area);list.append(E('li',area+': recorded groups D '+g.Democrat.size+' / R '+g.Republican.size+' · audited common actions '+q.shared+'/5 · distinct officials D '+q.counts.Democrat+'/'+Math.ceil(congress.filter(m=>m.party==='Democrat').length*0.10)+' / R '+q.counts.Republican+'/'+Math.ceil(congress.filter(m=>m.party==='Republican').length*0.10)+' · largest group share D '+Math.round(q.concentration.Democrat*100)+'% / R '+Math.round(q.concentration.Republican*100)+'% · '+(q.pass?'Depth qualified':'More evidence needed')));}auditDetails.append(list);
}else auditStatus.textContent='Matched audit coverage unavailable; no missing evidence is treated as zero.';
function summary(p){
  const a=E('article',undefined,'hm-card hm-party'+(p.party==='Republican'?' hm-rep':''));
  const eligible=members.filter(m=>m.party===p.party||(p.party==='Republican'&&m.chamber==='Executive'&&m.party==='Executive administration'));
  const eligibleIds=new Set(eligible.map(m=>m.id)), individual=activeCases.filter(c=>eligibleIds.has(c.subject)), leadership=cases.filter(c=>c.subject===p.id);
  const pool=[...individual,...leadership], byTopic=new Map();
  for(const c of pool){
    if(!byTopic.has(c.topic))byTopic.set(c.topic,new Map());
    const groups=byTopic.get(c.topic), key=JSON.stringify([c.title,c.recordDate]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(c.score);
  }
  const breakdown=[...byTopic].map(([topic,groups])=>({topic,score:mean([...groups.values()].map(mean)),...metrics(groups.values())})).sort((a,b)=>a.topic.localeCompare(b.topic));
  const totals=metrics([...byTopic.values()].flatMap(groups=>[...groups.values()]));
  const ready=congressOK&&execOK&&totals.groups>0;
  a.append(E('div',p.party==='Republican'?'Congress, party leadership & current Republican administration':'Congress & party leadership','hm-meta'),E('h3',p.name));
  if(!ready){a.append(E('p','Summary withheld: a current roster or verified evidence is unavailable. Unreviewed evidence is not scored zero.'));return a;}
  const index=mean(breakdown.map(t=>t.score));
  const matchedIndex=comparable.length?mean(comparable.map(([,g])=>mean([...g[p.party].values()].map(mean)))):null;
  const partyCoreCovered=audit?[...matched.values()].filter(g=>g[p.party].size>0).length:0;
  const matchedMetrics=comparable.map(([,g])=>metrics(g[p.party].values()));
  const matchedRate=matchedMetrics.length?mean(matchedMetrics.map(m=>m.contradictions/m.groups)):null;
  const matchedAreasWithContradictions=matchedMetrics.filter(m=>m.contradictions>0).length;
   const matchedSeverities=matchedMetrics.map(m=>m.severity).filter(n=>n!==null);
  const matchedSeverity=matchedSeverities.length?mean(matchedSeverities):null;
  const individualContradictions=individual.filter(c=>material(c.score)).length;
  // Describe concentration across related case titles even when House/Senate vote dates differ.
  // This is descriptive only, not a change to the scoring denominator.
  const clusters=new Map();
  for(const c of individual){
    const key=JSON.stringify([c.topic,c.title]),g=clusters.get(key)||{title:c.title,n:0,contradictions:0};
    g.n++;if(material(c.score))g.contradictions++;clusters.set(key,g);
  }
  const shortTitles={
    'Medicaid coverage pledge and recorded reconciliation vote':'Medicaid pledge / House vote',
    'Medicaid access commitment vs. Senate voting record':'Medicaid pledge / Senate vote',
    'Support for mothers and children before and after birth vs. SNAP provisions':'family-support pledge / SNAP provisions',
    'Deficit-neutral reconciliation pledge vs. final vote':'deficit-neutral pledge / final vote'
  };
  const topClusters=[...clusters.values()].sort((a,b)=>b.n-a.n||a.title.localeCompare(b.title)).slice(0,2);
  const context=topClusters.length?E('p','Largest case groups: '+topClusters.map(g=>(shortTitles[g.title]||g.title)+' ('+g.contradictions+'/'+g.n+' contradictions)').join('; ')+'. Shared votes count per official; these are not population estimates.','hm-rate-context'):E('p','No individual evidence available.','hm-rate-context');
  function rate(label,n,d,description){
    const box=E('div',undefined,'hm-frequency');
    box.append(E('div',label,'hm-gauge-label'),
      E('div',d?Math.round(n/d*100)+'%':'N/R','hm-frequency-number'),
      E('div',d?n+' / '+d+' '+description:'No reviewed cases','hm-meta'));
    return box;
  }
  a.append(gauge(totals.severity,true),E('div',totals.severity===null?'Documented contradiction severity · not rated':'Documented contradiction severity','hm-gauge-label'),
    E('p',totals.severity===null?'No material contradiction in reviewed groups; this does not establish consistency.':'Average seriousness of the '+totals.contradictions+' qualifying comparison groups (scores 5–10). This is severity, not how often contradictions occur.','hm-rate-context'),
    E('div','Overall party rating: not established','hm-gauge-label'),
    E('div',audit?comparable.length+' / '+audit.areas.length+' shared core areas meet deeper standard · '+partyCoreCovered+' areas have party evidence':'Matched evidence unavailable','hm-meta'),
    E('div',undefined,'hm-frequency'));
   const matchedBox=a.lastElementChild;
   if(comparable.length){
     matchedBox.append(E('div','Depth-qualified areas with documented contradictions','hm-gauge-label'),
       E('div',matchedAreasWithContradictions+' / '+comparable.length,'hm-frequency-number'),
       E('div','Areas with at least one material contradiction among the same depth-qualified core areas for both parties.','hm-meta'));
   }else{
     const caucus=eligible.filter(m=>m.chamber!=='Executive'), covered=caucus.filter(m=>reviewed.has(m.id)).length;
     matchedBox.append(E('div','Congressional evidence coverage','hm-gauge-label'),
       E('div',caucus.length?covered+' / '+caucus.length:'Coverage unavailable','hm-frequency-number'),
       E('div','Current members with at least one verified comparison; research coverage only, not a contradiction rate.','hm-meta'));
   }
   a.append(E('p','The research is incomplete. A missing contradiction is not proof of consistency; these counts describe reviewed evidence, not the percentage of politicians or policies that are hypocritical.','hm-rate-context'));
   const congressional=eligible.filter(m=>m.chamber!=='Executive'), administration=eligible.filter(m=>m.chamber==='Executive');
  a.append(E('p',breakdown.length+' topics · '+totals.groups+' distinct comparison groups · '+pool.length+' documented cases'),
    E('p','Congressional coverage: '+count(congressional)+(administration.length?' · Executive coverage: '+count(administration):''),'hm-meta'));
  const details=E('details');details.append(E('summary','See comparison rates, coverage, topic breakdown and sources'));
   details.append(E('p','Unadjusted case counts (not comparable party-wide rates): repeated votes and unequal research coverage can dominate these percentages.'));
   details.append(rate('Raw individual case contradiction rate',individualContradictions,individual.length,'individual cases'),context,rate('Raw comparison-group contradiction rate',totals.contradictions,totals.groups,'distinct comparison groups'));
   const matchedList=E('ul');for(const [area,g] of comparable){const m=metrics(g[p.party].values());matchedList.append(E('li',area+': '+m.contradictions+' / '+m.groups+' material comparison groups'));}details.append(E('p','Depth-qualified shared congressional policy areas, excluding executive and party leadership cases:'),matchedList);
  details.append(E('p','Matched congressional areas only ('+comparable.length+' qualifying areas): '+(matchedIndex===null?'not rated':matchedIndex.toFixed(1)+'/10 average of all reviewed scores')+'. This includes consistent cases and limited tensions; it is not a severity score or overall party rating.'));
  details.append(E('p','Matched-area contradiction frequency (each qualifying area weighted equally): '+(matchedRate===null?'not rated':Math.round(matchedRate*100)+'%')+'; matched-area severity (only areas with qualifying contradictions): '+(matchedSeverity===null?'not rated':matchedSeverity.toFixed(1)+'/10')+'.'));
  details.append(E('p','All-reviewed average score, including leadership'+(p.party==='Republican'?' and administration':'')+': '+index.toFixed(1)+'/10. Not a definitive party rating.'));
  const list=E('ul');for(const t of breakdown)list.append(E('li',t.topic+': '+t.score.toFixed(1)+'/10 overall · '+t.contradictions+'/'+t.groups+' material groups · '+(t.severity===null?'severity not rated':t.severity.toFixed(1)+'/10 severity')));details.append(list);
  if(leadership.length){const sources=E('ul');for(const c of leadership){const li=E('li');li.append(E('strong',c.title+' · '+c.score+'/10'),E('p',c.context));for(const [label,url] of c.sources){const row=E('p'),link=E('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';row.append(link);li.append(row);}sources.append(li);}details.append(E('p','Party-level documented cases:'),sources);}
  a.append(details);return a;
}
$('hm-parties').replaceChildren(...partyDefs.map(summary));
const topics=[...new Set(activeCases.map(c=>c.topic))].sort();topics.forEach(t=>$('hm-topic').append(E('option',t)));const controls=['hm-search','hm-party-select','hm-office','hm-topic','hm-coverage'];const byPerson=new Map();for(const c of activeCases){if(!byPerson.has(c.subject))byPerson.set(c.subject,[]);byPerson.get(c.subject).push(c);}const profiles=[...new Map(members.map(m=>[m.id,m])).values()].map(m=>{const cs=byPerson.get(m.id)||[];return {m,cs,index:personIndex(cs)};});let page=0;const size=9;function render(){const [q,p,o,t,coverage]=controls.map(i=>$(i).value);const rows=profiles.filter(({m,cs})=>(!q||[m.name,m.state,m.role,aliases[m.id]].join(' ').toLowerCase().includes(q.toLowerCase()))&&(!p||m.party===p)&&(!o||m.chamber===o)&&(!t||cs.some(c=>c.topic===t))&&(coverage==='all'||cs.length||priority(m.id)<5));rows.sort((a,b)=>priority(a.m.id)-priority(b.m.id)||(b.index.score??-1)-(a.index.score??-1)||b.index.breakdown.length-a.index.breakdown.length||a.m.name.localeCompare(b.m.name));const last=Math.max(0,Math.ceil(rows.length/size)-1);page=Math.min(page,last);const result=$('hm-results');result.replaceChildren(...rows.slice(page*size,(page+1)*size).map(x=>card(x.m,x.cs,x.index,t)));if(!rows.length)result.append(E('p','No matching officials. Try All current officials or change the filters.'));$('hm-page').textContent=rows.length?(page*size+1)+'–'+Math.min((page+1)*size,rows.length)+' of '+rows.length+' officials':'0 results';$('hm-prev').disabled=page===0;$('hm-next').disabled=page>=last;}
controls.forEach(i=>$(i).addEventListener(i==='hm-search'?'input':'change',()=>{if(i==='hm-search'&&$(i).value)$('hm-coverage').value='all';page=0;render();}));$('hm-prev').addEventListener('click',()=>{page--;render();});$('hm-next').addEventListener('click',()=>{page++;render();});render();
}).catch(()=>{$('hm-status').textContent='Verified evidence is temporarily unavailable. No scores will be displayed.';$('hm-prev').disabled=true;$('hm-next').disabled=true;});
})();