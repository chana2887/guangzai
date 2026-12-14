import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../show/story.js',import.meta.url),'utf8');
const {makeShow,describe,other,decoder}=vm.runInNewContext(src+';({makeShow,describe,other,decoder})');
let n=0;
for(const side of ['L','R'])for(const coat of ['L','R'])for(const gift of ['L','R'])for(const path of ['win','retry','skip','quick']){
 const quick=path==='quick', {s,send}=makeShow(quick);
 const press=(...keys)=>keys.forEach(k=>{send(k);assert.ok(describe(s));});
 press('B','C');assert.equal(s.phase,'welcome');
 press(side,other(side),'next');assert.equal(s.phase,'dress');
 press(other(coat),coat,'C','next');assert.equal(s.coat,coat==='L'?'scarf':'navy');
 if(!quick){
  press('C','next','next','next','next');assert.equal(s.phase,'answer');
  assert.equal(s.seq[0],side);
  if(path!=='win'){
   press(other(side));assert.equal(s.phase,'retry');
   if(path==='skip')press('R');else press('C','next','next','next','next')
  }
  if(path!=='skip'){press(...s.seq);assert.equal(s.phase,'win');press('next')}
  assert.equal(s.phase,'route');press(gift,'C');assert.equal(s.gift,gift==='L'?'stars':'lantern');
  if(path==='skip')press('R');else press('C','C','C');
 }
 assert.equal(s.phase,'switch');
 press(side);assert.equal(s.phase,'again');press(other(side));assert.equal(s.now,other(side));
 assert.equal(describe(s)[2],side==='L'?'look-right':'look-left');
 press('next','C');assert.equal(s.first,side);assert.equal(s.phase,'recall');
 assert.equal(describe(s)[2],side==='L'?'look-left':'look-right');
 press('next');assert.ok(describe(s)[0].includes(coat==='L'?'红披风':'蓝斗篷'));
 press('next');if(!quick){assert.equal(s.phase,'give');press('C')}else assert.equal(s.gift,'');
 press('next');assert.equal(s.phase,'end');
 press('C');assert.equal(s.first+s.now+s.coat+s.gift,'');n++;
}
let actions=[];const push=decoder((k,t)=>actions.push(k+t));
push('GZK1,0,BOOT\r\nGZ1,0,N,C\nGZ1,1,L');push(',L\nGZ1,1,L,L\nGZ1,1,B,L\nGZK1,1,C\nGZK1,1,C\nGZK1,0,R\nGZ1,2,R,R\nGZK1,2,L\n');
assert.deepEqual(actions,['Lir','Ckey','Rir','Lkey']);
console.log('OK',n,'scripted journeys incl. retry, skip and reset, serial split lines + duplicate filtering')


for(const side of ['L','R']){
 const {s,send}=makeShow();
 send(side);send(side);assert.equal(s.position,side);
 send(other(side));assert.equal(s.position,'');
 send(other(side));assert.equal(s.position,other(side));
 assert.equal(s.first,side);send('C');assert.equal(s.position,'');
 assert.equal(s.phase,'dress');
}
