// From the repository root, with Playwright and Edge. No physical device required.
const {chromium}=require('playwright'),{pathToFileURL}=require('url'),assert=require('node:assert/strict');
const path=require('node:path');
async function setup(){
 const browser=await chromium.launch({channel:'msedge'});
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  let stream;
  window.opens=0;
  const port={
    async open(){
      window.opens++;
      this.readable=new ReadableStream({start(c){stream=c}});
    },
    async close(){this.readable=null}
  };
  Object.defineProperty(navigator,'serial',{value:{requestPort:async()=>port}});
  window.dropSerial=()=>stream.error(new Error('USB disconnected'));
  window.sendSerial=msg=>stream.enqueue(new TextEncoder().encode(msg));
 });
 await p.goto(pathToFileURL(path.resolve('Guangzai-V15.1.html')).href);
 await p.waitForSelector('video.is-front',{state:'attached',timeout:10000});
 const wait=t=>p.waitForTimeout(t),raw=msg=>p.evaluate(s=>window.sendSerial(s),msg);
 let a=0,i=0,k=0,last='-',z='N';
 const zone=v=>'GZ1,'+i+','+v+','+(v==='N'?'C':v)+','+a+','+last+'\n';
 const ir=async val=>{if(val!=='N')i++;z=val;await raw(zone(z));await wait(65)};
 const btn=async val=>{last={L:'PAT',C:'FEED',R:'PLAY',B:'FOCUS'}[val]||'HOLD_'+val;await raw('GZB1,'+(++a)+','+last+'\n'+zone(z));await wait(68)};
 const classic=async val=>{await raw('GZK1,'+(++k)+','+val+'\n');await wait(450)};
 async function pop(){
  const [v]=await Promise.all([p.waitForEvent('popup'),p.click('#projection')]);v.on('pageerror',e=>errors.push(e.message));
  await v.setViewportSize({width:800,height:480});
  await v.waitForSelector('#actor');return v;
 }
 async function connect(){await p.click('#serial');await p.waitForSelector('#serial[data-connected=true]');await raw('GZBOOT,2\n'+zone('N'))}
 return {browser,p,pop,connect,ir,btn,classic,wait,raw,errors};
}
module.exports={setup};
if(require.main===module)(async()=>{
 const {browser,p,pop,connect,ir,btn,classic,wait,raw,errors}=await setup();
 try{
 let v=await pop();await connect();await wait(400);
 const kind=async x=>{for(const w of [p,v])assert.equal(await w.getAttribute('#stage','data-menu'),x)};
 const msg=async x=>{for(const w of [p,v])assert.ok((await w.innerText('#stage-message')).includes(x),x+' / '+await w.innerText('#stage-message'))};
 const room=async id=>{for(const w of [p,v])await w.waitForFunction(id=>{
   const im=document.querySelector('#scene-art');return im.parentNode.dataset.room===id&&im.naturalWidth>0&&im.complete&&!im.hidden&&getComputedStyle(im).display!=='none'
 },id,{timeout:3500})};
 const full=async()=>{await p.click('#fullscreen');await v.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:2500})};
 await full();
 for(const [width,height] of [[800,480],[480,320],[1024,600],[1280,720]]){
  await v.setViewportSize({width,height});await wait(130);
  assert.deepEqual(await v.evaluate(()=>{const s=document.querySelector('#stage').getBoundingClientRect();return [s.x,s.y,s.width-innerWidth,s.height-innerHeight,getComputedStyle(document.body).backgroundColor,document.body.scrollHeight-innerHeight]}),[0,0,0,0,'rgb(0, 0, 0)',0]);
 }
 await v.setViewportSize({width:800,height:480});await p.click('#flip');await wait(280);
 assert.equal(await p.locator('#optics').evaluate(e=>getComputedStyle(e).transform),'none');
 assert.equal(await v.locator('#optics').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).d),-1);
 await p.click('#flip');await p.click('#black');assert(await v.isHidden('#scene-art'));
 for(const key of 'LCRB'){
   await btn(key);await kind('home');
   assert.equal(await v.locator('#stage-choices [aria-current=true]').innerText(),'玩游戏');
   const rects=await v.locator('#stage-choices button').evaluateAll(bs=>bs.map(b=>b.getBoundingClientRect().x));
   assert.equal(rects.filter(x=>x<300).length,4);assert.equal(rects.filter(x=>x>400).length,4);
   await btn('B');await kind('');
 }
 await btn('C');await kind('home');await btn('R');await btn('R');await btn('C');await kind('room');
 const scenes=['field','lotus','forest','library','meadow','woods','maple','snow','crystal','cloudscape','study'];
 const unique=new Set();
 for(const [n,id] of scenes.entries()){
   if(n)await btn('R');await room(id);
   unique.add(await v.evaluate(()=>{const c=document.createElement('canvas');c.width=8;c.height=5;c.getContext('2d').drawImage(document.querySelector('#scene-art'),0,0,8,5);return c.toDataURL()}))
 }
 assert.equal(unique.size,11);await btn('C');await room('study');await p.click('#where');await btn('L');await room('cloudscape');await btn('B');await room('study');
 await p.keyboard.press('5');await room('library');await p.click('#where');await btn('L');await btn('L');await btn('C');await room('lotus');await p.keyboard.press('5');await room('lotus');
 console.log('PASS screen size, independent inversion, 11 synchronized backgrounds, preview/confirm/cancel, study restore');
 const metrics=async w=>w.evaluate(()=>{
   const a=document.querySelector('#actor'),c=a.querySelector('canvas'),r=c.getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let l=640,t=640,b=0,h=0,n=0;
   for(let i=3;i<data.length;i+=16)if(data[i]>100){
     const x=(i>>2)%640,y=Math.floor(i/2560);l=Math.min(l,x);t=Math.min(t,y);b=Math.max(b,x);h=Math.max(h,y);n++;
   }
   return {side:a.dataset.side,minX:(r.x-s.x+l*r.width/640)/s.width,maxX:(r.x-s.x+b*r.width/640)/s.width,height:(h-t)*r.height/640/s.height,n};
 });
 const source=()=>p.locator('video.is-front').getAttribute('data-source');
 const testSides=async()=>{
  const original=await source();const before=await metrics(v);
  for(const dir of ['L','R','L','R']){
   await ir(dir);await wait(770);
   for(const w of [p,v]){
    const m=await metrics(w);
    assert.equal(m.side,dir==='L'?'left':'right');
    assert(m.minX>.01&&m.maxX<.99&&m.n>7000&&Math.abs(before.height-m.height)<.05,JSON.stringify(m));
    assert(dir==='L'?m.maxX<.72:m.minX>.28,JSON.stringify(m));
   }
   assert.equal(await source(),original);
  }
  await ir('N');await wait(2750);assert.equal((await metrics(v)).side,'center');
  console.log('PASS position and alpha bounds on both screens',original);
 };
 await testSides();
 await p.keyboard.press('w');await btn('R');await btn('R');await btn('R');await btn('C');await wait(5300);
 assert.match(await source(),/navy-idle/);await testSides();
 await btn('C');await ir('L');await kind('home');await ir('N');
 console.log('pre games',await p.locator('#stage').getAttribute('data-menu'),await p.locator('#stage-message').innerText(),await p.locator('#last-input').innerText());
 await btn('C');console.log('one C',await p.locator('#stage').getAttribute('data-menu'),await p.locator('#stage-message').innerText(),await p.locator('#last-input').innerText());
 if(await p.getAttribute('#stage','data-menu')==='home'){await btn('C');console.log('two C',await p.locator('#stage').getAttribute('data-menu'),await p.locator('#stage-message').innerText(),await p.locator('#last-input').innerText());}
 await kind('games');await btn('C');await kind('story');await msg('哪边');
 await ir('L');await msg('左边');await ir('N');assert.match(await source(),/navy/);
 await btn('C');await msg('挑一件');await btn('R');await btn('C');await msg('穿好');
 await btn('C');await msg('另一边');await ir('R');await ir('N');await msg('右边');
 await btn('C');await btn('C');await msg('第一次');await btn('C');await msg('蓝斗篷');await btn('C');await btn('C');await msg('小小旅行');
 await p.keyboard.press('Escape');await kind('');
 await btn('L');for(const k of 'RRRC')await btn(k);await kind('growth');await msg('经验');await btn('C');await msg('亲密度');await btn('B');await btn('B');
 for(const [key,text] of [['PAT','耳朵'],['FEED','甜'],['PLAY','球'],['FOCUS','自习'],['FOCUS','休息']]){
  await btn(key);await msg(text);await kind('');
 }
 console.log('PASS S3 four-key menu, IR guard, 45s story through end and back');
 await classic('C');await kind('home');await classic('R');await classic('C');await kind('outfit');
 await raw('GZK1,4,L\nGZK1,5,R\n');await wait(200);await kind('');
 await raw('GZK1,0,BOOT\n');
 await p.click('#long');await room('meadow');await msg('哪边');
 await p.keyboard.press('Escape');await kind('pause');await msg('要结束本局');
 await p.keyboard.press('Escape');await kind('story');await msg('哪边');await p.keyboard.press('ArrowRight');await msg('我去右边');await p.keyboard.press('Enter');await msg('挑一件');
 await p.click('#where');await kind('room');await p.locator('#stage-choices button').filter({hasText:'幽林'}).click();await kind('story');await msg('挑一件');await room('forest');
 for(const w of [p,v])await w.locator('#stage-choices li').first().evaluate(el=>{window.__choiceNode=el});
 await classic('R');
 for(const w of [p,v])assert.equal(await w.evaluate(()=>document.querySelector('#stage-choices li')===window.__choiceNode),true);
 await p.click('[data-action="pat"]');await kind('story');
 await p.locator('#stage-choices button').filter({hasText:'蓝斗篷'}).click();await p.keyboard.press('Enter');await msg('穿好');
 await p.click('#restart');await msg('要从头再来吗');await btn('R');await btn('C');await msg('哪边');
 await p.click('#stop');await msg('要结束本局吗');await btn('R');await btn('C');await kind('');
 await v.close();await wait(650);v=await pop();await room('lotus');
 await p.click('#open-optics');await p.selectOption('#bind-pat','pat');await p.check('#swap-ir');await p.keyboard.press('Escape');await btn('L');await kind('home');await btn('L');await msg('耳朵');
 await ir('L');await wait(500);assert.equal((await metrics(v)).side,'right');
 await ir('N');await p.reload();await p.click('#open-optics');assert.equal(await p.inputValue('#bind-pat'),'pat');assert(await p.isChecked('#swap-ir'));
 assert.deepEqual(errors,[]);console.log('PASS classic keys + chord, story scene change, reopen, remapping + swap, reload');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});


