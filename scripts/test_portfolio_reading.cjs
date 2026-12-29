// Targeted browser checks. Set PLAYWRIGHT_MODULE and CHROMIUM_PATH as needed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.PORTFOLIO_URL || 'http://localhost:8017';
const output = process.env.CAPTURE_DIR || '/tmp/portfolio-review';
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox']});
 const errors=[], results=[]; fs.mkdirSync(output,{recursive:true});
 try {
 for(const [width,height,touch] of [[1440,1000,false],[1080,720,false],[1024,600,true],[844,390,true],[844,390,false],[390,844,true],[320,640,true]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch});
  await context.addInitScript(()=>{localStorage.setItem('vvr-v2-motion','on');localStorage.setItem('vvr-v2-timely-roam','on');});
  const page=await context.newPage(); page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)}); page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  for(const route of ['tailbench','nvidia-architectures','tailbench']){
   await page.goto(`${base}/#${route}`); await page.waitForFunction(()=>document.documentElement.dataset.companion==='off'||!!window.Timely);
   await page.evaluate(()=>finishTyping());
   assert.equal(await page.locator('#spine,#eye,#eye-mobile,#eye-coords,#tree-button').count(),0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   for(const id of ['timely-companion','timely-actor','timely-restore','timely-notice-slot']){
    assert.equal(await page.locator('#'+id).isVisible(),false);
   }
   assert.equal(await page.locator('#timely-notice-slot').evaluate(e=>e.getBoundingClientRect().height),0);
   if(route==='tailbench'&&(width>=1081||(width>=900&&width>height&&!touch))){
    const gap=await page.evaluate(()=>document.querySelector('.stage').getBoundingClientRect().top-document.querySelector('.site-nav').getBoundingClientRect().bottom);
    assert(gap>=32&&gap<=40);
    assert.equal(await page.evaluate(()=>document.querySelector('.wheel').getBoundingClientRect().top-document.querySelector('#content').getBoundingClientRect().top),0);
   }
   if(route==='nvidia-architectures'){
    const math=page.locator('.blog-equation math');assert.equal(await math.textContent(),'x=y×z+c');await math.scrollIntoViewIfNeeded();assert(await math.evaluate(e=>getComputedStyle(e).display.includes('math')&&e.getBoundingClientRect().height>0));
    await page.screenshot({path:`${output}/equation-${width}.png`});
    // Check the adjacent code examples survive the content correction.
    assert(await page.locator('.blog-code').count()>0);
   }
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:`${output}/after-${route}-${width}.png`});
   results.push({width,height,touch,route,reading:await page.locator('#content').evaluate(e=>e.getBoundingClientRect().width)});
  }
  // In-page navigation must keep dormancy, as well as hard reloads above.
  await page.locator('#wheel [data-view="tailbench"]').focus();await page.keyboard.press('ArrowRight');await page.waitForURL('**/#ctxd');
  assert.equal(await page.locator('#timely-companion').getAttribute('data-still'),'true');
  await page.evaluate(()=>command('blog'));await page.waitForURL('**/#blogs');
  await page.evaluate(()=>command('cd tailbench'));await page.waitForURL('**/#tailbench');
  assert.equal(await page.locator('#timely-companion').getAttribute('data-still'),'true');
  await context.close();
 }
 // Leaving an article straight for the landing page: the portrait must be sized for the landing layout, not the reading column.
 for(const [width,height] of [[1440,900],[1100,800],[390,844]]){
  const context=await browser.newContext({viewport:{width,height}}),page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const portrait=()=>page.locator('#portrait-canvas').evaluate(c=>({bitmap:c.width/Math.min(devicePixelRatio||1,2),shown:c.getBoundingClientRect().width}));
  await page.goto(base+'#nvidia-architectures');await page.waitForFunction(()=>document.documentElement.classList.contains('hasrail'));
  await page.evaluate(()=>document.getElementById('nav-portfolio').click());await page.waitForSelector('#portrait-canvas');await page.waitForTimeout(300);
  const size=await portrait();assert(Math.abs(size.bitmap-size.shown)<=1,`Portrait stretched at ${width}: drawn for ${size.bitmap}px, shown at ${size.shown}px`);
  await context.close();
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(`${output}/results.json`,JSON.stringify(results,null,2));console.log(JSON.stringify({passed:results.length,errors,output}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
