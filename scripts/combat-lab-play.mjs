import assert from 'node:assert/strict';

export default async function combatLabPlay(play){
  const {page}=play,read='shanghai.player';
  const root=page.locator('[data-transferred-host]');
  const state=async()=>(await play.state(read)).transferred;
  const wait=(predicate,timeoutMs=30000)=>play.waitFor(predicate,{read,timeoutMs});
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const capture=async name=>{
    await page.evaluate(label=>{document.documentElement.dataset.forgeaxCaptureReady=label;},name);
    await play.screenshot(name);
  };
  const citySave=()=>page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('shanghai.cultivation')).sort()
    .map(key=>[key,localStorage.getItem(key)]));
  async function ready(scene){
    await wait(s=>s.mode==='combat-lab'&&s.scene===scene&&s.ready&&s.transferred.native.nativeActors>0,150000);
    const view=await state();
    assert.equal(view.native.skippedSkins,0);
    assert.equal(view.streetNative.active,false);
    return view;
  }
  async function pause(){
    for(let attempt=0;attempt<2&&!(await state()).paused;attempt++){
      await page.keyboard.press('Escape');await advance(.01);
    }
    await wait(s=>s.transferred.paused);
  }
  async function openScene(id){
    await pause();
    await root.getByRole('button',{name:'返回场景选择'}).click();
    await wait(s=>s.menu&&!s.transferred.active&&!s.transferred.native.active);
    await page.locator(`[data-lab-scene="${id}"]`).click();
    return ready(id);
  }
  async function runUntil(reached,steps=40){
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    try{
      for(let step=0;step<steps;step++){
        const view=await state();
        if(reached(view))return;
        await advance(.16);
      }
      const view=await state();
      assert.ok(reached(view),`No encounter at ${JSON.stringify(view.position)}`);
    }finally{
      await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');
    }
  }

  await wait(s=>s.mode==='home'&&s.ready,150000);
  const saveBefore=await citySave();
  await play.step('试炼场独立启动、切换敌人与触发敌人特效',async()=>{
    const url=new URL(page.url());url.searchParams.set('play','combat-lab');
    await page.evaluate(href=>history.replaceState(history.state,'',href),url.href);
    await play.reload();
    await ready('practice');
    assert.equal(await page.locator('#native-shanghai,#cultivation,#city-journey').count(),0);
    await pause();
    const select=root.getByRole('combobox',{name:'选择测试敌人'});
    assert.equal(await select.locator('option').count(),6);
    await select.selectOption('Overseer');
    await wait(s=>!s.transferred.loading&&s.transferred.arena.enemies[0]?.type==='Overseer');
    await root.locator('[data-transfer=weapon]').click();
    await root.locator('#resume').click();
    await wait(s=>s.transferred.weapon==='rapier'&&!s.transferred.paused);
    await runUntil(s=>s.arena.enemies[0]?.telegraph||s.arena.effects.emitted>0);
    await capture('01-practice-overseer-attack');
    await pause();
    await root.locator('#reset').click();
    await wait(s=>s.ready&&!s.transferred.paused&&s.transferred.arena.effects.emitted===0);
    assert.equal((await state()).arena.enemies[0].type,'Overseer');
    assert.equal((await state()).combat.playerHP,(await state()).combat.maxPlayerHP);
  });

  await play.step('原生多敌人与神念首领从场景选择进入',async()=>{
    const dungeon=await openScene('dungeon');
    assert.ok(dungeon.arena.enemies.length>1);
    assert.equal(dungeon.weapon,'rapier');
    await capture('02-dungeon-multi-enemy');
    const island=await openScene('memory-cave-boss');
    assert.equal(island.arena.cave.zone,'boss');
    await runUntil(s=>Boolean(s.arena.spirit));
    await wait(s=>s.transferred.materials?.families?.['spirit-body']>0);
    await capture('03-island-spirit');
  });

  await play.step('从首领场切回洞窟入口，刷新复现选择且不写主存档',async()=>{
    assert.equal((await openScene('memory-cave')).arena.cave.zone,'fork');
    await capture('04-memory-cave-start');
    await play.reload();
    assert.equal((await ready('memory-cave')).arena.cave.zone,'fork');
    assert.deepEqual(await citySave(),saveBefore);
  });
  return {scenes:4,opponents:6,practiceReset:true,isolatedSave:true};
}
