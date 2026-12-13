import assert from 'node:assert/strict';

// Play the public build from a normal island entrance. Two distinct pearls
// must arrive before the guard breaks. Shoot the raised palm before it lands.
export async function islandControls(play){
  const {page}=play,read='shanghai.player',keys=page.keyboard;
  const advance=seconds=>play.advance(seconds,{read,render:true});
  const state=async()=>(await play.state(read)).transferred;
  const snap=async name=>{
    await page.evaluate(id=>{document.documentElement.dataset.forgeaxCaptureReady=id;},name);
    await play.screenshot(name);
  };
  const url=new URL(page.url());
  url.searchParams.set('play','combat-lab');url.searchParams.set('scene','memory-cave-boss');
  await page.evaluate(link=>history.replaceState(history.state,'',link),url.href);
  async function enter(){
    await play.reload();
    await play.waitFor(s=>s?.mode==='combat-lab'&&s.ready&&s.transferred?.native?.nativeActors>0,{read,timeoutMs:100000});
    await advance(.14);
    const initial=await state();
    assert.equal(initial.arena.cave.zone,'boss');
    assert.ok(initial.materials.families['island-stone']>0);
    assert.equal(initial.native.skippedSkins,0);
  }
  async function approach(photo=false){
    await keys.down('ShiftLeft');await keys.down('KeyW');
    try{
      // Reaching the arena starts an asynchronous load. Render that handoff
      // and use the encounter readout instead of assuming a fixed run time.
      for(let i=0;i<80;i++){
        const frame=await advance(.12);
        if(frame.transferred.arena.spirit)break;
      }
    }finally{await keys.up('KeyW');await keys.up('ShiftLeft');}
    const boss=(await state()).arena.spirit;
    assert.ok(boss&&boss.phase==='forming');
    // Cold material compilation holds the forming pose until presentation.
    if(photo){
      const entry=await waitUntil(x=>x.arena.spirit.progress>=.78,.084,580);
      assert.equal(entry.arena.spirit.phase,'forming');
      assert.ok(entry.materials.families['island-jade']>0);
      assert.equal(entry.arena.spirit.hp,entry.arena.spirit.maxHP);
      await snap('sealed-awakening');
    }
    const ready=await waitUntil(x=>x.arena.spirit.phase!=='forming'&&x.arena.spirit.time>=boss.duration+.30,.10,480);
    assert.equal(ready.arena.spirit.skill,'orb');
    assert.ok(ready.materials.families['spirit-body']>0);
  }
  const waitUntil=async (check,step,steps)=>{
    for(let i=0;i<steps;i++){
      const x=await state();
      if(check(x))return x;
      await advance(step);
    }
    const x=await state();
    throw Error('Missed combat checkpoint at '+x.arena.spirit?.time+' during '+x.combat.role);
  };
  // Inspect each short cast before asking the browser to encode the frame.
  // The live render loop can continue while a PNG is being written.
  const cast=async (code,role)=>{
    await waitUntil(x=>!x.combat.role,.065,32);
    await keys.press(code);await advance(.105);
    const x=await state();
    assert.equal(x.combat.role,role);
    return x;
  };
  return {page,keys,advance,state,snap,enter,approach,waitUntil,cast};
}

