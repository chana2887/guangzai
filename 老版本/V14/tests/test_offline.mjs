import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../../Guangzai-V14.html',import.meta.url),'utf8');
const inner=JSON.parse(html.split("const freeHTML=")[1].split(/;\r?\n\/\/ Session facts/)[0]);
const src=inner.slice(inner.indexOf('const initial='),inner.indexOf('const {Display}='));
let store;
function open(){
 return vm.runInNewContext(src+';({request,jokes,riddles,manifest})',{localStorage:{getItem:()=>store,setItem:(k,v)=>store=v}});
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
assert.ok(inner.includes("w: () => action('outfit')"));
console.log('OK - three keys, 6 outfits, confirm/reload/cancel, 30 joke reveals and 30 answer explanations');
store=undefined;page=open();
const room=(await page.request('/api/state')).appearance.room;
assert.equal((await act('focus')).appearance.room,'library');
assert.equal((await act('focus')).appearance.room,room);
for(const [xp,stage,next] of [[60,'幼崽',180],[180,'成长期',400],[400,'成熟期',null]]){
 let s=await page.request('/api/state');
 while(s.growth.xp<xp)s=await act('pat');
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
assert.equal(earned.growth.xp,start.growth.xp+27);
assert.equal(earned.bond,start.bond+16);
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
 assert.equal((await act(action)).foxMotion,'whitefox-'+id);
}
await act('focus');await act('outfit');await key('center',1);
assert.equal((await act('pat')).foxMotion,undefined);
console.log('OK 23 white fox pairs, action selection and costume isolation');

store=undefined;page=open();
const wave=async zone=>(await page.request('/api/gesture',{body:{zone}})).state.foxMotion;
for(const [dir,expected] of [['right','run-right'],['right','run-right'],['left','return-right'],['left','run-left'],['right','return-left']]){
 assert.equal(await wave(dir),'whitefox-'+expected);
}
await act('room');assert.equal((await key('center',1)).appearance.room,'lotus');
assert.equal((await act('focus')).appearance.room,'library');
assert.equal((await act('focus')).appearance.room,'lotus');
await act('sleep');assert.equal(await wave('left'),'whitefox-sleep-intro');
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
