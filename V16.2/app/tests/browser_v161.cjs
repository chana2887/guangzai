const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
 const p=await b.newPage({viewport:{width:1366,height:768}});
 p.setDefaultTimeout(6000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('dialog',d=>d.accept());
 const dest=process.argv[2]||'Guangzai-V16.2.html';
 await p.goto(dest.startsWith('http')?dest:pathToFileURL(path.resolve(dest)).href);
 const [v]=await Promise.all([p.waitForEvent('popup'),p.click('#projection')]);
 v.on('pageerror',e=>errors.push(e.message));
 const wait=t=>p.waitForTimeout(t);
 const key=async k=>{await p.keyboard.press(k);await wait(140)};
 const snap=async(w,n)=>{if(process.env.TT)await w.screenshot({path:path.join(process.env.TT,n+'.jpg'),quality:92})};
 await v.setViewportSize({width:800,height:480});
 await wait(700);await key('Enter');await wait(310);await snap(v,'newmenu');await snap(p,'newmain');
 await v.setViewportSize({width:480,height:320});await wait(250);await snap(v,'smallmenu');
 await v.setViewportSize({width:800,height:480});await key('Escape');
 await p.click('#quick');await wait(600);await key('a');
 await v.waitForFunction(()=>document.querySelector('video.is-front')?.currentTime>1.32&&document.querySelector('video.is-front').dataset.source.includes('run-left'));
 await snap(v,'newrun');await key('Enter');await key('ArrowRight');
 const expectCoat=async()=>Promise.all([p,v].map(w=>w.waitForFunction(()=>document.querySelector('video.is-front')?.dataset.source.includes('navy'),null,{timeout:1600})));
 await expectCoat();await wait(350);await snap(v,'newdress');
 for(const k of ['Enter','Enter','d','Enter','Enter','Enter','Enter','Enter']){await key(k);await expectCoat()}
 assert.match(await v.innerText('#stage-message'),/蓝斗篷/);
 await wait(200);await snap(v,'newend');await key('Escape');
 const say=async text=>{await p.fill('#say',text);await p.click('#send');await p.waitForSelector('#send:enabled');return p.innerText('#chat-reply')};
 await say('我叫小雨');await p.click('#flip');await wait(310);
 const calibration=await p.evaluate(async()=> (await request('/api/state')).optics);
 await p.click('#new-guest');await wait(280);
 const state=await p.evaluate(()=>request('/api/state'));
 assert.equal(state.growth.xp,0);assert.equal(state.appearance.outfit,'plain');assert.deepEqual(calibration,state.optics);
 assert.doesNotMatch(await say('我叫什么？'),/小雨/);
 assert.ok(!await v.isClosed());
 await p.selectOption('#profile-mode','life');await wait(320);
 for(const s of ['我叫星星','我喜欢橘子','我喜欢蓝色'])await say(s);
 await p.reload();await p.waitForSelector('#needs strong');
 assert.match(await say('我喜欢什么水果？'),/橘子/);
 assert.match(await say('我喜欢什么颜色？'),/蓝色/);
 assert.match(await say('今天考试没考好，有点难过。'),/失落/);
 if(process.argv[3]==='mock'){
   await p.click('#ai-toggle');await p.click('#ai-enable');await p.waitForSelector('#ai-dialog',{state:'hidden'});
   assert.match(await say('最近迷上了水彩画'),/模拟/);
   const rows=await p.evaluate(async()=> (await request('/api/history?type=facts')).items);
   assert.ok(rows.some(x=>x.text==='水彩画'));assert.ok(rows.every(x=>x.text!=='虚构'));
   assert.match(await say('我喜欢什么水果？'),/橘子/);
   assert.match(await p.innerText('#chat-status'),/本地回复/);
   await p.selectOption('#profile-mode','demo');await wait(300);await say('我叫小北');
   assert.ok(await p.isVisible('#ai-toggle'));assert.equal(await p.getAttribute('#ai-toggle','aria-pressed'),'false');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS rapid story, both screens, fresh guest, preferences, emotion',process.argv[3]||'offline');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
