const urls=new Map();
function asset(name){
 if(!urls.has(name)){
  const raw=media[name];if(!raw)return '';
  let bin=atob(raw.slice(raw.indexOf(',')+1)),b=new Uint8Array(bin.length);
  for(let i=0;i<b.length;i++)b[i]=bin.charCodeAt(i);
  urls.set(name,URL.createObjectURL(new Blob([b],{type:raw.slice(5,raw.indexOf(';'))})));
 }
 return urls.get(name);
}
