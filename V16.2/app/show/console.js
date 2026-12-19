// The desk owns state and serial input. The projection decodes its own media.
const SUPPORT_HTML=document.getElementById('projection-support').innerHTML;
const $=element, stage=$('stage'), serialBtn=$('serial');
const movement=new StageMovement(manifest.movement);
const galleryClips=Object.entries(manifest.guestClips);
let device=null,reader=null,game=null,gallery=-1,storyTimer,storyStep='',storyRevision=0,storyId=null,storyPaid=false;
let viewer=null, audience=null, viewerSpeech=null, dark=false, sound=false,audio;
let currentView=null, currentChoices=[],returnTimer, inputTimer,zone='N';
let pageStart=0,lastPrompt='',menuTimer,menuStamp='';
const navigation=new Set(['home','room','outfit','games','care','fun','growth']);
const activeStory=()=>game||gallery>=0;
const activeRound=()=>!!(activeStory()||state?.echo.phase);
const settings=$('optics-form');
const settingKey='gz-v15-inputs';
let inputConfig={pat:'L',feed:'C',play:'R',focus:'back',swap:false};
try { Object.assign(inputConfig,JSON.parse(localStorage.getItem(settingKey)||'{}')); } catch {}
function saveKeys(){
  try{localStorage.setItem(settingKey,JSON.stringify(inputConfig))}catch{}
}
function chime(freq){
  if(!sound||!audio)return;
  const o=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
  o.frequency.value=freq;gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.48);
  o.connect(gain).connect(audio.destination);o.start();o.stop(t+.5);
}
function toggleSound(){
  try{audio=audio||new AudioContext();audio.resume();sound=!sound;$('sound').textContent=sound?'音效开':'音效关';chime(660)}catch{inform('此浏览器不支持音效')}
}
let pause=null, inputEpoch=0, timerEpoch=0, dueAt=0, timeLeft=null;
let storyRoom='meadow', storyDark=null, previewDark=null;
const playing=()=>!!((game&&game.s.phase!=='end')||state?.echo.phase);
function stopStoryClock(keep=false){
  ++timerEpoch;
  clearTimeout(storyTimer);
  if(!keep)timeLeft=null;
  else if(dueAt)timeLeft=Math.max(1,dueAt-performance.now());
  dueAt=0;storyStep='';
}
function queueStory(step,delay){
  const remaining=timeLeft??delay;
  stopStoryClock();storyStep=step;
  if(!remaining)return;
  const id=timerEpoch;
  dueAt=performance.now()+remaining;
  storyTimer=setTimeout(()=>{
    if(id!==timerEpoch||pause||state.menu.kind==='room')return;
    dueAt=0;sendStory('next');
  },remaining);
}
function freezeInput(){
  ++inputEpoch;pendingKeys=null;
  clearTimeout(inputTimer);pendingSide=null;
  clearTimeout(menuTimer);menuStamp='';
  stopStoryClock(true);
}
function askExit(after=standby,prompt='要结束本局吗？',label='退出本局'){
  if(pause||!activeRound())return;
  freezeInput();
  pause={pick:0,after,prompt,label};
  if(state.echo.phase)request('/api/echo-pause',{body:{paused:true}});
  storyRevision++;render(state);
}
function guardRound(after,prompt,label){
  if(activeRound()||pause)return askExit(after,prompt,label);
  return after();
}
async function resolvePause(exit){
  const {after}=pause;
  pause=null;storyRevision++;++inputEpoch;
  if(exit){
    endShow();
    // A follow-up operation (e.g. submitting chat) can itself check the round.
    if(state.echo.phase)render((await request('/api/standby')).state);
    return after();
  }
  if(state.echo.phase){
    return request('/api/echo-pause',{body:{paused:false}}).then(result=>render(result.state));
  }
  render(state);
}
function endShow(){
  movement.snap("center");
  stopStoryClock();if(storyId){request('/api/story-stop',{body:{id:storyId}});storyId=null}storyPaid=false;game=null;gallery=-1;storyRevision++;++inputEpoch;pendingKeys=null;pause=null;
  if(storyDark!==null){setBlack(storyDark);storyDark=null}
  else if(previewDark!==null)setBlack(previewDark);
  storyRoom='meadow';previewDark=null;
}
async function standby(){
  endShow();clearTimeout(returnTimer);returnTimer=null;
  render((await request('/api/standby',{body:{}})).state);
}
async function startShow(kind,raw){
  endShow();
  const fresh=raw||(await request('/api/standby',{body:{}})).state;
  if(kind==='preview')gallery=0;
  else {storyDark=dark;storyRoom='meadow';game=makeShow(kind==='quick');storyPaid=false;storyId=(await request('/api/story-start')).storyId}
  render(fresh);
}
function beforeAction(name){
  if(name==='room'&&!pause&&!state?.echo.phase){
    if(state?.menu.kind==='room')return false;
    stopStoryClock(true);
    return true;
  }
  if(activeRound()||pause){inform('本局结束后可用');return false}
  endShow();return true;
}
function stageState(raw){
  if(!pause){
    if(raw.menu.kind==='room'&&previewDark===null){previewDark=dark;setBlack(false)}
    if(raw.menu.kind!=='room'&&previewDark!==null){setBlack(previewDark);previewDark=null}
  }
  const view=composeStage(raw);
  if(!pause)return view;
  $('story-lights').hidden=true;
  view.echo={...view.echo,phase:'',side:''};
  view.menu={kind:'pause',choices:[game?'继续旅行':'继续玩',pause.label],selected:pause.pick,
    prompt:pause.prompt,revision:storyRevision};
  return view;
}
function composeStage(raw){
  const view={...raw,appearance:{...raw.appearance}};
  const shopping=raw.menu.kind==='room';
  const story=!!game;
  $('episodes').hidden=!!activeStory();$('running').hidden=!activeStory();
  $('card').hidden=game?.s.phase!=='end';
  $('episode-name').textContent=story?(game.s.short?'45 秒互动故事':'完整旅行'):'动作预览';
  $('preview').textContent=gallery>=0?'结束预览':'动作预览';
  $('story-lights').hidden=true;$('souvenir').hidden=true;
  if(!activeStory()){
    if(!raw.menu.kind&&!raw.message&&!raw.focus.phase&&raw.mode!=='sleep'&&!raw.side)
      view.message='轻按任意键，唤醒菜单';
    const idlePosition=['idle','focus','bored','think'].includes(view.scene);
    const useMovement=view.appearance.outfit==='plain'&&idlePosition;
    const travel=useMovement
      ? movement.request(view.side||'center')
      : movement.snap(view.side||'center');
    applyTravel(view,travel);
    return view;
  }
  let line,sub,motion,labels,delay,selected=-1,highlight='';
  let position='',positionPhase=false;
  if(story){
    const s=game.s,p=s.phase;
    if(!shopping)view.appearance.room=storyRoom;
    [line,sub,motion,labels,,delay]=describe(s);
    if(p==='dress'||p==='route')selected=s.pick*2;
    view.appearance.outfit=p==='dress'?(s.pick?'navy':'scarf'):(s.coat||raw.appearance.outfit);
    if(p==='met'){position=s.position;positionPhase=true}
    if(p==='welcome'||p==='met')motion=view.appearance.outfit==='plain'?'whitefox-idle-tail':'idle';
    if(motion==='glance')motion='idle_glance';
    highlight=p==='watch'?s.seq[s.beat]:p==='recall'?s.first:p==='notice'?s.now:position;
    view.storyLight=highlight;view.souvenir=s.gift;
    $('story-lights').hidden=shopping||!['welcome','met','watch','answer','switch','notice','again','recall'].includes(p);
    for(const l of $('story-lights').children)l.classList.toggle('lit',l.dataset.light===highlight);
    if(p==='watch'||p==='answer')sub=s.seq.map((_,i)=>i<(p==='watch'?s.beat+1:s.step)?'●':'○').join('   ');
    if(p==='welcome')sub='在左边或右边挥挥手。';
    if(p==='dress')sub='左右试穿，按确认穿上。';
    if(p==='met')sub='按确认，给我挑件衣服吧。';
    if(p==='end')sub+='　·　确认再玩';
    if(['found','give','end'].includes(p)&&s.gift&&!shopping){
      $('souvenir').textContent=s.gift==='lantern'?'🏮':'✨';$('souvenir').hidden=false;
    }
    const step=p+'/'+s.revision;
    if(!shopping&&!pause&&step!==storyStep){
      queueStory(step,delay);
      if(highlight)chime(highlight==='L'?523:784);
    }
    view.mood=(s.short?'短故事':'完整旅行')+' · '+(['初见','试衣','萤火','寻宝','回忆','告别'][describe(s)[4]]);
  }else{
    const [id,title]=galleryClips[gallery];
    line=title;sub=(gallery+1)+' / '+galleryClips.length;motion='whitefox-'+id;
    labels=['上一个','回待机','下一个'];view.appearance.outfit='plain';view.mood='动作预览';
  }
  view.side=position==='L'?'left':position==='R'?'right':'';
  view.direction='';view.scene=motion;view.foxMotion=motion;view.motion='story'+storyRevision;
  // The met scene owns travel. A wardrobe selection always wins over a pending return.
  const useMovement=positionPhase && view.appearance.outfit==='plain';
  const travel=useMovement?movement.request(view.side||'center'):movement.snap(view.side||'center');
  applyTravel(view,travel);
  if(!shopping){
    currentChoices=['L','C','R'].filter((_,i)=>labels[i]);
    view.menu={kind:'story',prompt:line+(sub?'\n'+sub:''),choices:labels.filter(Boolean),
      selected:currentChoices.indexOf('LCR'[selected]),revision:storyRevision};
    view.message='';
  }
  return view;
}

