import manifest from '../public/animations/manifest.json' with {type:'json'};
export function attachCanvas(display){
const mainContext=document.querySelector('#actor canvas').getContext('2d');
const $=id=>document.getElementById(id);
function draw(source,{width,frameHeight,height,midX,footY}){
  const k=400/height;
  mainContext.globalCompositeOperation='copy';
  mainContext.drawImage(source,320-midX*k,545-footY*k,width*k,frameHeight*k);
}
let priorVideo,priorTime=-1,callbackVideo,callbackId;
function paint(){
  const v=display.activeVideo;
  if(!v&&!display.loading){
    const poster=$('character');
    if(poster.complete&&poster.naturalWidth&&priorVideo!==poster.currentSrc){
      mainContext.globalCompositeOperation='copy';
      draw(poster,manifest.posterAnchor);
      priorVideo=poster.currentSrc;
    }
    return;
  }
  if(!v||v.readyState<2||!v.videoWidth)return;
  if(v!==priorVideo||priorTime!==v.currentTime){
    const file=v.dataset.source||'';
    draw(v,manifest.anchors[file]);
    priorTime=v.currentTime;priorVideo=v;
    
  }
  if(v.requestVideoFrameCallback&&callbackVideo!==v){
    if(callbackVideo)callbackVideo.cancelVideoFrameCallback(callbackId);
    callbackVideo=v;
    callbackId=v.requestVideoFrameCallback(()=>{callbackVideo=null;paint()});
  }
}
display.onFrame=paint;
setInterval(paint,120);

}
