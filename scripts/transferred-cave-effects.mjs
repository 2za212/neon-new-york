import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

// Standalone ForgeAX owner play, also callable as part of the full regression.
export default async function checkCaveEffects(play) {
  const read='shanghai.player',page=play.page;
  const transferred=s=>s?.nativeTransfer??s?.transferred?.session??s?.transferred;
  const state=async()=>transferred(await play.state(read));
  const directory=new URL('../artifacts/play/scripts/transferred-cave-effects/',import.meta.url);
  await mkdir(directory,{recursive:true});const observations=[];
  async function observe(label,s) {
    observations.push({label,position:s.position,camera:s.camera,cameraDistance:s.cameraDistance,cave:s.arena?.cave,
      spirit:s.arena?.spirit,materials:s.materials,actors:s.actors,native:s.native,error:s.error});
    await writeFile(new URL('observations.json',directory),JSON.stringify(observations,null,2));
  }
  const advance=(seconds,render=true)=>play.advance(seconds,{read,render});
  async function open(mode) {
    const url=new URL(page.url());url.hash='';
    for(const k of ['view','walk','start','intro','bossOpener'])url.searchParams.delete(k);
    url.searchParams.set('play',mode);
    await page.evaluate(href=>history.replaceState(null,'',href),url.href);
    await play.reload();
    await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
    await play.waitFor(s=>{const n=transferred(s);return n?.active&&!n?.loading&&n.arena?.cave;},{read,timeoutMs:180000});
  }
  async function run(keys,reached,maxSteps) {
    for(const key of keys)await page.keyboard.down(key);
    try {
      for(let n=0;n<maxSteps;n++){
        const s=await state();if(reached(s))return;
        await advance(.24,false);
      }
      const s=await state();
      assert.ok(reached(s),'Walk missed waypoint at '+JSON.stringify({position:s.position,phase:s.arena?.cave?.phase}));
    } finally {for(const key of keys)await page.keyboard.up(key);}
  }
  async function picture(name) {
    await page.evaluate(label=>{document.documentElement.dataset.forgeaxCaptureReady=label;},name);
    await play.screenshot(name);
  }
  async function approachGate(){
    await open('memory-cave');
    await run(['ShiftLeft','KeyW'],s=>s.position[2]<=-7,45);
    await run(['ShiftLeft','KeyW','KeyA'],s=>s.arena.cave.phase==='fog-in',40);
  }
  await play.step('从岔口进入左洞白雾，在白雾中换房，再走出雾层',async()=>{
    await approachGate();
    let s=await state();
    for(let i=0;i<22&&s.arena.cave.fog<.72;i++){await advance(.08);s=await state();}
    await observe('fog-in',s);
    assert.ok(s.arena.cave.fog>=.72&&s.arena.cave.phase==='fog-in','Missing entrance whiteout');
    assert.ok(s.materials.families.overlay>0&&s.materials.families['mist-subject']>0,'Missing camera bank or posed silhouette');
    await picture('cave-gate-whiteout');
    s=await state();
    // The live clock continues while screenshots are encoded. If the entire
    // exit passed, walk through again without taking an entrance screenshot.
    if(s.arena.cave.zone==='trial'&&s.arena.cave.phase!=='fog-out'){
      await approachGate();
      s=await state();
    }
    for(let i=0;i<35&&s.arena.cave.zone!=='trial';i++){await advance(.08);s=await state();}
    await observe('fog-out',s);
    assert.equal(s.arena.cave.zone,'trial');assert.equal(s.arena.cave.phase,'fog-out');
    assert.ok(s.arena.cave.fog>0&&s.materials.families.overlay>0&&s.materials.families['mist-subject']>0,
      'New room must render the camera bank and posed silhouette while fog recedes');
    await picture('cave-gate-room-change');
    s=await state();
    for(let i=0;i<28&&s.arena.cave.phase==='fog-out';i++){await advance(.14);s=await state();}
    await observe('after-mist',s);
    assert.equal(s.arena.cave.phase,'door');assert.equal(s.arena.cave.fog,0);
    assert.equal(s.materials.families.overlay??0,0);assert.equal(s.materials.families['mist-subject']??0,0);
    await picture('cave-trial-after-mist');
  });
  await play.step('神念聚形后分别渲染背光、双层云气、四条流带和实体',async()=>{
    await open('memory-cave-boss');
    await run(['ShiftLeft','KeyW'],s=>Boolean(s.arena.spirit),45);
    let s=await state();
    for(let i=0;i<48&&s.arena.spirit.phase==='forming';i++){await advance(.16,false);s=await state();}
    await advance(.05);s=await state();
    await observe('giant-formed',s);
    assert.ok(s.arena.spirit.hp>0&&s.arena.spirit.phase!=='forming');
    for(const kind of ['spirit-body','spirit-aura','spirit-veil','spirit-cloud','island-sky']){
      assert.ok(s.materials.families[kind]>0,'Missing native '+kind);
    }
    const strikeFamilies={seal:['seal-hand','scorch'],sweep:['flame','ember-shield','spirit-ring'],
      orb:['returning-pearl'],pillars:['star-pillar'],clasp:['clasp-shock','clasp-impact'],bloodTide:['tide-flood','ward']};
    let matching=[];
    for(let i=0;i<120;i++){
      const spirit=s.arena.spirit;
      if(!spirit)break;
      matching=(strikeFamilies[spirit.skill]??[]).filter(kind=>s.materials.families[kind]>0);
      if(spirit.phase==='active'&&matching.length)break;
      const step=spirit.phase==='active'?.07:Math.min(.4,Math.max(.06,spirit.duration-spirit.elapsed));
      await advance(step,true);
      s=await state();
    }
    await observe('giant-release',s);
    assert.ok(s.arena.spirit?.phase==='active'&&matching.length,'No native strike during the active attack phase');
    // Capture the short-lived release first. The formed giant remains on screen.
    await picture('cave-giant-release-'+s.arena.spirit.skill);
    await picture('cave-giant-and-cloud-banks');
  });
  return {fogGate:true,trial:true,spirit:true};
}
