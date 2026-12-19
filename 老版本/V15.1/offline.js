const request=(()=>{
let s=JSON.parse(JSON.stringify(initial));let start=0,end=0,until=0,seq=[],pos=0,handle,log=[],name='',quiz=0,quote=0,joke=0;
let day='',preview=null,storageWarning='',storageBlocked=false,updatedAt=Date.now();
const key='gz-offline-v16',legacyKey='gz-offline-v13';
const cooldownMs={pat:4000,feed:6000,play:20000,sleep:1000,focus:1000};
const storedFields=['variety','needs','growth','appearance','optics','bond','trip','today','traits'];
const clamp=(n,max)=>Math.max(0,Math.min(max,n));
function mergeDefaults(base,value){
 if(Array.isArray(base)&&!base.length){
   return Array.isArray(value)?[...new Set(value.filter(x=>typeof x==='string'&&x.length<=100))]:[];
 }
 if(Array.isArray(base))return Array.isArray(value)?base.map((item,i)=>value[i]===undefined?item:mergeDefaults(item,value[i])):base;
 if(base&&typeof base==='object'){
  if(!value||typeof value!=='object'||Array.isArray(value))return base;
  const out={...base};for(const key of Object.keys(base))out[key]=mergeDefaults(base[key],value[key]);return out
 }
 if(typeof base==='number')return typeof value==='number'&&Number.isFinite(value)?value:base;
 if(typeof base==='string')return typeof value==='string'?value:base;
 if(typeof base==='boolean')return typeof value==='boolean'?value:base;
 return value===undefined?base:value
}
try{
 let raw=localStorage.getItem(key);
 if(raw===null)raw=localStorage.getItem(legacyKey);
 if(raw!==null){
  const saved=JSON.parse(raw);
  if(!saved||typeof saved!=='object'||Array.isArray(saved)||saved.version>16)throw new Error('invalid archive');
  const partial=!saved.s||typeof saved.s!=='object'||Array.isArray(saved.s)||!Array.isArray(saved.log);
  // Restore durable fields only. Menu handlers and running games do not survive a reload.
  for(const field of storedFields)s[field]=mergeDefaults(s[field],saved.s?.[field]);
  day=typeof saved.day==='string'?saved.day:'';
  for(const action of Object.keys(cooldownMs)){
    const when=saved.s?.cooldowns?.[action];
    if(Number.isSafeInteger(when)&&when>0&&when<=Date.now())s.cooldowns[action]=when;
  }
  for(const item of [...s.needs,...s.traits])item.value=clamp(item.value,100);
  for(const item of s.today)item.value=Math.max(0,Math.floor(item.value));
  s.growth.xp=clamp(Math.floor(s.growth.xp),Number.MAX_SAFE_INTEGER);
  s.growth.bond.max=initial.growth.bond.max;
  s.bond=clamp(Math.floor(s.bond),s.growth.bond.max);
  s.trip.index=clamp(Math.floor(s.trip.index),route.length-1);
  s.trip.completed=clamp(Math.floor(s.trip.completed),route.length);
  s.trip.visiting=false;
  for(const [i,stop] of s.trip.stops.entries()){
    stop.room=route[i].room;stop.name=route[i].name;
    if(stop.gift&&!stop.found.includes(stop.gift))stop.found.push(stop.gift);
  }
  s.trip.count=s.trip.stops.reduce((sum,item)=>sum+item.found.length,0);
  for(const k of ['best','wins']){
    const n=saved.s?.echo?.[k];
    if(Number.isSafeInteger(n)&&n>=0)s.echo[k]=k==='best'?Math.min(n,s.echo.limit):n;
  }
  const cursor=Array.isArray(saved.cursor)?saved.cursor:[];
  [joke,quiz,quote]=[0,1,2].map(i=>Number.isSafeInteger(cursor[i])&&cursor[i]>=0?cursor[i]:0);
  if(!['plain','lotus','forest','library','meadow','woods','maple','snow','crystal','cloudscape','study'].includes(s.appearance.room))s.appearance.room='plain';
  if(!['plain',...Object.keys(manifest.outfits)].includes(s.appearance.outfit))s.appearance.outfit='plain';
  log=Array.isArray(saved.log)?saved.log.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)&&typeof x.label==='string').slice(0,80):[];
  name=typeof saved.name==='string'?saved.name.slice(0,40):'';
  updatedAt=Number.isFinite(saved.updatedAt)?Math.min(Date.now(),saved.updatedAt):Date.now();
  if(partial){
    if(localStorage.getItem(key)!==null)localStorage.setItem(key+'-backup-'+Date.now(),raw);
    storageWarning='存档字段不完整，缺少的内容已补齐，原始存档仍保留。';
  }
 }
}catch(error){storageBlocked=true;storageWarning='存档无法读取，已暂停自动写入。请先备份浏览器本地存档。'}
function save(){
 if(storageBlocked)return false;
 try{
   const data=Object.fromEntries(storedFields.map(field=>[field,s[field]]));
   if(preview)data.appearance={...s.appearance,[preview.a]:preview.old};
   data.trip={...s.trip,visiting:false};
   data.cooldowns=s.cooldowns;
   data.echo={best:s.echo.best,wins:s.echo.wins};
   localStorage.setItem(key,JSON.stringify({version:16,updatedAt,day,s:data,log,name,cursor:[joke,quiz,quote]}));
   return true;
 }catch{storageWarning='浏览器无法写入存档。请检查本地存储空间。';return false}
}
function menu(kind='',prompt='',choices=[],fn=null){s.menu={kind,prompt,choices,selected:0,revision:s.menu.revision+1};handle=fn}
// Keep the original interaction state for controls. Only the display chooses a clip.
let side='',autoStudyRoom=false;
const plainMotion={pat:'pat-paw',play:'play-spin',sleep:'sleep-loop',focus:'idle-tail',
  sad:'grumpy-tired',wake:'sit',idle_hop:'hop',focus_stretch:'idle'};
