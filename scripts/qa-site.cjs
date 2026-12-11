// 在静态发布目录运行：node scripts/qa-site.cjs <站点目录> <证据目录>
const {chromium} = require('playwright-core');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const [root, out] = process.argv.slice(2).map(x => path.resolve(x));
const projects=['fcn-research','factor-dashboard','portfolio-management','ts-tl','treasury-options'];
const pages=['index.html','work.html','notes-blogs.html','logs.html',...projects.map(p=>p+'/index.html'),...fs.readdirSync(path.join(root,'notes')).filter(x=>x.endsWith('.html')).sort().map(x=>'notes/'+x)];
const subset=process.env.QA_ROUTES?.split('|');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)||!['index.html','work.html','notes-blogs.html','logs.html','VERSION','favicon.ico','css','js','images','content','blog','notes',...projects].includes(pathname.split('/')[1])){res.writeHead(403).end();return}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  if(!fs.existsSync(file)){res.writeHead(404).end();return}
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
});
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge'});
 const results=[];
 try {
 await Promise.all([['desktop',1440,900],['laptop',1280,800],['tablet',820,1180],['phone',390,844]].map(async([device,width,height])=>{
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<1000});
  await ctx.addInitScript(()=>{window.auditShift=0;window.auditReject=[];addEventListener('unhandledrejection',e=>window.auditReject.push(String(e.reason)));new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)window.auditShift+=e.value})).observe({type:'layout-shift',buffered:true})});
  fs.mkdirSync(path.join(out,device),{recursive:true});
  for(const [i,route] of pages.entries()){
   if(subset && !subset.includes(route))continue;
   const p=await ctx.newPage(), issues=new Set(), row={device,route};
   p.on('pageerror',e=>issues.add('exception '+e.message));p.on('console',m=>{if(m.type()==='error')issues.add(m.text())});
   p.on('response',r=>{if(r.status()>=400)issues.add(r.status()+' '+r.url().replace(base,''))});
   p.on('requestfailed',r=>issues.add(r.failure().errorText+' '+r.url().replace(base,'')));
   try{
    await p.goto(base+route,{waitUntil:'load',timeout:45000});
    await p.waitForTimeout(i<9?800:140);
    Object.assign(row,await p.evaluate(()=>{
     const ids=[...document.querySelectorAll('[id]')].map(x=>x.id);
     const links=[...document.querySelectorAll('a[href]')].map(a=>a.href);
     // Chromium 对收起的 details 子节点仍可能返回历史几何；它们不是可命中的控件。
     const controls=[...document.querySelectorAll('a[href], button, input')].filter(e=>!e.closest('.desktop-pet-root,details:not([open])'));
     const overlap=controls.filter(e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.width&&r.height&&x>0&&y>0&&x<innerWidth&&y<innerHeight&&document.elementFromPoint(x,y)?.closest('.desktop-pet-root')}).map(e=>e.textContent.trim().slice(0,40));
     // 装饰图层不算遮挡，只记录命中点实际落在其他可操作控件上的情况。
     const blocked=controls.flatMap(e=>{
      const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(!r.width||!r.height||x<0||y<0||x>=innerWidth||y>=innerHeight||getComputedStyle(e).visibility!=='visible')return [];
      const hit=document.elementFromPoint(x,y)?.closest('a[href],button,input');
      return hit&&hit!==e&&!hit.contains(e)&&!e.contains(hit)?[[e.textContent.trim().slice(0,25),hit.getAttribute('aria-label')||hit.textContent.trim().slice(0,25)]]:[];
     });
     const fragments=[...document.querySelectorAll('a[href^="#"]:not([data-view])')].map(a=>decodeURIComponent(a.hash.slice(1))).filter(id=>id&&!document.getElementById(id));
     return {overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),duplicates:ids.filter((v,i)=>ids.indexOf(v)<i),fragments:[...new Set(fragments)],links:[...new Set(links)],overlap,blocked,cls:window.auditShift,rejections:window.auditReject}
    }));
    row.broken=row.links.filter(h=>{if(!h.startsWith(base))return false;const u=new URL(h);return !fs.existsSync(path.join(root,decodeURIComponent(u.pathname)))}); delete row.links;
    row.image=device+'/'+String(i).padStart(2,'0')+'.jpg';await p.screenshot({path:path.join(out,row.image),quality:68,timeout:15000});
    if(route.startsWith('notes/')){
     const menu=p.locator('.article-mobile-nav details').last();
     if(await menu.isVisible())await menu.locator('summary').click();
     const a=p.locator('[data-chapter-links] a[href$=".html"]:not([aria-current]):visible').first();
     const target=await a.getAttribute('href',{timeout:3000});await a.click({timeout:3500});row.chapterClick=decodeURIComponent(new URL(p.url()).pathname).endsWith('/'+target);
    }
   }catch(e){row.failure=e.message.split('\n')[0]}
   row.errors=[...issues];results.push(row); await p.close();
  }
  await ctx.close();
 }));
 }finally{
  fs.mkdirSync(out,{recursive:true});
  const file=path.join(out,'results.json');
  const prior=subset&&fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')).filter(r=>!subset.includes(r.route)):[];
  const complete=[...prior,...results].sort((a,b)=>a.device.localeCompare(b.device)||pages.indexOf(a.route)-pages.indexOf(b.route));
  fs.writeFileSync(file,JSON.stringify(complete,null,2));
  if(process.env.QA_GATE==='1'&&complete.some(r=>r.failure||r.errors.length||r.overflow||r.duplicates.length||r.rejections.length||r.broken.length||r.fragments.length||r.overlap.length||r.blocked.length||r.chapterClick===false))process.exitCode=1;
  await browser.close();server.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
