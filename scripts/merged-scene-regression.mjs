import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import residentHandoff from './resident-handoff-play.mjs';
import caveEffects from './transferred-cave-effects.mjs';

export default async function mergedScene(play){
  const page=play.page,read='shanghai.player',root=page.locator('[data-transferred-host]');
  const directory=new URL('../artifacts/play/scripts/merged-scene-regression/',import.meta.url);
  const results={},failures=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await mkdir(directory,{recursive:true});
  const report=()=>writeFile(new URL('observations.json',directory),JSON.stringify({results,failures,errors},null,2));
  async function check(name,run){
    try{results[name]=await run();}
    catch(error){failures.push(name+' — '+error.message);}
    await report();
  }
  const state=async()=>(await play.state(read)).transferred;
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const wait=fn=>play.waitFor(s=>fn(s.transferred),{read,timeoutMs:25000});
  async function photo(name){
    await page.evaluate(value=>{document.documentElement.dataset.forgeaxCaptureReady=value;},name);
    await play.screenshot(name);
  }
  // Measure delivered frames in ordinary play, separately from deterministic advances.
  async function frameSample(){
    return page.evaluate(()=>new Promise(resolve=>{
      let first,last;const gaps=[];
      const finish=()=>{
        clearTimeout(timer);window.removeEventListener('forgeax:frame-completed',frame,true);
        gaps.sort((a,b)=>a-b);
        resolve(gaps.length?{frames:gaps.length,fps:Math.round(10000*gaps.length/(last-first))/10,p95ms:Math.round(gaps[Math.ceil(.95*gaps.length)-1])}:null);
      };
      const frame=event=>{if(event.detail?.presentation!=='ready')return;const now=performance.now();
        if(last!==undefined)gaps.push(now-last);else first=now;last=now;if(now-first>=3000)finish();};
      const timer=setTimeout(finish,12000);window.addEventListener('forgeax:frame-completed',frame,true);
    }));
  }
  await check('resident',()=>residentHandoff(play));
  await check('trial',async()=>{
    const url=new URL(page.url());url.hash='';for(const key of ['walk','start','view','cultivation-slot'])url.searchParams.delete(key);url.searchParams.set('play','enemy-arena');
    await page.evaluate(href=>history.replaceState(null,'',href),url.href);await play.reload();
    await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
    await play.waitFor(s=>s.transferred?.active&&!s.transferred.loading&&s.transferred.arena?.mode==='practice',{read,timeoutMs:150000});
    assert.equal(await page.locator('.native-expeditions,.enemy-arena-panel,.transferred-toolbar').count(),0);
    await page.keyboard.press('Escape');await wait(n=>n.paused);
    const select=root.getByRole('combobox',{name:'选择试炼对手'});
    const ids=await select.locator('option').evaluateAll(options=>options.map(o=>o.value));
    assert.equal(ids.length,6);
    for(const id of [...ids,ids[0]]){
      await select.selectOption(id);await wait(n=>!n.loading&&n.arena.enemies.some(e=>e.type===id));
      await advance(.12);
      if(id==='Overseer')await photo('arena-overseer-selected');
      await root.locator('#resume').click();await advance(.22);
      assert.ok((await state()).arena.enemies.some(e=>e.type===id));
      if(id==='Overseer')await photo('arena-overseer-playing');
      await page.keyboard.press('Escape');await wait(n=>n.paused);
    }
    await root.locator('#resume').click();await advance(.2);
    const vitals=await root.locator('.journey-status').boundingBox(),enemy=await root.locator('.enemy:visible').first().boundingBox();
    assert.ok(vitals&&enemy&&enemy.y>=vitals.y+vitals.height,'Enemy label covers the player meters');
    await photo('arena-team-hud');results.practiceFrameTimes=await frameSample();await report();
    const casts=[];
    for(const [id,title] of [['palm','截流掌'],['sword','御剑·回鞘'],['thunder','引雷·镇脉'],['flare','离火·贯星'],['gravity','坠岳·磁狱']]){
      // Keep the same opponent, health and distance for each comparison.
      // The previous real-time exchange may have left the player staggered.
      await page.keyboard.press('Escape');await wait(n=>n.paused);
      await root.locator('#reset').click();
      await wait(n=>!n.loading&&!n.paused&&n.arena.mode==='practice'&&n.arena.enemies.some(e=>e.type===ids[0])&&
        n.combat.playerHP===n.combat.maxPlayerHP&&!n.combat.role&&!n.arena.statuses.length);
      await advance(.18);
      await page.keyboard.press('KeyB');const bag=root.locator('#art-dialog');await bag.waitFor({state:'visible',timeout:10000});
      await bag.locator('.art-picker button').first().click();await bag.locator('.art-list button').filter({hasText:title}).click();
      if(id==='palm')await photo('arena-arts-inventory');
      await bag.locator('[data-art-close]').click();
      // Exercise an immediate tap after the swap, without a simulation step
      // or a focus repair from the driver between the click and the shortcut.
      if(id==='sword')await page.keyboard.press('Digit1');
      await wait(n=>!n.paused&&n.loadout[0]===id);
      await bag.waitFor({state:'hidden'});
      const focus=await page.evaluate(()=>document.activeElement?.tagName);
      if(id!=='sword'){
        await advance(.16);
        await page.keyboard.down('Digit1');
        try{await advance(.065);}finally{await page.keyboard.up('Digit1');}
      }
      const cast=(await advance(.09)).transferred;assert.equal(cast.combat.mystic.id,id,JSON.stringify({title,feedback:cast.combat.feedback,
        role:cast.combat.role,status:cast.arena.statuses.map(s=>s.id),hp:cast.combat.playerHP,slot:cast.loadout[0],
        focus,paused:cast.paused,pos:cast.position,last:cast.combat.mystic.last?.id,aim:cast.combat.mystic.aiming}));
      await advance(.58);await photo('cast-'+id);await advance(3.3);
      casts.push(id);results.casts=casts;await report();
    }
    await page.keyboard.press('Escape');await wait(n=>n.paused);
    await root.locator('[data-transfer=pause-exit]').click();await wait(n=>!n.active);
    return {enemies:ids,casts,returned:true};
  });
  await check('cave',()=>caveEffects(play));
  assert.deepEqual(errors,[],'Browser exceptions');assert.deepEqual(failures,[]);
  return results;
}
