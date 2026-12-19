import {Display} from '../public/js/display.js';
import {SpeechBubble} from '../public/js/speech.js';
import {renderStudio,effect,renderEcho} from '../public/js/studio.js';
import {renderJourney} from '../public/js/journey.js';
import {asset,configureShared} from './assets.js';
import {attachCanvas} from './paint.js';
import manifest from '../public/animations/manifest.json' with {type:'json'};
export function init(){
 const $=id=>document.getElementById(id),stage=$('stage');
 const form=$('projection-form'),display=new Display({optics:$('optics'),character:$('character'),
   videos:[...document.querySelectorAll('video.pet-clip')],form,sceneArt:$('scene-art')});
 attachCanvas(display);
 const bubble=new SpeechBubble(stage,$('stage-bubble'));
 let view,lastScene='',prior=null,loaded=false;
 const source=window.opener;
 const navigation=new Set(['home','room','outfit','games','care','fun','growth']);let flashTimer;
 function receive(event){
   if(event.source!==source||event.data?.type!=='gzv16-state')return;
   const data=event.data;view=data.view;configureShared(data.assets);if(!loaded){loaded=true;display.loadClips(manifest);}
   document.documentElement.classList.toggle('black-backdrop',data.dark);
   stage.classList.toggle('dark',data.dark);
   const menu=view.menu||{kind:'',choices:[]};
   stage.dataset.menu=menu.kind||'';stage.dataset.game=view.echo?.phase||'';
   stage.dataset.travel=view.travel?'video':'';
   stage.dataset.side=view.side||'center';document.getElementById('actor').dataset.side=view.side||'center';
   if(!form.dataset.optics||form.dataset.optics!==JSON.stringify(view.optics)){
     form.dataset.optics=JSON.stringify(view.optics);
     for(const [key,value] of Object.entries(view.optics||{})){
       const field=form.elements[key];if(!field)continue;
       if(field.type==='checkbox')field.checked=Boolean(value);else field.value=value;
     }
     display.applyOptics();
   }
   const clip=view.foxMotion||view.scene||'idle';
   const key=[clip,view.direction,view.appearance?.room,view.appearance?.outfit,view.motion,view.echo?.index].join('/');
   if(key!==lastScene){lastScene=key;display.show(clip,view.direction||'',{...view.appearance,room:view.appearance.room==='plain'?'field':view.appearance.room},key)}
   const msg=menu.prompt||view.message||'';
   bubble.show(msg);
   const ul=$('stage-choices'),choices=menu.choices||[];
   ul.classList.toggle('side-list',navigation.has(menu.kind)&&menu.kind!=='growth');
   const size=menu.kind==='room'?8:0,page=size?Math.floor(Math.max(0,menu.selected)/size):0,pageCount=size?Math.ceil(choices.length/size):1;
   ul.style.setProperty('--rows',Math.ceil((size?Math.min(choices.length-page*size,size):choices.length)/2));
   const signature=JSON.stringify([menu.kind,choices]);
   if(ul.dataset.signature!==signature){
     ul.dataset.signature=signature;ul.replaceChildren(...choices.map((label,i)=>{
       const li=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent=label;
       button.onclick=()=>source.postMessage({type:'gzv16-action',index:i,revision:Number(ul.dataset.revision)},'*');
       li.append(button);return li;
     }));
   }
   ul.hidden=!choices.length;
   $('menu-help').hidden=menu.kind!=='home';
   for(const [i,li] of [...ul.children].entries()){
     li.hidden=!!size&&Math.floor(i/size)!==page;
     if(i===menu.selected)li.setAttribute('aria-current','true');else li.removeAttribute('aria-current');
     li.firstElementChild.disabled=view.echo?.phase==='watch'&&i!==3;
   }
   $('stage-choices').dataset.revision=String(menu.revision);
   $('page-hint').hidden=pageCount<=1;$('page-hint').textContent='◀  '+(page+1)+' / '+pageCount+'  ▶';
   stage.dataset.signal=String(view.echo?.start||'');
   const flash=$('growth-flash');
   if(prior&&(view.profile!==prior.profile||view.growth.xp<prior.growth.xp))flash.hidden=true;
   if(prior&&prior.profile===view.profile&&view.growth.xp>prior.growth.xp){flash.textContent=(view.growth.stage!==prior.growth.stage?'长大啦！':'')+view.growth.stage+' · 经验 +'+(view.growth.xp-prior.growth.xp)+' · 亲密 +'+(view.bond-prior.bond);flash.hidden=false;clearTimeout(flashTimer);flashTimer=setTimeout(()=>flash.hidden=true,3300)}
   if(view.souvenir){$('souvenir').textContent=view.souvenir==='lantern'?'🏮':'✨';$('souvenir').hidden=false}else $('souvenir').hidden=true;
   renderEcho(view.echo);
   renderStudio(view,prior);renderJourney(view);prior=view;
   const room=display.scenes[view.appearance.room==='plain'?'field':view.appearance.room]||'';
   $('scene-art').hidden=!room||data.dark;
   $('optics').dataset.room=view.appearance.room==='plain'?'field':view.appearance.room;
   const img=$('scene-art'),url=asset(room);if(url&&img.src!==url)img.src=url;
   $('story-lights').hidden=!view.storyLight;
   for(const light of $('story-lights').children)light.classList.toggle('lit',light.dataset.light===view.storyLight);
 }
 window.addEventListener('message',receive);
 source?.postMessage({type:'gzv16-ready'},'*');
 setInterval(()=>{if(view?.echo?.phase==='watch')renderEcho(view.echo)},100);
}
if(window.opener)window.GZV16Projection={init};
