const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const [base,out]=process.argv.slice(2);
(async()=>{
 // 通过浏览器标签页的缩放接口测试真正的页面缩放，不用 CSS zoom 代替。
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'site-qa-zoom-'));
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({manifest_version:3,name:'Local QA Zoom',version:'1.0',permissions:['tabs'],background:{service_worker:'zoom.js'}}));
 fs.writeFileSync(path.join(dir,'zoom.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
 const ctx=await chromium.launchPersistentContext('',{channel:process.env.QA_BROWSER||'msedge',viewport:null,args:['--window-size=1280,800','--disable-extensions-except='+dir,'--load-extension='+dir]});
 fs.mkdirSync(out,{recursive:true});const results={zoom:[],slow:[],asyncPanels:{}};
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  try {
   const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000});
   await p.goto(base+'/notes-blogs.html');await p.bringToFront();
   for(const scale of [0.8,1.25,2,1]){
    const actual=await worker.evaluate(async({base,scale})=>{const tab=(await chrome.tabs.query({})).find(t=>t.url?.startsWith(base));await chrome.tabs.setZoom(tab.id,scale);return chrome.tabs.getZoom(tab.id)},{base,scale});
    await p.waitForTimeout(180);
    const geo=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,dpr:devicePixelRatio}));results.zoom.push({actual,...geo});assert.equal(actual,scale);assert(geo.scroll<=geo.width);
    await p.screenshot({path:path.join(out,'zoom-'+scale+'.jpg'),quality:70});
   }
  }catch(e){results.zoomError=e.message}
  const cdp=await ctx.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:180,downloadThroughput:200000,uploadThroughput:90000});
  for(const [route,selector] of [['notes-blogs.html','.chapter-cell'],['logs.html','#logs-entries li'],['index.html','.desktop-pet-actor']]){
   await p.goto(base+'/'+route,{waitUntil:'domcontentloaded'});const start=Date.now();await p.locator(selector).first().waitFor({timeout:35000});await p.screenshot({path:path.join(out,'slow-'+route+'.jpg'),quality:70});results.slow.push({route,readyMs:Date.now()-start});
  }
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await p.goto(base+'/factor-dashboard/index.html#barra');await p.waitForFunction(()=>state.chartData.lsRaw.length>0);await p.locator('a[data-view=barra]').click();
  let release;const hold=new Promise(ok=>release=ok);await p.route('**/barra-style/CSI800/styles.json',async r=>{await hold;await r.continue()});
  await p.locator('#barraUniverse').selectOption('CSI800');await p.locator('#barraUniverse').selectOption('CSI1000');await p.waitForResponse('**/barra-style/CSI1000/details/*.json');release();
  await p.waitForLoadState('networkidle');results.asyncPanels.universe=await p.evaluate(async()=>JSON.stringify(state.barraFactors)===JSON.stringify(await fetchBarraFactors())&&JSON.stringify(state.barraDetails)===JSON.stringify(await fetchBarraStyleDetails(state.barraFactors)));
  await p.locator('a[data-view=portfolio]').click();const cards=p.locator('[data-run-id]');results.asyncPanels.runs=await cards.count();
  if(await cards.count()>1){const first=await cards.first().getAttribute('data-run-id'),last=await cards.last().getAttribute('data-run-id');let releaseDetail;const held=new Promise(ok=>releaseDetail=ok);
   await p.route('**/portfolio-details/'+first+'.json',async r=>{await held;await r.continue()});await cards.first().click();await cards.last().click();await p.waitForFunction(id=>document.querySelector('#portfolioSelectedHint').textContent===id,last);releaseDetail();await p.waitForLoadState('networkidle');results.asyncPanels.portfolio=await p.evaluate(async()=>JSON.stringify(state.portfolioDetail)===JSON.stringify(await fetchPortfolioBacktestDetail(state.selectedPortfolioRunId)));}
 }catch(e){results.failure=e.message}
 finally{
  fs.writeFileSync(path.join(out,'conditions.json'),JSON.stringify(results,null,2));await ctx.close();console.log(results);
  if(process.env.QA_GATE==='1'&&(results.failure||results.zoomError||!results.asyncPanels.universe||(results.asyncPanels.runs>1&&!results.asyncPanels.portfolio)))process.exitCode=1;
  for(const name of ['manifest.json','zoom.js'])fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
