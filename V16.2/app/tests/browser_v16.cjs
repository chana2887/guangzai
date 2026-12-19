const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(()=>{try{localStorage.clear()}catch{}});
  const target=process.argv[2]||'http://127.0.0.1:8765/';
  await page.goto(target.startsWith('http')?target:pathToFileURL(fs.realpathSync(target)).href);
  await page.waitForFunction(()=>document.querySelectorAll('#needs .metric strong').length===3);
  const source=fs.readFileSync('show/app.js','utf8'),a=source.indexOf('function metrics('),b=source.indexOf('function render(',a);
  assert(a>=0&&b>a);
  await page.addScriptTag({content:'const cachedMetrics=new WeakMap();'+source.slice(a,b)+';window.metricRegression=()=>{const root=document.createElement("div");metrics(root,[{label:"饱腹",value:71.99893666666666},{label:"精神",value:87.99911388888889},{label:"陪伴",value:99.99875944444444}]);return [...root.querySelectorAll(".metric")].map(x=>({text:x.querySelector("strong").textContent,progress:x.querySelector("progress").value}))}'});
  const exact=await page.evaluate(()=>metricRegression());
  assert.deepEqual(exact.map(x=>x.text),['72','88','100']);
  assert(Math.abs(exact[0].progress-71.99893666666666)<1e-10);
  await page.waitForTimeout(1200);
  const metrics=await page.locator('#needs .metric strong').allTextContents();
  assert(metrics.every(x=>/^\d+(?:\/\d+)?$/.test(x)),JSON.stringify(metrics));
  for(const [width,height] of [[1440,900],[900,650],[600,900],[480,320]]){
   await page.setViewportSize({width,height});
   const result=await page.locator('#needs').evaluate(el=>({
    outer:el.getBoundingClientRect().right,
    card:el.closest('.card').getBoundingClientRect().right,
    items:[...el.querySelectorAll('.metric')].map(x=>({right:x.getBoundingClientRect().right,scroll:x.scrollWidth,width:x.clientWidth,
      number:x.querySelector('strong').getBoundingClientRect().right,numberWidth:x.querySelector('strong').getBoundingClientRect().width}))
   }));
   assert(result.outer<=result.card+1,'状态卡溢出 '+width);
   assert(result.items.every(x=>x.number<=x.right+1&&x.scroll<=x.width+3),JSON.stringify(result));
  }
  await page.setViewportSize({width:1440,height:900});
  const popupPromise=page.waitForEvent('popup');
  await page.click('#projection');
  const audience=await popupPromise;
  audience.on('pageerror',e=>errors.push(e.stack));
  await audience.waitForFunction(()=>window.GZV16Projection&&document.querySelector('#actor canvas'),null,{timeout:10000});
  await audience.waitForFunction(()=>[...document.querySelectorAll('video')].some(v=>v.classList.contains('is-front')&&v.readyState>=2),null,{timeout:12000});
  assert.equal(await audience.locator('video').count(),2);
  assert.equal(await page.locator('video').count(),2);
  const src=await audience.locator('video.is-front').getAttribute('data-source');
  assert(src.endsWith('.webm'));
  await page.evaluate(async()=>{await request('/api/interact',{body:{action:'play'}})});
  await page.waitForTimeout(300);
  await audience.waitForFunction(s=>document.querySelector('video.is-front')?.dataset.source===s,src);
  const independentlyPainted=await audience.locator('#actor canvas').evaluate(c=>{
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;
   for(let i=3;i<data.length;i+=32)if(data[i]>20)n++;
   return n;
  });
  assert(independentlyPainted>250,'副屏由独立视频绘制');
  await page.selectOption('#profile-mode','life');
  await page.waitForFunction(()=>document.querySelector('#profile-mode').value==='life');
  await page.evaluate(async()=>{await request('/api/chat',{body:{text:'叫我小满'}})});
  await page.click('#open-memory');
  await page.waitForFunction(()=>document.querySelector('#memory-list').textContent.includes('小满'));
  await page.click('[data-memory=diary]');
  await page.waitForFunction(()=>document.querySelector('#memory-list time')?.textContent!=='undefined');
  await page.locator('#memory-dialog form[method=dialog] button').click();
  await page.selectOption('#profile-mode','demo');
  await page.waitForFunction(()=>document.querySelector('#open-memory').hidden);
  assert.deepEqual(errors,[]);
  console.log('PASS V16 metrics, responsive overflow, independent projection video, mode isolation and classified memory');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
