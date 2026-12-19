import {catalog} from './catalog.js';
import {ACTION_COOLDOWNS as cooldowns, STORY_REWARD,TALENTS,NEED_DECAY_PER_HOUR} from './rules.js';
import {persistence,ids,clamp,optics} from './storage.js';
import {notebook,localDay} from './memory.js';
import {visit} from './journey.js';
const {route,rewards,stages,ranks,groups,riddles,jokes,quotes}=catalog;
const labels={room:['原野','仙池','幽林','书房',...route.map(r=>r.name)],outfit:['白狐','红披风','绿衣','蓝斗篷','薄荷绿','月纹','云纱']};
const plainMotion={pat:'pat-paw',play:'play-spin',sleep:'sleep-loop',focus:'idle-tail',sad:'grumpy-tired',wake:'sit',idle_hop:'hop',focus_stretch:'idle'};
export function createEngine({profile='demo',store,now=Date.now,random=Math.random}={}){
 const db=persistence(profile,store,now);
 let {s,saved,day,updatedAt,end,playDue,cursor,story}=db.read();
 const book=notebook(saved,now);
 const demo=profile==='demo';
 const g=s.growth,t=s.trip;
 let [joke,quiz,quote]=cursor;
 let start=now(),until=0,lastAction=now(),side='',handle,preview,selectedRoom,pausedAt=null,seq=[],pos=0;
 let autoStudy=!!end,episode,storyId=null,serial=0,inviteAt=now()+60000;
 function snapshot(){
   const {variety,needs,growth,appearance,mode,bond,trip,today,traits,kept,cooldowns,focus,echo}=s;
   return {version:16,schema:1,opticsVersion:1,profile,updatedAt,day,end,playDue,story,cursor:[joke,quiz,quote],...book.save(),
     s:{variety,needs,growth,mode,bond,trip,today,traits,kept,cooldowns,focus,optics:s.optics,appearance,
       echo:{best:echo.best,wins:echo.wins,day:echo.day}}};
 }
 const save=()=>db.write(snapshot());
 function menu(kind='',prompt='',choices=[],fn=null){
   s.menu={kind,prompt,choices,selected:0,revision:s.menu.revision+1};handle=fn;
 }
 function close(){
   preview=null;menu();t.visiting=false;t.index=Math.min(6,t.completed);s.guide='';
   pausedAt=null;delete s.echo.phase;delete s.echo.timeline;s.echo.side='';
 }
 function show(scene,msg='',ms=5300){
   side='';s.scene=scene;s.message=msg;s.motion++;start=now();until=start+ms;s.direction='';
 }
 function progress(){
   const [base,stage]=stages.filter(([xp])=>xp<=g.xp).at(-1);
   const next=stages.find(([xp])=>xp>g.xp)?.[0]??null;
   Object.assign(g,{stage,next,percent:next?Math.round(100*(g.xp-base)/(next-base)):100});
   g.unlocked=rewards.filter(([xp])=>g.xp>=xp).flatMap(([,items])=>items.map(([id])=>id));
   if(!demo)s.kept=[...new Set([...s.kept,...g.unlocked.filter(id=>ids.outfit.includes(id))])];
   g.scale=[.92,.96,1,1.035][stages.findIndex(x=>x[0]===base)];
   const rank=ranks.filter(([min])=>s.bond>=min).at(-1)[1],goal=ranks.find(([min])=>s.bond<min);
   Object.assign(g.bond,{value:s.bond,rank,next:goal?{value:goal[0],rank:goal[1]}:null});
   const top=s.traits.reduce((a,b)=>b.value>a.value?b:a);
   s.personality=top.value>=55?top.label:'性格养成中';
   s.talents=Object.values(TALENTS).filter(x=>s.echo.best>=x.best).map(x=>x.name);
 }
 progress();
 function reward(xp,bond,trait,change=0){
   const old=[g.stage,g.bond.rank,s.personality,g.xp];
   g.xp=clamp(g.xp+xp,1e9);s.bond=clamp(s.bond+bond,g.bond.max);
   if(s.traits[trait]){
     const x=s.traits[trait];x.value=clamp(x.value+change*(1-x.value/125));
   }
   progress();
   if(old[0]!==g.stage)book.event('level',g.stage);
   if(old[1]!==g.bond.rank)book.event('bond_level',g.bond.rank);
   if(old[2]!==s.personality)book.event('personality',s.personality);
   for(const {xp,labels} of g.rewards)if(old[3]<xp&&g.xp>=xp)book.event('unlock',labels.join('、'));
 }
 function record(kind,text,data){
   book.event(kind,text,data);
   const group=groups[kind],v=s.variety;
   if(!group)return;
   if(!v.activities.includes(group))v.activities.push(group);
   if(!v.claimed&&v.activities.length>=v.target){
     v.claimed=true;reward(12,10);book.event('variety','集齐三类互动，+12 经验 · +10 亲密');
   }
 }
 function playEcho(reset=true){
   if(reset)seq=Array.from({length:Math.min(6,Math.max(2,s.echo.best+1))},()=>random()<.5?0:2);
   pos=0;Object.assign(s.echo,{phase:'watch',start:now(),size:seq.length,index:-1,step:0,timeline:seq.map(n=>n?'right':'left')});
   menu('echo','看萤火，记住左右顺序。',['← 左边','再看一次','右边 →','退出'],i=>{
     if(i===3){close();return}
     if(s.echo.phase==='watch')return false;
     if(i===1)return playEcho(false);
     if(i!==seq[pos]){
       close();show('sad','');
       menu('echo_miss','第 '+(pos+1)+' 只往'+(seq[pos]?'右':'左')+'边飞啦。\n'+seq.map(n=>n?'→':'←').join('  '),['再试一次','返回'],n=>n?close():playEcho(false));return;
     }
     s.echo.step=++pos;
     if(pos!==seq.length)return;
     close();
     const fresh=pos>s.echo.best;
     const [xp,bond]=fresh?[10+2*pos,6+pos]:s.echo.day===day?[0,0]:[6,4];
     s.echo.day=day;s.echo.wins++;s.echo.best=Math.max(s.echo.best,pos);
     reward(xp,bond,3,xp?4:0);
     s.needs[2].value=clamp(s.needs[2].value+5);
     const skill=Object.values(TALENTS).find(x=>fresh&&x.best===pos);
     if(skill)book.event('talent',skill.name);
     const line='接住 '+pos+' 只萤火！'+(skill?'学会「'+skill.name+'」':'')+'\n'+(xp?'+'+xp+' 经验 · +'+bond+' 亲密':'今日已领奖');
     record('echo_win',line);show('idle_hop','');
     menu('echo_win',line,['继续挑战','返回'],n=>n?close():act('echo'));
   });
   s.menu.selected=-1;
 }
 function required(a,id){
   if(demo||!id||id==='plain'||a==='outfit'&&s.kept.includes(id))return 0;
   if(a==='room')return route.some(r=>r.room===id)?180:0;
   return Number(Object.keys(catalog.outfitRewards).find(k=>catalog.outfitRewards[k].some(x=>x[0]===id))||0);
 }
 if(required('room',s.appearance.room)>g.xp)s.appearance.room='plain';
 function previewChoice(){
   const {a,current,temporary}=preview,i=s.menu.selected,id=ids[a][i];
   const need=required(a,id),locked=!temporary&&need>g.xp;
   preview.value=locked||!id?current:id;
   s.menu.prompt=!id?'确认取消，恢复原样':locked?labels[a][i]+' · '+need+' 经验解锁，还差 '+(need-g.xp):
     (temporary?'故事临时换景 · ':demo?'展台体验 · ':'')+(a==='room'?'左右预览 · 确认换景':'左右试穿 · 确认穿上');
   s.menu.locked=locked;
 }
 function chooseAppearance(a,temporaryRoom){
   const rooms=a==='room',temporary=rooms&&ids.room.includes(temporaryRoom);
   const current=temporary?temporaryRoom:rooms&&autoStudy?'library':s.appearance[a];
   preview={a,current,temporary};
   menu(a,'',[...labels[a],'取消'],i=>{
     s.menu.selected=i;previewChoice();s.menu.revision++;
     if(s.menu.locked)return false;
     const keep=ids[a][i];close();
     if(!keep)return;
     if(rooms)selectedRoom=keep;
     if(temporary)return;
     if(rooms)autoStudy=false;
     s.appearance[a]=keep;book.event(a,labels[a][i]);
     if(!rooms)show('happy','换好啦，'+labels[a][i]);
   });
   s.menu.selected=ids[a].indexOf(current);previewChoice();
 }
 function collect(k,value){const item=g.collection[k];item[0]=Math.max(item[0],Math.min(item[1],value))}
 function act(a,min=25,temporaryRoom){
   if(Object.hasOwn(cooldowns,a)&&s.cooldowns[a]!=null&&!(a==='focus'&&end)){
     const left=cooldowns[a]-(now()-s.cooldowns[a]);
     if(left>0){s.message='等我缓 '+Math.ceil(left/1000)+' 秒，再来一次吧。';return false}
   }
   if(a==='feed'&&s.needs[0].value>=96){s.message='肚子已经圆圆的啦。';return false}
   if(a==='play'&&s.needs[1].value<=15){s.message='有点累，先让我休息一会儿吧。';return false}
   if(s.mode==='sleep'&&!['sleep','focus','care','room','growth'].includes(a)){s.message='先叫醒我吧。';return false}
   if(end&&!['sleep','focus','room','outfit','growth','care'].includes(a)){s.message='自习中，结束计时后再玩吧。';return false}
   close();

   if(a==='games'){
     menu('games','想玩哪一个？',['45 秒互动故事','完整旅行','萤火回声','返回'],i=>{
       if(i===3)return openHome();
       if(i===2)return act('echo');
       close();episode=i===0?'quick':'long';
     });return;
   }
   if(a==='care'||a==='fun'){
     const care=a==='care';
     const actions=care?['pat','feed','play','sleep','focus']:['quiz','joke','quote'];
     const names=care?['摸头','投喂','玩耍',s.mode==='sleep'?'叫醒':'睡觉',end?'结束自习':'一起自习']:['猜一题','听笑话','读金句'];
     menu(a,care?'今天怎么陪我呀？':'一起放松一下吧！',[...names,'返回'],i=>{
       if(!actions[i])return openHome(care?4:5);
       close();return act(actions[i]);
     });return;
   }
   if(a==='growth'){
     const pages=[g.stage+' · '+g.xp+' 经验 · '+s.personality+'\n'+(g.next?'再得 '+(g.next-g.xp)+' 经验就能长大':'已经长大啦！'),
       g.bond.rank+' · 亲密度 '+s.bond+' / '+g.bond.max,'今日互动 '+s.variety.activities.length+' / 3 类\n'+(s.variety.claimed?'奖励已领取':'集齐三类获得 12 经验和 10 亲密'),
       '萤火纪录 '+s.echo.best+' 只\n天赋 · '+(s.talents.join('、')||'接住三只解锁追光')];
     function page(n){menu('growth',pages[n],['下一页','返回'],i=>i?openHome(3):page((n+1)%pages.length))}
     return page(0);
   }
   if(a==='trip')return visit({s,menu,close,show,reward,record,random});
   if(a==='echo'){show('idle');return playEcho()}
   if(a==='room'||a==='outfit')return chooseAppearance(a,temporaryRoom);
   if(a==='quiz'){
     const [q,opt,answer,why]=riddles[quiz++%riddles.length];show('think');
     menu('riddle',q,[...opt,'退出'],i=>{
       close();if(i===opt.length)return;
       const right=i===answer;
       collect('answered',quiz);if(right)collect('solved',g.collection.solved[0]+1);
       record('riddle',q+' · '+(right?'答对啦':'答案：'+opt[answer]));
       show(right?'happy':'idle_lean');
       menu('answer',(right?'猜对啦！':'答案是「'+opt[answer]+'」。')+'\n'+why,['下一题','返回'],n=>n?close():act('quiz'));
     });return;
   }
   if(a==='joke'){
     const lines=jokes[joke++%jokes.length].split('\n'),last=lines.pop();show('idle_lean');
     menu('setup',lines.join('\n'),['然后呢？','返回'],i=>{
       if(i)return close();
       record('joke',last);collect('jokes',joke);show('happy');
       menu('punch',last,['再讲一个','猜一题','返回'],k=>k===2?close():act(k?'quiz':'joke'));
     });return;
   }
   if(a==='quote'){
     const q=quotes[quote++%quotes.length];record('quote',q.text);collect('quotes',quote);
     menu('quote_card',q.text,['看译意','下一句','返回'],i=>{close();if(i===0)show('think',q.translation+' '+q.work);if(i===1)act(a)});return;
   }
   if(!Object.hasOwn(cooldowns,a))throw Error('不支持此互动');
   s.cooldowns[a]=now();
   if(a==='focus'||a==='sleep'){
     const wake=s.mode==='sleep',cancel=!!end;
     if(cancel){end=0;autoStudy=false;record('focus_stop','主动结束，本次不计奖励')}
     s.mode='awake';
     if(a==='focus'){
       if(cancel){show('idle','好，先休息一下。');return}
       s.focus.minutes=Number.isInteger(min)?clamp(min,60,1):25;
       end=now()+60000*s.focus.minutes;autoStudy=true;record('focus_start',s.focus.minutes+' 分钟');
       show('focus','我陪你一起自习。');return;
     }
     if(!wake)s.mode='sleep';
     record(wake?'wake':'sleep');show(wake?'wake':'sleep',wake?'早呀！我醒啦。':'我先打个盹。');return;
   }
   const needs=s.needs;
   if(a==='pat'){
     reward(4,3,0,3);needs[2].value=clamp(needs[2].value+15);s.today[0].value++;
     show(a,s.bond>=12?'嗯……这边也摸一下。':'刚刚那下挺舒服，再轻一点点。');
   }else if(a==='feed'){
     reward(6,4,2,2);needs[0].value=clamp(needs[0].value+26);s.today[1].value++;
     show(a,'嚼完再说。嗯，好吃！');
   }else{
     needs[1].value=clamp(needs[1].value-12);needs[0].value=clamp(needs[0].value-6);
     needs[2].value=clamp(needs[2].value+22);playDue=now()+5300;show(a,'来比谁能先转回来！');
   }
   record(a);
 }

 function openHome(index=0){
   side='';
   const actions=['games','outfit','room','growth','care','fun','trip'];
   menu('home','想一起做什么？',['玩游戏','换装','换场景','成长','日常陪伴','趣味互动','七站来信','收起菜单'],i=>{
     if(actions[i]){close();return act(actions[i])}close();
   });
   s.menu.selected=index;
 }
 function tick(){
   const ms=now(),hours=clamp(ms-updatedAt,8*3600000)/3600000;
   updatedAt=ms;
   if(day!==localDay(ms)){
     day=localDay(ms);s.variety.activities=[];s.variety.claimed=false;
     for(const goal of s.today)goal.value=0;
   }
   for(const item of s.needs){
     const rate=s.mode==='sleep'&&item.key==='energy'?34:-NEED_DECAY_PER_HOUR[item.key];
     item.value=clamp(item.value+hours*rate);
   }
   if(playDue&&playDue<=ms){
     playDue=0;const bonus=s.echo.best>=TALENTS.pursuit.best?TALENTS.pursuit.xp:0;
     reward(8+bonus,5,1,4);record('play_done',bonus?'追光 · +10 经验':'玩耍 · +8 经验');save();
   }
   if(end&&end<=ms){
     end=0;autoStudy=false;const n=s.focus.minutes;
     const bonus=s.echo.best>=TALENTS.listening.best?TALENTS.listening.bond:0;
     s.today[3].value+=n;reward(2*n,3+Math.floor(n/5)+bonus,3,5);
     record('focus_done',n+' 分钟'+(bonus?' · 倾听额外 +3 亲密':''));
     show(s.appearance.outfit==='plain'?'focus_stretch':'happy','辛苦啦，休息一下吧！');save();
   }
   s.focus.phase=end?'work':'';s.focus.remaining=Math.max(0,Math.ceil((end-ms)/1000));
   s.serverTime=ms/1000;s.playElapsed=(ms-start)/1000;
   if(ms>until){
     s.scene=s.mode==='sleep'?'sleep':end?'focus':'idle';s.message='';s.direction='';
   }
   if(!demo&&!storyId&&!s.menu.kind&&s.scene==='idle'&&!side&&ms>inviteAt&&ms-lastAction>=60000){
     inviteAt=ms+120000;
     const [food,energy]=s.needs;
     const action=food.value<40?'feed':energy.value<30?'sleep':s.personality==='专注'&&g.unlocked.includes('study_invite')?'focus':
       s.personality==='好奇'||s.personality==='活泼'?'play':s.personality==='亲人'?'pat':t.completed?'trip':'pat';
     const prompt={feed:'肚子咕咕叫了，吃点东西吗？',sleep:'有点困啦，陪我打个盹？',focus:'要一起专心看会儿书吗？',play:'发现一个好玩的地方，一起跑跑？',pat:'可以摸摸我的耳朵吗？',trip:'带着上次的纪念品，再去看看？'}[action];
     show(g.xp>=180?'idle_hop':g.xp>=60?'wave':'idle_lean');
     menu('invite',(book.current('name')?book.current('name')+'，':'')+prompt,['好呀','稍后'],i=>i?close():act(action));
   }
   if(s.echo.phase==='watch'&&pausedAt===null){
     const elapsed=ms-s.echo.start-450,i=Math.floor(elapsed/950);
     s.echo.index=i;s.echo.side=i>=0&&i<seq.length&&elapsed%950<660?s.echo.timeline[i]:'';
     if(i>=seq.length){s.echo.phase='answer';s.menu.prompt='轮到你啦，左右直接作答。';s.menu.selected=1;s.menu.revision++}
   }
 }
 function view(){
   const v=structuredClone(s);
   v.side=side;v.profile=profile;v.storageWarning=db.warning;
   v.mood=t.visiting?'第 '+(t.index+1)+' 站':s.mode==='sleep'?'安睡':end?'专注':s.needs[1].value<30?'困倦':s.needs[0].value<40?'饿了':s.needs[2].value<30?'想你了':s.playElapsed<5&&s.scene!=='idle'?'开心':'自在';
   v.cooldowns=Object.fromEntries(Object.entries(cooldowns).map(([a,ms])=>[a,s.cooldowns[a]==null?0:Math.max(0,(ms-(now()-s.cooldowns[a]))/1000)]));
   if(autoStudy)v.appearance.room='library';
   if(t.visiting)v.appearance.room=route[t.index].room;
   if(preview)v.appearance[preview.a]=preview.value;
   if(v.appearance.outfit==='plain'){
     let motion=plainMotion[v.scene]||(v.scene==='idle'?'idle-tail':'');
     if(v.scene==='sleep'&&v.playElapsed<3.875)motion='sleep-intro';
     if(motion)v.foxMotion='whitefox-'+motion;
   }
   return v;
 }
 tick();save();
 return async function request(url,{body:b={}}={}){
   const [path,query]=url.split('?');
   tick();
   if(path==='/api/state')return view();
   if(path==='/api/backup')return b.original?db.original:JSON.stringify(snapshot());
   if(path==='/api/restore')return db.restore(b.text);
   if(['/api/history','/api/export','/api/archive','/api/reopen'].includes(path)){
     if(demo)throw Error('展台体验不开放个人记忆簿');
     if(path==='/api/history'||path==='/api/export')return book.history(Object.fromEntries(new URLSearchParams(query)));
     book.archive(b.id,path==='/api/reopen');save();return {accepted:true};
   }
   lastAction=now();episode=undefined;selectedRoom=null;
   let accepted=true;
   switch(path){
     case '/api/echo-pause':
       if(s.echo.phase){
         if(b.paused&&pausedAt===null)pausedAt=now();
         if(!b.paused&&pausedAt!==null){s.echo.start+=now()-pausedAt;pausedAt=null}
       }
       break;
     case '/api/standby':storyId=null;close();show(s.mode==='sleep'?'sleep':end?'focus':'idle');break;
     case '/api/dismiss':close();break;
     case '/api/story-start':storyId=++serial;break;
     case '/api/story-stop':storyId=null;break;
     case '/api/story-complete':{
       if(!storyId||b.id!==storyId||!['navy','scarf'].includes(b.coat)){accepted=false;break}
       storyId=null;
       story='我们在'+(b.first==='L'?'左':'右')+'边相遇，你选了'+(b.coat==='navy'?'蓝斗篷':'红披风')+
         (b.gift?'，带回了'+(b.gift==='lantern'?'苇草灯':'萤火星砂'):'')+'。';
       reward(STORY_REWARD.xp,STORY_REWARD.bond,0,3);
       record('story',story);break;
     }
     case '/api/optics':s.optics=optics(b);break;
     case '/api/interact':accepted=act(b.action,b.minutes,b.temporaryRoom)!==false;break;
     case '/api/button':{
       const m=s.menu;
       if(pausedAt!==null||b.revision!=null&&b.revision!==m.revision||!['left','right','center'].includes(b.key)){accepted=false;break}
       if(!m.kind)openHome();
       else if(b.key==='center'||m.kind==='echo'){
         const n=b.choice??({left:0,right:2}[b.key]??m.selected);
         accepted=Number.isInteger(n)&&n>=0&&n<m.choices.length&&handle(n)!==false;
       }else{
         m.selected=(m.selected+(b.key==='left'?-1:1)+m.choices.length)%m.choices.length;
         m.revision++;if(preview)previewChoice();
       }
       break;
     }
     case '/api/gesture':
       if(s.mode!=='sleep'&&!s.menu.kind){
         if(b.zone==='center')side='';
         else if(b.zone==='both')show('wave');
         else if(['left','right'].includes(b.zone))side=b.zone;
         s.hardware.event++;s.hardware.target=side||'center';
       }
       break;
     case '/api/model-context':{
       if(demo)throw Error('展台不联网');
       const last=t.stops[t.completed-1];
       return book.context(b.text,story,last?'在'+last.name+'带回了'+last.gift+'。'+(t.ending||''):'',s.personality);
     }
     case '/api/chat':{
       const text=b.text.trim().slice(0,240);
       if(!text)throw Error('消息不能为空');
       if(!b.delayed)close();s.today[2].value++;
       const last=t.stops[t.completed-1];
       const reply=book.chat(text,story,last?'在'+last.name+'带回了'+last.gift+'。'+(t.ending||''):'',demo?null:b.model);
       record('chat',text,{reply});
       if(!storyId&&!s.menu.kind)show('happy',reply);
       else if(!b.delayed)show('happy',reply);
       tick();save();return {accepted:true,state:view(),reply,source:!demo&&b.model?'ai':'local'};
     }
     default:throw Error('不支持的操作：'+path);
   }
   tick();save();
   return {accepted,state:view(),episode,selectedRoom,storyId,reply:s.message,source:'local'};
 };
}
