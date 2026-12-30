// Live Chromium, Firefox, and WebKit smoke checks. No ad code or ad requests.
const {chromium,firefox,webkit}=require('playwright');
const fs=require('fs');
const base='https://thereporters.com';
const paths=['/','/category/health/','/original/','/original/full-time-work-affordability','/data-center/','/accountability/','/privacy'];
(async()=>{
  const results=[];
  for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
    let browser;
    try{
      browser=await type.launch({headless:true});
      for(const width of [390,1440]){
        const context=await browser.newContext({viewport:{width,height:900}});
        for(const path of paths){
          const page=await context.newPage();
          try{
            const response=await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:30000});
            await page.waitForFunction(()=>!!document.querySelector('link[rel=canonical]'),{timeout:15000});
            const metrics=await page.evaluate(()=>({
              title:document.title,canonical:document.querySelector('link[rel=canonical]')?.href,
              viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
              robots:document.querySelector('meta[name=robots]')?.content,
              h1:!!document.querySelector('h1,h2'),ads:[...document.scripts].some(s=>/adsbygoogle|googlesyndication/.test(s.src)),
              brokenLoadedImages:[...document.images].filter(i=>i.complete&&i.getAttribute('src')&&i.naturalWidth===0).length
            }));
            const status=response?.status()||0;
            const ok=status===200&&metrics.canonical===base+path&&metrics.h1&&metrics.scrollWidth<=metrics.viewport+2&&!metrics.ads;
            results.push({engine,width,path,status,ok,...metrics});
          }catch(e){results.push({engine,width,path,ok:false,error:String(e)});}
          finally{await page.close();}
        }
        await context.close();
      }
    }catch(e){results.push({engine,ok:false,error:String(e)});}
    finally{if(browser)await browser.close();}
  }
  fs.writeFileSync('site-audit.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
  if(results.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
