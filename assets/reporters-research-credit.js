/* Consistent editorial attribution: compiled/visualized by The Reporters; upstream data sources remain separately credited. */
(() => {
'use strict';
const selectors=['#cards > article h2','#american-performance-index .api-head h2','#uninsured-watch > h2','#treasury-watch > h2','#trump-debt-watch > h2','#politics-trading-preview > h2','#wealth-divide > h2','#hypocrisy-meter .section-head h2','#promises .section-head h2','#double-standard .section-head h2','#money .section-head h2','#directory .section-head h2','#presidents .section-head h2','#metrics .metric h3','[data-reporters-widget] > h2','[data-reporters-widget] > h3'];
const selector=selectors.join(',');
const credit='The Reporters Data Center | Research & presentation';
function brand(element,raw=false){if(!element||element.querySelector(':scope > .reporters-research-credit'))return;const tag=document.createElement('span');tag.className='reporters-research-credit';tag.textContent=raw?'The Reporters | Market data presentation':credit;element.append(tag);}
let pending=false;
function run(){pending=false;document.querySelectorAll(selector).forEach(h=>brand(h));const rail=document.getElementById('market-list')?.closest('.rail-panel');brand(rail?.querySelector('h2'),true);brand(document.querySelector('#family-coverage-costs > small'));}
function queue(){if(!pending){pending=true;requestAnimationFrame(run)}}
run();new MutationObserver(queue).observe(document.body,{childList:true,subtree:true});
})();