import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../Guangzai-V15.1.html',import.meta.url),'utf8');
const inner=html;
const src=inner.slice(inner.indexOf('const initial='),inner.indexOf('const {Display}='));
let store,legacyStore;
function open(){
 let now=Date.now();
 class FakeDate extends Date { constructor(...args){super(...(args.length?args:[now]))} static now(){return now} }
 const page=vm.runInNewContext(src+';({request,jokes,riddles,manifest})',{
  Date:FakeDate,
  localStorage:{getItem:k=>k==='gz-offline-v16'?(store??null):k==='gz-offline-v13'?(legacyStore??null):null,setItem:(k,v)=>{if(k==='gz-offline-v16')store=v}}
 });
 page.advance=ms=>{now+=ms};
 return page;
}
let page=open();
const key=async(key,choice)=>(await page.request('/api/button',{body:{key,choice}})).state;
const act=async action=>(await page.request('/api/interact',{body:{action}})).state;
assert.equal((await key('center')).menu.choices[1],'换装');
await key('right');
assert.equal((await key('center')).menu.kind,'outfit');
for(const id of Object.keys(page.manifest.outfits)){
  assert.equal((await key('right')).appearance.outfit,id);
}
assert.equal((await key('center')).appearance.outfit,'cloud');
page=open();
assert.equal((await page.request('/api/state')).appearance.outfit,'cloud');
await act('outfit');await key('left');
assert.equal((await key('center',7)).appearance.outfit,'cloud');
for(let i=0;i<30;i++){
 let a=await act('joke'), b=await key('center');
 assert.equal(a.menu.prompt+'\n'+b.menu.prompt,page.jokes[i]);
 let q=await act('quiz'), [title,opts,correct,why]=page.riddles[i];
 assert.equal(q.menu.prompt,title);
 let result=await key('center',i%2?correct:(correct+1)%3);
 assert.ok(result.menu.prompt.includes(why));
 assert.equal(result.menu.prompt.startsWith('猜对'),!!(i%2));
}
assert.ok(inner.includes("w:()=>action('outfit')"));
console.log('OK - three keys, 6 outfits, confirm/reload/cancel, 30 joke reveals and 30 answer explanations');
store=undefined;page=open();
const room=(await page.request('/api/state')).appearance.room;
assert.equal((await act('focus')).appearance.room,'library');
page.advance(1000);
assert.equal((await act('focus')).appearance.room,room);
for(const [xp,stage,next] of [[60,'幼崽',180],[180,'成长期',400],[400,'成熟期',null]]){
 let s=await page.request('/api/state');
 while(s.growth.xp<xp){page.advance(4000);s=await act('pat')}
 assert.equal(s.growth.stage,stage);
 assert.equal(s.growth.next,next);
 assert.equal(s.growth.percent,next?0:100);
}
page=open();
assert.equal((await page.request('/api/state')).growth.stage,'成熟期');
console.log('OK growth + study room');

store=undefined;page=open();
const start=await page.request('/api/state');
await act('pat');await act('feed');await act('play');
assert.equal((await page.request('/api/state')).variety.claimed,false);
const earned=await act('quote');
assert.equal(earned.growth.xp,start.growth.xp+30);
assert.equal(earned.bond,start.bond+22);
page=open();assert.equal((await act('quote')).growth.xp,earned.growth.xp);
store=JSON.stringify({...JSON.parse(store),day:'yesterday'});
page=open();const fresh=await page.request('/api/state');
assert.equal(fresh.variety.activities.length,0);
assert.equal(fresh.variety.claimed,false);
assert.equal(fresh.growth.xp,earned.growth.xp);
console.log('OK daily variety bonus, reload and date change');

store=undefined;page=open();
const added=Object.keys(page.manifest.guestClips);
assert.equal(added.length,23);
for(const name of added){
 const file='whitefox-'+name+'.mp4';
 assert.equal(page.manifest.clips['whitefox-'+name],file);
 assert.ok(page.manifest.transparent.includes(file));
 for(const ext of ['mp4','webm']){
  const path=new URL('../public/animations/whitefox-'+name+'.'+ext,import.meta.url);
  assert.ok(fs.statSync(path).size>1000);
  assert.ok(html.includes('"whitefox-'+name+'.'+ext+'": "data:video/'));
 }
}
for(const [action,id] of [['pat','pat-paw'],['play','play-spin'],['sleep','sleep-intro'],['sleep','sit'],['focus','idle-tail']]){
 if(id==='sit')page.advance(1000);
 assert.equal((await act(action)).foxMotion,'whitefox-'+id);
}
await act('focus');page.advance(1000);await act('focus');
await act('outfit');await key('center',1);
assert.equal((await act('pat')).foxMotion,undefined);
console.log('OK 23 white fox pairs, action selection and costume isolation');

