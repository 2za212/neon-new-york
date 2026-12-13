import assert from 'node:assert/strict';

export default async function ascentPlay(play){
  const read='shanghai.player',{page}=play;
  const state=()=>play.state(read);
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const seen=new Set();
  const capture=async label=>{
    if(seen.has(label))return;
    seen.add(label);
    await page.evaluate(name=>{document.documentElement.dataset.forgeaxCaptureReady=name;},label);
    await play.screenshot(label);
  };
  const url=new URL(page.url());
  url.searchParams.set('play','combat-lab');url.searchParams.set('scene','ascent');
  await page.evaluate(url=>history.replaceState(history.state,'',url),url.href);
  async function ready(){
    await play.reload();
    await play.waitFor(s=>s?.scene==='ascent'&&s.ready,{read,timeoutMs:90000});
    await page.waitForFunction(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.barrelDistortion?.camera?.far===417);
    const d=await state();assert.equal(d.mode,'ready');assert.deepEqual(d.native.warnings,[]);
  }
  await ready();
  await play.step('镜湖聚剑、御剑上升与落败重开',async()=>{
    await capture('01-mirror-lake');
    await page.keyboard.down('KeyJ');
    try{
      await advance(.18);assert.ok((await state()).hits>=1);
      await advance(.34);assert.equal((await state()).swords,7);
      await capture('02-seven-swords');
    }finally{await page.keyboard.up('KeyJ');}
    await page.keyboard.press('Space');await advance(.65);
    const d=await state();
    assert.ok(d.seals[0]<d.seals[1]&&d.y>5);
    await capture('03-sword-flight');
    await advance(21);assert.equal((await state()).mode,'lost');
    await capture('04-lost');
    await page.keyboard.press('KeyR');await advance(.1);assert.equal((await state()).mode,'ready');
  });
  await play.step('乾坤双印、登天、借雷劫破法相',async()=>{
    let hold=false,side='';
    try{
      for(let i=0;i<400;i++){
        const d=await state(),c=d.casting,eta=c?c.delay-c.age:Infinity;
        if(d.mode==='won'||d.mode==='lost')break;
        let direction='';
        if(d.phase===1&&!d.seals[d.target<0?0:1])direction=d.target<0?'KeyD':'KeyA';
        else if(c&&eta>0){
          if(c.kind==='sweep'&&c.side*d.x>-2)direction=c.side>0?'KeyA':'KeyD';
          if(c.kind==='tide'&&!d.high||c.kind==='net'&&d.high)await page.keyboard.press('Space');
          if(c.kind==='mountain'&&eta<.24)await page.keyboard.press('ShiftLeft');
        }
        if(direction!==side){
          if(side)await page.keyboard.up(side);side=direction;
          if(side)await page.keyboard.down(side);
        }
        const thunder=c?.kind==='thunder'&&!c.reflected&&eta>0;
        if(!hold){await page.keyboard.down('KeyJ');hold=true;}
        else if(thunder?d.swords>=4&&eta<.57:d.swords===7){
          await page.keyboard.up('KeyJ');hold=false;
        }
        if(d.phase>1&&d.qi>=100&&!thunder)await page.keyboard.press('KeyQ');
        if(d.phase===2&&d.phaseTime>=2.5){
          assert.equal(d.journey,1);assert.ok(d.travel>94);
          await capture('05-cloud-sea');
        }
        if(d.phase===3)await capture('06-storm');
        if(c?.reflected)await capture('07-lightning-counter');
        await advance(.13);
      }
    }finally{
      if(hold)await page.keyboard.up('KeyJ');if(side)await page.keyboard.up(side);
    }
    await advance(2.6);
    const d=await state();assert.equal(d.mode,'won');assert.ok(d.bursts>0&&d.deflected>0);
    assert.deepEqual(d.seals,[0,0]);await capture('08-won');
  });
  await ready();
  await page.keyboard.press('Space');await advance(.74);assert.ok((await state()).y>5);
  await capture('09-reload');
  await page.keyboard.press('KeyR');await advance(.1);
  return {captured:[...seen]};
}
