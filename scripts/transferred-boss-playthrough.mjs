import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

// Short native skin/light regression: project play scripts/transferred-boss-playthrough.mjs.
// Gameplay uses real input; evaluate is limited to navigation and capture markers.
export default async function transferredBossPlaythrough(play){
  const page=play.page,read='shanghai.player',root=page.locator('[data-transferred-host]');
  const output=new URL('../artifacts/play/scripts/transferred-boss-playthrough/',import.meta.url);
  const evidence={captures:[],observations:[],checks:{}},held=new Set();
  await mkdir(output,{recursive:true});
  const state=()=>play.state(read),native=s=>s?.nativeTransfer??s?.transferred?.session??s?.transferred;
  const wait=(fn,timeoutMs=120000)=>play.waitFor(fn,{read,timeoutMs});
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const distance=(a,b)=>Math.hypot(...a.map((value,index)=>value-b[index]));
  async function release(){for(const key of held)await page.keyboard.up(key);held.clear();}
  async function record(name){
    const s=await state(),n=native(s);
    evidence.observations.push({name,city:{mode:s.mode,position:s.position,yaw:s.yaw,pitch:s.pitch},
      transfer:{active:n.active,loading:n.loading,paused:n.paused,weapon:n.weapon,position:n.position,camera:n.camera,
        hp:n.combat?.playerHP,spirit:n.arena?.spirit,mode:n.arena?.mode,native:n.native,streetNative:n.streetNative,
        materials:n.materials,error:n.error,assets:n.assets,actors:n.actors,street:n.street}});
    await writeFile(new URL('observations.json',output),JSON.stringify(evidence,null,2));return s;
  }
  async function picture(name){
    await record(name+'-before');
    await page.evaluate(value=>{document.documentElement.dataset.forgeaxCaptureReady=value;},name);
    await play.screenshot(name);evidence.captures.push(name);return record(name);
  }
  async function exitToShanghai(before){
    await release();
    for(let attempt=0;attempt<2&&!native(await state()).paused;attempt++){
      await page.keyboard.press('Escape');await advance(.01);
    }
    await wait(s=>native(s)?.paused,10000);
    await root.locator('#pause [data-transfer=pause-exit]').click();
    await wait(s=>!native(s)?.active&&!native(s)?.loading);await advance(.12);
    const after=await state(),n=native(after),prior=native(before);
    assert.equal(after.mode,before.mode,'Shanghai mode did not return');
    assert.ok(distance(after.position,before.position)<.045,'Shanghai return position changed');
    assert.ok(Math.abs(after.yaw-before.yaw)<.001,'Shanghai return camera yaw changed');
    if(before.pitch!==undefined)assert.ok(Math.abs(after.pitch-before.pitch)<.001,'Shanghai return pitch changed');
    assert.equal(n.weapon,prior.weapon,'Shared equipment was lost');
    assert.deepEqual(n.loadout,prior.loadout,'Shared loadout was lost');
    assert.equal(n.native.active,false,'Encounter bridge remained active in Shanghai');
    assert.equal(n.native.ambientSources,0,'Encounter ambient light remained active');
    assert.equal(n.streetNative.active,true,'Shanghai shared actor bridge was not resumed');
    assert.ok(n.streetNative.nativeActors>0,'Shanghai shared actor was not restored');
    assert.equal(n.streetNative.lights,0,'Resident bridge unexpectedly owns city lighting');
    return after;
  }
  let cityBefore;
  try{
    await play.step('直达岛屿并真实奔跑触发巨灵形成',async()=>{
      const url=new URL(page.url());url.hash='';
      for(const key of ['play','walk','view','start','intro','bossOpener'])url.searchParams.delete(key);
      url.searchParams.set('play','memory-cave-boss');
      await page.evaluate(href=>history.replaceState(null,'',href),url.href);await play.reload();
      await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
      await wait(s=>s?.ready&&native(s)?.streetReady&&native(s)?.active&&!native(s)?.loading&&native(s)?.arena?.cave?.zone==='boss',180000);
      cityBefore=await state();
      for(const key of ['ShiftLeft','KeyW']){await page.keyboard.down(key);held.add(key);}
      try{for(let step=0;step<36&&!native(await state()).arena.spirit;step++)await advance(.16);}
      finally{await release();}
      let n=native(await state());assert.equal(n.arena.spirit?.phase,'forming','Real entrance did not trigger formation');
      if(n.arena.spirit.progress<.25)await advance(Math.min(.65,(.25-n.arena.spirit.progress)*n.arena.spirit.duration));
      n=native(await state());assert.ok(n.native.nativeActors>0,'Boss scene has no native actor');
      assert.ok(n.materials?.families?.['spirit-body']>0,'Spirit custom body material was not bound');
      assert.equal(n.native.skippedSkins,0,'Native bridge skipped a skinned mesh');
      await picture('01-native-spirit-forming');evidence.checks.realFormation=true;
    });
    await play.step('完整巨灵实体与原生蒙皮材质',async()=>{
      for(let step=0;step<64&&native(await state()).arena.spirit?.phase==='forming';step++)await advance(.08);
      const n=native(await state()),boss=n.arena.spirit;
      assert.ok(boss&&boss.hp>0&&!['forming','dying','dead'].includes(boss.phase),'Spirit did not complete formation');
      assert.ok(n.combat.playerHP>0,'Player died before the completed body capture');
      assert.ok(n.materials?.families?.['spirit-body']>0&&n.native.nativeActors>0,'Completed spirit lost its native material or actor');
      assert.equal(n.native.skippedSkins,0);assert.equal(n.native.active,true);assert.equal(n.streetNative.active,false);
      evidence.checks.nativeSkin={completePhase:boss.phase,skill:boss.skill,bindings:n.materials.families['spirit-body'],skippedSkins:n.native.skippedSkins};
      await picture('02-native-spirit-complete');
      await exitToShanghai(cityBefore);await picture('03-shanghai-after-spirit');evidence.checks.bossReturn=true;
    });
    await play.step('从真实界面再次进入试炼并交还上海光照',async()=>{
      const before=await state(),details=page.locator('.native-expeditions');
      if(!await details.evaluate(node=>node.open))await details.locator('summary').click();
      await page.locator('[data-transferred-mode="practice"]').click();
      await wait(s=>native(s)?.active&&!native(s)?.loading&&native(s)?.arena?.mode==='practice');await advance(.08);
      const n=native(await state());
      assert.equal(n.native.active,true);assert.equal(n.streetNative.active,false);
      assert.ok(n.native.nativeActors>0&&n.native.lights>0,'Practice scene did not restore its native actors and lights');
      assert.equal(n.native.skippedSkins,0);await picture('04-native-practice-after-spirit');
      await exitToShanghai(before);await picture('05-shanghai-after-practice');evidence.checks.lightHandoff=true;
    });
    await writeFile(new URL('observations.json',output),JSON.stringify(evidence,null,2));
    return {captures:evidence.captures.length,checks:evidence.checks,observations:'artifacts/play/scripts/transferred-boss-playthrough/observations.json'};
  }finally{await release();}
}
