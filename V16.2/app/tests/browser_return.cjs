const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
 const p=await b.newPage({viewport:{width:1366,height:768}}), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const target=process.argv[2]||'Guangzai-V16.2.html';
 await p.goto(target.startsWith('http')?target:pathToFileURL(fs.realpathSync(target)).href);
 const [v]=await Promise.all([p.waitForEvent('popup'),p.click('#projection')]);
 v.on('pageerror',e=>errors.push(e.message));
 const screens=[p,v];
 for(const w of screens){
 await w.waitForSelector('#stage video.is-front',{state:'attached'});
 await w.evaluate(()=>{
  const c=document.querySelector('#actor canvas'),monitor=document.createElement('canvas');
  monitor.width=160;monitor.height=80;
  const g=monitor.getContext('2d',{willReadFrequently:true});
  const film=document.createElement('canvas');film.width=1200;film.height=640;
  window.shots=film;window.records=[];
  const fg=film.getContext('2d');
  setInterval(()=>{
    const v=document.querySelector('#stage video.is-front');
    if(!v)return;
    g.globalCompositeOperation='copy';g.drawImage(c,0,0,160,80);
    const d=g.getImageData(0,0,160,80).data;
    let weight=0,x=0,edge=0;
    for(let i=3;i<d.length;i+=4)if(d[i]>120){
       const col=(i>>2)%160;
       if(col===0||col===159||i<640||i>=d.length-640)edge++;
       x+=col;weight++;
    }
    const id=v.dataset.source;
    records.push({id,t:v.currentTime,x:x/weight,weight,edge});
    if(id.includes('return-')){
      const k=Math.min(9,Math.floor(v.currentTime/v.duration*10));
      if(k===0&&v.currentTime===0)return;
      const dx=(k%5)*240,dy=(Math.floor(k/5)+(id.includes('right')?2:0))*160;
      fg.fillStyle='#92bbc1';fg.fillRect(dx,dy,240,160);
      fg.drawImage(c,dx,dy+20,240,120);
      fg.fillStyle='#152a3b';fg.fillText((id.includes('right')?'右侧回程':'左侧回程')+'    '+(k+1)+' / 10',dx+12,dy+15);
    }
  },35);
 });
 }
 for(const side of ['left','right']){
  await p.click('#'+side+'-ir');
  const waitFor=id=>Promise.all(screens.map(w=>w.waitForFunction(s=>document.querySelector('video.is-front')?.dataset.source==='whitefox-'+s+'.webm',id,{timeout:9000})));
  await waitFor('return-'+side);await waitFor('idle-tail');
 }
 for(const w of screens){
  const records=await w.evaluate(()=>window.records);
  if(process.env.TT&&w===v)fs.writeFileSync(process.env.TT+'/return.png',Buffer.from((await w.evaluate(()=>shots.toDataURL())).split(',')[1],'base64'));
  for(const side of ['left','right']){
    const samples=records.filter(r=>r.id.includes('return-'+side));
    const x=samples.map(r=>r.x),d=side==='left'?1:-1;
    console.log(side,samples.length,x[0],x.at(-1),Math.min(...samples.map(r=>r.weight)));
    assert.ok(samples.length>=6&&d*(x.at(-1)-x[0])>28);
    assert.ok(x.some(n=>Math.abs(n-80)>13&&Math.abs(n-80)<30),'intermediate position');
  }
  assert.ok(records.every(r=>r.edge===0&&r.weight>580&&r.weight<3500),'no blank frames, opaque video rectangles or cropped silhouette');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS continuous return on both displays');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
