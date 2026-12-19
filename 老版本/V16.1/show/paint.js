import manifest from '../public/animations/manifest.json' with {type:'json'};
export function attachCanvas(display){
const mainContext=document.querySelector('#actor canvas').getContext('2d');
const $=id=>document.getElementById(id);
function draw(source,{width,frameHeight,height,midX,footY}){
  const k=400/height;
  mainContext.globalCompositeOperation='copy';
  mainContext.drawImage(source,320-midX*k,545-footY*k,width*k,frameHeight*k);
}
// Soften the baked vertical cut at either end of the supplied run/peek footage.
const edgeMask=mainContext.createLinearGradient(0,0,640,0);
for(const [x,a] of [[0,0],[90,0],[126,1],[514,1],[550,0],[640,0]])
  edgeMask.addColorStop(x/640,'rgba(0,0,0,'+a+')');
const softLight=mainContext.createLinearGradient(0,140,410,525);
softLight.addColorStop(0,'#a7d9ff10');softLight.addColorStop(1,'#9890e228');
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
    if(/^whitefox-(run|return|side)-/.test(file)){
      mainContext.globalCompositeOperation='source-atop';
      mainContext.fillStyle=softLight;mainContext.fillRect(0,0,640,640);
      mainContext.globalCompositeOperation='destination-in';
      mainContext.fillStyle=edgeMask;mainContext.fillRect(0,0,640,640);
    }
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