function applyTravel(view,clip){
  view.travel=Boolean(clip);
  if(!clip)return;
  view.scene=clip;view.foxMotion=clip;
  view.motion=`travel-${movement.revision}`;
  // Travel frames depict the plain fox and share one calibrated canvas anchor.
  view.appearance.outfit='plain';
}

display.onClipEnd=(clip)=>{
  const previous=movement.clip;
  const next=movement.complete(clip);
  if(next!==previous&&state)render(state);
};

function sendStory(key){
  if(pause||!activeStory()||state?.menu.kind==='room')return;
  if(gallery>=0){
    if(key==='C')return standby();
    gallery=(gallery+(key==='L'?-1:1)+galleryClips.length)%galleryClips.length;
  }else{
    const previousPhase=game.s.phase;
    const rev=game.s.revision;game.send(key);
    if(rev===game.s.revision)return;
    if(previousPhase==='end'&&game.s.phase==='welcome'){
      storyPaid=false;storyId=null;
      request('/api/story-start').then(result=>{storyId=result.storyId});
    }
    if(game.s.phase==='end'){
      const finished=game,version=game.s.revision;
      if(storyPaid)return;storyPaid=true;request('/api/story-complete',{body:{id:storyId,first:finished.s.first,coat:finished.s.coat,gift:finished.s.gift}}).then(result=>{
        if(game===finished&&game.s.revision===version)render(result.state);
      });
    }
  }
  storyRevision++;render(state);
}
function command(key,index,revision){
  if(!state)return;
  if(pause){
    if(index!==undefined&&revision!==storyRevision)return;
    if(index!==undefined||key==='center')return resolvePause((index??pause.pick)===1);
    pause.pick=1-pause.pick;storyRevision++;render(state);return;
  }
  if(state.echo.phase&&index===3)return askExit();
  if(activeStory()&&state.menu.kind!=='room'){
    if(index!==undefined&&revision!==storyRevision)return;
    const k=index===undefined?({left:'L',center:'C',right:'R'})[key]:currentChoices[index];
    if(k)sendStory(k);
  }else pressKey(key,index,revision);
}
function goBack(){
  if(!state)return;
  if(pause)return resolvePause(false);
  if(game?.s.phase==='end'&&state.menu.kind!=='room')return standby();
  if(playing()&&state.menu.kind!=='room')return askExit();
  if(state.menu.choices.length)pressKey('center',state.menu.choices.length-1);
  else standby();
}
async function home(){
  if(state?.menu.kind==='home')return goBack();
  await standby();pressKey('center');
}
function ir(side){
  clearTimeout(returnTimer);returnTimer=null;
  if(!state)return;
  if(pause)return;
  if(state.menu.kind==='echo'&&state.echo.phase==='answer')return command(side);
  if(state.menu.kind||gallery>=0)return;
  if(game){
    if(['welcome','met','switch','again','answer'].includes(game.s.phase))sendStory(side==='left'?'L':'R');
    return;
  }
  gesture(side);
  if(zone==='N')scheduleCenter();
}
function scheduleCenter(){
  if(returnTimer)return;
  returnTimer=setTimeout(()=>{
    returnTimer=null;
    if(!activeStory()&&!state?.menu.kind&&state?.side&&zone==='N')gesture('center');
  },2400);
}
function sensorZone(){return zone}
function readZone(value){
  zone=inputConfig.swap&&['L','R'].includes(value)?other(value):value;
  if(zone==='N'&&state?.side)scheduleCenter();
  if(zone!=='N'){clearTimeout(returnTimer);returnTimer=null}
  $('left-light').classList.toggle('on',['L','B'].includes(zone));
  $('right-light').classList.toggle('on',['R','B'].includes(zone));
}
function physical(k){
  if(k==='back')return goBack();
  if(['L','C','R'].includes(k))command(({L:'left',C:'center',R:'right'})[k]);
  else if(['pat','feed','play','focus'].includes(k))action(k);
}
// The three-button firmware reports presses only, so hold side keys briefly
// to recognize a two-key back gesture without sending the first selection.
let pendingSide=null;
function flushSide(){
  clearTimeout(inputTimer);
  if(pendingSide){const k=pendingSide;pendingSide=null;physical(k)}
}
function hardwareInput(k,source){
  const status=$('last-input');
  if(source==='ir'){
    if(inputConfig.swap)k=other(k);
    status.textContent='红外 · '+sideName(k);
    ir(k==='L'?'left':'right');return;
  }
  const mapped=source==='action'?inputConfig[k]:k;

  status.textContent=(source==='hold'?'长按':'短按')+' · '+k.toUpperCase()+' → '+(keyLabels[mapped]||mapped);
  if(source!=='hold'&&!activeStory()&&!state?.menu.kind){
    // All four short presses do exactly one thing while the menu is asleep.
    pressKey('center');return;
  }
  if(source==='key'&&mapped!=='C'){
    if(pendingSide&&pendingSide!==mapped){
      clearTimeout(inputTimer);pendingSide=null;goBack();return;
    }
    flushSide();pendingSide=mapped;inputTimer=setTimeout(flushSide,135);return;
  }
  flushSide();physical(mapped);
}
const keyLabels={L:'左选',C:'确认 / 菜单',R:'右选',back:'返回',pat:'摸头',feed:'投喂',play:'玩耍',focus:'自习'};
function fillBindings(){
  const box=$('bindings');box.replaceChildren();
  for(const [id,pin] of Object.entries({pat:7,feed:15,play:16,focus:17})){
    const label=document.createElement('label');label.textContent='GPIO '+pin+' · 长按'+keyLabels[id];
    const select=document.createElement('select');select.id='bind-'+id;
    for(const [value,name] of Object.entries(keyLabels))select.add(new Option(name,value));
    select.value=inputConfig[id];select.onchange=()=>{inputConfig[id]=select.value;saveKeys()};
    label.append(select);box.append(label);
  }
  $('swap-ir').checked=inputConfig.swap;
}
$('swap-ir').onchange=e=>{inputConfig.swap=e.target.checked;saveKeys()};
$('keys-default').onclick=()=>{inputConfig={pat:'L',feed:'C',play:'R',focus:'back',swap:false};fillBindings();saveKeys()};
fillBindings();