const durations={pat:5300,play:5300,sad:5300,wake:1500,idle_hop:2900,focus_stretch:5300};
function show(scene,msg){side='';s.scene=scene;s.message=msg;s.motion++;start=Date.now();until=start+(s.appearance.outfit==="plain"&&durations[scene]||4800);s.direction='';s.mode=scene==='sleep'?'sleep':'awake'}
function close(){echoPausedAt=null;delete s.echo.pausedAt;if(preview){s.appearance[preview.a]=preview.old;preview=null}menu();s.trip.visiting=false;delete s.echo.phase;s.echo.side='';s.guide=''}
function progress(){
 const g=s.growth;
 const [base,stage]=stages.filter(([xp])=>xp<=g.xp).pop();
 const next=stages.find(([xp])=>xp>g.xp)?.[0]??null;
 Object.assign(g,{stage,next,percent:next?Math.round(100*(g.xp-base)/(next-base)):100});
 g.unlocked=Object.entries(rewards).filter(([xp])=>g.xp>=Number(xp)).flatMap(([,items])=>items.map(([id])=>id));
 s.bond=Math.min(s.bond,g.bond.max);
 const rank=ranks.filter(([min])=>s.bond>=min).pop()[1];
 const goal=ranks.find(([min])=>s.bond<min);
 Object.assign(g.bond,{value:s.bond,rank,next:goal?{value:goal[0],rank:goal[1]}:null});
}
progress();
function reward(xp=5,bond=2,trait=-1,change=0){s.growth.xp+=xp;s.bond+=bond;if(trait>=0&&s.traits[trait])s.traits[trait].value=Math.min(100,s.traits[trait].value+change);progress();s.needs[2].value=Math.min(100,s.needs[2].value+4)}
function refreshDay(){
 const today=new Date().toDateString();
 if(today===day)return;
 day=today;
 s.variety.activities=[];s.variety.claimed=false;
 for(const goal of s.today)goal.value=0;
}
function record(kind){
 refreshDay();
 const group=groups[kind],v=s.variety;
 if(!group)return;
 if(!v.activities.includes(group))v.activities.push(group);
 if(!v.claimed&&v.activities.length>=v.target){
   v.claimed=true;s.growth.xp+=12;s.bond+=10;progress();
 }
}
function playEcho(reset=true){
 if(reset)seq=Array.from({length:Math.min(6,Math.max(2,s.echo.best+1))},()=>Math.random()<.5?0:2);
 pos=0;Object.assign(s.echo,{phase:'watch',start:Date.now(),size:seq.length,index:-1,step:0});
 menu('echo','看萤火，记住左右顺序。',['← 左边','再看一次','右边 →','退出'],i=>{
 if(i===3){close();return}
 if(s.echo.phase==='watch')return;
 if(i===1)return playEcho(false);
 if(i!==seq[pos]){close();show('sad','差一点点！再试一次吧。');return}
 s.echo.step=++pos;
 if(pos===seq.length){close();record('echo_win');s.echo.wins++;s.echo.best=Math.max(s.echo.best,pos);reward();show('idle_hop','接住了 '+pos+' 只萤火虫！')}
 });s.menu.selected=-1
}
let selectedRoom=null,echoPausedAt=Number(s.echo.pausedAt)||null;
function act(a,min=25,temporaryRoom,restoreRoom){

 if(Object.hasOwn(cooldownMs,a)&&!(a==='focus'&&end)){
  const left=cooldownMs[a]-(Date.now()-(Number(s.cooldowns[a])||0));
  if(left>0){s.message='等我缓 '+Math.ceil(left/1000)+' 秒，再来一次吧。';return false}
  if(a==='feed'&&s.needs[0].value>=96){s.message='肚子已经圆圆的啦，留着下一口吧。';return false}
  if(a==='play'&&s.needs[1].value<=15){s.message='有点累，先让我休息一会儿吧。';return false}
 }
 if(s.mode==='sleep'&&!['sleep','focus'].includes(a)){s.message='小狐狸正在睡觉，叫醒它再玩吧。';return false}
 if(end&&!['sleep','focus','room','outfit','growth','games','echo','trip'].includes(a)){s.message='我陪你自习呢，休息后再玩吧。';return false}
 close();
 if(a==='games'){
   end=0;s.focus.phase='';delete s.cooldowns.focus;menu('games','想玩哪一个？',['45 秒互动故事','完整旅行','萤火回声','返回'],i=>{
     if(i===3)return openHome();
     if(i===2)return act('echo');
     close();s.episode=i===0?'quick':'long';
   });return
 }
 if(a==='care'||a==='fun'){
   const care=a==='care';
   const actions=care?['pat','feed','play','sleep','focus']:['quiz','joke','quote'];
   const labels=care?['摸头','投喂','玩耍',s.mode==='sleep'?'叫醒':'睡觉',end?'结束自习':'一起自习']:['猜一题','听笑话','读金句'];
   menu(a,care?'今天怎么陪我呀？':'一起放松一下吧！',[...labels,'返回'],i=>{
     if(actions[i])act(actions[i]);else openHome(care?4:5);
   });return
 }
 if(a==='growth'){
   const g=s.growth;
   const pages=[
     g.stage+'  ·  '+g.xp+' 经验\n'+(g.next?'再得 '+(g.next-g.xp)+' 经验就能长大':'已经长大啦！'),
     g.bond.rank+'  ·  亲密度 '+s.bond+' / '+g.bond.max+'\n'+(g.bond.next?'离「'+g.bond.next.rank+'」还差 '+(g.bond.next.value-s.bond):'已经是最好的伙伴啦！'),
     '今日陪伴  ·  '+Math.min(s.variety.activities.length,s.variety.target)+' / '+s.variety.target+' 类\n'+(s.variety.claimed?'已领 12 经验和 10 亲密':'收集三类互动可得额外奖励')
   ];
   function page(n){menu('growth',pages[n],['下一页','返回'],i=>i?openHome(3):page((n+1)%pages.length))}
   page(0);return
 }
 if(a==='trip'){
 let t=s.trip;
 if(t.completed===7){t.completed=0;t.index=0}
 const k=t.index,r=route[k],stop=t.stops[k];t.visiting=true;autoStudyRoom=false;s.appearance.room=r.room;show('idle_lean','');
 menu('trip_choice',r.prompt,[...r.options,'回家'],i=>{
 close();if(i===2){s.appearance.room='plain';return}
 record('trip');stop.gift=r.gifts[i];stop.note=r.outcomes[i];if(!stop.found.includes(stop.gift)){stop.found.push(stop.gift);t.count++;reward()}
 t.completed=k+1;t.index=Math.min(6,k+1);
 if(k===6){t.trips++;let e=i?'月下归途':'萤火归来';if(!t.endings.includes(e))t.endings.push(e)}
 show(r.scenes[i],stop.note+'  收到「'+stop.gift+'」');
 });return}
 if(a==='echo'){show('idle','');return playEcho()}
 if(a==='room'||a==='outfit'){
 const rooms=a==='room',ids=rooms?['plain','lotus','forest','library',...route.map(r=>r.room)]:['plain','scarf','forest','navy','mint','moon','cloud'];

 const labels=rooms?['原野','仙池','幽林','书房',...route.map(r=>r.name)]:['白狐','红披风','绿衣','蓝斗篷','薄荷绿','月纹','云纱'];
 const current=temporaryRoom??(rooms && end && autoStudyRoom?'library':s.appearance[a]);
 preview={a,ids,labels,old:rooms&&temporaryRoom?(restoreRoom??s.appearance[a]):s.appearance[a],current};s.appearance[a]=current;if(!rooms)show('idle','');
 menu(a,rooms?'左右预览 · 确认换景':'左右试穿 · 确认穿上',[...labels,'取消'],i=>{const keep=ids[i];close();if(keep){if(rooms)selectedRoom=keep;if(temporaryRoom)return;if(rooms)autoStudyRoom=false;s.appearance[a]=keep;if(!rooms)show('happy','换好啦，'+labels[i])}else if(!rooms)show('idle','已取消')});
 s.menu.selected=Math.max(0,ids.indexOf(current));return}
 if(a==='quiz'){let [q,opt,answer,why]=riddles[quiz++%riddles.length];show('think','');menu('riddle',q,[...opt,'退出'],i=>{close();if(i===3)return;record('riddle');
 show(i===answer?'happy':'idle_lean','');menu('answer',(i===answer?'猜对啦！':'答案是「'+opt[answer]+'」。')+'\n'+why,['下一题','返回'],n=>n?close():act('quiz'))});return}
 if(a==='joke'){let lines=jokes[joke++%jokes.length].split('\n'),last=lines.pop();show('idle_lean','');
 menu('setup',lines.join('\n'),['然后呢？','返回'],i=>{if(i)return close();record('joke');show('happy','');menu('punch',last,['再讲一个','猜一题','返回'],k=>k===2?close():act(k?'quiz':'joke'))});return}
 if(a==='quote'){record('quote');let q=quotes[quote++%quotes.length];menu('quote_card',q.text,['看译意','下一句','返回'],i=>{close();if(i===0)show('think',q.translation+' '+q.work);if(i===1)act(a)});return}
 if(a==='focus'){s.cooldowns.focus=Date.now();autoStudyRoom=!end;end=end?0:Date.now()+60000*min;s.focus.minutes=min;show(end?'focus':'idle',end?'我陪你一起自习。':'休息一下吧。');return true}
 if(a==='sleep'){s.cooldowns.sleep=Date.now();let wake=s.mode==='sleep';s.mode=wake?'awake':'sleep';show(wake?'wake':'sleep',wake?'早呀！我醒啦。':'我先打个盹。');return true}
 s.cooldowns[a]=Date.now();
 record(a==='play'?'play_done':a);
 show(a,{pat:'再摸摸耳朵，好舒服。',feed:'好甜呀！',play:'看我把球叼回来！'}[a]||'');
 if(a==='pat'){reward(4,3,0,3);s.needs[2].value=Math.min(100,s.needs[2].value+15)}
 else if(a==='feed'){reward(6,4,3,2);s.needs[0].value=Math.min(100,s.needs[0].value+26)}
 else if(a==='play'){reward(8,5,1,3);s.needs[1].value=Math.max(0,s.needs[1].value-12);s.needs[0].value=Math.max(0,s.needs[0].value-6)}
 let n=s.today.find(x=>x.label===({pat:'摸头',feed:'投喂'})[a]);if(n)n.value++;
 return true;
}
function openHome(index=0){
 side='';
 const actions=['games','outfit','room','growth','care','fun','trip'];
 menu('home','想一起做什么？',['玩游戏','换装','换场景','成长','日常陪伴','趣味互动','七站来信','收起菜单'],i=>{
   if(actions[i])act(actions[i]);else close();
 });
 s.menu.selected=index;
}
function tick(){
 refreshDay();
 const now=Date.now(),hours=Math.max(0,Math.min(8*3600000,now-updatedAt))/3600000;updatedAt=now;
 s.serverTime=now/1000;s.playElapsed=(now-start)/1000;
 if(hours){s.needs[0].value=Math.max(0,s.needs[0].value-hours*3);s.needs[1].value=Math.max(0,Math.min(100,s.needs[1].value+hours*(s.mode==='sleep'?34:-2.5)));s.needs[2].value=Math.max(0,s.needs[2].value-hours*3.5)}
 if(end&&end<=now){end=0;record('focus_done');s.today.find(x=>x.label==='自习分钟').value+=Number(s.focus.minutes);s.growth.xp+=s.focus.minutes*2;s.bond+=3+Math.floor(s.focus.minutes/5)+(s.echo.best>=5?3:0);s.traits[3].value=Math.min(100,s.traits[3].value+5);progress();save();show(s.appearance.outfit==='plain'?'focus_stretch':'happy','辛苦啦，休息一下吧！')}
 s.focus.phase=end?'work':'';s.focus.remaining=Math.max(0,Math.ceil((end-now)/1000));
 if(now>until&&s.mode!=='sleep'){s.scene=end?'focus':'idle';s.message='';s.direction=''}
 if(s.echo.phase==='watch'&&echoPausedAt===null&&!s.echo.pausedAt){let t=now-s.echo.start-450,i=Math.floor(t/950);s.echo.index=i;s.echo.side=i>=0&&i<seq.length&&t%950<660?(seq[i]?'right':'left'):'';
 if(i>=seq.length){s.echo.phase='answer';s.menu.prompt='轮到你啦，按顺序选左右。';s.menu.selected=1;s.menu.revision++}}
 const view=JSON.parse(JSON.stringify(s));view.side=side;
 view.cooldowns=Object.fromEntries(Object.entries(cooldownMs).map(([a,ms])=>[a,Math.max(0,(ms-(now-(s.cooldowns[a]||0)))/1000)]));
 if(storageWarning)view.storageWarning=storageWarning;
 if(end && autoStudyRoom && preview?.a!=='room')view.appearance.room='library';
 if(view.appearance.outfit==='plain'){
   let motion=plainMotion[view.scene]||(view.scene==='idle'?'idle-tail':'');
   if(view.scene==='sleep'&&view.playElapsed<3.875)motion='sleep-intro';
   if(motion)view.foxMotion='whitefox-'+motion;
 }
 return view
}
return async function(path,{body:b={}}={}){
 if(path==='/api/state')return tick()
 if(path==='/api/echo-pause'){
   if(s.echo.phase){
     if(b.paused&&echoPausedAt===null){echoPausedAt=Date.now();s.echo.pausedAt=echoPausedAt;save()}
     if(!b.paused&&echoPausedAt!==null){
       s.echo.start+=Date.now()-echoPausedAt;echoPausedAt=null;delete s.echo.pausedAt;save();
     }
   }
   return {state:tick()};
 }
 if(echoPausedAt!==null&&path==='/api/button')return {accepted:false,state:tick()};
 selectedRoom=null;
 if(path.startsWith('/api/history'))return {items:log};
 if(path==='/api/export')return {items:log};
 if(path==='/api/standby'){close();show('idle','')}
 if(path==='/api/dismiss')close();
 if(path==='/api/story-complete'){reward()}
 if(path==='/api/optics')s.optics=b;
 let accepted=true;
 if(path==='/api/interact')accepted=act(b.action,b.minutes,b.action==='room'?b.temporaryRoom:undefined,b.action==='room'?b.restoreRoom:undefined)!==false;
 if(path==='/api/button'){
 const m=s.menu;

 if(b.revision!=null&&b.revision!==m.revision)return {accepted:false,state:tick()};
 if(!m.kind)openHome();
 else if(b.key==='center'||m.kind==='echo')handle?.(b.choice??({left:0,right:2}[b.key]??m.selected));
 else {m.selected=(m.selected+(b.key==='left'?-1:1)+m.choices.length)%m.choices.length;m.revision++;if(preview){s.appearance[preview.a]=preview.ids[m.selected]||preview.current;if(preview.a!=='room')s.motion++}}
 }
 if(path==='/api/gesture'&&s.mode!=='sleep'&&!s.menu.kind){
   const dir=b.zone;
   if(dir==='center')side='';
   else if(dir==='both'){show('wave','');s.direction='both'}
   else if(['left','right'].includes(dir)&&dir!==side){
     // Movement is a position change. Keep the current clip, outfit and clock.
     side=dir;
   }
   s.hardware.event++;s.hardware.target=side||s.direction||'center';
 }
 if(path==='/api/chat'){close();record('chat');s.today.find(x=>x.label==='聊天').value++;let m=b.text.match(/(?:叫我|我叫)([^，。！ ]+)/);if(m)name=m[1];show('happy',m?'记住啦，'+name+'！':(name?name+'，':'')+'我在呢。一起去旅行吗？');log.unshift({label:'聊天',text:b.text,data:{reply:s.message},time:Date.now()/1000});log=log.slice(0,80)}
 const episode=s.episode;delete s.episode;
 const state=tick();save();
 return {accepted,state,episode,selectedRoom,reply:s.message,source:'local'}
}
})();
