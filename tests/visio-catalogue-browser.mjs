import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
const root=resolve('web/app.lepotager.org');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  try{
    const requested=new URL(req.url,'http://localhost');
    let pathname=decodeURIComponent(requested.pathname);
    if(pathname==='/apk-release.php'&&requested.searchParams.get('app')==='dendrila-visio'){
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({available:true,version:'0.1.0',url:'https://github.com/jasmin-abernathy/dendrila-visio/releases/download/android-v0.1.0-test/dendrila-visio.apk',stale:false}));return;
    }
    if(pathname.endsWith('/'))pathname+='index.html';
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root+sep)||!Object.hasOwn(types,extname(file))||!statSync(file).isFile())throw Error('not found');
    res.writeHead(200,{'Content-Type':types[extname(file)]});res.end(readFileSync(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-proxy-server']});
mkdirSync('test-results/visio',{recursive:true});
try{
  for(const [lang,prefix] of [['fr','/projets/'],['en','/en/projects/']]){
    const page=await browser.newPage();
    const errors=[];const failures=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))failures.push(r.url());});
    await page.goto(origin+prefix+'dendrila-visio/',{waitUntil:'networkidle'});
    assert.equal(await page.locator('h1').textContent(),'Dendrila Visio');
    assert.equal(await page.locator('[data-apk-version="dendrila-visio"]').textContent(),'0.1.0');
    for(const link of await page.locator('[data-apk-link="dendrila-visio"]').all())assert.equal(await link.getAttribute('href'),'https://github.com/jasmin-abernathy/dendrila-visio/releases/download/android-v0.1.0-test/dendrila-visio.apk');
    const toggle=page.locator('.visio-eye');
    assert.equal(await toggle.locator('svg').count(),1);
    assert.equal(await page.locator('.visio-offers article').count(),4);
    for(const mode of [false,true]){
      if(mode)await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'),String(mode));
      assert.equal(await toggle.locator('svg').count(),1);
      for(const width of [320,375,390,430,768,1280]){
        await page.setViewportSize({width,height:900});
        const result=await page.evaluate(()=>{
          const cards=[...document.querySelectorAll('.visio-offers article')].map(e=>e.getBoundingClientRect());
          const links=[...document.querySelectorAll('.visio-offers .button,.visio-actions .button,.visio-eye')].map(e=>e.getBoundingClientRect());
          const width=document.documentElement.clientWidth;
          const overflowing=[...document.querySelectorAll('body *')].filter(e=>{
            const b=e.getBoundingClientRect();
            return b.width>0&&b.height>0&&(b.right>width+1||b.left< -1)&&getComputedStyle(e).visibility!=='hidden';
          }).slice(0,15).map(e=>({tag:e.tagName,classes:e.getAttribute('class'),right:Math.round(e.getBoundingClientRect().right),left:Math.round(e.getBoundingClientRect().left)}));
          return {width,scroll:document.documentElement.scrollWidth,overflowing,
            cards:cards.map(a=>({w:a.width,h:a.height})),
            overlap:cards.some((a,i)=>cards.slice(i+1).some(b=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)),
            small:links.some(a=>a.height<44||a.width<44)};
        });
        assert(result.scroll<=result.width+1&&!result.overlap&&!result.small,JSON.stringify({lang,width,mode,result}));
        if(!mode&&(width===390||width===1280))await page.screenshot({path:'test-results/visio/'+lang+'-'+width+'.png',fullPage:true,animations:'disabled'});
      }
    }
    await toggle.click();
    assert.equal(await toggle.locator('svg').count(),1);
    const faq=page.locator('.visio-faq').first();await faq.locator('summary').click();assert.equal(await faq.evaluate(d=>d.open),true);
    const offerLinks=await page.locator('.visio-offers a').all();
    assert.equal(await offerLinks[0].getAttribute('href'),'/downloads/dendrila-visio/dendrila-visio-install.zip');
    for(const link of offerLinks.slice(1))assert.match(await link.getAttribute('href'),/^mailto:contact@lepotager\.org\?subject=/);
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
    await page.close();
  }
  console.log('Visio pages: FR/EN, all four offers, six viewport widths, accessible mode, contact links and FAQ OK');
}finally{await browser.close();await new Promise(r=>server.close(r));}
