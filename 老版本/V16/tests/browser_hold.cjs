const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');

(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const target=process.argv[2]||'http://127.0.0.1:8765/';
  await page.goto(target.startsWith('http')?target:pathToFileURL(fs.realpathSync(target)).href);
  await page.waitForSelector('#touch:not([disabled])');
  const hold=async(ms)=>{
   const box=await page.locator('#touch').boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   await page.mouse.down();
   await page.waitForTimeout(ms);
   const status=await page.locator('#touch').evaluate(el=>({holding:el.dataset.holding||'',progress:getComputedStyle(el).getPropertyValue('--hold-progress')}));
   await page.mouse.up();
   await page.waitForTimeout(120);
   return status;
  };
  // Keep a generous margin under the 650ms threshold so parallel Edge runs do
  // not turn scheduler jitter into a false long press.
  const short=await hold(350);
  assert.equal(short.holding,'true','short press shows the charging indicator');
  assert.notEqual(short.progress,'0%','charging progress advances before the threshold');
  let state=await page.evaluate(()=>request('/api/state'));
  assert.equal(state.scene,'pat','releasing before 650ms is a tap');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('#touch:not([disabled])');
  const long=await hold(720);
  assert.equal(long.holding,'done','the long press reaches the done state');
  state=await page.evaluate(()=>request('/api/state'));
  assert.equal(state.scene,'play','650ms long press triggers play');
  assert.deepEqual(errors,[]);
  console.log('PASS 650ms long-press threshold and visible charging feedback');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
