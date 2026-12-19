const request=(()=>{
const s=initial;let start=0,end=0,until=0,seq=[],pos=0,handle,log=[],name='',quiz=0,quote=0,joke=0;
let day='',preview=null;const key='gz-offline-v13';
try{const saved=JSON.parse(localStorage.getItem(key));if(saved){Object.assign(s,saved.s);day=saved.day||'';[joke,quiz,quote]=saved.cursor||[0,0,0];log=saved.log;name=saved.name}}catch{}
const save=()=>{try{let {variety,needs,growth,appearance,optics,bond,trip,today}=s;if(preview)appearance={...appearance,[preview.a]:preview.old};localStorage.setItem(key,JSON.stringify({day,s:{variety,needs,growth,appearance,optics,bond,trip:{...trip,visiting:false}},log,name,cursor:[joke,quiz,quote]}))}catch{}};
function menu(kind='',prompt='',choices=[],fn=null){s.menu={kind,prompt,choices,selected:0,revision:s.menu.revision+1};handle=fn}
// Keep the original interaction state for controls. Only the display chooses a clip.
let side='',travel='',arriveAt=0,autoStudyRoom=false;
const plainMotion={pat:'pat-paw',play:'play-spin',sleep:'sleep-loop',focus:'idle-tail',
  sad:'grumpy-tired',wake:'sit',idle_hop:'hop',focus_stretch:'idle'};
const durations={pat:5300,play:5300,sad:5300,wake:1500,idle_hop:2900,focus_stretch:5300};
function show(scene,msg){side=travel='';s.scene=scene;s.message=msg;s.motion++;start=Date.now();until=start+(s.appearance.outfit==="plain"&&durations[scene]||4800);s.direction='';s.mode=scene==='sleep'?'sleep':'awake'}
function close(){if(preview){s.appearance[preview.a]=preview.old;preview=null}menu();s.trip.visiting=false;delete s.echo.phase;s.echo.side='';s.guide=''}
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
function reward(){s.growth.xp+=5;s.bond+=2;progress();s.needs[2].value=Math.min(100,s.needs[2].value+4)}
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
function act(a,min=25){
 close();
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
 const current=rooms && end && autoStudyRoom?'library':s.appearance[a];
 preview={a,ids,labels,old:s.appearance[a],current};s.appearance[a]=current;show('idle','');
 menu(a,rooms?'左右预览 · 确认换景':'左右试穿 · 确认穿上',[...labels,'取消'],i=>{const keep=ids[i];close();if(keep){if(rooms)autoStudyRoom=false;s.appearance[a]=keep;show('happy',(rooms?'来到':'换好啦，')+labels[i])}else show('idle','已取消')});
 s.menu.selected=Math.max(0,ids.indexOf(current));return}
 if(a==='quiz'){let [q,opt,answer,why]=riddles[quiz++%riddles.length];show('think','');menu('riddle',q,[...opt,'退出'],i=>{close();if(i===3)return;record('riddle');
 show(i===answer?'happy':'idle_lean','');menu('answer',(i===answer?'猜对啦！':'答案是「'+opt[answer]+'」。')+'\n'+why,['下一题','返回'],n=>n?close():act('quiz'))});return}
 if(a==='joke'){let lines=jokes[joke++%jokes.length].split('\n'),last=lines.pop();show('idle_lean','');
 menu('setup',lines.join('\n'),['然后呢？','返回'],i=>{if(i)return close();record('joke');show('happy','');menu('punch',last,['再讲一个','猜一题','返回'],k=>k===2?close():act(k?'quiz':'joke'))});return}
 if(a==='quote'){record('quote');let q=quotes[quote++%quotes.length];menu('quote_card',q.text,['看译意','下一句','返回'],i=>{close();if(i===0)show('think',q.translation+' '+q.work);if(i===1)act(a)});return}
 if(a==='focus'){autoStudyRoom=!end;end=end?0:Date.now()+60000*min;s.focus.minutes=min;show(end?'focus':'idle',end?'我陪你一起自习。':'休息一下吧。');return}
 if(a==='sleep'){let wake=s.mode==='sleep';show(wake?'wake':'sleep',wake?'早呀！':'我先打个盹。');return}
 record(a==='play'?'play_done':a);
 show(a,{pat:'再摸摸耳朵，好舒服。',feed:'好甜呀！',play:'看我把球叼回来！'}[a]||'');reward();
 if(a==='feed')s.needs[0].value=Math.min(100,s.needs[0].value+15);
 let n=s.today.find(x=>x.label===({pat:'摸头',feed:'投喂'})[a]);if(n)n.value++;
}
function tick(){
 refreshDay();
 const now=Date.now();s.serverTime=now/1000;s.playElapsed=(now-start)/1000;
 if(end&&end<=now){end=0;record('focus_done');s.today.find(x=>x.label==='自习分钟').value+=Number(s.focus.minutes);save();show(s.appearance.outfit==='plain'?'focus_stretch':'happy','辛苦啦，休息一下吧！')}
 s.focus.phase=end?'work':'';s.focus.remaining=Math.max(0,Math.ceil((end-now)/1000));
 if(now>until&&s.mode!=='sleep'){s.scene=end?'focus':'idle';s.message='';s.direction=''}
 if(s.echo.phase==='watch'){let t=now-s.echo.start-450,i=Math.floor(t/950);s.echo.index=i;s.echo.side=i>=0&&i<seq.length&&t%950<660?(seq[i]?'right':'left'):'';
 if(i>=seq.length){s.echo.phase='answer';s.menu.prompt='轮到你啦，按顺序选左右。';s.menu.selected=1;s.menu.revision++}}
 const view=JSON.parse(JSON.stringify(s));
 if(end && autoStudyRoom && preview?.a!=='room')view.appearance.room='library';
 if(view.appearance.outfit==='plain'){
   let motion=plainMotion[view.scene]||(view.scene==='idle'?'idle-tail':'');
   if(view.scene==='sleep'&&view.playElapsed<3.875)motion='sleep-intro';
   if(travel&&now<arriveAt)motion=travel;
   else if(side)motion='side-'+side;
   if(motion)view.foxMotion='whitefox-'+motion;
 }
 return view
}
return async function(path,{body:b={}}={}){
 if(path==='/api/state')return tick()
 if(path.startsWith('/api/history'))return {items:log};
 if(path==='/api/export')return {items:log};
 if(path==='/api/optics')s.optics=b;
 if(path==='/api/interact')act(b.action,b.minutes);
 if(path==='/api/button'){
 const m=s.menu;
 if(!m.kind){let actions=['pat','outfit','room','feed','play','trip','echo','joke','quiz','quote','sleep','focus'];menu('home','想一起做什么？',['摸头','换装','换场景','喂食','玩耍','旅行','萤火','听笑话','猜一题','读金句','睡觉','自习','退出'],i=>actions[i]?act(actions[i]):close())}
 else if(b.key==='center'||m.kind==='echo')handle?.(b.choice??({left:0,right:2}[b.key]??m.selected));
 else {m.selected=(m.selected+(b.key==='left'?-1:1)+m.choices.length)%m.choices.length;m.revision++;if(preview){s.appearance[preview.a]=preview.ids[m.selected]||preview.current;s.motion++}}
 }
 if(path==='/api/gesture'&&s.mode!=='sleep'&&!s.menu.kind){
   const dir=b.zone;
   if(dir==='both'||s.appearance.outfit!=='plain'){
     show(dir==='both'?'wave':'look','');s.direction=dir==='both'?'':dir;
   }else if(['left','right'].includes(dir)&&side!==dir){
     const from=side;
     show('idle','');
     side=from?'':dir;
     travel=from?'return-'+from:'run-'+dir;
     arriveAt=Date.now()+(from?5875:4500);
   }
   s.hardware.event++;s.hardware.target=side||s.direction||'center';
 }
 if(path==='/api/chat'){close();record('chat');s.today.find(x=>x.label==='聊天').value++;let m=b.text.match(/(?:叫我|我叫)([^，。！ ]+)/);if(m)name=m[1];show('happy',m?'记住啦，'+name+'！':(name?name+'，':'')+'我在呢。一起去旅行吗？');log.unshift({label:'聊天',text:b.text,data:{reply:s.message},time:Date.now()/1000});log=log.slice(0,80)}
 save();return {accepted:true,state:tick(),reply:s.message,source:'local'}
}
})();