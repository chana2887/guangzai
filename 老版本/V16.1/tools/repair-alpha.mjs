// Rebuild only the four affected clips from an unmodified V16 directory.
// Pass the source animation directory as argv[2]. FF must support libvpx-vp9.
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const w=960,h=600,n=w*h,frame=n*5/2;
function ff(args,input){
 const r=spawnSync(process.env.FF||'ffmpeg',['-v','error',...args],{input,maxBuffer:320*1024*1024});
 if(r.status!==0) throw Error(r.error||String(r.stderr));
 return r.stdout;
}
function clean(buf){
 const y=buf.subarray(0,n),a=buf.subarray(n*1.5),q=new Int32Array(n),seen=new Uint8Array(n);
 let i=0,end=0;
 function add(p){
   if(!seen[p]&&(a[p]<20||y[p]<51)){seen[p]=1;q[end++]=p}
 }
 // Only trim dark pixels connected to the exterior, never the eyes or nose.
 for(let p=0;p<n;p+=w){add(p);add(p+w-1)}
 while(i<end){
   const k=q[i++];
   if(k>=w)add(k-w);if(k<n-w)add(k+w);
   if(k%w>0)add(k-1);if(k%w<w-1)add(k+1);
   a[k]=Math.min(a[k],Math.max(0,(y[k]-28)*11));
 }
 // Remove enclosed matte between legs while retaining small facial features.
 for(let p=0;p<n;p++){
   if(seen[p]||y[p]>38)continue;
   i=end=0;add(p);
   while(i<end){const k=q[i++];if(k>=w)add(k-w);if(k+w<n)add(k+w);if(k%w)add(k-1);if(k%w<w-1)add(k+1)}
   if(end>740)for(let j=0;j<end;j++)a[q[j]]=Math.min(a[q[j]],Math.max(0,(y[q[j]]-28)*11));
 }
}
for(const leg of ['run','return'])for(const side of ['left','right']){
 const file='whitefox-'+leg+'-'+side+'.webm';
 const data=ff(['-c:v','libvpx-vp9','-i',path.join(process.argv[2],file),'-pix_fmt','yuva420p','-f','rawvideo','-']);
 if(data.length%frame||!data.length)throw Error(file);
 for(let p=0;p<data.length;p+=frame)clean(data.subarray(p,p+frame));
 ff(['-y','-f','rawvideo','-pix_fmt','yuva420p','-s','960x600','-r','24','-i','-','-c:v','libvpx-vp9','-threads','4','-row-mt','1','-auto-alt-ref','0','-crf','19','-b:v','0','-cpu-used','4','public/animations/'+file],data);
 console.log(file,data.length/frame);
}
