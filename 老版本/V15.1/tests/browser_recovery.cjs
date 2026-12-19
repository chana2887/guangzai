const {setup}=require('./browser_display.cjs'),assert=require('node:assert/strict');
(async()=>{
 const {browser,p,pop,raw,connect,wait,errors}=await setup();
 try{
  const v=await pop();
  await connect();
  const check=async kind=>{
    for(const w of [p,v])await w.waitForSelector('#stage[data-menu="'+kind+'"]',{timeout:2500});
  };
  const key=k=>p.keyboard.press(k);
  await p.click('[data-action=echo]');
  await check('echo');
  await key('Escape');await check('pause');
  await key('1');await key('d');await wait(2600);
  await check('pause');
  await key('Enter');await check('echo');
  assert.equal(await v.getAttribute('#stage','data-game'),'watch');
  await v.waitForSelector('#stage[data-game=answer]',{timeout:4000});
  await p.click('[data-action=pat]');await check('echo');
  await p.locator('#stage-choices button').last().click();await check('pause');
  await key('ArrowRight');await key('Enter');await check('');
  await p.click('[data-action=echo]');
  await v.waitForSelector('#stage[data-game=answer]',{timeout:4000});
  console.log('PASS echo pause/resume, action guard, exit and next game');
  await raw('GZ4,DEADBEEF,0,N,C,0,-\nGZB4,DEADBEEF,1,PLAY');
  await p.evaluate(()=>window.dropSerial());
  await check('pause');
  await p.waitForSelector('#serial[data-connected=true]',{timeout:3500});
  await raw('GZ4,DEADBEEF,7,L,L,12,PLAY\n');
  await wait(350);
  for(const w of [p,v]){
    assert.match(await w.innerText('#stage-message'),/已恢复/);
    assert.equal(await w.innerText('#stage-choices [aria-current]'),'继续玩');
  }
  // No boot line after the board resets. The fresh id permits sequence 1 again.
  await raw('GZB4,00001234,1,FEED\nGZ4,00001234,0,N,C,1,FEED\n');
  await check('echo');
  assert.equal(await v.getAttribute('#stage','data-game'),'answer');
  await p.click('#serial');await wait(1200);
  assert.equal(await p.evaluate(()=>window.opens),2);
  assert.equal(await p.innerText('#serial'),'连接串口');
  await p.fill('#say','我叫星星');await p.click('#send');await check('pause');
  await key('ArrowRight');await key('Enter');await check('');
  assert.match(await v.innerText('#stage-message'),/星星/);
  assert.deepEqual(errors,[]);
  console.log('PASS simulated USB loss, torn frame, reconnect baseline, missed boot, manual disconnect and guarded chat');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
