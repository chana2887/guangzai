const {setup}=require('./browser_display.cjs'),assert=require('node:assert/strict');
(async()=>{
 const {browser,p,pop,connect,ir,btn,wait,errors}=await setup();
 try{
 const v=await pop();await connect();await btn('R');
 for(const [width,height] of [[480,320],[800,480],[1024,600],[1280,720]]){
   await v.setViewportSize({width,height});await wait(90);
   const check=await v.evaluate(()=>{
     const rect=s=>document.querySelector(s).getBoundingClientRect();
     const text=rect('#stage-bubble');
     return [...document.querySelectorAll('#stage-choices li button')].every(b=>{
       const r=b.getBoundingClientRect();
       return r.top>=text.bottom&&r.bottom<innerHeight&&r.left>0&&r.right<innerWidth&&b.scrollHeight<=b.clientHeight+1;
     })
   });
   assert(check,'layout '+width);
 }
 await v.setViewportSize({width:800,height:480});
 await btn('R');await btn('R');await btn('C');await btn('R');
 assert.equal(await v.getAttribute('#optics','data-room'),'lotus');
 await v.waitForFunction(()=>document.querySelector('#stage').dataset.menu==='','',{timeout:23000});
 assert.equal(await v.getAttribute('#optics','data-room'),'field');
 console.log('PASS side menus, four viewports, idle timeout and rollback');
 for(const id of ['plain','scarf','forest','navy','mint','moon','cloud']){
   if(id!=='plain'){await p.keyboard.press('w');await btn('R');await btn('C');await wait(650)}
   const src=await p.locator('.is-front').getAttribute('data-source');
   assert(src.includes(id==='plain'?'whitefox':id));
   await v.evaluate(()=>{
    const c=document.querySelector('canvas'),ctx=c.getContext('2d');
    window.blank=0;window.samples=0;
    window.counter=setInterval(()=>{
     const im=ctx.getImageData(40,72,560,510).data;
     let area=0;for(let j=3;j<im.length;j+=260)if(im[j]>90)area++;
     samples++;if(area<350)blank++;
    },50);
   });
   for(const dir of 'LRRLRLLR')await ir(dir);
   await wait(460);
   assert.equal(await p.locator('.is-front').getAttribute('data-source'),src);
   const stats=await v.evaluate(()=>{clearInterval(counter);return {samples,blank}});
   assert(stats.samples>5&&stats.blank===0);console.log(src,stats);
 }
 await ir('N');assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

