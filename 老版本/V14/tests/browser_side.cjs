// Run from the project root with Playwright and Edge installed.
const {chromium}=require('playwright'),{pathToFileURL}=require('url'),assert=require('assert');
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
await Promise.all([0,1,2,3].map(async i=>{
const free=i<2,left=i%2===0,side=left?'left':'right',key=left?'a':'d'
const page=await browser.newPage({viewport:{width:800,height:480}});page.on('pageerror',e=>console.error(e.message))
await page.goto(pathToFileURL(process.cwd()+'/Guangzai-V14.html').href)
if(free)await page.click('#free');if(i===3)await page.keyboard.press('g')
const f=free?page.frames().at(-1):page.mainFrame()
await page.waitForTimeout(2200)
await page.keyboard.press(key)
const sel=free?'video.is-front':'#fox video.visible'
await f.waitForSelector(sel+'[data-leg="side"][data-edge="'+side+'"]',{timeout:13500})
await f.evaluate(sel=>{let v=document.querySelector(sel);window.count=0;window.lost=0;v.onseeking=()=>count++;window.poll=setInterval(()=>{if(v!==document.querySelector(sel)||v.paused||v.hidden)lost++},40)},sel)
await page.waitForTimeout(1800);await page.screenshot({path:'V14-test-side-'+i+'.jpg'})
await page.keyboard.press(key)
await page.waitForTimeout(16500)
let metrics=await f.evaluate(()=>{clearInterval(poll);return {count,lost}})
console.log(i,metrics);assert(metrics.count>=5&&metrics.lost===0)
await page.keyboard.press(left?'d':'a')
await f.waitForSelector(sel+'[data-leg="return"]',{timeout:4000})
await f.waitForSelector(sel+'[data-edge=""]',{timeout:9000})
await page.waitForTimeout(1100)
assert(await f.evaluate(s=>{let v=document.querySelector(s);return v.loop&&!v.paused&&v.currentTime>0},sel))
console.log(i,'returned OK')
}))
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
