import assert from 'node:assert/strict';
import {islandControls} from './island-duel-play.mjs';
import islandSurge from './island-surge-play.mjs';
import islandRites from './island-rites-play.mjs';

// Every run uses the public entrance and the character's normal loadout.
// Never change the simulation or clocks to arrange a cast or a photograph.
export default async function islandComplete(play){
  await islandSurge(play);
  const {page,keys,state,snap,advance,waitUntil,approach}=await islandControls(play);
  const result=page.locator('[data-transferred-host] .enemy[data-result]');
  await play.step('落败后查看最后一招，按 Enter 保留细剑重返虚空岛',async()=>{
    const lost=await waitUntil(x=>!x.combat.playerHP,.32,245);
    assert.equal(lost.arena.cave.phase,'boss');
    await advance(1.6);
    assert.equal(await result.getAttribute('data-result'),'lost');
    assert.match(await result.innerText(),/再战/);
    await snap('island-defeat');
    await keys.press('Enter');await advance(.18);
    const again=await state();
    assert.equal(again.weapon,'rapier');
    assert.equal(again.combat.playerHP,100);
    assert.equal(again.arena.energy,100);
    assert.equal(again.arena.cave.phase,'island-entry');
    await approach();
    assert.equal((await state()).arena.spirit.hp,300);
    await snap('island-rematch');
  });
  await islandRites(play);
  await play.step('逆潮后用细剑收尾，核对本局战绩并从岛心传送阵返回',async()=>{
    for(let i=0;i<125;i++){
      const x=await state(),s=x.arena.spirit;
      if(!s?.hp)break;
      assert.ok(x.combat.playerHP>0);
      if(!x.combat.role){
        if(s.opening&&!s.opening.spent&&s.opening.remaining>.5)await keys.press('KeyR');
        else if(x.arena.energy>=20&&!x.arena.lightningCooldown)await keys.press('Digit4');
        else await keys.press(s.comboMark?.kind==='water'?'KeyE':'KeyQ');
      }
      await advance(.14);
    }
    const end=await waitUntil(x=>x.arena.cave.exitOpen,.12,35);
    assert.ok(!end.arena.spirit);
    assert.equal(end.arena.cave.phase,'complete');
    assert.equal(await result.getAttribute('data-result'),'won');
    assert.match(await result.innerText(),/破腕.*逆潮/);
    await snap('island-victory');
    const held=new Set();
    try{
      for(let i=0;i<120;i++){
        const {position:[x,,z],yaw}=await state();
        if(Math.hypot(x,z)<1.9)break;
        const a=yaw+Math.atan2(-x,z),dx=Math.sin(a),dz=Math.cos(a);
        const wanted=new Set();
        if(Math.abs(dx)>.38)wanted.add(dx>0?'KeyD':'KeyA');
        if(Math.abs(dz)>.38)wanted.add(dz>0?'KeyW':'KeyS');
        for(const k of held)if(!wanted.has(k)){await keys.up(k);held.delete(k);}
        for(const k of wanted)if(!held.has(k)){await keys.down(k);held.add(k);}
        await advance(.09);
      }
    }finally{for(const k of held)await keys.up(k);}
    await advance(.24);
    assert.ok(await page.locator('[data-transferred-host] #memory-cave-interact').isVisible());
    await snap('island-portal');
    await keys.press('KeyF');
    assert.ok(await page.locator('#combat-lab').isVisible());
  });
  await play.step('在场景选择重新入岛，确认清场状态和传送阵不会带到下一局',async()=>{
    await page.locator('#combat-lab [data-lab-scene="memory-cave-boss"]').click();
    await play.waitFor(s=>s?.ready&&!s.menu,{read:'shanghai.player',timeoutMs:45000});
    await advance(.14);
    const fresh=await state();
    assert.equal(fresh.arena.cave.phase,'island-entry');
    assert.ok(!fresh.arena.cave.exitOpen);
    assert.equal(fresh.combat.playerHP,100);
    await approach();
    assert.equal((await state()).arena.spirit.hp,300);
    await snap('island-return');
  });
  // Photograph the short windows after the scored run. Encoding a PNG
  // should never consume a timed deflection or force a missed dodge.
  await play.step('重返虚空岛后复核弧光与镇灵印风眼',async()=>{
    const {enter,cast}=await islandControls(play);
    async function swordEntry(){
      await enter();
      if((await state()).weapon!=='rapier'){
        await keys.press('Escape');await advance(.04);
        const menu=page.locator('[data-transferred-host]');
        await menu.locator('[data-transfer=weapon]').click();
        await menu.locator('#resume').click();await advance(.06);
      }
      await approach();
    }
    await swordEntry();
    for(let i=0;i<2;i++){
      await waitUntil(x=>x.arena.counterReady,.029,155);
      await page.mouse.click(635,348);await advance(.15);
    }
    await waitUntil(x=>x.arena.spirit.opening?.reason==='counter',.04,60);
    await cast('KeyR','rift');
    const stamp=await waitUntil(x=>x.arena.spirit.wrist?.stage==='trace'&&x.arena.spirit.progress>=.58,.053,110);
    assert.ok(stamp.materials.families['seal-storm']>0);
    await snap('seal-wind');
    await swordEntry();
    await cast('KeyQ','rapier-skill-1');
    const wave=await waitUntil(x=>x.arena.spirit.arts.some(s=>s.type==='water'&&!s.hit&&s.progress>.19),.025,30);
    assert.ok(wave.materials.families['spirit-edge']>0);
    await snap('water-arc');
  });
}
