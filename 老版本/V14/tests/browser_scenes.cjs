const {chromium}=require('playwright'),{pathToFileURL}=require('url'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'msedge'});try{
const p=await b.newPage({viewport:{width:960,height:600}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(pathToFileURL(process.cwd()+'/Guangzai-V14.html').href);
async function open(){
 await p.evaluate(()=>document.querySelector('#free').click());
 const f=p.frames().at(-1);await f.waitForFunction(()=>document.querySelector('#scene-art')?.naturalWidth>0);
 return f
}
let f=await open();
const names=['field','lotus','forest','library','meadow','woods','maple','snow','crystal','cloudscape','study'];
const key=key=>f.evaluate(key=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true})),key);
const click=s=>f.evaluate(s=>document.querySelector(s).click(),s);
const room=async i=>{await click('#where');await click('#stage-choices li:nth-child('+(i+1)+') button')};
async function check(id){
 await f.waitForFunction(id=>{const im=document.getElementById('scene-art');return im.parentNode.dataset.room===id&&(id==='plain'?im.hidden:!im.hidden&&im.complete&&im.naturalWidth>0&&getComputedStyle(im).display!=='none'&&im.offsetWidth>0)},id,{timeout:5000})
}
const hashes=new Set();
for(let i=0;i<names.length;i++){
 await room(i);await check(names[i]);hashes.add(await f.evaluate(()=>{const c=document.createElement('canvas');c.width=6;c.height=4;c.getContext('2d').drawImage(document.querySelector('#scene-art'),0,0,6,4);return c.toDataURL()}))
}
assert.equal(hashes.size,11);console.log('11 distinct images');
await key('5');await check('library');await room(2);await check('forest');await p.waitForTimeout(900);await check('forest');await key('5');await check('forest')
await key('g');await check('forest');await key('b');await check('plain');await key('b');await check('forest');await p.waitForTimeout(1200);await p.screenshot({path:'V14-test-forest-fixed.jpg'})
await key('g');await room(1);await check('lotus');await p.reload();f=await open();await check('lotus');await p.waitForTimeout(1200);await p.screenshot({path:'V14-test-lotus-fixed.jpg'})
assert.deepEqual(errors,[]);console.log('OK focus, projection, black, restore, reload')
}finally{await b.close()}})()
