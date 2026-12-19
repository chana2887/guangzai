let embedded={},shared={},offline=false;
const blobs=new Map(),buffers=new Map();
export function configureAssets(data={},isOffline=false){embedded=data;offline=isOffline;}
export function configureShared(data={}){shared=data;}
export function asset(name){
 if(typeof name!=='string'||!/^[-\w.]+$/.test(name))return '';
 if(shared[name])return shared[name];
 if(!offline)return '/animations/'+name;
 if(!blobs.has(name)){
   const raw=embedded[name];if(!raw)return '';
   const comma=raw.indexOf(',');
   let url;
   if(raw.slice(0,5)==='data:'){
     const bin=atob(raw.slice(comma+1)),bytes=new Uint8Array(bin.length);
     for(let i=0;i<bytes.length;i++)bytes[i]=bin.charCodeAt(i);
     url=URL.createObjectURL(new Blob([bytes],{type:raw.slice(5,raw.indexOf(';'))}));
   }else url=raw;
   blobs.set(name,url);
 }
 return blobs.get(name);
}
export function sharedAssets(){return Object.fromEntries([...blobs].filter(([name])=>/^.+\.(?:webm|png|webp)$/.test(name)))}
export function releaseAssets(){for(const url of blobs.values())if(url.startsWith('blob:'))URL.revokeObjectURL(url);blobs.clear();}