let serialWanted=false;
async function serialToggle(){
 if(serialWanted){
   serialWanted=false;serialBtn.disabled=true;
   try{await reader?.cancel()}catch{}
   return;
 }
 if(!navigator.serial){inform('此浏览器可用键盘模拟。连接开发板请用支持串口的浏览器。');return}
 serialBtn.disabled=true;
 try{device=await navigator.serial.requestPort()}catch(e){serialBtn.disabled=false;if(e.name!=='NotFoundError')inform('无法选择串口，请重试。');return}
 serialWanted=true;
 serialLoop(device);
}
async function serialLoop(port){
 let connectedOnce=false;
 serialBtn.textContent='断开串口';
 while(serialWanted){
  try{
   if(!port.readable)await port.open({baudRate:115200});
   if(!serialWanted)break;
   // Never finish a torn frame or replay actions from a disconnected session.
   const feed=decoder(hardwareInput,readZone),text=new TextDecoder();
   reader=port.readable.getReader();
   serialBtn.disabled=false;serialBtn.dataset.connected='true';serialBtn.textContent='断开串口';
   if(connectedOnce&&pause?.disconnected){
     pause.prompt='串口已恢复，继续本局吗？';
     storyRevision++;render(state);
   }
   connectedOnce=true;
   while(serialWanted){
    const {value,done}=await reader.read();
    if(done||!serialWanted)break;
    feed(text.decode(value,{stream:true}));
   }
   if(serialWanted)throw new Error('serial stream ended');
  }catch(e){
   if(!serialWanted)break;
   if(connectedOnce&&!pause&&activeRound()){
     askExit(standby,'串口连接中断，本局已暂停。','退出本局');
     pause.disconnected=true;
   }
   serialBtn.disabled=false;serialBtn.dataset.connected='false';serialBtn.textContent='取消重连';
   $('connection').textContent='串口中断 · 正在重连';
  }finally{
   readZone('N');clearTimeout(inputTimer);pendingSide=null;
   try{reader?.releaseLock()}catch{}reader=null;
   try{await port.close()}catch{}
  }
  if(!serialWanted)break;
  await new Promise(resolve=>setTimeout(resolve,900));
 }
 serialWanted=false;device=null;
 serialBtn.textContent='连接串口';serialBtn.disabled=false;serialBtn.dataset.connected='false';
}
serialBtn.onclick=serialToggle;

