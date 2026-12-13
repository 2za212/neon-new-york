import assert from 'node:assert/strict';
import {islandControls} from './island-duel-play.mjs';

export default async function islandSurge(play){
  const {page,keys,advance,state,snap,enter,approach,waitUntil,cast}=await islandControls(play);
  const see=(check,step=.037,limit=60)=>waitUntil(x=>check(x.arena.spirit,x),step,limit);

  async function crossWaves(rapier){
    await enter();
    if(((await state()).weapon==='rapier')!==rapier){
      await keys.press('Escape');await advance(.04);
      const menu=page.locator('[data-transferred-host]');
      await menu.locator('[data-transfer=weapon]').click();
      await menu.locator('#resume').click();await advance(.06);
    }
    assert.equal((await state()).weapon==='rapier',rapier);
    await approach(!rapier);
    // Let the entire first volley through. Its length varies, so only
    // measure wave damage once the final pearl and its hit reaction end.
    const ready=await see((s,x)=>s.surge&&s.orbs.length===0&&!x.combat.role,.12,95);
    const hp=ready.combat.playerHP;
    assert.ok(hp>0&&hp<100);
    assert.equal(ready.arena.spirit.hp,300);
    assert.equal(ready.arena.spirit.surge.total,2);
    for(let beat=1;beat<=2;beat++){
      const cue=await see((s,x)=>s.surge?.index===beat&&s.surge.jumpNow&&x.position[1]<.01,.027,75);
      assert.equal(cue.arena.spirit.surge.inRange,true);
      await keys.press('Space');
      await advance(.17);
      await see((s,x)=>x.position[1]>.65,.023,12);
      const crossed=await see(s=>s.surge&&(s.surge.index>beat||s.surge.stage==='punish'),.026,20);
      assert.equal(crossed.combat.playerHP,hp);
    }
    const landed=await see((s,x)=>s.surge?.stage==='punish'&&x.position[1]<.01&&!x.combat.role,.024,24);
    const surge=landed.arena.spirit.surge;
    assert.equal(landed.combat.playerHP,hp);
    assert.equal(surge.target?.stage,'exposed');
    assert.ok(rapier?surge.canE:surge.canQ);
    return {key:surge.target.key,hp};
  }

  async function breakFire(rapier){
    const {key,hp}=await crossWaves(rapier);
    await cast(rapier?'KeyE':'KeyQ',rapier?'rapier-skill-2':'skill-1');
    const cuts=new Map();
    const hit=await see(s=>{
      for(const a of s.arts)if(a.emberKey===key)cuts.set(a.key,a.series);
      return s.lastBossHit?.reaction==='emberBreak';
    },.029,48);
    if(rapier){
      assert.equal(cuts.size,3);
      assert.equal(new Set(cuts.values()).size,1);
    }
    const boss=hit.arena.spirit;
    assert.equal(boss.lastBossHit.key,key);
    assert.equal(boss.hp,268);
    assert.equal(boss.opening?.reason,'ember');
    assert.equal(boss.surge,null);
    assert.equal(boss.rings.length+boss.fires.length,0);
    assert.equal(hit.combat.playerHP,hp);
    return hp;
  }

  // A screenshot can take longer than the remaining input window. Capture
  // only after the last timed action on each independent trip to the island.
  await play.step('硬接首轮返心珠，连续起跳越过两道涤魂潮，破冰碎火后瞬斩追击',async()=>{
    const hp=await breakFire(false);
    await cast('KeyR','rift');
    const hit=await see(s=>s.opening?.spent&&s.lastBossHit?.kind==='rift');
    assert.equal(hit.arena.spirit.hp,232);
    assert.equal(hit.combat.playerHP,hp);
    await snap('surge-ember-pursuit');
  });

  await play.step('重新入岛，细剑跃过两波后用同一轮火剑气三击破火',async()=>{
    await breakFire(true);
    await snap('surge-rapier-break');
  });
}
