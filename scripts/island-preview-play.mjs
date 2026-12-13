import assert from 'node:assert/strict';

export default async function islandPreviewPlay(play){
  const {page}=play,read='shanghai.player';
  const get=()=>play.state(read);
  const advance=seconds=>play.advance(seconds,{read,render:true});
  async function ready(){
    await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:90000});
    await play.waitFor(s=>s?.mode==='island-preview'&&s.ready,{read,timeoutMs:90000});
    await page.waitForFunction(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.barrelDistortion?.camera?.far===550);
  }
  async function capture(name){
    await page.evaluate(label=>{document.documentElement.dataset.forgeaxCaptureReady=label;},name);
    await play.screenshot(name);
  }
  const url=new URL(page.url());
  url.searchParams.set('play','combat-lab');url.searchParams.set('scene','island-preview');
  await page.evaluate(href=>history.replaceState(history.state,'',href),url.href);
  await play.reload();
  await ready();
  await play.step('虚空岛自动导览和动态环境',async()=>{
    const opening=await get();
    assert.equal(opening.view,'tour');
    assert.ok(opening.fogLayers>=8&&opening.floatingBlocks>=16);
    await capture('01-island-overview');
    await advance(2.1);
    const now=await get();
    assert.ok(Math.hypot(...now.camera.map((value,i)=>value-opening.camera[i]))>.7);
    assert.ok(now.sceneTime>opening.sceneTime+1);
    await page.getByRole('button',{name:'暂停导览'}).click();
    const paused=await get();
    await advance(.4);
    const later=await get();
    assert.equal(later.tourTime,paused.tourTime);
    assert.ok(later.sceneTime>paused.sceneTime);
  });
  await play.step('从洞口下台阶进入交战台',async()=>{
    await page.getByRole('button',{name:'步行查看'}).click();
    await advance(.12);
    const entrance=await get();
    assert.equal(entrance.view,'walk');
    await capture('02-cave-entrance');
    await page.keyboard.down('KeyW');
    try{await advance(3);}
    finally{await page.keyboard.up('KeyW');}
    const deck=await get();
    assert.ok(deck.position[0]>entrance.position[0]+9);
    assert.equal(deck.position[1],0);
    await capture('03-approach-to-arena');
    await page.getByRole('button',{name:'回到导览'}).click();
    await advance(.15);
    assert.equal((await get()).view,'tour');
  });
  await play.reload();
  await ready();
  assert.equal((await get()).view,'tour');
  return {automaticTour:true,animatedFogAndDebris:true,walkableApproach:true,reload:true};
}
