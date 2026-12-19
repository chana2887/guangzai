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
 press(side,other(side),'C');assert.equal(s.phase,'dress');
 press(other(coat),coat,'C','C');assert.equal(s.coat,coat==='L'?'scarf':'navy');
 if(!quick){
  press('C','next','next','next','next');assert.equal(s.phase,'answer');
  assert.equal(s.seq[0],side);
  if(path!=='win'){
   press(other(side));assert.equal(s.phase,'retry');
   if(path==='skip')press('R');else press('C','next','next','next','next')
  }
  if(path!=='skip'){press(...s.seq);assert.equal(s.phase,'win');press('C')}
  assert.equal(s.phase,'route');press(gift,'C');assert.equal(s.gift,gift==='L'?'stars':'lantern');
  if(path==='skip')press('R');else press('C','C','C');
 }
 assert.equal(s.phase,'switch');
 press(side);assert.equal(s.phase,'again');press(other(side));assert.equal(s.now,other(side));
 assert.equal(describe(s)[2],side==='L'?'look-right':'look-left');
 press('C','C');assert.equal(s.first,side);assert.equal(s.phase,'recall');
 assert.equal(describe(s)[2],side==='L'?'look-left':'look-right');
 press('C');assert.ok(describe(s)[0].includes(coat==='L'?'红披风':'蓝斗篷'));
 press('C');if(!quick){assert.equal(s.phase,'give');press('C')}else assert.equal(s.gift,'');
 press('C');assert.equal(s.phase,'end');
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

const s3=[];
const readS3=decoder((key,type)=>s3.push([key,type]));
readS3('GZBOOT,2\r\nGZ1,0,N,C,0,-\nGZB1,1,PA');
readS3('T\nGZ1,0,N,C,1,PAT\nGZ1,1,R,R,1,PAT\nGZ1,1,N,C,1,PAT\n');
readS3('GZ1,2,L,L,2,FEED\nGZB1,2,FEED\nGZB1,3,PLAY\nGZB1,4,FOCUS\n');
readS3('GZ1,2,B,C,4,FOCUS\nGZB1,4,FOCUS\nGZB1,5,UNKNOWN\nGZB1,9999999999,PAT\n');
assert.deepEqual(s3,[['pat','action'],['R','ir'],['feed','action'],['L','ir'],['play','action'],['focus','action']]);
readS3('GZBOOT,2\nGZ1,17,L,L,14,PLAY\nGZ1,17,N,C,14,PLAY\n');
assert.equal(s3.length,6);
readS3('GZB1,15,FOCUS\n');
assert.equal(s3.length,7);
console.log('OK S3 boot, split frames, heartbeat deduplication, reconnect, all four keys');

const longEvents=[];
const feedLong=decoder((key,type)=>longEvents.push([key,type]));
feedLong('GZBOOT,3\nGZ1,0,N,C,10,HOLD_PAT\nGZB1,11,HOLD_PA');
feedLong('T\nGZ1,0,N,C,11,HOLD_PAT\nGZ1,0,N,C,12,HOLD_FEED\nGZB1,13,HOLD_PLAY\nGZB1,14,HOLD_FOCUS\nGZB1,15,PAT\n');
assert.deepEqual(longEvents,[['pat','hold'],['feed','hold'],['play','hold'],['focus','hold'],['pat','action']]);
const rebootEvents=[];
const reboot=decoder((key,type)=>rebootEvents.push([key,type]));
reboot(['GZBOOT,4,89ABCDEF','GZ4,89ABCDEF,0,N,C,64,PAT'].join('\n')+'\n');
reboot(['GZB4,89ABCDEF,65,PLAY','GZ4,89ABCDEF,0,N,C,65,PLAY'].join('\n')+'\n');
reboot(['GZBOOT,4,1234ABCD','GZ4,1234ABCD,0,N,C,0,-','GZB4,1234ABCD,1,FEED','GZ4,1234ABCD,0,N,C,1,FEED'].join('\n')+'\n');
assert.deepEqual(rebootEvents,[['play','action'],['feed','action']]);
const directionEvents=[];
const direction=decoder((key,type)=>directionEvents.push([key,type]));
direction(['GZBOOT,4,456789AB','GZ4,456789AB,0,N,C,0,-','GZ4,456789AB,1,L,L,0,-','GZ4,456789AB,1,B,C,0,-','GZ4,456789AB,1,L,L,0,-'].join('\n')+'\n');
assert.deepEqual(directionEvents,[['L','ir']]);
console.log('OK long press, reboot identity, duplicate heartbeat and ambiguous IR suppression');