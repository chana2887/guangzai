const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');

(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(()=>{
   try{if(location.protocol!=='about:'&&!sessionStorage.getItem('gzv16-journey-test')){
    localStorage.clear();sessionStorage.setItem('gzv16-journey-test','1');
   }}catch{}
  });
  const target=process.argv[2]||'http://127.0.0.1:8765/';
  await page.goto(target.startsWith('http')?target:pathToFileURL(fs.realpathSync(target)).href);
  await page.waitForFunction(()=>document.querySelector('#stage')&&document.querySelector('#depart'));
  await page.selectOption('#profile-mode','life');
  await page.waitForFunction(()=>document.querySelector('#profile-mode').value==='life');

  let audience;
  const openAudience=async()=>{
   const popup=page.waitForEvent('popup');
   await page.click('#projection');
   audience=await popup;
   audience.on('pageerror',e=>errors.push(e.stack));
   audience.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await audience.waitForFunction(()=>window.GZV16Projection&&document.querySelector('#actor canvas'));
  };
  const waitMenu=async kind=>Promise.all([page,audience].map(w=>w.waitForFunction(
   value=>document.querySelector('#stage').dataset.menu===value,kind,{timeout:6000})));
  const waitPrompt=async text=>Promise.all([page,audience].map(w=>w.waitForFunction(
   value=>document.querySelector('#stage-bubble').innerText.includes(value),text,{timeout:6000})));
  const choose=async(index)=>page.locator('#stage-choices button').nth(index).click();
  const state=()=>page.evaluate(()=>request('/api/state'));
  const source=async()=>page.evaluate(async()=>{
   const value=await request('/api/state');
   return {completed:value.trip.completed,trip:value.trip,xp:value.growth.xp,room:value.appearance.room};
  });
  const waitRoom=async room=>Promise.all([page,audience].map(w=>w.waitForFunction(
   value=>document.querySelector('#optics').dataset.room===value,room,{timeout:6000})));
  await openAudience();

  const answerPrompt=async(stop)=>{
   if(stop%2===1){
    await waitMenu('trip_track');
    const guide=await page.getAttribute('#guide','data-side');
    assert(['left','right'].includes(guide),'direction guide is visible');
    const follow=guide==='left'?0:1;
    if(stop===3){
     await choose(follow);
     await waitPrompt('再看箭头');
     await waitMenu('trip_track');
     await choose(1-follow);
    }else await choose(follow);
    await waitMenu('trip_choice');
   }else if(stop>0){
    await waitMenu('trip_memory');
    const current=await state();
    const previous=current.trip.stops[stop===6?0:stop-1].gift;
    const labels=await page.locator('#stage-choices button').allTextContents();
    const right=labels.findIndex(label=>label.includes(previous));
    assert(right>=0,'the previous real souvenir is offered in the recall puzzle');
    const wrong=right===0?1:0;
    await choose(wrong);
    await waitPrompt(previous);
    await waitPrompt('还在呢');
    await waitMenu('trip_memory');
    await choose(right);
    await waitMenu('trip_choice');
   }
  };
  const finishTrip=async(branch,{reloadAfter=0}={})=>{
   let current=await source();
   let first=current.completed;
   if(first===7){
    await waitMenu('trip_end');
    await choose(0);
    await waitMenu('trip_choice');
    first=0;
   }else if(!current.trip.visiting){
    await page.click('#depart');
    if(first%2===1)await waitMenu('trip_track');
    else if(first>0)await waitMenu('trip_memory');
    else await waitMenu('trip_choice');
   }

   for(let stop=first;stop<7;stop++){
    await answerPrompt(stop);
    current=await source();
    assert.equal(current.completed,stop);
    const room=current.trip.stops[stop].room;
    await waitRoom(room);
    await choose(branch);
    await waitMenu('trip_stamp');
    const updated=await source();
    assert.equal(updated.completed,stop+1);
    assert(updated.trip.stops[stop].gift,'the selected souvenir is saved');
    await choose(0);
    if(stop===6)await waitMenu('trip_end');
    else if(stop===reloadAfter){
     const saved=await source();
     assert.equal(saved.completed,stop+1);
     await page.reload({waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>document.querySelector('#depart')&&document.querySelector('#stage'));
     await openAudience();
     await page.click('#depart');
     const next=stop+1;
     await waitMenu(next%2?'trip_track':next?'trip_memory':'trip_choice');
     const resumed=await source();
     assert.equal(resumed.completed,next,'the next station resumes after a reload');
     assert.equal(resumed.xp,saved.xp,'reload does not award the prior station twice');
    }else{
     const next=stop+1;
     await waitMenu(next%2?'trip_track':next?'trip_memory':'trip_choice');
    }
   }
   const result=await source();
   assert.equal(result.completed,7);
   assert.match(await page.locator('#stage-bubble').innerText(),/致(逐风旅伴|守灯旅伴)/);
   return result;
  };

  await page.click('#depart');
  await waitMenu('trip_choice');
  const first=await finishTrip(0,{reloadAfter:2});
  assert.equal(first.trip.ending,'逐风旅伴');
  assert.equal(first.trip.count,7);
  await page.click('#album');
  await page.waitForFunction(()=>document.querySelector('#passport')?.open);
  assert((await page.locator('#collection').innerText()).includes('逐风旅伴'));
  await page.locator('#passport form[method=dialog] button').click();

  const second=await finishTrip(1);
  assert.equal(second.trip.ending,'守灯旅伴');
  assert.equal(second.trip.count,14);
  assert.deepEqual(second.trip.endings,['逐风旅伴','守灯旅伴']);
  assert.equal(second.trip.trips,2);
  await page.click('#album');
  await page.waitForFunction(()=>document.querySelector('#passport')?.open);
  const album=await page.locator('#collection').innerText();
  assert(album.includes('逐风旅伴')&&album.includes('守灯旅伴'));
  await page.locator('#passport form[method=dialog] button').click();

  const eventCount=async()=>page.evaluate(async()=>
   (await request('/api/history?type=events')).items.filter(item=>item.kind==='story').length);
  const playShort=async(firstSide,coatSide,alreadyStarted=false)=>{
   if(!alreadyStarted)await page.click('#quick');
   await waitMenu('story');
   await page.keyboard.press('Escape');
   await waitMenu('pause');
   await page.keyboard.press('Escape');
   await waitMenu('story');
   await page.click('[data-action="pat"]');
   await page.waitForFunction(()=>document.querySelector('#stage-notice').innerText.includes('本局结束后可用'));
   assert.equal(await page.getAttribute('#stage','data-menu'),'story');
   const prompt=await page.locator('#stage-bubble').innerText();
   await page.click(firstSide==='L'?'#left-ir':'#right-ir');
   await waitPrompt(firstSide==='L'?'左边躲':'右边躲');
   await page.click('[data-key="center"]');
   await waitPrompt('陪我挑一件');
   await page.click(coatSide==='L'?'[data-key="left"]':'[data-key="right"]');
   await page.click('[data-key="center"]');
   await waitPrompt('穿好啦');
   await page.click('[data-key="center"]');
   await waitPrompt('换到另一边');
   await page.click(firstSide==='L'?'#right-ir':'#left-ir');
   await waitPrompt(firstSide==='L'?'这次你在右边':'这次你在左边');
   for(const phrase of ['你猜，我还记得吗','第一次，你在','也是你挑的','下次']){
    await page.click('[data-key="center"]');
    try{await waitPrompt(phrase)}catch(error){
     console.error('story prompt mismatch',phrase,await page.locator('#stage-bubble').innerText(),(await state()).menu);
     throw error;
    }
   }
   await page.click('[data-key="center"]');
   await waitPrompt('我们的小小旅行');
   await page.waitForFunction(async()=>
    (await request('/api/history?type=events')).items.some(item=>item.kind==='story'));
   return prompt;
  };
  const storiesBefore=await eventCount();
  const xpBefore=(await source()).xp;
  await playShort('L','R');
  await page.waitForFunction(async count=>
   (await request('/api/history?type=events')).items.filter(item=>item.kind==='story').length===count,storiesBefore+1);
  const firstStory=await page.evaluate(async()=>
   (await request('/api/history?type=events')).items.filter(item=>item.kind==='story')[0].text);
  assert(firstStory.includes('左边')&&firstStory.includes('蓝斗篷'));

  await page.click('[data-key="center"]');
  await waitMenu('story');
  await playShort('R','L',true);
  await page.waitForFunction(async count=>
   (await request('/api/history?type=events')).items.filter(item=>item.kind==='story').length===count,storiesBefore+2);
  const stories=await eventCount();
  assert.equal(stories,storiesBefore+2,'each completed replay writes one story memory');
  const secondStory=await page.evaluate(async()=>
   (await request('/api/history?type=events')).items.filter(item=>item.kind==='story')[0].text);
  assert(secondStory.includes('右边')&&secondStory.includes('红披风'),'replay stores its new choices');
  const final=await source();
  assert.equal(final.xp,xpBefore+36,'each completed short story settles its 18 XP reward once');
  assert.deepEqual(errors,[]);
  await audience.close();
  console.log('PASS seven-station UI on both screens, wrong-answer guidance, snow reversal, mid-trip reload, both endings and short-story resume/replay memory');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