store=undefined;page=open();
const wave=async zone=>(await page.request('/api/gesture',{body:{zone}})).state;
for(const dir of ['right','right','left','right','left','center']){
 const frame=await wave(dir);
 assert.equal(frame.side,dir==='center'?'':dir);
 assert.equal(frame.foxMotion,'whitefox-idle-tail');
}
await act('room');assert.equal((await key('center',1)).appearance.room,'lotus');
assert.equal((await act('focus')).appearance.room,'library');
page.advance(1000);
assert.equal((await act('focus')).appearance.room,'lotus');
await act('sleep');assert.equal((await wave('left')).foxMotion,'whitefox-sleep-intro');
console.log('OK white fox side gestures, scene picker, focus restore and sleep guard');

store=undefined;page=open();
const sceneIds=['plain','lotus','forest','library','meadow','woods','maple','snow','crystal','cloudscape','study'];
for (const [i,id] of sceneIds.entries()) {
 await act('room');
 assert.equal((await key('center',i)).appearance.room,id);
 page=open();
 assert.equal((await page.request('/api/state')).appearance.room,id);
}
assert.equal((await act('focus')).appearance.room,'library');
assert.equal((await act('room')).menu.selected,3);
assert.equal((await key('left')).appearance.room,'forest');
assert.equal((await key('center',11)).appearance.room,'library');
await act('room');
assert.equal((await key('center',1)).appearance.room,'lotus');
assert.equal((await page.request('/api/state')).appearance.room,'lotus');
assert.equal((await act('focus')).appearance.room,'lotus');
console.log('OK 11 scenes, reload, focus preview/cancel/confirm and restore');

store=undefined;legacyStore=JSON.stringify({day:'today',s:{growth:{xp:24}},name:'小林'});
const legacySnapshot=legacyStore;page=open();
let migrated=await page.request('/api/state');
assert.equal(migrated.growth.xp,24);
await page.request('/api/chat',{body:{text:'记得我吗'}});
assert.equal(legacyStore,legacySnapshot,'migration preserves the V13 copy');
assert.equal(JSON.parse(store).version,16,'new saves use the V16 schema');

store='{broken';legacyStore=undefined;page=open();
const damaged=await page.request('/api/state');
assert.match(damaged.storageWarning,/存档无法读取/);
await page.request('/api/chat',{body:{text:'test'}});
assert.equal(store,'{broken','damaged data is not silently overwritten');

store=undefined;page=open();
const before=(await page.request('/api/state')).growth.xp;
let first=await page.request('/api/interact',{body:{action:'pat'}});
assert.equal(first.accepted,true);
let blocked=await page.request('/api/interact',{body:{action:'pat'}});
assert.equal(blocked.accepted,false);
assert.equal(blocked.state.growth.xp,before+4);
assert.ok(blocked.state.cooldowns.pat>0);
const beforeRest=(await page.request('/api/state')).needs[0].value;
page.advance(4*3600000);
const rested=(await page.request('/api/state')).needs[0].value;
assert.ok(rested<beforeRest-11.9);
console.log('OK V13 migration, corrupt-save preservation, cooldown and needs simulation');

store=undefined;page=open();
let once=await act('pat');
for(let i=1;i<10;i++){
  if(i===5)page=open();
  const attempt=await page.request('/api/interact',{body:{action:'pat'}});
  assert.equal(attempt.accepted,false);
  assert.equal(attempt.state.growth.xp,once.growth.xp);
  assert.equal(attempt.state.variety.activities.length,once.variety.activities.length);
  assert.equal(attempt.state.today[0].value,1);
}
page.advance(4001);
assert.equal((await act('pat')).growth.xp,once.growth.xp+4);
await act('trip');const visited=await key('center',0);
page=open();
const reopened=await page.request('/api/state');
assert.equal(reopened.trip.stops[0].found[0],visited.trip.stops[0].gift);
assert.equal(reopened.trip.count,1);
assert.deepEqual([...reopened.variety.activities],[...visited.variety.activities]);
store=JSON.stringify({s:{growth:{xp:-20},bond:-1,trip:{index:999},menu:{kind:'echo'}},log:[]});
page=open();
const repaired=await page.request('/api/state');
assert.equal(repaired.growth.xp,0);
assert.equal(repaired.bond,0);
assert(repaired.trip.stops[repaired.trip.index]);
assert.equal(repaired.menu.kind,'');
console.log('OK 10 rapid taps including reload, cooldown expiry, souvenirs, activity and malformed state');
