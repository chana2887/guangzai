import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../core/pet-engine.js';
import {notebook} from '../core/memory.js';
import {decode,persistence} from '../core/storage.js';
import {catalog} from '../core/catalog.js';
function fixture(seed={},random=0){
 let now=1_800_000_000_000;
 const data=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
 const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const engine=profile=>createEngine({profile,store,now:()=>now,random:()=>random});
 return {store,engine:()=>engine('life'),demo:()=>engine('demo'),advance:n=>now+=n,get now(){return now},data};
}
async function call(e,path,body={}){return e(path,{body})}
test('V16 需要数值内部保留小数、行动冷却及写入重开可恢复',async()=>{
 const f=fixture(),e=f.engine();
 let s=await e('/api/state');
 assert.equal(s.needs[0].value,72);
 f.advance(60_000);s=await e('/api/state');
 assert.ok(s.needs[0].value<72&&s.needs[0].value%1!==0);
 let r=await call(e,'/api/interact',{action:'pat'});assert.equal(r.accepted,true);
 const first=r.state.growth.xp;
 f.advance(100);r=await call(e,'/api/interact',{action:'pat'});
 assert.equal(r.accepted,false);assert.equal(r.state.growth.xp,first);
 f.advance(4_000);r=await call(e,'/api/interact',{action:'pat'});
 assert.equal(r.accepted,true);assert.equal(r.state.growth.xp,first+4);
 assert.match(r.state.personality,/亲人|养成中/);
 const reboot=await f.engine()('/api/state');assert.equal(reboot.growth.xp,8);
 const saved=JSON.parse(f.data.get('gz16-life'));assert.equal(saved.profile,'life');
 assert.equal(f.data.has('gz16-demo'),false);
});
test('V16 日常和展台存档隔离，展台不暴露个人记忆',async()=>{
 const f=fixture(),life=f.engine(),demo=f.demo();
 await call(life,'/api/chat',{text:'叫我小满'});
 await call(demo,'/api/interact',{action:'feed'});
 assert.equal((await demo('/api/state')).growth.xp,6);
 assert.equal((await life('/api/state')).growth.xp,0);
 await assert.rejects(()=>demo('/api/history?type=facts'),/不开放/);
 assert.equal((await life('/api/history?type=facts')).items[0].text,'小满');
});
test('V16 事实可以搜索、收起、重开；分类查询和导出一致',async()=>{
 const f=fixture(),e=f.engine();
 await call(e,'/api/chat',{text:'我喜欢星星'});
 await call(e,'/api/chat',{text:'我习惯每天散步'});
 await call(e,'/api/interact',{action:'pat'});
 let facts=await e('/api/history?type=facts&q=星星');
 assert.equal(facts.items.length,1);
 await call(e,'/api/archive',{id:facts.items[0].id});
 assert.equal((await e('/api/history?type=facts')).items.length,1);
 assert.equal((await e('/api/history?type=facts&past=1')).items.length,2);
 await call(e,'/api/reopen',{id:facts.items.find(x=>x.text.includes('星星')).id});
 assert.ok((await e('/api/history?type=facts')).items.some(x=>x.current===1&&x.text==='星星'));
 await assert.rejects(()=>e('/api/history?type=all'),/分类/);
 assert.equal((await e('/api/export?type=facts&q=星星')).items.length,1);
 assert.ok((await e('/api/history?type=events')).items.some(x=>x.kind==='chat'));
 assert.ok((await e('/api/history?type=diary')).items.some(x=>x.day&&x.text.includes('摸摸头')));
});
test('V16 解锁受日常经验门槛控制，展台可试穿但不污染日常解锁',async()=>{
 const f=fixture(),life=f.engine(),demo=f.demo();
 let s=await call(life,'/api/interact',{action:'outfit'});assert.equal(s.state.menu.kind,'outfit');
 s=await call(life,'/api/button',{key:'right',revision:s.state.menu.revision});
 assert.match(s.state.menu.prompt,/60 经验解锁/);
 const xp=s.state.growth.xp;
 s=await call(life,'/api/button',{key:'center',choice:1,revision:s.state.menu.revision});
 assert.equal(s.accepted,false);assert.equal(s.state.growth.xp,xp);
 const d=await call(demo,'/api/interact',{action:'outfit'});
 const trial=await call(demo,'/api/button',{key:'center',choice:1,revision:d.state.menu.revision});
 assert.equal(trial.state.appearance.outfit,'scarf');
 assert.equal((await life('/api/state')).kept.includes('scarf'),false);
});
test('V16 追光与倾听天赋只在达标后增加准确奖励；取消自习不结算',async()=>{
 const f=fixture(),saved={version:16,schema:1,profile:'life',updatedAt:f.now,day:'',log:[],facts:[],diary:[],s:{growth:{xp:0},bond:0,echo:{best:3,wins:0},appearance:{room:'plain',outfit:'plain'}}};
 f.data.set('gz16-life',JSON.stringify(saved));
 let e=f.engine(),r=await call(e,'/api/interact',{action:'play'});const xp=r.state.growth.xp;
 f.advance(5_301);r=await e('/api/state');assert.equal(r.growth.xp,xp+10);
 assert.ok(r.talents.includes('追光'));
 f.advance(20_001);r=await call(e,'/api/interact',{action:'focus',minutes:5});
 assert.equal(r.state.focus.phase,'work');const before=r.state.growth.xp,bond=r.state.bond;
 r=await call(e,'/api/interact',{action:'focus',minutes:5});
 assert.equal(r.state.focus.phase,'');assert.equal(r.state.growth.xp,before);assert.equal(r.state.bond,bond);
});
test('V16 完成自习调用倾听，重复故事结算不重复发奖',async()=>{
 const f=fixture(),saved={version:16,schema:1,profile:'life',updatedAt:f.now,day:'',log:[],facts:[],diary:[],s:{growth:{xp:0},bond:0,echo:{best:5,wins:0}}};
 f.data.set('gz16-life',JSON.stringify(saved));
 const e=f.engine();let r=await call(e,'/api/interact',{action:'focus',minutes:5});const before=r.state.bond;
 f.advance(300_001);r=await e('/api/state');assert.equal(r.growth.xp,10);assert.equal(r.bond,before+7);
 const trip=r.trip.index;
 const ticket=(await call(e,'/api/story-start')).storyId;
 r=await call(e,'/api/story-complete',{id:ticket,first:'L',coat:'scarf',gift:'stars'});
 const xp=r.state.growth.xp,events=(await e('/api/history?type=events')).items.length;
 r=await call(e,'/api/story-complete',{id:ticket,first:'L',coat:'scarf',gift:'stars'});
 assert.equal(r.accepted,false);assert.equal(r.state.growth.xp,xp);
 assert.equal((await e('/api/history?type=events')).items.length,events);assert.equal(trip,0);
});
test('V16 七站旅行正确进行方向追踪、雪地反向题和纪念品回忆，结局统一',async()=>{
 const f=fixture({},.9),e=f.engine();
 await call(e,'/api/interact',{action:'trip'});
 const pick=async i=>call(e,'/api/button',{key:'center',choice:i,revision:(await e('/api/state')).menu.revision});
 const next=async()=>pick(0);
 for(let stop=0;stop<7;stop++){
   if(stop===1){await pick(1);await pick(0)}
   else if(stop===5){await pick(1);await pick(1)}
   else if(stop===3){await pick(0);await pick(1)}
   else if(stop===2){await pick(0);await pick(0)}
   else if(stop===4){await pick(1);await pick(1)}
   else if(stop===6){await pick(0);await pick(0)}
   else await pick(0);
   if(stop===0){await next();continue}
   if(stop<6)await next();
 }
 let s=await e('/api/state');
 assert.equal(s.trip.completed,7);assert.equal(s.trip.ending,'逐风旅伴');
 assert.equal(s.trip.endings[0],'逐风旅伴');
 assert.ok((await e('/api/history?type=diary')).items.some(x=>x.text.includes('逐风旅伴')));
});
test('V16 存档字段缺失可补齐，损坏数据只读隔离，不静默覆盖',async()=>{
 const now=1_800_000_000_000,store={v:'{"version":16,"s":{"growth":{"xp":4}}}',getItem(){return this.v},setItem(k,v){this.written=v}};
 const db=persistence('life',store,()=>now),x=db.read();
 assert.equal(x.s.growth.xp,4);assert.equal(x.partial,true);assert.equal(db.warning.includes('不完整'),true);
 const corrupt={getItem(){return '{not-json'},setItem(){throw Error('should not overwrite')}};
 const blocked=persistence('life',corrupt,()=>now);assert.equal(blocked.read().s.growth.xp,0);
 assert.equal(blocked.write({}),false);assert.match(blocked.warning,/暂停写入/);
 assert.throws(()=>decode({version:99,s:{}},'life',()=>now),/版本/);
 const restoreStore={value:null,getItem(){return this.value},setItem(k,v){if(k.endsWith('-backup-'+now))return;this.value=v}};
 const db2=persistence('life',restoreStore,()=>now);db2.read();const valid={version:16,schema:1,profile:'life',updatedAt:now,day:'2026-12-19',facts:[],log:[],diary:[],s:{growth:{xp:11},bond:9,needs:[],traits:[]}};
 assert.throws(()=>db2.restore(JSON.stringify({...valid,profile:'demo'})),/模式不匹配/);
 const f3=fixture(),e3=f3.engine();await e3('/api/state');const complete=f3.data.get('gz16-life');
 restoreStore.value=complete;const db3=persistence('life',restoreStore,()=>now);db3.read();
 assert.doesNotThrow(()=>db3.restore(complete));assert.ok([...f3.data.keys()].every(k=>k==='gz16-life'));
});

test('反射屏默认上下翻转，旧存档只迁移一次，手动设置可保留',async()=>{
 const f=fixture();
 for(const e of [f.engine(),f.demo()]){
   const state=await e('/api/state');
   assert.deepEqual(state.optics,{flipY:true,flipX:false,x:0,y:0,rotation:0,grid:false,scale:100});
 }
 const raw=JSON.parse(f.data.get('gz16-demo'));
 delete raw.opticsVersion;
 raw.s.optics={flipX:true,flipY:false,rotation:90,x:-4,y:3,scale:97,grid:false};
 f.data.set('gz16-demo',JSON.stringify(raw));
 const migrated=f.demo();
 assert.deepEqual((await migrated('/api/state')).optics,{...raw.s.optics,flipY:true});
 await call(migrated,'/api/optics',raw.s.optics);
 assert.deepEqual((await f.demo()('/api/state')).optics,raw.s.optics);
 assert.equal((await f.engine()('/api/state')).optics.flipY,true);
});
