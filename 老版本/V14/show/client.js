const galleryClips=Object.entries(manifest.guestClips);
let gallery=-1;
function toggleGallery(){
 gallery=gallery<0?0:-1;
 world.classList.toggle('previewing',gallery>=0);
 $('gallery').setAttribute('aria-pressed',gallery>=0);
 $('gallery').textContent=gallery>=0?'返回展台':'动作预览';
 last='';activePhase=null;render();
}
function currentScene(){
 if(gallery<0)return describe(game.s);
 const [id,title]=galleryClips[gallery];
 return [title,'白狐动作  ·  '+String(gallery+1).padStart(2,'0')+' / '+galleryClips.length,
   'whitefox-'+id,['上一个','返回展台','下一个'],0];
}
const $=id=>document.getElementById(id);
let device=null,reader=null;
const serialBtn=$('serial');
function hardwareInput(k,source){
 if(source==='action'&&!free)daily(true);
 if(free){
   const frame=document.querySelector('iframe');
   const send=()=>{
     if(!free)return;
     const doc=frame.contentDocument;
     if(source==='action')doc.querySelector('button[data-action="'+k+'"]')?.click();
     if(source==='key')doc.querySelector('[data-key="'+({L:'left',C:'center',R:'right'}[k])+'"]')?.click();
     if(source==='ir')doc.dispatchEvent(new CustomEvent('fox-ir',{detail:k==='L'?'left':'right'}));
   };
   if(frame.contentDocument?.documentElement.dataset.inputsReady)send();
   else frame.addEventListener('load',send,{once:true});
   return;
 }
 if(source==='ir'&&gallery<0&&!['welcome','met','switch','again','answer'].includes(game.s.phase))return;
 press(k,true);
}
async function serialToggle(){
 if(reader){await reader.cancel().catch(()=>{});return}
 if(!navigator.serial){notice('此浏览器可用键盘模拟。连接开发板请用支持串口的浏览器。');return}
 serialBtn.disabled=true;
 try{
   device=await navigator.serial.requestPort();
   await device.open({baudRate:115200});
   const feed=decoder(hardwareInput);
   const text=new TextDecoder();
   reader=device.readable.getReader();serialBtn.disabled=false;
   serialBtn.textContent='断开串口';$('input').textContent='USB 已连接';
   while(true){const {value,done}=await reader.read();if(done)break;feed(text.decode(value,{stream:true}))}
 }catch(e){if(e.name!=='NotFoundError')notice('串口未连接，请关闭占用串口的应用后重试。')}
 finally{
   if(reader)reader.releaseLock();reader=null;
   if(device)await device.close().catch(()=>{});device=null;
   serialBtn.textContent='连接串口';serialBtn.disabled=false;$('input').textContent='键盘 / 点击'
 }
}
serialBtn.onclick=serialToggle;
function flight(side){
 if(!side||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const el=$('trail'),sign=side==='L'?-1:1;
 for(let i=0;i<11;i++){
   const star=document.createElement('i');
   star.style.setProperty('--color',sign<0?'#ffdf81':'#8affec');
   el.append(star);
   const x=sign*Math.min(innerWidth*.36,innerHeight*.43);
   const anim=star.animate([
    {opacity:0,transform:'translate('+x+'px,0) scale(.3)'},
    {opacity:1,transform:'translate('+(x*.78)+'px,-7vh) scale(1)'},
    {opacity:.9,transform:'translate('+(x*.46)+'px,-11vh) scale(.9)'},
    {opacity:0,transform:'translate(0,4vh) scale(.3)'}],
    {duration:820,delay:i*27,easing:'ease-in-out'});
   anim.onfinish=()=>star.remove()
 }
}
let winkTimer,activePhase;
function alive(){
 clearTimeout(winkTimer);
 if(gallery>=0){$('fox').classList.remove('arriving');return}
 const p=game.s.phase;
 if(activePhase!==p){
   activePhase=p;
   $('fox').classList.toggle('arriving',p==='welcome');
   if(p==='met'||p==='recall')flight(game.s.first);
   if(p==='win'||p==='found'){flight('L');flight('R')}
   if(p==='welcome')$('hint').textContent='按 A / D 模拟左右感应，或直接点击';
 }
 if(['dress','switch','end','ask'].includes(p)){
  winkTimer=setTimeout(()=>{
   if(free||game.s.phase!==p||document.hidden)return;
   play('idle_glance',true);
   winkTimer=setTimeout(alive,4800);
  },8500)
 }
}

const query=new URLSearchParams(location.search);
let game=makeShow(query.has('quick')), timer, idleTimer, sound=false, audio, cleanTimer, free=false, noteTimer, down,held, lock=0;
const world=$('world'), flies=[...document.querySelectorAll('.fly')],videos=[...document.querySelectorAll('#fox video')];
const idleNames={L:'left',R:'right'};
const urls=new Map();
function mediaURL(name){
 if(!urls.has(name)){
  const raw=media[name];if(!raw)return '';
  let bin=atob(raw.slice(raw.indexOf(',')+1)),b=new Uint8Array(bin.length);
  for(let i=0;i<b.length;i++)b[i]=bin.charCodeAt(i);
  urls.set(name,URL.createObjectURL(new Blob([b],{type:raw.slice(5,raw.indexOf(';'))})));
 }
 return urls.get(name);
}
function notice(line){$('notice').textContent=line;$('notice').hidden=false;clearTimeout(noteTimer);noteTimer=setTimeout(()=>$('notice').hidden=true,2200)}
function chime(n){
 if(!sound||!audio)return;
 const osc=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;
 osc.type='sine';osc.frequency.value=n;g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.065,now+.023);g.gain.exponentialRampToValueAtTime(.0001,now+.71);osc.connect(g).connect(audio.destination);osc.start();osc.stop(now+.75)
}
function toggleSound(){
 try{audio=audio||new AudioContext();audio.resume();sound=!sound;$('audio').textContent=sound?'音效开':'音效关';chime(523)}catch{notice('此浏览器暂不支持音效')}
}
const black=()=>world.classList.contains('black');
let front=null,gen=0,last='',fallbackTimer;
function poster(outfit){let p=manifest.outfits[outfit]?.poster||'fox-idle.png';return mediaURL(p.replace('.png','-alpha.png'))}
function restingMotion(){
 return game.s.position?'whitefox-side-'+idleNames[game.s.position]:'whitefox-idle-tail';
}
function play(motion,force=false){
 const s=game.s,coat=gallery>=0?'':s.phase==='dress'?(s.pick?'navy':'scarf'):s.coat;
 const clips=manifest.outfits[coat]?.clips||manifest.clips;
 const file=clips[motion]||clips.idle;
 const dark=black(),key=dark+file;
 if(last===key&&!force)return;
 clearTimeout(idleTimer);last=key;
 const id=++gen, incoming=front===videos[0]?videos[1]:videos[0];
 clearTimeout(fallbackTimer);
 const still=$('still');still.src=poster(coat);
 if(!front)still.classList.add('visible');
 const loop=(gallery>=0&&!/^whitefox-(run|return)-/.test(motion))||motion==='idle'||motion==='whitefox-idle-tail'||motion.startsWith('whitefox-side-');
 const edge=/^whitefox-(run|side|return)-(left|right)$/.exec(motion);
 $('view').classList.toggle('at-edge',!!edge);
 function done(){
   if(gen!==id||loop||free)return;
   if(gallery>=0 && edge){
     play(edge[1]==='run'?'whitefox-side-'+edge[2]:'whitefox-idle-tail');
     return;
   }
   const phase=game.s.phase;
   if(phase==='met')play(restingMotion());
   else play(phase==='welcome'?'whitefox-idle-tail':'idle');
 }
 function fallback(){
   if(id!==gen)return;
   still.classList.add('visible');for(const v of videos){v.classList.remove('visible');v.pause()}front=null;
   if(!loop)idleTimer=setTimeout(done,1900);
 }
 function load(useMP4){
   if(id!==gen)return;
   incoming.pause();incoming.onended=done;incoming.loop=loop;incoming.muted=true;
   incoming.style.mixBlendMode=useMP4&&!dark?'screen':'normal';
   let switched=false;
   function show(){
     if(switched||id!==gen||free)return;
     switched=true;clearTimeout(fallbackTimer);const old=front;front=incoming;
     incoming.dataset.edge=edge?.[2]||'';
     incoming.dataset.leg=edge?.[1]||'';
     incoming.classList.add('visible');still.classList.remove('visible');
     if(old&&old!==front){old.classList.remove('visible');old.pause()}
   }
   const fail=()=>{if(id!==gen||switched)return;switched=true;clearTimeout(fallbackTimer);if(!useMP4)load(true);else fallback()};
   incoming.onerror=fail;
   incoming.onplaying=()=>{if(incoming.requestVideoFrameCallback){incoming.requestVideoFrameCallback(show);setTimeout(()=>{if(incoming.readyState>=2)show()},180)}else show()};
   incoming.src=mediaURL(useMP4?file:file.replace('.mp4','.webm'));
   fallbackTimer=setTimeout(fail,3000);incoming.play().catch(fail)
 }
 load(dark||!incoming.canPlayType('video/webm'));
}
function lights(){
 const s=game.s, p=s.phase;
 const highlight=p==='met'?s.position:p==='recall'?s.first:p==='notice'||p==='again'?s.now:p==='watch'?s.seq[s.beat]:'';
 for(const f of flies){
   const side=f.dataset.side;
   f.classList.toggle('ready',['welcome','met','switch','again','answer'].includes(p));
   f.classList.toggle('on',highlight===side);
   f.disabled=!['welcome','met','switch','again','answer','dress','route'].includes(p);
   f.style.visibility=p==='watch'&&highlight!==side||['found','give','end','bye','wear','coat','joke','setup','ask'].includes(p)?'hidden':'visible';
 }
 if(highlight)chime(highlight==='L'?523:784);
}
const phases=['初见','试衣','萤火','寻宝','回望','告别'];
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!free)render()});
let lastLine='',lastBG='';
function render(){
 clearTimeout(timer);
 if(free)return;
 const s=game.s,p=gallery>=0?'gallery':s.phase,[line,sub,motion,buttons,part,delay]=currentScene();
 const place=['route','found','setup','joke'].includes(p)?'forest':
   ['watch','answer','teach','retry','win'].includes(p)?'lotus':'field';
 if(lastBG!==place){lastBG=place;$('land').style.setProperty('--land','url("'+mediaURL('scene-'+place+'.webp')+'")')}
 $('long').classList.toggle('active',!s.short);$('quick').classList.toggle('active',s.short);
 $('quick').setAttribute('aria-pressed',s.short);$('long').setAttribute('aria-pressed',!s.short);
 const order=s.short?[0,1,4,5]:[0,1,2,3,4,5];
 $('chapter').textContent=gallery>=0?'动作预览':p==='welcome'?'萤火之约':phases[part]+'  ·  0'+(order.indexOf(part)+1)+' / 0'+order.length;
 $('line').textContent=line;$('sub').textContent=sub;
 if(lastLine!==line){lastLine=line;const h=$('line').parentElement;h.classList.remove('enter');void h.offsetWidth;h.classList.add('enter')}
 $('beats').textContent=['watch','answer'].includes(p)?s.seq.map((_,i)=>i<(p==='watch'?s.beat+1:s.step)?'●':'○').join(' '):'';
 const pick=p==='dress'||p==='route';
 $('choices').replaceChildren();
 buttons.forEach((label,i)=>{
  if(!label)return;
  const button=document.createElement('button'),k='LCR'[i];button.dataset.k=k;
  if(i===1)button.className='center';
  if(pick&&i!==1){const sel=i===s.pick*2;button.classList.toggle('picked',sel);button.setAttribute('aria-pressed',sel)}
  const tag=document.createElement('kbd');tag.textContent=['←','确认','→'][i];
  button.append(label);if(label!=='确认')button.append(tag);
  button.onclick=()=>press(k);$('choices').append(button)
 });
 $('hint').textContent=p==='watch'?'琥珀在左，薄荷在右':p==='welcome'?'按 A / D 模拟左右感应，或直接点击':p==='end'?'按确认开始新一轮，上一轮记忆将清空':'←  →  选择　 ·　 Enter 确认　 ·　 长按确认重新开始';
 if(gallery<0)lights();
 alive();
 if(gallery>=0){
   for(const f of flies){f.disabled=true;f.style.visibility='hidden'}
   $('hint').textContent='←  →  切换动作　 ·　 Enter 返回展台';
 }
 $('photo').hidden=p!=='end';
 $('prize').hidden=!['found','give','end'].includes(p)||!s.gift;
 $('prize').classList.toggle('giving',p==='give');
 $('lamp').style.display=s.gift==='lantern'?'block':'none';
 $('sparkles').hidden=s.gift!=='stars';
 if(['win','give','end'].includes(p)){chime(659);setTimeout(()=>chime(988),180)}
 const previous=$('fox').dataset.side||'';
 const target=p==='met'?s.position:'';
 $('fox').dataset.side=target;
 let nextMotion=motion;
 if(p==='met'){
   nextMotion=restingMotion();
   if(previous!==target&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     nextMotion='whitefox-'+(target?'run-':'return-')+idleNames[target||previous];
   }
 }
 play(nextMotion);
 if(delay)timer=setTimeout(()=>press('next'),delay);
}
function press(k,physical=false){
 if(free)return;
 if(gallery>=0){
   if(k==='C')toggleGallery();
   else if(k==='L'||k==='R'){
     gallery=(gallery+(k==='L'?-1:1)+galleryClips.length)%galleryClips.length;
     render();
   }
   return;
 }
 const s=game.s,was=s.revision;
 if(!physical&&k!=='next'&&Date.now()<lock)return;
 game.send(k);if(s.revision===was)return;
 if(k!=='next'){lock=Date.now()+105;chime(k==='L'?523:k==='R'?784:659)}
 render()
}
function reset(short=game.s.short){if(gallery>=0)toggleGallery();clearTimeout(timer);game=makeShow(short);last='';render()}
function wakeUI(){
 world.classList.remove('clean');$('return').hidden=!black();
 clearTimeout(cleanTimer);cleanTimer=setTimeout(()=>{if(black()){world.classList.add('clean');$('return').hidden=true}},2600)
}
function projection(){
 world.classList.toggle('black');
 world.classList.toggle('flip',black()&&flip);
 wakeUI();play(gallery<0&&game.s.phase==='met'?restingMotion():currentScene()[2],true);
}
let flip=true;
function invert(){if(black()){flip=!flip;world.classList.toggle('flip',flip);wakeUI()}}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('请按 F11 切换全屏')}
}
function daily(on){
 free=on;world.hidden=on;$('daily').hidden=!on;
 const frame=document.querySelector('iframe');
 if(on){
   clearTimeout(winkTimer);clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(fallbackTimer);gen++;videos.forEach(v=>v.pause());
   if(!frame.hasAttribute('srcdoc'))frame.srcdoc=freeHTML.replace('__SHARED_ASSETS__',()=>JSON.stringify(media));
   frame.focus()
 }else{last='';render()}
}
$('gallery').onclick=toggleGallery;
$('free').onclick=()=>daily(true);$('back').onclick=()=>daily(false);
$('long').onclick=()=>{if(game.s.short)reset(false)};$('quick').onclick=()=>{if(!game.s.short)reset(true)};
$('reset').onclick=()=>reset();$('audio').onclick=toggleSound;$('full').onclick=fullscreen;
$('black').onclick=projection;$('leave').onclick=projection;$('upright').onclick=invert;
for(const f of flies)f.onclick=()=>press(f.dataset.side);
document.addEventListener('pointermove',()=>{if(black())wakeUI()});
function startHold(){held=false;clearTimeout(down);down=setTimeout(()=>{held=true;reset();notice('新一轮已开始')},1250)}
function stopHold(){clearTimeout(down);down=null}
$('choices').addEventListener('pointerdown',e=>{if(e.target.closest('[data-k=C]'))startHold()});
window.addEventListener('pointerup',stopHold);window.addEventListener('pointercancel',stopHold);
window.addEventListener('blur',stopHold);
document.addEventListener('keydown',e=>{
 if(free||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key.toLowerCase();
 const action={p:toggleGallery,a:()=>press('L'),d:()=>press('R'),arrowleft:()=>press('L'),arrowright:()=>press('R'),f:fullscreen,g:projection,v:invert,m:toggleSound,r:()=>reset(),escape:()=>{if(black())projection();else if(gallery>=0)toggleGallery()},enter:startHold,' ':()=>press('C')}[k];
 if(action){e.preventDefault();if(!e.repeat)action()}
});
document.addEventListener('keyup',e=>{if(!free&&e.key==='Enter'&&down){e.preventDefault();stopHold();if(!held)press('C')}});
function postcard(){
 const s=game.s;if(s.phase!=='end')return;
 const c=document.createElement('canvas');c.width=1200;c.height=1500;const ctx=c.getContext('2d');
 const bg=new Image(),fox=new Image();bg.src=mediaURL('scene-field.webp');fox.src=poster(s.coat);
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
 }).catch(()=>notice('纪念卡生成失败，请重试'))
}
$('photo').onclick=postcard;
for(let i=0;i<39;i++){
 const dot=document.createElement('i');dot.style.cssText='left:'+Math.random()*100+'%;top:'+(28+Math.random()*59)+'%;--w:'+(1+Math.random()*3)+'px;--d:'+(2+Math.random()*5)+'s;--t:-'+Math.random()*8+'s;--c:'+(i%4?'#ffe393':'#9bfbdc');$('dust').append(dot)
}
if(query.has('projection')){world.classList.add('black','flip');wakeUI()}
render();
for(const k of ['navy','scarf']){const i=new Image();i.src=poster(k);mediaURL(manifest.outfits[k].clips.idle.replace('.mp4','.webm'))}

