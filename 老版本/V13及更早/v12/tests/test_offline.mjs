import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../../Guangzai-V12.html',import.meta.url),'utf8');
const inner=JSON.parse(html.split("const freeHTML=")[1].split(";\n// Session facts")[0]);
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