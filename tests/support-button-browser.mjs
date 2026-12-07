import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const live = process.argv.includes('--live');
const root = resolve('web/app.lepotager.org');
const widths = [320,375,390,430,768,1280];
const out = 'test-results/buttons';
mkdirSync(out,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const server=createServer((req,res)=>{
  try{
    let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname.endsWith('/'))pathname+='index.html';
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root+sep)||!Object.hasOwn(types,extname(file))||!statSync(file).isFile())throw Error('not found');
    res.writeHead(200,{'Content-Type':types[extname(file)]});res.end(readFileSync(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-proxy-server']});
const localPages=['/soutenir/','/','/en/','/mentions-legales.html','/en/legal-notice.html'];
for(const prefix of ['projets','en/projects']){
  for(const name of readdirSync(resolve(root,prefix),{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name)){
    localPages.push('/'+prefix+'/'+name+'/');
  }
}
const appOnly=process.argv.includes('--app-only');
const liveTargets=[
  ['app','https://app.lepotager.org/soutenir/'],
  ['vevak','https://vevak.lepotager.org/soutenir/'],
  ['vevak-en','https://vevak.lepotager.org/en/support/'],
  ['advarp','https://www.advarp.org/soutenir.php'],
  ['advarp-2027','https://2027.advarp.org/soutenir/'],
];
const targets=live?(appOnly?liveTargets.slice(0,1):liveTargets):localPages.map(path=>['app',origin+path]);
const strictFailures=[],otherFailures=[];
let checked=0,measurements=0;
try{
  for(const [kind,url] of targets){
    const support=/\/soutenir(?:\/|\.php)|\/en\/support\//.test(url);
    const page=await browser.newPage({viewport:{width:390,height:900}});
    const host=new URL(url).hostname;
    // Do not load third-party widgets, analytics or payment frames, and never submit a payment.
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      return u.hostname===host||u.protocol==='data:'||u.protocol==='blob:'?route.continue():route.abort();
    });
    try{
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:20000});
      assert.equal(response?.status(),200);
      await page.evaluate(()=>document.fonts.ready);
      if(support)assert.equal(await page.locator('a[href="https://revolut.me/jasumino"]').count(),1);
      const sizes=support||url===origin+'/'||url===origin+'/en/'?widths:[390,1280];
      for(const mode of [false,true]){
        await page.evaluate(({kind,mode})=>{
          document.documentElement.dataset.appAccessible=String(mode);
          document.documentElement.dataset.vevakAccessible=String(mode);
          document.documentElement.classList.toggle('a11y-readable',mode);
          document.body.classList.toggle('accessible',mode);
        },{kind,mode});
        for(const width of sizes){
          await page.setViewportSize({width,height:900});
          const result=await page.evaluate(()=>{
            const rgb=s=>{const m=s.match(/rgba?\(([^)]+)\)/);if(!m)return [0,0,0,0];const a=m[1].split(/[,\s/]+/).filter(Boolean).map(Number);return [a[0],a[1],a[2],a.length>3?a[3]:1];};
            const over=(fg,bg)=>{const a=fg[3];return [0,1,2].map(i=>fg[i]*a+bg[i]*(1-a)).concat(1);};
            const luminance=c=>[0,1,2].map(i=>{const v=c[i]/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
            const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
            const background=e=>{const stack=[];for(let p=e;p;p=p.parentElement)stack.push(rgb(getComputedStyle(p).backgroundColor));return stack.reverse().reduce((b,f)=>over(f,b),[255,255,255,1]);};
            const w=document.documentElement.clientWidth;
            return [...document.querySelectorAll('a.button,a.btn,a.support-button,a.support-submit,a.cta-button,a.tipeee-project-cart-iframe,.detail-actions a,button.button,button.btn')].flatMap(e=>{
              const s=getComputedStyle(e),b=e.getBoundingClientRect(),label=(e.innerText||e.getAttribute('aria-label')||'').trim();
              if(!label||b.width<=0||b.height<=0||s.visibility==='hidden'||s.display==='none'||e.closest('[hidden]')||e.disabled)return [];
              const bg=background(e),fg=over(rgb(s.color),bg),contrast=ratio(fg,bg);
              const large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700);
              return [{label:label.slice(0,100),href:e.getAttribute('href')||'',contrast:+contrast.toFixed(2),threshold:large?3:4.5,fg:s.color,bg:s.backgroundColor,w:Math.round(b.width),h:Math.round(b.height),overflow:b.left< -1||b.right>w+1,clipped:e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2}];
            });
          });
          measurements+=result.length;
          for(const item of result){
            const issue=item.contrast<item.threshold||item.overflow||item.clipped;
            const target=item.href==='https://revolut.me/jasumino'||/Wero|Voir les projets|Soutenir.*Tipeee|Contribuer.*Revolut|Contribute.*Revolut/.test(item.label);
            if(issue)(support&&target?strictFailures:otherFailures).push({url,width,mode,...item});
          }
          if(support&&(width===390||width===1280)){
            const button=page.locator('a[href="https://revolut.me/jasumino"]');
            const state=async()=>button.evaluate(e=>{const s=getComputedStyle(e);const b=e.getBoundingClientRect();return {color:s.color,background:s.backgroundColor,outline:s.outlineStyle,width:b.width,height:b.height};});
            const before=await state();
            assert(before.height>=44&&before.width>=44,JSON.stringify({url,width,mode,before}));
            await button.hover();
            const hover=await state();
            await button.focus();
            const focus=await state();
            assert(![hover,focus].some(s=>s.color===s.background),JSON.stringify({url,width,mode,hover,focus}));
            await button.screenshot({path:out+'/'+kind+'-'+width+'-'+Number(mode)+'.png',animations:'disabled'});
            await page.mouse.move(0,0);
            await button.blur();
          }
        }
      }
      checked++;
      console.log('Checked '+url);
    }catch(error){strictFailures.push({url,error:String(error)});}
    finally{await page.close();}
  }
  console.log('BUTTON_AUDIT '+JSON.stringify({live,checked,measurements,strictFailures,otherFailures}));
  assert.equal(strictFailures.length,0,'Critical support buttons must pass contrast and layout checks');
  if(!live)assert.equal(otherFailures.length,0,'Catalogue buttons must not overflow or fail contrast');
}finally{await browser.close();await new Promise(r=>server.close(r));}
