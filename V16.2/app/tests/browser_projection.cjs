const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const native=process.argv[3]==='native';
const url=process.argv[2]||pathToFileURL(path.resolve('Guangzai-V16.2.html')).href;
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:!native,args:native?['--window-size=1100,750']:[]});
 try{
  const p=await b.newPage({viewport:native?null:{width:1366,height:768}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',async r=>{if(r.url().endsWith('/api/projection'))console.log('desktop:',await r.text().catch(()=>''))});
  await p.goto(url);
  await p.waitForSelector('#needs strong');
  const transform=w=>w.locator('#optics').evaluate(el=>getComputedStyle(el).transform);
  const checkDesk=async()=>{
    assert.equal(await transform(p),'none');
    assert.equal(await p.evaluate(()=>!!document.fullscreenElement),false);
  };
  const direction=(w,sign)=>w.waitForFunction(s=>new DOMMatrix(getComputedStyle(document.querySelector('#optics')).transform).d===s,sign,{timeout:4000});
  const dimensions=w=>w.evaluate(()=>{
    const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)};
    return {window:[outerWidth,outerHeight],screen:[screen.width,screen.height],viewport:[innerWidth,innerHeight],stage:rect('stage'),optics:rect('optics'),art:rect('scene-art'),scale:getComputedStyle(document.querySelector('#optics')).transform};
  });
  const open=async()=>{
    const [w]=await Promise.all([p.waitForEvent('popup'),p.click('#projection')]);
    w.on('pageerror',e=>errors.push(e.message));
    await w.waitForSelector('video.is-front',{state:'attached'});
    await p.waitForSelector('#fullscreen:enabled',{timeout:8000});
    await w.waitForTimeout(450);
    console.log(await p.textContent('#output-status'),await dimensions(w));
    return w;
  };
  const checkFill=async w=>{
    const info=await dimensions(w);
    for(const k of ['stage','optics','art'])assert.deepEqual(info[k],[0,0,...info.viewport],k);
    assert.equal(await w.locator('#scene-art').evaluate(im=>getComputedStyle(im).objectFit),'cover');
    assert.equal(await w.locator('#ai-toggle,#output-bar,.wardrobe').count(),0);
    assert.equal(await w.evaluate(()=>getComputedStyle(document.body).overflow),'hidden');
  };
  const initial=await p.evaluate(()=>[outerWidth,outerHeight]);
  let w=await open();
  await direction(w,-1);await checkDesk();await checkFill(w);
  if(process.env.TT)await w.screenshot({path:path.join(process.env.TT,'反射屏.png')});
  if(native){
    const d=await dimensions(w);
    assert.deepEqual(d.viewport,d.screen);
    assert.deepEqual(initial,await p.evaluate(()=>[outerWidth,outerHeight]));
    assert.match(await p.textContent('#output-status'),/已全屏/);
    await p.locator('#fullscreen').evaluate(el=>el.click());
    await p.waitForSelector('#fullscreen:enabled');
    await w.waitForFunction(()=>innerHeight<screen.height,null,{timeout:3000});
    await p.locator('#fullscreen').evaluate(el=>el.click());
    await w.waitForFunction(()=>innerHeight===screen.height,null,{timeout:3000});
    await checkDesk();
    console.log('PASS native fullscreen, exit, reentry, separate upright desk');
  }else{
    // Headless Edge reports the window itself as its display. Give the
    // fallback test a simulated monitor larger than the popup.
    await w.evaluate(()=>Object.defineProperty(screen,'height',{value:1080,configurable:true}));
    if(!await w.evaluate(()=>!!document.fullscreenElement)){
      await w.mouse.click(30,75);
      await w.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:3000});
    }
    await w.evaluate(()=>document.exitFullscreen());
    for(const [width,height] of [[480,320],[800,480],[1024,600],[1280,720]]){
      await w.setViewportSize({width,height});await w.waitForTimeout(150);await checkFill(w);
    }
    await p.click('#flip');await direction(w,1);await checkDesk();
    await p.waitForTimeout(350);
    await p.reload();await p.waitForSelector('#needs strong');
    w=await open();await direction(w,1);
    await p.click('#open-optics');await p.click('#optics-form button[type=reset]');await direction(w,-1);
    await p.check('#optics-form [name=flipX]');
    await w.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('#optics')).transform).a===-1);
    await checkDesk();await p.click('#optics-form button[type=reset]');
    await p.keyboard.press('Escape');await p.click('#home');
    await w.waitForSelector('#stage-choices button');
    await checkFill(w);await direction(w,-1);await checkDesk();
    await w.waitForTimeout(250);
    if(process.env.TT)await w.screenshot({path:path.join(process.env.TT,'反射菜单.png')});
    if(process.env.TT)await p.screenshot({path:path.join(process.env.TT,'正向控制台.png')});
    console.log('PASS one-click fullscreen fallback, four viewport sizes, calibration persistence and reset');
  }
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
