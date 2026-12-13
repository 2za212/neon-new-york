import assert from 'node:assert/strict';

export default async function eclipsePlay(play){
  const {page}=play,read='shanghai.player',get=()=>play.state(read);
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const snap=async name=>{
    await page.evaluate(label=>{document.documentElement.dataset.forgeaxCaptureReady=label;},name);
    await play.screenshot(name);
  };
  const url=new URL(page.url());
  url.searchParams.set('play','combat-lab');url.searchParams.set('scene','eclipse');
  await page.evaluate(href=>history.replaceState(history.state,'',href),url.href);
  async function load(){
    await play.reload();
    await play.waitFor(s=>s?.mode==='eclipse'&&s.ready,{read,timeoutMs:90000});
    await page.waitForFunction(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.barrelDistortion?.camera?.far===322);
    assert.equal((await get()).state,'ready');
  }
  await load();
  await play.step('天阙、巨像、角色和预警',async()=>{
    const initial=await get();
    assert.deepEqual(initial.native.warnings,[]);assert.ok(initial.native.meshes>90);
    await snap('01-eclipse-gate');
    await page.keyboard.down('KeyJ');
    await advance(1.45);
    const opening=await get();
    assert.ok(opening.hp<initial.hp);assert.ok(opening.streak>=2);assert.equal(opening.active,'palm');
    await snap('02-combo-and-palm');
    await page.keyboard.up('KeyJ');
    const mark=opening.marks[0];
    await advance(mark.delay-mark.age-.095);
    await page.keyboard.press('Space');
    await advance(.19);
    const dodge=await get();
    assert.equal(dodge.perfects,1);assert.equal(dodge.life,100);
    assert.ok(dodge.x>initial.x);
    await snap('03-perfect-dodge');
    await page.keyboard.press('KeyJ');
    await advance(.48);
    assert.ok((await get()).charge>=26);
    await page.keyboard.press('Escape');
    assert.ok((await get()).paused);
    await page.keyboard.press('Escape');
  });
  await play.step('落败与重试',async()=>{
    await page.keyboard.press('KeyR');
    await page.keyboard.down('KeyJ');
    try{await advance(30);}finally{await page.keyboard.up('KeyJ');}
    assert.equal((await get()).state,'lost');
    await snap('04-loss');
    await page.keyboard.press('KeyR');
    await advance(.1);assert.equal((await get()).life,100);
  });
  await play.step('瞬闪、反击、破势与归墟',async()=>{
    let burst=false,phase=false,stagger=false;
    await page.keyboard.down('KeyJ');
    try{
      for(let i=0;i<210;i++){
        const d=await get();
        if(d.state==='won'||d.state==='lost')break;
        if(d.action?.stage===4&&!burst){burst=true;await snap('05-burst');}
        if(d.stagger>0&&!stagger){stagger=true;await snap('06-stagger');}
        if(d.phase===2&&!phase){phase=true;await snap('07-phase-two');}
        const mark=d.marks.filter(m=>!m.spent).at(0);
        const until=mark?mark.delay-mark.age+(mark.move==='wave'?(d.z+7)/16:0):5;
        if(until<.15&&until>0)await page.keyboard.press('Space');
        else if(d.charge===100&&until>.44)await page.keyboard.press('KeyQ');
        await advance(until>.15&&until<.39?until-.1:.236);
      }
    }finally{await page.keyboard.up('KeyJ');}
    await advance(2.3);
    const end=await get();
    assert.ok(burst&&phase&&stagger);assert.equal(end.state,'won');assert.ok(end.perfects>0);
    await snap('08-victory');
  });
  await load();
  await page.keyboard.down('KeyA');
  try{await advance(.36);}finally{await page.keyboard.up('KeyA');}
  assert.ok((await get()).x<-2.4);
  await snap('09-reloaded-movement');
  await page.keyboard.press('KeyR');
  await advance(.1);
  return {environment:true,combat:true,winAndLoss:true,reload:true};
}
