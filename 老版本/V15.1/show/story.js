// Session facts only ever come from an accepted choice. No daily pet data here.
function makeShow(short=false){
 let s={short,phase:'welcome',position:'',first:'',now:'',coat:'',gift:'',pick:0,revision:0,seq:[],step:0,miss:0,won:false,beat:-1,way:''};
 function go(phase,pick=0){s.phase=phase;s.pick=pick;s.revision++}
 function beginEcho(){s.seq=[s.first,other(s.first),s.first];s.beat=-1;s.step=0;go('watch')}
 function send(k){
   const side=k==='L'||k==='R', ok=k==='C';
   if(!(side||ok||(k==='next'&&s.phase==='watch')))return;
   switch(s.phase){
    case 'welcome':if(side){s.position=s.first=s.now=k;go('met')}break;
    case 'met':
      if(!side){s.position='';go('dress')}
      else if(k!==s.position){s.position=s.position?'':k;s.revision++}
      break;
    case 'dress':
      if(side){s.pick=k==='L'?0:1;s.revision++}
      if(ok){s.coat=s.pick?'navy':'scarf';go('wear')}break;
    case 'wear':if(!side)go(short?'switch':'teach');break;
    case 'teach':if(ok)beginEcho();break;
    case 'watch':if(k==='next'){if(++s.beat>=s.seq.length)go('answer');else s.revision++}break;
    case 'answer':
      if(ok)beginEcho();
      if(side){
        if(k!==s.seq[s.step]){s.miss++;go('retry')}
        else if(++s.step===s.seq.length){s.won=true;go('win')}
        else s.revision++;
      }break;
    case 'retry':if(ok)beginEcho();else if(k==='R')go('route');break;
    case 'win':if(ok||k==='next')go('route');break;
    case 'route':
      if(side){s.pick=k==='L'?0:1;s.revision++}
      if(ok){s.gift=s.pick?'lantern':'stars';s.way=s.pick?'light':'chase';go('found')}break;
    case 'found':if(ok)go('setup');else if(k==='R')go('switch');break;
    case 'setup':if(ok)go('joke');else if(k==='R')go('switch');break;
    case 'joke':if(ok)go('switch');break;
    case 'switch':
      if(side){s.now=k;go(k===s.first?'again':'notice')}break;
    case 'again':
      if(side&&k!==s.first){s.now=k;go('notice')}
      else if(k==='next')go('switch');break;
    case 'notice':if(!side)go('ask');break;
    case 'ask':if(ok)go('recall');break;
    case 'recall':if(!side)go('coat');break;
    case 'coat':if(!side)go(short?'bye':'give');break;
    case 'give':if(ok)go('bye');break;
    case 'bye':if(!side)go('end');break;
    case 'end':if(ok)Object.assign(s,makeShow(short).s,{revision:s.revision+1});break;
   }
 }
 return {s,send};
}
function other(x){return x==='L'?'R':'L'}
const sideName=x=>x==='L'?'左':'右';
function describe(s){
 const a=sideName(s.first),b=sideName(other(s.first)),coat=s.coat==='navy'?'蓝斗篷':'红披风',gift=s.gift==='lantern'?'苇草灯':'萤火星砂';
 const look=x=>x==='L'?'look-left':'look-right';
 // line, support, motion, buttons (left/center/right), chapter, automatic transition
 const all={
 welcome:['你从哪边来？','点亮一侧的萤火虫，我就跑过去。','whitefox-field-intro',['从左边来','','从右边来'],0],
 met:[s.position?'我去'+sideName(s.position)+'边躲一下！':'我回来啦！',
   s.position?'向'+sideName(other(s.position))+'挥手让我回来，按确认去试衣。':'再选一边，或者按确认去试衣。',
   'whitefox-idle-tail',[s.position==='R'?'回中间':'去左边','试衣服',s.position==='L'?'回中间':'去右边'],0],
 dress:['陪我挑一件吧。','现在用按键选衣服，左右试穿，确认穿上。','idle',['红披风','','蓝斗篷'],1],
 wear:['穿好啦！',shortLine(s),'happy',['','走吧',''],1],
 teach:['帮我接住三只萤火虫。','先看它们在哪边亮起来，再按相同的顺序点。','glance',['','准备好了',''],2],
 watch:['看好啦……','等三次光都亮过，再轮到你。','idle',['','',''],2,s.beat<0?800:s.miss?1550:1190],
 answer:['轮到你了。','左右直接作答，确认重看。','idle',['左边','再看一遍','右边'],2],
 retry:['一只小家伙跑掉了。','这次我让它们飞慢一点。','glance',['','慢一点重试','先去探险'],2],
 win:['三只都接住了！','它们在给我们带路呢。','happy',['','跟上去',''],2],
 route:['前面的草丛里有点光。','左右选择，按确认出发。',s.pick?'look-right':'look-left',['追光带路','','编一盏灯'],3],
 found:[s.gift==='stars'?'尾巴上沾满了星砂。':'小家伙们住进灯里啦。','我先替你收好。路上要不要听个笑话？','happy',['','听一个','直接回家'],3],
 setup:['老师问我：“你这小狐狸有什么用？”','我想了想，特别认真地回答……','glance',['','你说什么？','先回家'],3],
 joke:['“老师，您上周也问过。”','这回他给我的记忆力打了满分。','happy',['','回家吧',''],3],
 switch:['换到另一边，再喊我一次。','这次去'+b+'边。','idle',['左边','','右边'],4],
 again:['还在老地方呀。','试试另一边。',look(s.first),['左边','','右边'],4],
 notice:['这次你在'+sideName(s.now)+'边！','我有件事想告诉你。',look(s.now),['','继续',''],4],
 ask:['你猜，我还记得吗？','第一次见面，你从哪边来？','idle',['','还记得吗？',''],4],
 recall:['第一次，你在'+a+'边。','看，那只萤火虫还在等你。',look(s.first),['','还有呢？',''],4],
 coat:['这件'+coat+'，也是你挑的。',s.short?'下次见面，我还想穿它。':'我还留了一样东西……','happy',['',s.short?'挥挥手':'是什么？',''],4],
 give:[s.gift==='lantern'?'这盏灯，送给你。':'这一捧星砂，送给你。',s.gift==='lantern'?'天黑了，它会照亮回去的路。':'带一小片星空回去吧。','glance',['','收下礼物',''],5],
 bye:['下次，也要来找我呀。','', 'happy',['','看纪念卡',''],5],
 end:['我们的小小旅行',a+'边初见  ·  '+coat+(s.short?'':'  ·  '+gift),'idle',['','再来一次',''],5],
 };
 return all[s.phase]
}
function shortLine(s){return s.short?'我想再跟你玩一次捉迷藏。':'你看，草地上有光在动。'}

