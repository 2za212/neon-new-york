import assert from 'node:assert/strict';
import {islandControls} from './island-duel-play.mjs';

// Both routes start at the normal island entrance. The guard retinue and
// gold seed are picked by the game. Move according to their actual positions.
export default async function islandRites(play){
  const {page,keys,advance,state,snap,enter,approach,waitUntil,cast}=await islandControls(play);
  const see=(predicate,step=.05,limit=110)=>waitUntil(x=>predicate(x.arena.spirit,x),step,limit);
  const held=new Set();
  async function steer(x,point){
    const wanted=new Set();
    if(point){
      const angle=x.yaw+Math.atan2(point.x-x.position[0],x.position[2]-point.z);
      const dx=Math.sin(angle),dz=Math.cos(angle);
      if(Math.abs(dx)>.38)wanted.add(dx>0?'KeyD':'KeyA');
      if(Math.abs(dz)>.38)wanted.add(dz>0?'KeyW':'KeyS');
      wanted.add('ShiftLeft');
    }
    for(const code of held)if(!wanted.has(code)){await keys.up(code);held.delete(code);}
    for(const code of wanted)if(!held.has(code)){await keys.down(code);held.add(code);}
  }
  async function start(sword){
    await enter();
    const x=await state();
    if((x.weapon==='rapier')!==sword){
      await keys.press('Escape');await advance(.04);
      const menu=page.locator('[data-transferred-host]');
      await menu.locator('[data-transfer=weapon]').click();
      await menu.locator('#resume').click();await advance(.06);
    }
    await approach();
    assert.equal((await state()).arena.spirit.realm,'calm');
    for(let j=0;j<2;j++){
      await see((s,v)=>v.arena.counterReady,.029,155);
      await page.mouse.click(635,348);await advance(.15);
    }
    await see(s=>s.opening?.reason==='counter');
    await cast('KeyR','rift');
    const palm=await see(s=>s.wrist?.stage==='trace',.078);
    assert.equal(palm.arena.spirit.hp,216);
  }
  async function finish(why){
    const ready=await see((s,x)=>s.opening?.reason===why&&!x.combat.role);
    assert.equal(ready.arena.enemies.length,0);
    await cast('KeyR','rift');
    const hit=await see(s=>s.opening?.spent&&s.lastBossHit?.kind==='rift');
    assert.equal(hit.arena.spirit.hp,ready.arena.spirit.hp-36);
    return hit;
  }
  await play.step('引雷截掌后穿过星阵，徒手引火破合掌',async()=>{
    await start(false);
    await cast('Digit4','thunder');
    await see(s=>s.opening?.reason==='thunder');
    await cast('KeyR','rift');
    await see(s=>s.skill==='pillars'&&s.circles.length>0);
    await keys.down('KeyA');await keys.down('ShiftLeft');
    try{await see(s=>s.impacts.some(m=>m.kind==='pillar'&&m.key.endsWith('/2')),.11);}
    finally{await keys.up('KeyA');await keys.up('ShiftLeft');}
    const joined=await see(s=>s.clasp?.stage==='closing');
    assert.equal(joined.arena.enemies.length,3);
    const count=joined.arena.spirit.clasp.total;
    let launched=false,photo=false;
    try{
      for(let i=0;i<230;i++){
        const x=await state(),s=x.arena.spirit,c=s.clasp;
        if(!c||c.stage!=='closing')break;
        const nearest=c.sparks.filter(o=>o.stage==='ground').sort((a,b)=>
          Math.hypot(x.position[0]-a.x,x.position[2]-a.z)-Math.hypot(x.position[0]-b.x,x.position[2]-b.z))[0];
        const link=s.arts.some(o=>o.sparkKey);
        if(link)launched=true;
        if(launched&&!photo){
          assert.ok(x.materials.families['clasp-hand']>0);
          await steer(x,null);await snap('clasp-sparks');photo=true;continue;
        }
        if(c.linkTarget){
          await steer(x,null);
          if(!x.combat.role)await keys.press('KeyQ');
        }else await steer(x,link?null:nearest);
        await advance(.068);
      }
    }finally{await steer(null,null);}
    assert.ok(launched);
    const broken=(await state()).arena.spirit;
    assert.equal(broken.clasp?.stage,'broken');
    assert.equal(broken.clasp.landed,count);
    assert.equal(broken.realm,'fury');
    // PNG encoding advances the live clock. Confirm the opening here and
    // finish the timed input before capturing the resulting heart strike.
    assert.equal(broken.opening?.reason,'clasp');
    assert.equal(broken.opening.spent,false);
    const reply=await finish('clasp');
    assert.ok(reply.combat.playerHP>0);
    await snap('clasp-pursuit');
  });
  async function catchWrist(){
    await start(true);
    const sky=await see(s=>s.wrist?.stage==='trace'&&s.progress>.53,.049,32);
    assert.ok(sky.materials.families['seal-storm']>0);
    assert.ok(sky.materials.families['spirit-imprint']>0);
    await see(s=>s.wrist?.locked,.036);
    await keys.down('KeyD');await keys.press('ControlLeft');await advance(.11);await keys.up('KeyD');
    const caught=await see(s=>s.wrist?.stage==='bound');
    assert.ok(caught.arena.spirit.wrist.near);
    assert.equal(caught.combat.playerHP,100);
  }
  async function reverseTide(photo){
    await catchWrist();
    await cast('KeyQ','rapier-skill-1');
    const wave=await see((s,x)=>s.arts.some(o=>o.type==='water'&&!o.hit)&&x.materials.families['spirit-edge']>0,.022,32);
    assert.ok(wave.arena.spirit.wrist.near);
    await see(s=>s.wrist?.element==='water');
    await cast('KeyE','rapier-skill-2');
    await see(s=>s.wristBroken&&s.wrist?.stage==='windup'&&s.wrist.age>=.69,.029);
    await keys.press('Space');
    // Sample the rendered jump through the sweep. The first frame after
    // 120 ms can precede the apex when input lands late in a render tick.
    let peak=0;
    for(let i=0;i<38;i++){
      const {transferred:x}=await advance(.023);
      const wrist=x.arena.spirit.wrist;
      if(wrist?.stage==='windup')continue;
      if(wrist?.stage!=='sweep')break;
      if(wrist.age>=.12)peak=Math.max(peak,x.position[1]);
      if(peak>2.3)break;
    }
    assert.ok(peak>2.3,'the player must physically clear the closed knuckles, measured '+peak);
    if(!photo)await snap('vault-sweep');
    const raised=await see(s=>s.bloodTide?.stage==='rising',.083);
    assert.equal(raised.arena.spirit.realm,'fury');
    assert.equal(raised.combat.playerHP,100);
    try{
      for(let i=0;i<74;i++){
        const x=await state(),t=x.arena.spirit.bloodTide;
        if(!t||t.sheltered)break;
        await steer(x,t.seed);await advance(.068);
      }
    }finally{await steer(null,null);}
    await see(s=>s.bloodTide?.primed,.045);
    await cast('KeyQ','rapier-skill-1');
    const counter=await see(s=>s.bloodTide?.returnImpactAge>=0,.037);
    assert.ok(counter.arena.spirit.bloodTide.absorbed);
    assert.ok(counter.arena.spirit.hp<=raised.arena.spirit.hp-29);
    assert.ok(counter.arena.spirit.bloodTide.opensIn>0&&counter.arena.spirit.bloodTide.opensIn<1.18);
    if(photo)await snap('blood-tide-reversal');
  }
  // Capture short windows in isolation before the scored run. Leave the
  // caller in the actual last stand for its victory, portal and retry checks.
  await play.step('复验侧闪锁腕的落点与地面反馈',async()=>{
    await catchWrist();
    const held=await see(s=>s.wrist?.stage==='bound'&&s.wrist.age>=.24);
    assert.ok(held.materials.families['spirit-imprint']>0);
    assert.ok(held.materials.families['spirit-cloud']>0);
    // Two returns and an opening strike must have deducted 8400 from the
    // gauge. Its display units should match the enlarged combat readout.
    assert.equal(held.arena.spirit.hp,216);
    const title=page.locator('[data-transferred-host] .enemy[data-spirit=true] strong');
    assert.match(await title.innerText(),/21600\s*\/\s*30000/);
    await snap('bound-wrist');
  });
  await play.step('复验逆潮实际命中时的护印',async()=>reverseTide(true));
  await play.step('重新进场，细剑破腕后借潮反击，燃魂转段',async()=>{
    await reverseTide(false);
    const reply=await finish('bloodTide');
    assert.equal(reply.combat.playerHP,100);
    assert.equal(reply.arena.spirit.realm,'last');
    assert.ok(reply.arena.spirit.wristBroken);
    await snap('last-stand');
    const next=await see(s=>s.sequence>reply.arena.spirit.sequence);
    assert.ok(!['seal','clasp','bloodTide'].includes(next.arena.spirit.skill));
    await snap('after-the-wave');
  });
}
