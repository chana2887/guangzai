const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');

(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(()=>{try{localStorage.clear()}catch{}});
  const target=process.argv[2]||'http://127.0.0.1:8765/';
  await page.goto(target.startsWith('http')?target:pathToFileURL(fs.realpathSync(target)).href);
  await page.waitForFunction(()=>document.querySelector('#actor canvas')&&document.querySelector('#quick'));
  const popup=page.waitForEvent('popup');
  await page.click('#projection');
  const audience=await popup;
  audience.on('pageerror',e=>errors.push(e.stack));
  audience.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await audience.waitForFunction(()=>window.GZV16Projection&&document.querySelector('#actor canvas'));
  await audience.waitForFunction(()=>document.styleSheets.length>=4&&getComputedStyle(document.querySelector('#stage')).position==='fixed');
  await page.click('#quick');
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.menu==='story');
  await audience.waitForFunction(()=>document.querySelector('#stage')?.dataset.menu==='story');
  const center=await page.locator('#actor').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}});
  const audienceCenter=await audience.locator('#actor').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}});

  const waitSource=(screen,source)=>screen.waitForFunction(name=>document.querySelector('#stage video.is-front')?.dataset.source===name,source,{timeout:12000});
  const startRun=async(side)=>{
   // Capture during playback in the browser. Waiting for geometry checks and
   // then asking the driver for a sample can miss the first strides.
   await page.evaluate(side=>{
    const c=document.querySelector('#actor canvas'),g=document.createElement('canvas');
    g.width=160;g.height=80;
    const ctx=g.getContext('2d',{willReadFrequently:true});
    window.runSamples=[];
    const timer=setInterval(()=>{
      const v=document.querySelector('video.is-front');
      if(v?.dataset.source!=='whitefox-run-'+side+'.webm'){
        if(runSamples.length)clearInterval(timer);
        return;
      }
      ctx.globalCompositeOperation='copy';ctx.drawImage(c,0,0,160,80);
      const data=ctx.getImageData(0,0,160,80).data;
      let weight=0,x=0;
      for(let i=3;i<data.length;i+=4){weight+=data[i];x+=((i>>2)%160)*data[i]}
      runSamples.push({t:v.currentTime,x:weight?8*x/weight:null});
    },40);
    setTimeout(()=>clearInterval(timer),6000);
   },side);
   await page.click(side==='left'?'#left-ir':'#right-ir');
   const source=`whitefox-run-${side}.webm`;
   await Promise.all([waitSource(page,source),waitSource(audience,source)]);
   assert.equal(await page.locator('#stage').getAttribute('data-travel'),'video');
   assert.equal(await audience.locator('#stage').getAttribute('data-travel'),'video');
   const rect=await page.locator('#actor').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,transform:getComputedStyle(el).transform,transition:getComputedStyle(el).transitionDuration}});
   assert.deepEqual({x:rect.x,y:rect.y,width:rect.width,height:rect.height},center,'travel stays inside one fixed canvas');
   assert.equal(rect.transform,'none','canvas does not slide over the animated run');
   const projectionRect=await audience.locator('#actor').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}});
   assert.deepEqual(projectionRect,audienceCenter,'the audience display keeps its own fixed calibrated canvas');
   const video=page.locator('#stage video.is-front');
   assert.deepEqual(await video.evaluate(v=>[v.videoWidth,v.videoHeight]),[960,600],'motion clips use the shared 16:10 frame');
   assert.deepEqual(await page.locator('#actor canvas').evaluate(c=>[c.width,c.height]),[1280,640],'all clips paint into the same canvas');
   await page.waitForFunction(()=>runSamples.some(s=>s.t>2.18),null,{timeout:6000});
   const samples=await page.evaluate(()=>runSamples);
   const early=samples[0].x,late=samples.at(-1).x;
   assert.ok(Math.abs(early-680)<90,'motion must start near the center, got '+early);
   assert.ok(samples.every(s=>s.x!==null),'no empty frames');
   assert.ok(samples.some(s=>s.t>.8&&s.t<1.9&&Math.abs(s.x-early)>70),'moves during the hop');
   assert.ok(side==='left'?late<early-180:late>early+180,side+' motion '+early+' to '+late);
  };
  const waitHold=side=>Promise.all([
   waitSource(page,`whitefox-side-${side}.webm`),
   waitSource(audience,`whitefox-side-${side}.webm`),
  ]);
  const returnToCenter=async(side)=>{
   await page.click(side==='left'?'#right-ir':'#left-ir');
   const source=`whitefox-return-${side}.webm`;
   await Promise.all([waitSource(page,source),waitSource(audience,source)]);
   await Promise.all([
    page.locator('#stage video.is-front').evaluate(v=>{v.playbackRate=8}),
    audience.locator('#stage video.is-front').evaluate(v=>{v.playbackRate=8}),
   ]);
   await Promise.all([waitSource(page,'whitefox-idle-tail.webm'),waitSource(audience,'whitefox-idle-tail.webm')]);
   assert.notEqual(await page.locator('#stage').getAttribute('data-travel'),'video');
  };

  await startRun('left');
  await waitHold('left');
  await returnToCenter('left');
  await startRun('right');
  await waitHold('right');
  await returnToCenter('right');
  assert.deepEqual(errors,[]);
  await audience.close();
  console.log('PASS left/right run and return clips on both displays, fixed canvas geometry, in-frame travel and scale anchors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