export default async function islandPlay(play){
  const {page,keys,advance,state,snap,enter,approach,waitUntil,cast}=await islandControls(play);
  await play.step('岛面、墨玉法相和徒手招式',async()=>{
    await enter();
    await approach();
    // First pointer capture is also the first parry. No preparatory click.
    await cast('KeyQ','skill-1');
    await advance(.34);
    const ice=await waitUntil(x=>x.arena.spirit.arts.some(f=>f.type==='frost'),.017,12);
    assert.equal(ice.arena.spirit.hp,300);
    assert.ok(ice.materials.families['island-jade']>0);
    const thunder=await cast('KeyE','skill-2');
    assert.equal(thunder.arena.energy,80);
    await advance(.23);
    const damage=await waitUntil(x=>x.arena.spirit.hitSerial===2,.025,20);
    assert.equal(damage.arena.spirit.hp,276);
    assert.equal(damage.arena.spirit.lastBossHit.kind,'lightning');
    assert.equal(damage.arena.spirit.lastBossHit.reaction,'shatter');
  });
  await play.step('双珠击回截断连射，趁失衡瞬斩追击',async()=>{
    let first;
    for(let i=0;i<2;i++){
      const x=await waitUntil(x=>x.arena.counterReady,.032,124);
      const target=x.arena.spirit.targets.find(t=>t.id==='orb');
      assert.ok(target&&target.key!==first);
      assert.ok(Math.hypot(target.x-x.position[0],target.z-x.position[2])<=2.55);
      first=target.key;
      await page.mouse.click(635,348);await advance(.075);
      assert.ok((await state()).arena.spirit.orbs.some(o=>o.key===target.key&&o.stage==='returning'));
      await advance(.21);
    }
    const broken=await waitUntil(x=>x.arena.spirit.opening?.reason==='counter',.036,40);
    assert.equal(broken.arena.energy,100);
    assert.equal(broken.arena.spirit.hp,228);
    assert.equal(broken.arena.spirit.orbs.length,0);
    const rift=await cast('KeyR','rift');
    assert.equal(rift.arena.spirit.phase,'exposed');
    const hit=await waitUntil(x=>x.arena.spirit.lastBossHit?.kind==='rift',.045,35);
    assert.equal(hit.arena.spirit.hp,192);
    assert.ok(hit.arena.spirit.opening.spent);
    assert.ok(hit.position[2]<broken.position[2]-1);
    await snap('01-guard-break-and-pursuit');
  });
  await play.step('镇脉截掌，三叩星阵侧闪与岛面破裂',async()=>{
    const raised=await waitUntil(x=>x.arena.spirit.skill==='seal'&&x.arena.spirit.phase==='windup',.055,64);
    assert.equal(raised.arena.spirit.circles[0].kind,'seal');
    await cast('Digit4','thunder');
    const interrupted=await waitUntil(x=>x.arena.spirit.opening?.reason==='thunder',.044,36);
    assert.equal(interrupted.arena.spirit.hp,173);
    assert.equal(interrupted.arena.spirit.circles.length,0);
    await snap('02-thunder-interrupt');
    await waitUntil(x=>x.arena.spirit.circles.some(c=>c.kind==='pillar'&&c.status==='warn'&&c.progress>.36),.049,75);
    await keys.down('KeyD');await keys.press('ControlLeft');await advance(.115);await keys.up('KeyD');
    assert.match((await state()).combat.role??'',/^dodge-/);
    const collision=await waitUntil(x=>x.arena.spirit.impacts.some(c=>c.kind==='pillar'),.046,28);
    assert.ok(collision.arena.spirit.impacts.every(e=>e.radius>0&&Number.isFinite(e.x+e.z)));
    const strike=collision.arena.spirit.impacts.find(e=>e.kind==='pillar');
    assert.ok(Math.hypot(strike.x-collision.position[0],strike.z-collision.position[2])>strike.radius);
    assert.equal(collision.combat.playerHP,100);
    await snap('03-island-fracture');
  });
  async function enterWithRapier(){
    await enter();
    await advance(.45);
    if((await state()).weapon!=='rapier'){
      await keys.press('Escape');await advance(.02);
      const host=page.locator('[data-transferred-host]');
      await host.locator('[data-transfer=weapon]').click();
      await host.locator('#resume').click();
      await advance(.04);
    }
    assert.equal((await state()).weapon,'rapier');
    await approach();
  }
  await play.step('重新载入并切换细剑',async()=>{
    await enterWithRapier();
    await cast('KeyQ','rapier-skill-1');
    await advance(1.04);
    assert.ok((await state()).arena.spirit.hp<300);
    await cast('KeyE','rapier-skill-2');
    await advance(.238);
    const fire=await waitUntil(x=>x.arena.spirit.lastBossHit?.kind==='fire',.041,25);
    assert.ok(fire.arena.spirit.hp<=276);
    assert.ok(fire.arena.spirit.lastBossHit.hitCount>=1);
    await snap('04-water-and-fire');
  });
  // Capturing a full PNG leaves the live game running for longer than
  // the half-second dodge window. Replay the same inputs from the entrance
  // for each photo. The last pass has no capture until the player is airborne.
  async function wristPass(photo){
    await enterWithRapier();
    for(let i=0;i<2;i++){
      const near=await waitUntil(x=>x.arena.counterReady,.031,116);
      const orb=near.arena.spirit.targets.find(t=>t.id==='orb');
      await page.mouse.click(635,348);await advance(.09);
      assert.ok((await state()).arena.spirit.orbs.some(o=>o.key===orb.key&&o.stage==='returning'));
      await advance(.21);
    }
    await waitUntil(x=>x.arena.spirit.opening?.reason==='counter',.043,36);
    await cast('KeyR','rift');
    const tracing=await waitUntil(x=>x.arena.spirit.wrist?.stage==='trace'&&x.arena.spirit.wrist.age>.5,.09,50);
    assert.ok(tracing.arena.spirit.wrist.aligned);
    if(photo==='palm')return snap('05-rune-and-palm');
    const locked=await waitUntil(x=>x.arena.spirit.wrist?.locked,.038,41);
    assert.ok(locked.arena.spirit.wrist.aligned);
    await keys.down('KeyD');await keys.press('ControlLeft');await advance(.11);await keys.up('KeyD');
    const pinned=await waitUntil(x=>x.arena.spirit.wrist?.stage==='bound'&&!x.combat.role,.045,30);
    assert.ok(pinned.arena.spirit.wrist.near);
    assert.equal(pinned.combat.playerHP,100);
    if(photo==='bound')return snap('06-pinned-hand');
    await cast('KeyQ','rapier-skill-1');
    const wet=await waitUntil(x=>x.arena.spirit.wrist?.element==='water',.04,30);
    assert.equal(wet.arena.spirit.lastBossHit.atWrist,true);
    assert.ok(wet.arena.spirit.arts.some(a=>a.to&&a.type==='water'));
    await advance(.25);
    if(photo==='water')return snap('07-jade-water');
    await cast('KeyE','rapier-skill-2');
    const split=await waitUntil(x=>x.arena.spirit.wristBroken,.03,32);
    assert.equal(split.arena.spirit.wrist.stage,'windup');
    assert.equal(split.arena.spirit.lastBossHit.reaction,'wristBreak');
    assert.ok(split.arena.spirit.hp<=wet.arena.spirit.hp-40);
    await advance(.12);
    if(photo==='break')return snap('08-broken-jade');
    await waitUntil(x=>x.arena.spirit.wrist?.stage==='windup'&&x.arena.spirit.wrist.age>=.69,.028,38);
    await keys.press('Space');
    const air=await waitUntil(x=>x.arena.spirit.wrist?.stage==='sweep'&&x.arena.spirit.wrist.age>.075,.023,27);
    assert.ok(air.position[1]>.65);
    await snap('09-over-the-sleeve');
    const after=await waitUntil(x=>!x.arena.spirit.wrist||x.arena.spirit.wrist.stage==='recover',.057,25);
    assert.equal(after.combat.playerHP,100);
    const returned=await waitUntil(x=>!x.arena.spirit.wrist,.07,23);
    assert.ok(returned.arena.spirit.wristBroken);
    assert.notEqual(returned.arena.spirit.skill,'seal');
    await snap('10-broken-stance');
  }
  await play.step('引掌入阵',()=>wristPass('palm'));
  await play.step('掌印锁定后侧闪，阵眼锁住掌根',()=>wristPass('bound'));
  await play.step('水剑气在腕印留下水痕',()=>wristPass('water'));
  await play.step('火剑气破印，尊上收掌',()=>wristPass('break'));
  await play.step('连续完成反珠、追击、锁腕、破印和跳过横扫',()=>wristPass('sweep'));
}
