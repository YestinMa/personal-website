// 对发布目录的 HTTP 预览执行相同操作，保留故障注入和恢复结果。
const {chromium}=require('playwright-core'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const [base,out]=process.argv.slice(2), pause=ms=>new Promise(ok=>setTimeout(ok,ms));
const note='notes/'+encodeURIComponent('随机过程.chapter-4')+'.html';
(async()=>{
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'msedge'}), rows=[];
 fs.mkdirSync(out,{recursive:true});
 async function test(name,fn,mobile=false){
  if(process.env.QA_CASES&&!process.env.QA_CASES.split('|').includes(name))return;
  const ctx=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile});
  const p=await ctx.newPage();p.setDefaultTimeout(4500);
  const row={name,errors:[],dialogs:[]};p.on('pageerror',e=>row.errors.push(e.message));
  p.on('dialog',async d=>{row.dialogs.push(d.message());await d.dismiss()});
  const snap=tag=>p.screenshot({path:path.join(out,name+'-'+tag+'.jpg'),quality:75});
  try{await fn(p,row,snap,ctx);assert.deepEqual(row.errors,[]);row.pass=true}catch(e){row.pass=false;row.failure=e.message.slice(0,1800);await snap('failure').catch(()=>{})}
  rows.push(row);await ctx.close();
 }
 try{
 await test('menu',async(p,r)=>{
  await p.goto(base+'/work.html');const btn=p.locator('.nav-toggle');
  await btn.focus();await p.keyboard.press('Enter');await p.keyboard.press('Escape');assert.equal(await btn.getAttribute('aria-expanded'),'false');assert(await btn.evaluate(e=>e===document.activeElement));
  await btn.click();await p.mouse.click(8,580);r.outside=await btn.getAttribute('aria-expanded');
  if(r.outside==='true')await btn.click();await btn.click();await p.setViewportSize({width:1280,height:800});await pause(100);await p.setViewportSize({width:390,height:844});await pause(100);
  assert.equal(await btn.getAttribute('aria-expanded'),'false');assert.equal(r.outside,'false');
 },true);
 await test('contact',async(p,r)=>{
  await p.goto(base+'/'+note+'#contact');await p.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));await p.waitForTimeout(400);
  r.footer=await p.locator('.site-nav [aria-current]').innerText();await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await pause(150);
  r.top=await p.locator('.site-nav [aria-current]').innerText();assert.equal(r.footer.toLowerCase(),'contact');assert.equal(r.top.toLowerCase(),'notes');
 });
 await test('notes-recovery',async(p,r,snap)=>{
  let count=0;await p.route('**/content/index.json',async route=>{await pause(900);if(++count===1)await route.fulfill({status:503,body:'unavailable'});else await route.continue()});
  await p.goto(base+'/notes-blogs.html',{waitUntil:'domcontentloaded'});r.loading=await p.locator('.sync-status').innerText();await snap('loading');await p.waitForFunction(()=>document.querySelector('.sync-status').textContent.includes('无法'));await snap('failed');await p.locator('#retry-notes').click();await p.locator('a.chapter-cell').first().waitFor();assert.match(r.loading,/加载/);assert.equal(await p.locator('.chapter-cell').count(),await p.evaluate(async()=>(await (await fetch('content/index.json')).json()).notes.reduce((n,item)=>n+item.chapters.length,0)));
 });
 await test('chapter',async(p,r,snap,ctx)=>{
  await p.goto(base+'/notes-blogs.html');const cell=p.locator('.chapter-cell').nth(10);await cell.scrollIntoViewIfNeeded();await cell.focus();await pause(250);
  const box=await cell.boundingBox();r.target=[box.width,box.height];const href=await cell.getAttribute('href');await p.keyboard.press('Escape');assert(await p.locator('#chapter-tip').isHidden());
  const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1.5});await cell.blur();await cell.focus();await pause(200);
  r.zoom=await p.evaluate(()=>visualViewport.scale);await snap('zoom');await Promise.all([p.waitForURL(u=>decodeURI(u.pathname).endsWith(href)),p.keyboard.press('Enter')]);await p.goBack();await p.goForward();await p.reload();assert(decodeURI(p.url()).endsWith(href));assert(r.target.every(v=>v>=24));assert(r.zoom>1);
 },true);
 await test('parallax',async(p,r)=>{
  await p.goto(base+'/notes-blogs.html');await p.evaluate(()=>window.dispatchEvent(new PointerEvent('pointermove',{pointerType:'touch',clientX:30,clientY:70})));await pause(120);
  r.transform=await p.locator('h1').evaluate(e=>e.style.translate||e.style.transform);assert(!r.transform||r.transform==='0px'||r.transform==='0px 0px'||r.transform==='translate3d(0px, 0px, 0px)');
 },true);
 await test('notes-inventory',async(p,r)=>{
  await p.goto(base+'/notes-blogs.html');await p.locator('.chapter-cell').first().waitFor();
  const rows=await p.locator('.note-row').evaluateAll(list=>list.map(row=>[...row.querySelectorAll('.chapter-cell')].map(a=>[a.href,a.getAttribute('aria-label')])));r.total=0;
  for(const cells of rows)for(const [href,label] of cells){
   const response=await p.request.get(href);assert.equal(response.status(),200);
   const title=await p.evaluate(html=>new DOMParser().parseFromString(html,'text/html').querySelector('[data-chapter-links] [aria-current=page]').textContent,await response.text());
   assert.equal(label.slice(0,label.lastIndexOf(' · ')),title);r.total++;
  }
  for(const i of [0,10,r.total-1]){
   const cell=p.locator('.chapter-cell').nth(i);await cell.scrollIntoViewIfNeeded();await p.waitForTimeout(200);await cell.focus();
   const rect=await p.locator('#chapter-tip').boundingBox();assert(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=390&&rect.y+rect.height<=844);
  }
 },true);
 await test('reading-controls',async(p,r,snap,ctx)=>{
  await ctx.grantPermissions(['clipboard-read','clipboard-write']);await p.goto(base+'/notes/'+encodeURIComponent('python程序设计与数据科学.chapter-3')+'.html');
  const copy=p.locator('.article-code-copy').first();await copy.click();await p.waitForFunction(()=>document.querySelector('.article-code-copy').dataset.copied==='true');assert(await p.evaluate(async()=>(await navigator.clipboard.readText()).length>0));
  await p.goto(base+'/'+note);const grip=p.locator('.picture-grip.right').first();await grip.scrollIntoViewIfNeeded();await grip.focus();
  const width=()=>grip.evaluate(e=>e.parentElement.getBoundingClientRect().width);
  const start=await width();await p.keyboard.press('ArrowLeft');assert(await width()<start);
  const b=await grip.boundingBox(),before=await width();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x-30,b.y,{steps:4});await p.mouse.up();assert(await width()<before);
  const toc=p.locator('.article-outline a[data-heading-id]').nth(1);await toc.click();await p.waitForTimeout(650);assert.equal(await toc.getAttribute('aria-current'),'location');await snap('anchor');
 });
 await test('wide-table',async(p,r,snap)=>{
  await p.goto(base+'/'+note);const table=p.locator('.note-table').filter({hasText:'哪个分布经过一步保持不变'}).first();await table.scrollIntoViewIfNeeded();await p.waitForTimeout(350);
  r.geometry=await table.evaluate(e=>{e.scrollLeft=60;return {viewport:innerWidth,page:document.documentElement.scrollWidth,table:e.clientWidth,localScroll:e.scrollLeft}});
  await snap('table');assert(r.geometry.localScroll>0);assert(r.geometry.page<=r.geometry.viewport);
 },true);
 await test('motion',async(p,r,snap)=>{
  await p.goto(base+'/index.html');const title=p.locator('.display-name');
  r.reveal=await title.evaluate(e=>{const a=e.getAnimations().find(x=>x.animationName==='reveal-up');a.pause();const t=a.effect.getTiming();const values=[0,.5,1].map(f=>{a.currentTime=Number(t.delay)+Number(t.duration)*f;return Number(getComputedStyle(e).opacity)});a.play();return values});
  assert(r.reveal[0]===0&&r.reveal[1]>0&&r.reveal[1]<1&&r.reveal[2]===1);
  await p.goto(base+'/work.html');const work=p.locator('[data-pointer-parallax]').first();
  await work.evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished)));await p.mouse.move(20,30);await pause(320);
  r.mouse=await work.evaluate(e=>[getComputedStyle(e).translate,getComputedStyle(e).transform]);assert(!['none','0px','0px 0px'].includes(r.mouse[0])||await work.evaluate(e=>Math.abs(new DOMMatrix(getComputedStyle(e).transform).m41)>1));
  await p.emulateMedia({reducedMotion:'reduce'});await pause(280);r.interrupted=await work.evaluate(e=>getComputedStyle(e).translate);assert(['none','0px','0px 0px'].includes(r.interrupted));
  await p.emulateMedia({reducedMotion:'no-preference'});await p.goto(base+'/notes-blogs.html');const tile=p.locator('.chapter-cell').first();await tile.hover();await pause(80);await snap('hover-middle');await p.mouse.move(4,4);await pause(400);assert(await p.locator('#chapter-tip').isHidden());assert.equal(await tile.evaluate(e=>getComputedStyle(e).transform),'none');
 });
 for(const route of ['fcn-research','portfolio-management','ts-tl','treasury-options']){
  await test('nav-'+route,async(p,r)=>{
   await p.route('**/assets/*.js',route=>route.abort());await p.goto(base+'/'+route+'/index.html');await p.locator('.nav-toggle').click();assert(await p.locator('.site-nav').isVisible());await p.locator('.site-nav a[href="#contact"]').click();assert(await p.locator('#contact').isVisible());await p.locator('.nav-toggle').click();await p.locator('.site-nav a').first().click();assert(p.url().endsWith('/work.html'));
  },true)
 }
 await test('fcn',async(p,r,snap)=>{
  await p.goto(base+'/fcn-research/index.html');r.mail=await p.locator('footer a[href^="mailto:"]').getAttribute('href');
  const cards=p.locator('figure');await cards.first().waitFor();for(const card of await cards.all()){await card.scrollIntoViewIfNeeded();await card.locator('canvas').first().waitFor({timeout:10000})}
  const filter=p.locator('.chart-filters select').first();await filter.selectOption({index:1});await snap('chart');r.cards=await cards.count();assert.equal(r.mail,'mailto:yestyn_ma@163.com');
 });
 for(const route of ['portfolio-management','ts-tl','treasury-options']){
  await test('chart-'+route,async(p,r,snap)=>{
   await p.goto(base+'/'+route+'/index.html');const svg=p.locator('#root svg').first();await svg.waitFor();
   if(route==='portfolio-management'){const buttons=p.locator('button[aria-pressed]');await buttons.last().click();assert.equal(await buttons.last().getAttribute('aria-pressed'),'true')}
   await svg.scrollIntoViewIfNeeded();await svg.hover();await snap('hover');await p.setViewportSize({width:820,height:1180});await pause(100);assert(await svg.isVisible());
  })
 }
 await test('dashboard-race',async(p,r)=>{
  await p.goto(base+'/factor-dashboard/index.html');await p.waitForFunction(()=>state.chartData.lsRaw.length>0);
  const names=await p.locator('tr[data-factor]').evaluateAll(tr=>tr.map(t=>t.dataset.factor));const [slow,last]=names.slice(1,3);
  let release,seen;const held=new Promise(ok=>release=ok),started=new Promise(ok=>seen=ok);
  await p.route('**/long-short/'+slow+'.json',async route=>{seen();await held;await route.continue()});
  try{await p.locator('tr[data-factor="'+slow+'"]').click();await Promise.race([started,pause(2000)]);await p.locator('tr[data-factor="'+last+'"]').click();await p.waitForFunction(n=>document.querySelector('#icChartTitle').textContent===n,last)}finally{release()}
  await p.waitForLoadState('networkidle');
  r.correct=await p.evaluate(async name=>JSON.stringify(state.chartData.lsRaw)===JSON.stringify((await fetchBacktestNav(name)).series),last);assert(r.correct);
 });
 await test('dashboard-recovery',async(p,r,snap)=>{
  await p.route('**/summary.json',route=>route.fulfill({status:503,body:'offline'}));await p.goto(base+'/factor-dashboard/index.html');await pause(600);await snap('failed');
  assert.deepEqual(r.dialogs,[]);assert.match(await p.locator('#dashboardError').innerText(),/失败/);await p.unroute('**/summary.json');await p.locator('#refreshBtn').click();await p.waitForFunction(()=>state.chartData.lsRaw.length>0);assert.equal(await p.locator('#dashboardError').innerText(),'');await snap('restored');
 });
 await test('dashboard-history',async(p)=>{
  await p.goto(base+'/factor-dashboard/index.html');await p.locator('a[data-view=barra]').click();await p.locator('#barraUniverse').selectOption('CSI800');await p.locator('a[data-view=portfolio]').click();await p.goBack({timeout:4500});await p.locator('#barraView').waitFor();await p.goForward();await p.reload();await p.locator('#portfolioView').waitFor();
 });
 await test('dashboard-keyboard',async(p)=>{
  await p.goto(base+'/factor-dashboard/index.html');
  const choice=p.locator('tr[data-factor] button').nth(1);await choice.focus();await p.keyboard.press('Enter');
  assert.equal(await choice.getAttribute('aria-pressed'),'true');assert(await choice.evaluate(e=>document.activeElement===e));
  await p.locator('a[data-view=portfolio]').click();const run=p.locator('[data-run-id] button').nth(1);await run.focus();await p.keyboard.press('Space');
  assert.equal(await run.getAttribute('aria-pressed'),'true');assert(await run.evaluate(e=>document.activeElement===e));
 });
 await test('pet',async(p,r,snap)=>{
  await p.goto(base+'/index.html');const pet=p.locator('.desktop-pet-root'),actor=p.locator('.desktop-pet-actor'),bed=p.locator('.desktop-pet-bed--front');await actor.waitFor();
  r.start=await pet.getAttribute('data-pet-state');await snap('start');await actor.focus();await p.keyboard.press('Enter');await pause(320);r.middle=await pet.getAttribute('data-pet-state');await snap('middle');await p.keyboard.press('Enter');await pause(3200);r.end=await pet.getAttribute('data-pet-state');await snap('end');assert.equal(r.middle,'react');assert.notEqual(r.end,'react');
  const box=await bed.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height*.85);await p.mouse.down();await p.mouse.move(box.x-70,box.y-80,{steps:7});assert.equal(await pet.getAttribute('data-drag-target'),'bed');await bed.dispatchEvent('pointercancel',{pointerId:1});await p.mouse.up();await pause(700);await snap('interrupted');assert.equal(await pet.getAttribute('data-drag-target'),null);
 });
 }finally{await b.close();const file=path.join(out,'interactions.json');const prior=process.env.QA_CASES&&fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')).filter(r=>!rows.some(next=>next.name===r.name)):[];fs.writeFileSync(file,JSON.stringify([...prior,...rows],null,2));console.log(rows.map(x=>[x.name,x.pass,x.failure]));if(process.env.QA_GATE==='1'&&rows.some(r=>!r.pass))process.exitCode=1}
})().catch(e=>{console.error(e);process.exitCode=1});
