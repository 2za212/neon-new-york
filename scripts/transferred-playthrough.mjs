import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

// Run with the ForgeAX owner: project play scripts/transferred-playthrough.mjs.
// Every gameplay action below is a real UI, keyboard or pointer input. evaluate
// is used only for URL navigation and the compositor's capture-ready marker.
export default async function transferredPlaythrough(play){
  const page=play.page,read='shanghai.player',pressed=new Set();
  const output=new URL('../artifacts/play/scripts/transferred-playthrough/',import.meta.url);
  const evidence={captures:[],observations:[],checks:{}};
  await mkdir(output,{recursive:true});
  const state=()=>play.state(read);
  const native=s=>s?.nativeTransfer??s?.transferred?.session??s?.transferred;
  const host=s=>s?.transferred?.session?s.transferred:null;
  const wait=(predicate,timeoutMs=120000)=>play.waitFor(predicate,{read,timeoutMs});
  const advance=(seconds,render=false)=>play.advance(seconds,{read,render});
  const distance=(a,b)=>Math.hypot(...a.map((value,index)=>value-b[index]));
  const transferRoot=page.locator('[data-transferred-host]');
  const canvas=page.locator('canvas#app');

  async function inputOpen(){await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});}
  async function navigate(values){
    await release();
    const url=new URL(page.url());url.hash='';
    for(const key of ['play','walk','view','start','intro','bossOpener'])url.searchParams.delete(key);
    for(const [key,value]of Object.entries(values))url.searchParams.set(key,value);
    await page.evaluate(href=>history.replaceState(null,'',href),url.href);
    await play.reload();await inputOpen();
    await wait(s=>s?.ready&&native(s)?.streetReady,180000);
  }
  async function release(){for(const key of [...pressed]){await page.keyboard.up(key);pressed.delete(key);}}
  async function hold(keys,seconds){
    try{for(const key of Array.isArray(keys)?keys:[keys]){await page.keyboard.down(key);pressed.add(key);}await advance(seconds,true);}
    finally{await release();}
  }
  async function record(name){
    const s=await state(),n=native(s),a=n?.arena;
    evidence.observations.push({name,city:{mode:s.mode,position:s.position,yaw:s.yaw,pitch:s.pitch},
      transfer:{active:n?.active,loading:n?.loading,paused:n?.paused,weapon:n?.weapon,loadout:n?.loadout,position:n?.position,camera:n?.camera,
        combat:n?.combat,mode:a?.mode,cave:a?.cave,dungeon:a?.dungeon,
        spirit:a?.spirit?{phase:a.spirit.phase,skill:a.spirit.skill,hp:a.spirit.hp,progress:a.spirit.progress,time:a.spirit.time}:null,
        enemies:a?.enemies?.map(enemy=>({id:enemy.id,type:enemy.type,hp:enemy.hp,state:enemy.state,position:enemy.position})),
        native:n?.native,streetNative:n?.streetNative,assetErrors:n?.assets?.failures}});
    await writeFile(new URL('observations.json',output),JSON.stringify(evidence,null,2));
    return s;
  }
  async function picture(name){
    await page.evaluate(value=>{document.documentElement.dataset.forgeaxCaptureReady=value;},name);
    await play.screenshot(name);evidence.captures.push(name);await record(name);
  }
  async function menu(){
    const details=page.locator('.native-expeditions');
    if(!await details.evaluate(node=>node.open))await details.locator('summary').click();
  }
  async function pauseEncounter(){
    await release();
    // Escape releases captured mouse look before a real menu click. A pending
    // aimed skill consumes the first Escape, so check the public pause state
    // before sending another one rather than toggling an already open menu.
    for(let attempt=0;attempt<2&&!native(await state()).paused;attempt++){
      await page.keyboard.press('Escape');await advance(.01,true);
    }
    await wait(s=>native(s)?.paused,10000);
    await transferRoot.locator('#pause').waitFor({state:'visible',timeout:10000});
  }
  async function enter(mode){
    await menu();await page.locator(`[data-transferred-mode="${mode}"]`).click();
    await wait(s=>native(s)?.active&&!native(s)?.loading&&native(s)?.arena?.mode===mode);
    await advance(.08,true);
    assert.ok(native(await state()).native?.nativeActors>0,'Encounter has no native actor instance');
  }
  async function exitToCity(before,expectedLoadout){
    await pauseEncounter();
    await transferRoot.locator('#pause [data-transfer=pause-exit]').click();
    await wait(s=>!native(s)?.active&&!host(s)?.hasReturnPoint);
    await advance(.16,true);
    const after=await state(),n=native(after);
    assert.equal(after.mode,before.mode,'City mode changed after the encounter');
    assert.ok(distance(after.position,before.position)<.045,'City return position changed');
    assert.ok(Math.abs(after.yaw-before.yaw)<.001,'City camera yaw was not restored');
    if(before.pitch!==undefined)assert.ok(Math.abs(after.pitch-before.pitch)<.001,'City camera pitch was not restored');
    const oldCamera=native(before)?.street?.cameraPosition,nextCamera=n?.street?.cameraPosition;
    if(oldCamera&&nextCamera)assert.ok(distance(oldCamera,nextCamera)<.25,'City camera eye did not return to the same boom');
    const oldRotation=native(before)?.street?.cameraQuaternion,nextRotation=n?.street?.cameraQuaternion;
    if(oldRotation&&nextRotation)assert.ok(Math.abs(oldRotation.reduce((sum,value,index)=>sum+value*nextRotation[index],0))>.999,'City camera rotation did not return');
    assert.equal(n.weapon,'rapier','Equipped sword was lost on return');
    if(expectedLoadout)assert.deepEqual(n.loadout,expectedLoadout,'Edited four-slot loadout was rolled back');
    assert.ok(n.streetNative?.nativeActors>0,'Shared UE resident was not restored');
    return after;
  }
  async function idle(){
    for(let step=0;step<35;step++){
      const n=native(await state());assert.ok(n.combat.playerHP>0,'Player died during input acceptance');
      if(!n.combat.role)return;
      await advance(.12);
    }
    throw Error('Action never returned to idle');
  }
  async function pressRole(key,role){
    await idle();await page.keyboard.press(key);await advance(.045,true);
    await wait(s=>native(s)?.combat?.role===role,10000);
  }
  async function leftClick(){const bounds=await canvas.boundingBox();assert.ok(bounds,'Native canvas is not visible');await canvas.click({position:{x:bounds.width*.55,y:bounds.height*.52}});await advance(.04,true);}

  try{
    await play.step('上海街区的共享 UE 人物与装备',async()=>{
      await navigate({play:'free',walk:'market'});
      assert.equal((await state()).mode,'street');
      if(await page.locator('canvas[data-engine*="three" i]').count())throw Error('An old Three renderer canvas is mounted');
      await menu();
      if(native(await state()).weapon!=='rapier')await page.locator('[data-transferred-weapon]').click();
      await wait(s=>native(s)?.weapon==='rapier');
      await page.locator('.native-expeditions>summary').click();
      await advance(.18,true);
      assert.ok(native(await state()).streetNative?.nativeActors>0,'The street still lacks its shared native UE actor');
      await picture('01-shanghai-shared-rapier');
    });

    let cityBefore,loadout;
    await play.step('进入敌人试炼与四栏功法真实配置',async()=>{
      cityBefore=await state();await enter('practice');
      await page.keyboard.press('KeyB');
      const dialog=transferRoot.locator('#art-dialog');await dialog.waitFor({state:'visible'});
      await dialog.locator('.art-picker button').nth(2).click();
      await dialog.locator('.art-list button').filter({hasText:'细剑连刺'}).click();
      await dialog.locator('[data-art-close]').click();
      await wait(s=>!native(s)?.paused&&native(s)?.loadout?.[2]==='form-3');
      loadout=[...native(await state()).loadout];
      assert.equal(loadout.length,4);await picture('02-native-enemy-trial');
    });

    await play.step('W 步行、Shift 奔跑、空格跳跃与 Ctrl 方向闪避',async()=>{
      let n=native(await state()),before=n.position;
      await hold('KeyW',.15);n=native(await state());const walked=distance(before,n.position);assert.ok(walked>.04,'W did not move the real player motor');
      before=n.position;await hold(['ShiftLeft','KeyW'],.15);n=native(await state());const ran=distance(before,n.position);assert.ok(ran>walked*1.25,'Shift did not increase running travel');
      await advance(.2);before=native(await state()).position;
      await page.keyboard.press('Space');await advance(.12,true);
      assert.ok(native(await state()).position[1]>before[1]+.04,'Space did not lift the actual player');
      await picture('03-rapier-jump');await advance(.9);await idle();
      before=native(await state()).position;
      await page.keyboard.down('KeyA');pressed.add('KeyA');await page.keyboard.down('ControlLeft');pressed.add('ControlLeft');await advance(.08,true);
      assert.equal(native(await state()).combat.role,'dodge-left');
      assert.ok(distance(before,native(await state()).position)>.12,'Dodge animation did not move the actual capsule');
      await picture('04-rapier-control-left-dodge');await release();await advance(.75);
      evidence.checks.movement={walked,ran,jump:true,dodge:true};
    });

    await play.step('真实左键三段连击与持剑 Q E R',async()=>{
      await idle();await leftClick();
      if(native(await state()).combat.role!=='slash-1')await leftClick();
      await wait(s=>native(s)?.combat?.role==='slash-1',10000);await advance(.13);
      await leftClick();await wait(s=>native(s)?.combat?.role==='slash-2',10000);await advance(.1);
      await leftClick();await wait(s=>native(s)?.combat?.role==='slash-3',10000);await advance(.1,true);
      await picture('05-native-rapier-third-slash');await advance(.9);
      const skills=[['KeyQ','rapier-skill-1','06-water-sword-energy'],['KeyE','rapier-skill-2','07-fire-sword-energy'],['KeyR','rapier-skill-3','08-rapier-thrust-skill']];
      for(const [key,role,name]of skills){await pressRole(key,role);await advance(.29,true);await picture(name);await advance(2.4);}
      evidence.checks.rapier={threeClickCombo:true,skills:skills.map(value=>value[1])};
    });

    await play.step('真实接近敌人、触发 AI 攻击并验证实际扣血',async()=>{
      await idle();
      let n=native(await state()),enemy=n.arena.enemies.find(value=>value.hp>0);
      assert.ok(enemy,'The practice arena has no living target');
      const id=enemy.id,hpBefore=enemy.hp,attackStates=[];
      const observe=value=>{
        if(value&&['Windup','Active','GrabHold'].includes(value.state)&&!attackStates.some(row=>row.state===value.state&&row.skill===value.skill))
          attackStates.push({state:value.state,skill:value.skill,heading:value.heading,position:{...value.position},telegraph:value.telegraph});
      };
      // Steer from the public world positions using the same camera basis as
      // WASD. No teleport, AI disable, target exposure or HP mutation is used.
      for(let step=0;step<70;step++){
        n=native(await state());enemy=n.arena.enemies.find(value=>value.id===id);observe(enemy);
        assert.ok(n.combat.playerHP>0,'Player died before reaching the target');
        const dx=enemy.position.x-n.position[0],dz=enemy.position.z-n.position[2],gap=Math.hypot(dx,dz);
        if(gap<=4.1||['Windup','Active'].includes(enemy.state))break;
        const yaw=n.yaw??0,right=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/gap,forward=(-dx*Math.sin(yaw)-dz*Math.cos(yaw))/gap;
        const keys=[];
        if(Math.abs(right)>.25)keys.push(right>0?'KeyD':'KeyA');
        if(Math.abs(forward)>.25)keys.push(forward>0?'KeyW':'KeyS');
        if(gap>5.6)keys.unshift('ShiftLeft');
        await hold(keys,.11);
      }
      await release();await advance(.025);
      // The first water cut reaches a winding-up rat before a long exchange
      // can become dangerous. One real contact is sufficient; victory is not
      // required, and a normal UI reset keeps the later route checks isolated.
      await page.keyboard.press('KeyQ');
      let hpAfter=hpBefore,contact=null,attackInputs=1;
      for(let step=0;step<36;step++){
        await advance(.075,true);n=native(await state());enemy=n.arena.enemies.find(value=>value.id===id);observe(enemy);
        hpAfter=enemy?.hp??0;
        if(hpAfter<hpBefore){contact={position:[...n.position],playerHP:n.combat.playerHP,role:n.combat.role,enemy:{id,hp:hpAfter,state:enemy?.state,heading:enemy?.heading,position:enemy?.position},feedback:n.combat.feedback};break;}
        if(n.combat.playerHP<58)break;
        // A real pounce may interrupt the first startup. Retry only after the
        // public action returns to idle; never bypass hurt or invulnerability.
        if(!n.combat.role&&attackInputs<3){await page.keyboard.press('KeyQ');attackInputs++;}
      }
      const damageObserved=hpAfter<hpBefore,aiObserved=attackStates.length>0;
      evidence.checks.liveCombat={enemyHPBefore:hpBefore,enemyHPAfter:hpAfter,damage:hpBefore-hpAfter,damageObserved,aiObserved,attackInputs,attackStates,contact};
      if(damageObserved)await picture('09a-real-enemy-damage-and-ai');
      // Pause through real input before clicking: combat mouse capture keeps
      // ordinary pointer input on the canvas until Escape releases it.
      await pauseEncounter();await record('real-contact-paused-before-reset');
      await transferRoot.locator('#pause #reset').click();
      await wait(s=>native(s)?.active&&!native(s)?.loading&&!native(s)?.paused&&native(s)?.combat?.playerHP===native(s)?.combat?.maxPlayerHP&&native(s)?.position?.[2]>13.8);
      evidence.checks.liveCombat.resetAfterContact=true;
      evidence.checks.liveCombat.resetRoute='escape-pause-menu';
      await record('real-contact-reset');
      assert.ok(damageObserved,'Real attacks did not reduce an actual enemy HP value');
      assert.ok(aiObserved,'The approached enemy never entered a visible attack phase');
    });

    await play.step('暂停冻结、恢复与返回上海现场',async()=>{
      await idle();await page.keyboard.press('Escape');await wait(s=>native(s)?.paused);
      const first=native(await state()),positions=first.arena.enemies.map(enemy=>({...enemy.position})),effectsTime=first.arena.effects.time;
      await hold('KeyW',.45);const frozen=native(await state());
      assert.ok(distance(first.position,frozen.position)<1e-6,'Player moved while paused');
      assert.deepEqual(frozen.arena.enemies.map(enemy=>({...enemy.position})),positions,'Enemy AI advanced during pause');
      assert.equal(frozen.arena.effects.time,effectsTime,'VFX advanced during pause');
      await picture('09-trial-paused');
      await exitToCity(cityBefore,loadout);await picture('10-shanghai-returned-with-gear');
      evidence.checks.return={positionRestored:true,cameraRestored:true,gearRetained:true,loadoutRetained:true,pauseFrozen:true};
    });

    await play.step('回收通道前区、移动、暂停重试与退出',async()=>{
      const before=await state();await enter('dungeon');await picture('11-recycling-loading-bay');
      const start=native(await state()).position;await hold(['ShiftLeft','KeyW'],.24);
      assert.ok(distance(start,native(await state()).position)>.2,'Dungeon movement did not reach its actual motor');
      await page.keyboard.press('Escape');await wait(s=>native(s)?.paused);await picture('12-recycling-paused');
      await transferRoot.locator('#pause #reset').click();await wait(s=>native(s)?.active&&!native(s)?.loading&&!native(s)?.paused&&native(s)?.arena?.dungeon?.sector===0);
      const reset=native(await state());assert.equal(reset.combat.playerHP,reset.combat.maxPlayerHP);assert.equal(reset.arena.dungeon.power,0);
      assert.ok(Math.abs(reset.position[0])<.02&&Math.abs(reset.position[2]-14)<.08,'Dungeon retry did not restore its entry');
      await picture('13-recycling-retried');await exitToCity(before,loadout);
      evidence.checks.dungeon={entry:true,movement:true,pause:true,retry:true,powerReset:true};
    });

    await play.step('完整记忆洞窟入口、移动与原路返回宿主',async()=>{
      const before=await state();await enter('memory-cave');
      assert.equal(native(await state()).arena.cave.zone,'fork');await picture('14-memory-cave-fork');
      const start=native(await state()).position;await hold('KeyW',.22);
      assert.ok(distance(start,native(await state()).position)>.04,'Cave input did not move its real motor');
      await exitToCity(before,loadout);evidence.checks.cave={fork:true,movement:true,return:true};
    });

    await play.step('正常 URL 直达岛屿并真实步行触发巨灵形成',async()=>{
      await navigate({play:'memory-cave-boss'});
      await wait(s=>native(s)?.active&&!native(s)?.loading&&native(s)?.arena?.cave?.zone==='boss');
      await picture('15-memory-boss-island-entry');
      await page.keyboard.down('ShiftLeft');pressed.add('ShiftLeft');await page.keyboard.down('KeyW');pressed.add('KeyW');
      try{
        for(let count=0;count<36&&!native(await state()).arena.spirit;count++)await advance(.16,true);
      }finally{await release();}
      await wait(s=>!!native(s)?.arena?.spirit,120000);
      let spirit=native(await state()).arena.spirit;
      assert.equal(spirit.phase,'forming','Spirit formation did not follow the real island trigger');
      if(spirit.progress<.3)await advance(Math.min(1,(.3-spirit.progress)*spirit.duration),true);
      await picture('16-native-divine-spirit-forming');spirit=native(await state()).arena.spirit;
      assert.ok(spirit.hp>0&&native(await state()).native.nativeActors>0);
      evidence.checks.spirit={realEntranceTrigger:true,phase:spirit.phase,hp:spirit.hp};
    });
    await writeFile(new URL('observations.json',output),JSON.stringify(evidence,null,2));
    return {captures:evidence.captures.length,checks:evidence.checks,observations:'artifacts/play/scripts/transferred-playthrough/observations.json'};
  }finally{await release();}
}