// Only completed input frames are consumed. The first IR heartbeat is a baseline.
function decoder(accept,onZone=()=>{}){
 let lastIR=null,lastKey=null,lastAction=null,lastBoot=null,partial='';
 function boot(id=null){
   if(lastBoot!==null&&id!==lastBoot){lastIR=lastKey=lastAction=null}
   lastBoot=id;
 }
 function action(seq,name,heartbeat){
   if(seq>4294967295)return;
   // First heartbeat on reconnect can contain a stale button event.
   if(lastAction===null&&heartbeat){lastAction=seq;return}
   if(seq>0&&(lastAction===null||advance(lastAction,seq))){
     lastAction=seq;
     const held=name.startsWith('HOLD_');
     accept((held?name.slice(5):name).toLowerCase(),held?'hold':'action');
   }
 }
 function advance(before,now){const gap=(now-before)>>>0;return gap>0&&gap<2147483648}
 return chunk=>{
   const lines=(partial+chunk).split('\n');partial=lines.pop();if(partial.length>128)partial='!';
   for(const line of lines){
     const msg=line.trim();
     if(/^GZBOOT,[123]$/.test(msg)){lastBoot=null;lastKey=lastIR=null;lastAction=null;continue}
     const hello=/^GZBOOT,4,([0-9A-Fa-f]{8})$/.exec(msg);
     if(hello){boot(hello[1].toUpperCase());lastIR=lastKey=lastAction=null;continue}
     const current=/^GZ4,([0-9A-Fa-f]{8}),([0-9]{1,10}),([NBLR]),([LRC]),([0-9]{1,10}),(-|(?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(current){
       const [,id,gesture,zone,target,seq,name]=current;
       if(Number(gesture)>4294967295||Number(seq)>4294967295)continue;
       boot(id.toUpperCase());onZone(zone);
       if(name!=='-')action(Number(seq),name,true);
       const irSequence=Number(gesture);
       if(lastIR===null){lastIR=irSequence;continue}
       if(advance(lastIR,irSequence)){lastIR=irSequence;if(zone===target&&'LR'.includes(zone))accept(zone,'ir')}
       continue;
     }
     const button4=/^GZB4,([0-9A-Fa-f]{8}),([1-9]\d{0,9}),((?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(button4){
       const [,id,seq,name]=button4;
       if(Number(seq)>4294967295)continue;
       boot(id.toUpperCase());action(Number(seq),name,false);continue;
     }
     const button=/^GZB1,(0|[1-9]\d{0,9}),((?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(button){action(Number(button[1]),button[2],false);continue}
     const k=/^GZK1,(0|[1-9]\d{0,9}),([LCR])$/.exec(msg);
     if(k){let seq=Number(k[1]);if(seq>4294967295)continue;
       if(lastKey===null||advance(lastKey,seq)){lastKey=seq;accept(k[2],'key')}continue}
     const v=/^GZ1,(0|[1-9]\d{0,9}),([NBLR]),([LRC])(?:,(0|[1-9]\d{0,9}),(-|(?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS)))?$/.exec(msg);if(!v)continue;
     const seq=Number(v[1]);if(seq>4294967295)continue;
     if(v[4]!==undefined){
       if(Number(v[4])>4294967295||((v[5]==='-')!==(v[4]==='0')))continue;
       action(Number(v[4]),v[5],true);
     }else if(seq&&v[3]==='C')continue;
     onZone(v[2]);
     if(lastIR===null){lastIR=seq;continue}
     if(advance(lastIR,seq)){lastIR=seq;if(v[2]===v[3]&&'LR'.includes(v[2]))accept(v[2],'ir')}
   }
 }
}
