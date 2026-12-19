import manifest from '../public/animations/manifest.json' with {type:'json'};

export function attachCanvas(display){
  const actor=document.getElementById('actor'),canvas=actor.querySelector('canvas');
  const ctx=canvas.getContext('2d'),shadow=actor.querySelector('.contact-shadow');
  const still=document.createElement('canvas');
  still.width=canvas.width;still.height=canvas.height;
  const old=still.getContext('2d');
  const probe=document.createElement('canvas');
  probe.width=32;probe.height=20;
  const sample=probe.getContext('2d',{willReadFrequently:true});
  const path=manifest.travelOffsets,step=400/290;
  let maxTravel=240*step,prior='',time=-1,offset=0,requested=0,correction=0;
  let changeAt=0,blendAt=-Infinity,oldOffset=0,callbackVideo,callbackId,animation;

  // A decoder may briefly supply an empty frame or a fully opaque matte on a seek.
  function usable(source){
    sample.globalCompositeOperation='copy';
    sample.drawImage(source,0,0,32,20);
    const pixels=sample.getImageData(0,0,32,20).data;
    let body=0;
    for(let i=3;i<pixels.length;i+=4){
      if(pixels[i]<65)continue;
      const x=(i>>2)%32,y=i>>7;
      if(x===0||x===31||y===0||y===19)return false;
      body++;
    }
    return body>8;
  }
  function paint(){
    const v=display.activeVideo;
    if(v?.requestVideoFrameCallback&&callbackVideo!==v){
      callbackVideo?.cancelVideoFrameCallback(callbackId);
      callbackVideo=v;
      callbackId=v.requestVideoFrameCallback(()=>{callbackVideo=null;paint()});
    }
    // A new goal reaches the UI before its decoder has a frame. Never apply
    // that goal to the previous clip: it would move twice, then jump back.
    if(display.loading)return;
    const poster=display.character;
    if(!v&&(!poster.complete||!poster.naturalWidth))return;
    if(v&&(v.readyState<2||!v.videoWidth||v.seeking))return;
    const file=v?.dataset.source||poster.currentSrc;
    const now=performance.now(),t=v?.currentTime||0;
    const leg=v?.dataset.leg;
    const pendingTravel=actor.closest('#stage').dataset.travel==='video';
    const side=leg?v.dataset.edge:pendingTravel?'center':actor.dataset.side;
    const sign=side==='left'?-1:side==='right'?1:0;
    const frame=Math.min(path.length-1,Math.floor(t*24));
    const distance=leg==='return'?path[path.length-1-frame]:leg==='run'?path[frame]:leg?240:0;
    const baked=sign*step*distance;
    const target=sign*maxTravel*(leg?distance/240:1);
    const changed=file!==prior;
    const source=v||poster;
    if(!changed&&time===t&&requested===target&&!correction&&blendAt===-Infinity)return;
    if(!usable(source))return;
    if(changed)blendAt=-Infinity;
    if(changed&&prior&&!leg&&!prior.startsWith("whitefox-run-")&&!prior.startsWith("whitefox-return-")&&!prior.startsWith("whitefox-side-")){
      old.globalCompositeOperation='copy';old.drawImage(canvas,0,0);
      blendAt=now;oldOffset=offset;
    }
    // If interrupted (e.g. a wardrobe change mid-hop), start the next action
    // exactly where the previous one stopped and ease it back onto its mark.
    if(changed||(!leg&&target!==requested)){
      correction=prior?offset-target:0;changeAt=now;
    }
    const u=Math.min(1,(now-changeAt)/420);
    offset=target+correction*(1-u*u*(3-2*u));
    if(u===1)correction=0;
    const anchor=v?manifest.anchors[file]:manifest.posterAnchor;
    if(!anchor)return;
    const {height,midX,footY,width,frameHeight}=anchor,k=400/height;
    const mix=Math.min(1,(now-blendAt)/72);
    ctx.globalCompositeOperation='copy';ctx.globalAlpha=mix;
    ctx.drawImage(source,canvas.width/2-midX*k+offset-baked,545-footY*k,width*k,frameHeight*k);
    if(mix<1){
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=1-mix;
      ctx.drawImage(still,offset-oldOffset,0);
    }else blendAt=-Infinity;
    ctx.globalAlpha=1;
    shadow.style.left=(50+offset/6.4)+'%';
    actor.parentElement.style.setProperty('--touch-offset',String(offset/400));
    prior=file;time=t;requested=target;
    if((mix<1||correction)&&!animation)animation=requestAnimationFrame(()=>{animation=0;paint()});
  }
  const resize=new ResizeObserver(()=>{
    maxTravel=Math.min(240*step,Math.max(0,actor.parentElement.clientWidth*310/actor.clientWidth-226));
    time=-1;paint();
  });
  resize.observe(actor);resize.observe(actor.parentElement);
  display.onFrame=paint;
  setInterval(paint,100);
}