function postcard(){
 const s=game?.s;if(!s)return;if(s.phase!=='end')return;
 const c=document.createElement('canvas');c.width=1200;c.height=1500;const ctx=c.getContext('2d');
 const bg=new Image(),fox=new Image();bg.src=asset('scene-field.webp');fox.src=asset(manifest.outfits[s.coat].poster.replace('.png','-alpha.png'));
 Promise.all([bg.decode(),fox.decode()]).then(()=>{
 ctx.drawImage(bg,(bg.width-bg.height*.8)/2,0,bg.height*.8,bg.height,0,0,1200,1500);
 const g=ctx.createLinearGradient(0,0,0,1500);g.addColorStop(0,'#081e34df');g.addColorStop(.5,'#16304833');g.addColorStop(1,'#041421fc');ctx.fillStyle=g;ctx.fillRect(0,0,1200,1500);
 ctx.strokeStyle='#ffe8a69c';ctx.lineWidth=2;ctx.strokeRect(45,45,1110,1410);
 ctx.fillStyle='#fce6ad';ctx.textAlign='center';ctx.font='36px sans-serif';ctx.fillText('光 崽   /   萤 火 之 约',600,177);
 ctx.font='bold 71px serif';ctx.fillText('第一次，你在'+sideName(s.first)+'边。',600,320);
 ctx.drawImage(fox,-228,-99,2100,1312.5);
 const x=s.first==='L'?190:1010;ctx.shadowColor='#ffd450';ctx.shadowBlur=34;ctx.beginPath();ctx.arc(x,680,14,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
 ctx.fillStyle='#fff8de';ctx.font='42px sans-serif';
 ctx.fillText('你给我挑了'+(s.coat==='navy'?'蓝斗篷':'红披风')+'。',600,1190);
 ctx.fillText(s.short?'下次，还在这里碰面吧。':s.gift==='lantern'?'我把苇草灯留给你。':'我把这一捧星砂送给你。',600,1260);
 ctx.font='28px sans-serif';ctx.fillStyle='#bcddd9';ctx.fillText(new Date().toLocaleDateString('zh-CN'),600,1370);
 const a=document.createElement('a');a.download='光崽-萤火之约.png';a.href=c.toDataURL();a.click()
 }).catch(()=>inform('纪念卡生成失败，请重试'))
}


// Render one calibrated transparent frame. The incoming decoder has to supply a
// real frame before either canvas changes. A seek or a stall retains both pixels.
attachCanvas(display);
function getRoom(){return display.appearance.room}
function syncStage(view){
  currentView=view;
  stage.dataset.travel=view.travel?'video':'';
  const side=view.side||'center';
  $('actor').dataset.side=side;
  stage.dataset.side=side;
  $('target').textContent='位置 · '+({left:'左侧',right:'右侧',center:'中央'}[side]);
  const {kind,selected,choices}=view.menu;
  const bonus=$('growth-flash'),prior=bonus.dataset.xp;
  const xp=view.growth.xp,bond=view.growth.bond.value;
  if(prior!==undefined&&xp>Number(prior)){
    const jumped=bonus.dataset.level!==view.growth.stage;
    bonus.textContent=(jumped?'长大啦！':'')+view.growth.stage+'  ·  经验 +'+(xp-Number(prior))+'  ·  亲密 +'+(bond-Number(bonus.dataset.bond));
    bonus.hidden=false;
    clearTimeout(bonus.timeout);bonus.timeout=setTimeout(()=>{bonus.hidden=true},3300);
  }
  bonus.dataset.level=view.growth.stage;bonus.dataset.xp=xp;bonus.dataset.bond=bond;
  if(!kind&&view.side&&zone==='N')scheduleCenter();
  const stamp=kind+'/'+view.menu.revision;
  if(stamp!==menuStamp){
    menuStamp=stamp;clearTimeout(menuTimer);
    if(!playing()&&navigation.has(kind))menuTimer=setTimeout(async()=>{
      if(stamp===menuStamp)render((await request('/api/dismiss',{body:{}})).state);
    },20000);
  }
  const size=kind==='room'?8:0;
  const page=size?Math.floor(Math.max(0,selected)/size):0;
  const pageCount=size?Math.ceil(choices.length/size):1;
  const list=$('stage-choices');
  list.classList.toggle('side-list',navigation.has(kind)&&kind!=='growth');
  list.style.setProperty('--rows',Math.ceil((size?Math.min(choices.length-page*size,size):choices.length)/2));
  for(let i=0;i<list.children.length;i++)list.children[i].hidden=!!size&&Math.floor(i/size)!==page;
  $('paginate').hidden=pageCount<=1;
  $('page-no').textContent=(page+1)+' / '+pageCount;
  $('page-hint').textContent='◀  '+(page+1)+' / '+pageCount+'  ▶';
  $('page-hint').hidden=pageCount<=1;
  $('menu-help').hidden=kind!=='home';
  $('home').textContent=kind==='home'?'收起':'菜单';
  $('keys').textContent=pause?'左右选择 · 确认执行 · 返回继续':game?'左右选择 · 确认继续 · 返回暂停':kind?'左键上一项 · 右键下一项 · 确认选择':'短按任意键唤醒 · 长按快捷互动';
  const msg=view.menu.prompt||view.message;
  if(lastPrompt!==msg){lastPrompt=msg;pageStart=performance.now()}
  if(!audience||viewer.closed)return;
  viewerSpeech.show(msg);
  const {storageWarning, ...stageView}=view;
  // Use the form values immediately, including while a save is pending.
  const f=settings.elements;
  stageView.optics={flipX:f.flipX.checked,flipY:f.flipY.checked,grid:f.grid.checked,
    scale:+f.scale.value,rotation:+f.rotation.value,x:+f.x.value,y:+f.y.value};
  viewer.postMessage({type:'gzv16-state',view:stageView,dark,assets:sharedAssets()},'*');
  // Long text can wrap differently on a 480 px panel. Let the audience
  // read every page without a mouse or a dedicated paging key.
  if(performance.now()-pageStart>5200){
    for(const bubble of [speech,viewerSpeech])if(bubble.pages.length>1){
      bubble.page=(bubble.page+1)%bubble.pages.length;bubble.paint();
    }
    pageStart=performance.now();
  }
}
function setBlack(value){
  dark=value;
  $('black').textContent=dark?'显示场景':'切换黑底';
  $('black').setAttribute('aria-pressed',dark);
  stage.classList.toggle('dark',dark);
  if(audience)audience.classList.toggle('dark',dark);
  if(currentView)syncStage(currentView);
}
function updateFlipLabel(){
  $('flip').setAttribute('aria-pressed',settings.elements.flipY.checked);
  $('flip').textContent=settings.elements.flipY.checked?'恢复正向':'上下翻转';
}
function syncCalibration(){
  updateFlipLabel();
  if(currentView)syncStage(currentView);
}
function flip(){
  const field=settings.elements.flipY;
  field.checked=!field.checked;field.dispatchEvent(new Event('input',{bubbles:true}));
}
settings.addEventListener('input',syncCalibration);
settings.addEventListener('reset',()=>setTimeout(syncCalibration,5));
let outputBusy=null,outputMessage='';
const deskTitle=document.title,outputTitle='光崽 · 展示屏';
function isFull(win){
  // Browser F11 fullscreen is independent of document.fullscreenElement.
  return !!win.document.fullscreenElement ||
    (Math.abs(win.innerWidth-win.screen.width)<=2&&Math.abs(win.innerHeight-win.screen.height)<=2&&
      Math.abs(win.outerHeight-win.innerHeight)<=2);
}
function updateOutput(){
  if(!viewer||viewer.closed){
    viewerSpeech?.resize.disconnect();
    audience=viewer=viewerSpeech=null;
    $('output-bar').hidden=true;$('projection').lastChild.textContent='打开展示屏';
    return;
  }
  const full=isFull(viewer);
  $('fullscreen').lastChild.textContent=full?'退出全屏':'副屏全屏';
  $('fullscreen').disabled=$('move-screen').disabled=outputBusy===viewer;
  $('output-status').textContent=outputBusy===viewer?'正在调整展示屏…':outputMessage||
    (full?'已全屏 · '+viewer.innerWidth+' × '+viewer.innerHeight:'单击展示屏空白处或在展示屏按 F11 全屏');
}
async function nativeOutput(win,action){
  if(!localService||!navigator.platform.startsWith('Win')||!crypto.randomUUID)return false;
  const tag=crypto.randomUUID().replaceAll('-','');
  const label='光崽 · 控制台 '+tag;
  document.title=label;
  win.document.title=outputTitle+' '+tag;
  try{
    const res=await fetch('/api/projection',{method:'POST',
      headers:{'Content-Type':'application/json','X-Guangzai':'projection'},
      body:JSON.stringify({tag,action}),signal:AbortSignal.timeout(4500)});
    return res.ok&&(await res.json()).done===true;
  }catch{return false}
  finally{
    if(document.title===label)document.title=deskTitle;
    if(!win.closed)win.document.title=outputTitle;
  }
}
async function adjustOutput(action){
  const win=viewer;
  if(!win||win.closed||outputBusy===win)return;
  outputBusy=win;outputMessage='';updateOutput();
  const doc=win.document;
  try{
    if(action==='exit'&&doc.fullscreenElement){await doc.exitFullscreen();return}
    if(action==='move'&&doc.fullscreenElement)await doc.exitFullscreen();
    // A click inside the popup has its own activation. Use it immediately.
    if(action==='click'){
      await doc.documentElement.requestFullscreen({navigationUI:'hide'});return;
    }
    if(await nativeOutput(win,action)||win.closed||viewer!==win)return;
    if(action==='exit'){outputMessage='请在展示屏按 F11 退出全屏';return}
    let target;
    if((action==='move'||action==='open'&&screen.isExtended)&&window.getScreenDetails){
      try{
        const details=await window.getScreenDetails();
        target=details.screens.find(s=>s!==details.currentScreen);
        if(target&&!win.closed){
          win.moveTo(target.availLeft,target.availTop);
          win.resizeTo(target.availWidth,target.availHeight);
        }
      }catch{/* Fall through to current-monitor fullscreen. */}
    }
    if(win.closed||viewer!==win)return;
    if(!target&&action==='move'){outputMessage='未找到副屏，请检查系统是否已设为扩展显示';return}
    if(isFull(win)&&!target)return;
    win.focus();
    await doc.documentElement.requestFullscreen({navigationUI:'hide',...(target?{screen:target}:{})});
  }catch{
    if(viewer===win&&!win.closed&&!isFull(win))outputMessage='单击展示屏空白处或在展示屏按 F11 全屏';
  }finally{
    if(outputBusy===win)outputBusy=null;
    updateOutput();
  }
}
function fullscreen(){
  if(viewer&&!viewer.closed)adjustOutput(isFull(viewer)?'exit':'enter');
}
function moveDisplay(){adjustOutput('move')}
window.addEventListener('message',e=>{
  if(!viewer||e.source!==viewer)return;
  if(e.data?.type==='gzv16-ready'&&currentView)syncStage(currentView);
  if(e.data?.type==='gzv16-action')command('center',e.data.index,e.data.revision);
});
function openOutput(){
  if(viewer&&!viewer.closed){viewer.focus();if(!isFull(viewer))adjustOutput('open');return}
  viewer=window.open('','_blank','popup=yes,width=800,height=480,scrollbars=no');
  if(!viewer){inform('请允许此网页打开弹窗，再点打开展示屏。');return}
  const doc=viewer.document;
  doc.title=outputTitle;
  doc.documentElement.className='projection';
  doc.documentElement.lang='zh-CN';
  doc.documentElement.style.background='#000';
  for(const style of document.querySelectorAll('head style,head link[rel=stylesheet]'))doc.head.append(style.cloneNode(true));
  audience=doc.importNode(stage,true);
  audience.querySelectorAll('.console:not(#stage-source),#gain,#stage-notice').forEach(node=>node.remove());
  for(const video of audience.querySelectorAll('video')){video.removeAttribute('src');video.classList.remove('is-front','is-loading');video.hidden=true} audience.querySelector('#character').hidden=false;
  doc.body.replaceChildren(audience);
  viewerSpeech=new SpeechBubble(audience,audience.querySelector('#stage-bubble'));
  const support=doc.createElement('div');support.id='projection-support-ui';support.hidden=true;support.innerHTML=SUPPORT_HTML;doc.body.append(support);
  const boot=viewer.document.createElement('script');boot.textContent=globalThis.__GZ_PROJECTION_BUNDLE__;doc.body.append(boot);
  viewer.GZV16Projection.init();
  doc.addEventListener('keydown',onKey);
  doc.addEventListener('click',event=>{
    if(event.detail>1||event.target.closest('button,a,input,select')||!viewer||isFull(viewer))return;
    adjustOutput('click');
  });
  doc.addEventListener('fullscreenchange',updateOutput);
  viewer.addEventListener('resize',()=>{outputMessage='';updateOutput()});
  viewer.addEventListener('pagehide',()=>setTimeout(updateOutput,50),{once:true});
  $('projection').lastChild.textContent='查看展示屏';
  $('output-bar').hidden=false;
  syncCalibration();updateOutput();
  adjustOutput('open');
}
window.addEventListener('pagehide',()=>viewer?.close());
setInterval(()=>{if(viewer?.closed)updateOutput()},450);
$('projection').onclick=openOutput;
$('fullscreen').onclick=fullscreen;
$('move-screen').onclick=moveDisplay;
$('close-screen').onclick=()=>{viewer?.close();updateOutput()};
$('flip').onclick=flip;$('black').onclick=()=>setBlack(!dark);
$('quick').onclick=()=>guardRound(()=>startShow('quick'),'重新开始短故事吗？','重新开始');
$('long').onclick=()=>guardRound(()=>startShow('long'),'重新开始完整旅行吗？','重新开始');
$('home').onclick=()=>guardRound(home,'退出本局，回到菜单吗？','回菜单');
$('back').onclick=()=>hardwareInput('back','sim');
$('preview').onclick=()=>guardRound(()=>gallery>=0?standby():startShow('preview'),'退出本局，预览动作吗？','退出并预览');
$('new-guest').onclick=async()=>{
  if(state.profile!=='demo'||submittingChat)return;
  if(!confirm('接待下一位？将清除本轮展台对话、称呼和进度，保留校准、设备连接和个人存档。'))return;
  try{
    const next=await request('/api/new-guest');
    freezeInput();endShow();clearTimeout(returnTimer);returnTimer=null;
    chatInput.value='';$('chat-reply').textContent='';lastReplySource='';
    $('growth-flash').hidden=true;$('gain').hidden=true;
    render(next.state);inform('已准备好，欢迎下一位');
  }catch{inform('未能重置，请先检查存储空间。')}
};
$('stop').onclick=$('standby').onclick=()=>guardRound(standby);
$('restart').onclick=()=>{
  const kind=gallery>=0?'preview':game?.s.short?'quick':'long';
  guardRound(()=>startShow(kind),'要从头再来吗？','重新开始');
};
$('card').onclick=postcard;$('sound').onclick=toggleSound;
$('left-ir').onclick=()=>ir('left');$('right-ir').onclick=()=>ir('right');
$('page-prev').onclick=()=>jumpPage(-1);$('page-next').onclick=()=>jumpPage(1);
function jumpPage(step){
  const n=8;
  const i=state.menu.selected, size=state.menu.choices.length;
  const first=(Math.floor(i/n)+step+Math.ceil(size/n))%Math.ceil(size/n)*n;
  const count=step>0?(first-i+size)%size:(i-first+size)%size;
  for(let j=0;j<count;j++)pressKey(step>0?'right':'left');
}
function onKey(e){
  if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||document.querySelector('dialog[open]')||
    e.target.closest?.('input,textarea,select,[contenteditable]'))return;
  const key=e.key.toLowerCase();
  const run={
    a:()=>ir('left'),d:()=>ir('right'),arrowleft:()=>command('left'),arrowright:()=>command('right'),
    enter:()=>command('center'),' ':()=>command('center'),escape:goBack,h:()=>$('home').click(),g:openOutput,
    b:()=>setBlack(!dark),v:flip,f:fullscreen,w:()=>action('outfit'),j:()=>action('room'),
    m:toggleSound,p:()=>$('preview').click(),r:()=>activeStory()?$('restart').click():guardRound(standby),
    t:()=>action('trip'),'1':()=>action('pat'),'2':()=>action('feed'),'3':()=>action('play'),
    '4':()=>action('sleep'),'5':()=>action('focus'),
    pageup:()=>{speech.turn(-1);viewerSpeech?.turn(-1)},pagedown:()=>{speech.turn(1);viewerSpeech?.turn(1)}
  }[key];
  if(run){e.preventDefault();if(!e.repeat)run()}
}
document.addEventListener('keydown',onKey);
bindPet(action,()=>state);
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>action(b.dataset.action);
for(const b of document.querySelectorAll('[data-key]'))b.onclick=()=>hardwareInput(({left:'L',center:'C',right:'R'})[b.dataset.key],'sim');
for(const b of document.querySelectorAll('[data-zone]'))b.onclick=()=>ir(b.dataset.zone);
document.addEventListener('fox-ir',e=>{if(['left','right'].includes(e.detail))ir(e.detail)});
display.loadClips(manifest);
poll();
