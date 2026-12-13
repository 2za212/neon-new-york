import * as T from 'three';
import {createMotor,cameraClearance} from '../nyc-motor.js';
import {riftCandidate} from '../combat-skills/runtime.js';
import {sweepCue} from './island-sweep.js';
import {createCombat} from '../nyc-combat.js';
import {createCombatEffects} from '../nyc-combat-effects.js';
import {createEnemyAgent,createEnemyAttackCoordinator} from './ai.js';
import {enemyDefinitions,enemyTypes,getDungeonEnemyDefinition} from './definitions.js';
import {createStatusSet} from './status.js';
import {createArenaWorld,moveArenaEnemy} from './arena-world.js';
import {createDungeonWorld} from './dungeon-world.js';
import {createMemoryCaveWorld} from './memory-cave.js';
import {createMemoryCaveProgress} from './memory-cave-progress.mjs';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';
import {getCaveWave,getCaveEnemyDefinition} from './memory-cave-encounters.js';
import {loadCaveSpiritEncounter} from './cave-spirit-encounter.js';
import {chainImpact,soundArrival} from './island-sealed-entry.js';
import {riteRetinue} from './cave-spirit-fight.js';
import {createCaveMistPass,createMemoryCaveOverlay} from './memory-cave-overlay.js';
import {createDungeonRun,separateDungeonEnemies,dungeonSectors} from './dungeon.js';
import {loadEnemyAvatar,loadEnemyManifest} from './avatar.js';
import {createArenaZones} from './field-surfaces.js';
import {createAttackTelegraph} from './attack-telegraph.js';
import {createArenaUI} from './arena-ui.js';
import {createEnemyEffects} from './effects.js';
import {createIslandFeedback} from './island-feedback.js';
import {createImpactFeedback,describeImpact} from './impact.js';

const radius={CyberRat:.38,Executioner:.62,Patrol:.75,Overseer:enemyDefinitions.Overseer.bodyRadius,RampantMutant:.55,DivineAvatar:.55};
const scenarioText={ArmorRestart_CoreExposed:'护甲重启：核心暴露，抓住破绽',HookEscaped:'已挣脱处刑钩',
  ConduitDisabled15Seconds:'地脉导管已停用 15 秒',ReinforcementsRequested:'巡逻兵正在呼叫援军',
  LockdownRequested:'三次发现：封锁警报已触发',FurnaceExploded:'监工已自爆',MutantChainExploded:'变异体连锁爆炸',
  DivineExecution_ProtectedStoryEvent:'神念处决：剧情保护生效',ExtractionChamberReached:'已被拖入抽取舱',
  DepositCompleted_ConcentrationIncrease:'投放完成：监工进入破绽期'};

export function tryDisableArenaConduit(type,position,fieldPosition,agents,hasLOS){
  if(type!=='RampantMutant'||Math.hypot(position.x-fieldPosition.x,position.z-fieldPosition.z)>=4||
    !hasLOS(position,fieldPosition))return false;
  let handled=false;
  for(const agent of agents)if(agent.hp>0){agent.disableBeam();handled=true;}
  return handled;
}

export function createEnemyArena({avatar,mysticContext,equipment,impactAudio,cityMaterials,onExit,onPause,onDungeonRestart,onCaveInvestigated,onCaveExit,onRetry,returnToLab=false,bossOpeningSkill,uiDocument=globalThis.document,focusCanvas}){
  const opponents=[],units=[],friends=[],status=createStatusSet(),rooms=new Map();
  const memoryCave=createMemoryCaveProgress();
  const caveOverlay=createMemoryCaveOverlay({document:uiDocument});
  const caveMist=createCaveMistPass();
  const caveWaves=new Set(),cavePending=new Set();
  let caveNotice=null,caveNoticeTime=0,caveLoadError=false,appliedCaveState=null,spirit=null;
  let groundPitch=0,groundRoll=0;
  let retinueCast=null,terminalImpactTime=0;
  const retinueModels=[];
  const impacts=createImpactFeedback({audio:impactAudio});
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let viewYaw=0;
  let world,motor,combat,zones,enemyEffects,islandFeedback,mode='practice',run=null,spawnSerial=0;
  function slotsForSector(sector){
    return createEnemyAttackCoordinator({maxAttackers:sector===0?1:2,startGap:sector===0?1.35:.8,controlExclusive:true});
  }
  let attackSlots=slotsForSector(0);
  function bindRoom(zone){
    const key=mode==='memory-cave'?'cave/'+zone:mode;
    if(!rooms.has(key)){
      const map=mode==='memory-cave'?createMemoryCaveWorld(zone):mode==='dungeon'?createDungeonWorld(cityMaterials):createArenaWorld();
      const movement=createMotor(map,map.spawn,key==='cave/boss'?4.6:avatar.walkingSpeed);
      const coverStart=new T.Vector3(),coverEnd=new T.Vector3();
      const visibleDistance=(start,end)=>cameraClearance(coverStart.copy(start),coverEnd.copy(end),map.colliders,.035);
      rooms.set(key,{world:map,motor:movement,
        islandFeedback:key==='cave/boss'?createIslandFeedback(map.scene,avatar,impactAudio):null,
        zones:createArenaZones(map.scene),enemyEffects:createEnemyEffects(map.scene,{visibleDistance}),
        combat:createCombat({scene:map.scene,world:map,motor:movement,avatar,islandDuel:key==='cave/boss',effects:createCombatEffects(map.scene),
          islandSpirit:key==='cave/boss'?()=>aiEnabled?spirit:null:null,
          opponents,mysticContext,equipment,onSwordRelease:impacts.release,onSwordSwing:impactAudio?.swing})});
    }
    ({world,motor,combat,zones,enemyEffects,islandFeedback}=rooms.get(key));
  }
  function prepare(nextMode,{restartCave=false}={}){
    if(active)return;
    if(nextMode==='memory-cave-boss')memoryCave.startAtBossIsland();
    else if(nextMode==='memory-cave'&&restartCave)memoryCave.reset();
    mode=nextMode==='memory-cave-boss'?'memory-cave':nextMode;
    bindRoom(mode==='memory-cave'?memoryCave.getState().zone:'fork');
  }
  let nextInput=null,lightningHold=null,defeatSkill=null,clearTime=null;
  let seenArrival=false;
  // Same timing for a second cast after a step, normal strike, wrist lock
  // or ritual. A queued spell still goes through weapon and resource checks.
  const followWindow=.38;
  const followLifetime=followWindow+.055;
  const canQueueTide=boss=>boss?.bloodTide?.opensIn!=null&&boss.bloodTide.opensIn<=followWindow;
  const canFollow=role=>!role||combat.recoveryLeft<=followWindow&&!/^(hurt|rise|knockdown)$/.test(role);
  const feats=new Set();
  const chaseOpen=reason=>reason==='bloodTide'||reason==='clasp'||reason==='ember';
  function settleLightning(){
    if(!lightningHold)return;
    if(combat.lightningSerial===lightningHold.serial){
      if(combat.getState().role===lightningHold.role)return;
      // Only undo this reservation. Unrelated drains and cooldowns still apply.
      energy=Math.min(100,energy+20);
      if(abilityUntil===lightningHold.until)abilityUntil=0;
    }
    lightningHold=null;
  }
  let active=false,loading=false,type='CyberRat',token=0,time=0,energy=100,abilityUntil=0,protectedUntil=0;
  let pullX=0,pullZ=0,uiTime=0,refreshUI=false,aiEnabled=true;
  const events=[];
  const player={get position(){return motor.position;},get hp(){return combat.playerHP;},
    get maxHP(){return combat.maxPlayerHP;},hasStatus:id=>status.has(id),isInvulnerable:immune};
  const focus=()=>focusCanvas?.();
  const ui=createArenaUI({document:uiDocument,definitions:enemyTypes.map(id=>enemyDefinitions[id]),onSelect:id=>select(id).then(focus).catch(error=>ui.message(error.message)),
    onReset:()=>reset().then(focus).catch(error=>ui.message(error.message)),onExit,onPause,onInteract:()=>{interact();focus();},
    onInvestigate:()=>{investigateCave();focus();},
    onCaveRetry:()=>{void (onRetry??reset)().then(focus).catch(error=>ui.message(error.message));},onCaveRestart:()=>{memoryCave.reset();void reset();onPause();}});

  function immune(){return combat.isInvulnerable()||time<protectedUntil||player.hp<=0;}
  function addStatus(value,source){if(value)status.add(value.id,value.duration,value.magnitude??1,value.dps??0,source);}
  function event(value){
    if(!active||run?.finished)return;
    events.push({time,type:value.type,name:value.name,source:value.id});if(events.length>60)events.shift();
    if(value.type!=='damage')enemyEffects.handleEvent(value,motor.position);
    if(value.type==='damage'){
      if(time<protectedUntil&&!value.bypassDodge)return;
      const knockdown=value.knockdown||(!value.periodic&&value.statuses?.some(effect=>effect.id==='Staggered'));
      const healthBefore=combat.playerHP;
      if(combat.receiveDamage(value.amount,value.source,{dot:value.periodic,knockback:value.knockback,knockdown,bypassDodge:value.bypassDodge})){
        if(!value.periodic)impacts.record(describeImpact({skill:value.skill,amount:healthBefore-combat.playerHP,nominal:value.amount,
          from:motor.position,to:value.source,heading:viewYaw+Math.PI,incoming:true,heavy:knockdown,killed:!combat.playerHP,target:'player'}));
        if(!combat.playerHP&&islandFeedback)defeatSkill=value.skill;
        if(!value.periodic)islandFeedback?.hurt(motor.position,value.source,value.skill);
        enemyEffects.handleEvent(value,motor.position);
        for(const effect of value.statuses??[])addStatus(effect,value.source);
      }
    }else if(value.type==='status'){
      if(!immune())addStatus(value.status,value.source);
    }else if(value.type==='remove-status')status.remove(value.status);
    else if(value.type==='pull'){
      if(!immune()){pullX+=value.x;pullZ+=value.z;}
    }else if(value.type==='drain'){
      if(!immune()){energy=Math.max(0,energy-(value.energy??0));abilityUntil=Math.max(time,abilityUntil)+(value.cooldownExtension??0);}
    }else if(value.type==='grant-invulnerability'){
      protectedUntil=Math.max(protectedUntil,time+value.duration);ui.message('剧情保护已生效');
    }else if(value.type==='reinforcement'){
      if(run||mode==='memory-cave')return;
      const generation=token;
      Promise.all(value.positions.slice(0,Math.min(value.count,5-units.length)).map((position,index)=>
        spawn(value.enemyType??'Patrol',position,index+1,true,generation))).then(()=>{
          if(token===generation)ui.message('两名援军已进入试炼场');
        }).catch(error=>ui.message('援军模型加载失败：'+error.message));
    }else if(value.type==='interaction')ui.message(value.text);
    else if(value.type==='scenario'&&scenarioText[value.name])ui.message(scenarioText[value.name]);
  }
  const aiWorld={
    pursuitWaypoint:(agent,goal)=>world.pursuitWaypoint?.(agent,goal,radius[agent.definition.id]??.5),
    hasLOS(from,to){const a=new T.Vector3(from.x,from.y+.8,from.z),b=new T.Vector3(to.x,to.y+.8,to.z);return cameraClearance(a,b,world.colliders,.035)>=a.distanceTo(b)-.06;},
    move(position,dx,dz,agent){
      if(mode==='memory-cave'&&(agent.definition.speed===0||world.isLava?.(position.x+dx,position.z+dz)))return position;
      if(mode==='memory-cave'&&position.z<=-54&&position.z+dz> -54)dz=-54-position.z;
      return moveArenaEnemy(world,position,dx,dz,agent.definition.bodyRadius??radius[agent.definition.id]??.5,agent.definition.bodyHeight??1.8);
    },
  };
  async function spawn(id,position,slot=0,reinforcement=false,generation=token,caveRole,caveWave){
    const cave=mode==='memory-cave';
    const definition=cave?getCaveEnemyDefinition(id,caveRole):run?getDungeonEnemyDefinition(id):enemyDefinitions[id];
    const prepared=caveRole==='rite-add'&&riteRetinue[slot]===id?retinueModels[slot]:null;
    if(prepared)retinueModels[slot]=null;
    const model=prepared??await loadEnemyAvatar(definition.model,{scale:definition.scale,appearance:definition.appearance});
    if(generation!==token||(caveRole==='rite-add'&&(caveWave!==retinueCast||!combat.playerHP))){
      model.dispose();return;
    }
    model.group.visible=true;
    const unitId=id+'-'+(++spawnSerial);
    const agent=createEnemyAgent({definition,id:unitId,position:new T.Vector3(position.x,position.y,position.z),home:position,
      heading:definition.friendly?Math.atan2(motor.position.x-position.x,motor.position.z-position.z):0,
      world:aiWorld,player,events:event,allies:()=>units.map(unit=>unit.agent),packSlot:slot,
      ...(run||cave?{requestAttackSlot:attackSlots.requestAttackSlot,releaseAttackSlot:attackSlots.releaseAttackSlot}:{}),
      ownsRegenerationField:slot===0,fieldPosition:world.fieldPosition,reinforcement,
      chamberPosition:world.chamberPosition,reinforcementEntry:world.reinforcementEntry,
      patrolPoints:mode==='practice'&&id==='Patrol'?[{x:-3,y:0,z:-5},{x:3,y:0,z:-5}]:[],
    });
    const label=run&&id==='Overseer'?'重型清道夫':definition.name.split('·')[0];
    const warning=createAttackTelegraph(world.scene,{retinue:caveRole==='rite-add'});
    const unit={agent,model,warning,caveRole,caveWave,deadTime:0};world.scene.add(model.group);
    const target={id:unitId,name:label,actor:model.group,rig:model.group.children[0],height:model.height,hitRadius:definition.hitRadius??0,maxHP:definition.maxHP,
      get hp(){return agent.hp;},get state(){return agent.state;},
      receiveDamage(amount,context){
        const armored=agent.armored&&!context?.bypassArmor;
        const dealt=agent.receiveDamage(amount,{...context,interrupt:!!context?.lightning});
        if(dealt>0){
          const hit=describeImpact({skill:context?.skill,amount:dealt,nominal:amount,from:context?.source??motor.position,
            to:agent.position,heading:context?.heading,armored,killed:agent.hp<=0,target:unitId});
          model.hit(hit);
          enemyEffects.contact(agent.position,model.height,hit);
          impacts.record(hit);
        }
        return dealt;
      }};
    if(definition.friendly)friends.push(unit);else{units.push(unit);opponents.push(target);}
    model.update(0,agent.getState());warning.update(agent.getState());
    if(reinforcement||run||cave)agent.alertToTarget();
    return unit;
  }
  function clearUnits(){
    nextInput=lightningHold=defeatSkill=clearTime=null;
    feats.clear();
    islandFeedback?.reset();
    spirit?.dispose();spirit=null;
    for(const model of retinueModels)model?.dispose();
    retinueModels.length=0;
    retinueCast=null;terminalImpactTime=groundPitch=groundRoll=0;
    for(const unit of [...units,...friends]){unit.model.dispose();unit.warning.dispose();}
    units.length=friends.length=opponents.length=0;zones?.clear();enemyEffects?.reset();attackSlots.reset();
  }
  async function warmRetinue(){
    // Register the hidden rigs with the native bridge during the loading
    // screen. No agent, opponent, telegraph or attack exists until the rite.
    const generation=token;
    const prepared=await Promise.allSettled(riteRetinue.map(id=>{
      const {model,scale,appearance}=getCaveEnemyDefinition(id,'rite-add');
      return loadEnemyAvatar(model,{scale,appearance});
    }));
    const failure=prepared.find(entry=>entry.status==='rejected');
    for(const [index,entry] of prepared.entries()){
      if(entry.status!=='fulfilled')continue;
      const model=entry.value;
      if(failure||generation!==token){model.dispose();continue;}
      model.group.visible=false;
      // The first opaque skinned draw otherwise blocks presentation while
      // players are already moving toward the first spark.
      model.group.traverse(node=>{
        if(node.userData.nativeActor)node.userData.prepareIslandRetinue=true;
      });
      retinueModels[index]=model;
      world.scene.add(model.group);
    }
    if(failure)throw failure.reason;
  }
  function syncRetinue(clasp){
    const key=clasp?.stage==='closing' ? clasp.key : null;
    if(retinueCast===key)return;
    retinueCast=key;
    for(let i=units.length-1;i>=0;i--){
      const unit=units[i];
      if(unit.caveRole!=='rite-add')continue;
      unit.agent.standDown();
      unit.model.dispose();unit.warning.dispose();
      const target=opponents.findIndex(o=>o.id===unit.agent.id);
      if(target>=0)opponents.splice(target,1);
      units.splice(i,1);
    }
    if(!key)return;
    const generation=token;
    for(const [slot,add] of clasp.addSpawns.entries()){
      const at={x:add.x,y:world.ground(add.x,add.z),z:add.z};
      void spawn(add.id,at,slot,false,generation,'rite-add',key).catch(error=>{
        if(generation!==token||key!==retinueCast)return;
        caveLoadError=true;syncRetinue(null);
        console.error('[NYC] Spirit retinue load failed',error);
      });
    }
  }
  function beginSession(health){
    impacts.reset();ui.showHurt(0);
    const generation=++token;loading=true;ui.setLoading(true);time=uiTime=0;events.length=0;spawnSerial=0;
    combat.reset({health});status.clear();pullX=pullZ=0;energy=100;abilityUntil=protectedUntil=0;
    combat.setConstraints();motor.reset(Math.PI);clearUnits();
    return generation;
  }
  function endLoading(generation){
    if(generation===token){loading=false;ui.setLoading(false);refreshUI=true;}
  }
  async function select(id=type){
    if(loading||mode!=='practice')return;
    const generation=beginSession();type=id;ui.select.value=id;world.setScenario(id);
    try{
      await loadEnemyManifest();
      const positions=id==='RampantMutant'?[{x:-3,y:0,z:-5},{x:0,y:0,z:-7},{x:3,y:0,z:-5}]:[world.enemySpawn];
      for(let index=0;index<positions.length;index++){
        await spawn(id,positions[index],index,false,generation);if(generation!==token)return;
      }
      await Promise.all([spawn('RecyclingBoss',{x:-14,y:0,z:18},0,false,generation),spawn('OldZhuo',{x:14,y:0,z:18},0,false,generation)]);
      if(generation===token)ui.message('已准备 '+enemyDefinitions[id].name+' · 越过青线开始试炼');
    }catch(error){if(generation!==token)return;ui.message('敌人资源加载失败：'+error.message);throw error;}
    finally{endLoading(generation);}
  }
  async function spawnBatch(batch,generation){
    loading=true;ui.setLoading(true);
    try{
      await Promise.all(batch.map(({id,position},index)=>spawn(id,position,index,false,generation)));
    }catch(error){
      if(generation===token){
        ++token;loading=false;clearUnits();ui.setLoading(false);run.fail();finishDungeonCombat();
        console.error('[NYC] Dungeon wave load failed',error);ui.message('模型加载失败，请重试副本');
      }
    }finally{endLoading(generation);}
  }
  async function startDungeon(){
    if(loading)return;
    const generation=beginSession();run=createDungeonRun();attackSlots=slotsForSector(0);world.setStage(0,false);world.setScenario(null);
    onDungeonRestart?.();
    const {batch}=run.start();
    ui.message('卸货口出现 '+batch.length+' 只变异鼠');
    await spawnBatch(batch,generation);
  }
  function finishDungeonCombat(){
    refreshUI=true;
    combat.finishEncounter();combat.setConstraints();status.clear();
    pullX=pullZ=abilityUntil=protectedUntil=0;
    for(const {agent} of units)agent.standDown();
  }
  function advanceDungeon(dt){
    const alive=units.filter(unit=>unit.agent.hp>0).length;
    const event=run.update(dt,motor.position,alive,player.hp);
    if(!event)return;
    const {sector}=run.snapshot(alive);
    if(event.type==='spawn'){
      if(alive===0){clearUnits();attackSlots=slotsForSector(sector);}
      world.setStage(sector,false);world.setScenario(sector===2?'Overseer':null);
      ui.message(sector===1?'分拣线 · 清道夫带领鼠群拦截':event.batch[0].id==='Overseer'?'精英登场 · 重型清道夫':'侧翼出现鼠群和清道夫');
      void spawnBatch(event.batch,token);
    }else if(event.type==='power-offline'||event.type==='power-station'){
      world.setPower(event.power??0);
      ui.message(event.power?'进线已接通。沿铜线前往东侧继电房 Ⅱ':'压机停电。踏上西侧泵房 Ⅰ 的方形踏板');
    }else if(event.type==='wrong-station'){
      ui.message('进线还未通电，先去西侧泵房 Ⅰ');
    }else if(event.type==='open-gate'||event.type==='victory'){
      world.setStage(sector,true);
      if(event.type==='victory')finishDungeonCombat();
      ui.message(event.type==='victory'?'回收通道已肃清':sector===1?'压机复电，广场闸门已开启':dungeonSectors[sector].name+'已肃清，闸门开启');
    }else if(event.type==='defeat'){
      finishDungeonCombat();ui.message('角色倒下，可以重新挑战');
    }
  }
  async function enter(){
    active=true;ui.show(mode);
    if(mode!=='memory-cave')ui.message('正在载入敌人模型与动画…');
    await reset();
  }
  function leave(){active=false;++token;loading=false;cavePending.clear();caveWaves.clear();caveOverlay.hide();caveMist.hide();ui.setLoading(false);combat?.clearSceneEffects();avatar.clearAction();status.clear();clearUnits();impacts.reset();ui.showHurt(0);run=null;ui.hide();}
  async function reset(){
    if(mode==='memory-cave'){
      if(returnToLab&&memoryCave.getState().exitOpen)memoryCave.startAtBossIsland();
      const {state}=memoryCave.retry();
      const checkpoint=memoryCave.getCheckpoint();
      loadCaveZone(state,checkpoint.position);
      await Promise.all(checkpoint.waves.map(loadCaveWave));
    }else if(mode==='dungeon')await startDungeon();
    else await select(type);
  }
  function showCaveState(state){
    if(appliedCaveState?.litTorches!==state.litTorches)world.setLitTorches?.(state.litTorches);
    if(appliedCaveState?.rightUnlocked!==state.rightUnlocked)world.setRightGateOpen?.(state.rightUnlocked);
    if(appliedCaveState?.stoneOpen!==state.stoneOpen)world.setStoneGateOpen?.(state.stoneOpen);
    if(appliedCaveState?.shoreOpen!==state.shoreOpen)world.setShoreGateOpen?.(state.shoreOpen);
    if(appliedCaveState?.exitOpen!==state.exitOpen)world.setExitPortalOpen?.(state.exitOpen);
    appliedCaveState=state;
  }
  function loadCaveZone(state,position,health){
    combat.clearSceneEffects();clearUnits();cavePending.clear();caveWaves.clear();
    bindRoom(state.zone);
    const generation=beginSession(health);
    if(avatar.group)world.scene.add(avatar.group);
    const at=position??world.spawn;
    const facing=state.zone==='fork'&&state.rightUnlocked?Math.PI*.78:Math.PI;
    motor.reset(facing);motor.position.set(at.x,world.ground(at.x,at.z),at.z);
    caveLoadError=false;caveNotice=null;caveNoticeTime=0;appliedCaveState=null;
    showCaveState(state);caveOverlay.update(state);
    ui.setCaveHint(null,null);ui.setCaveBattle(null);
    onDungeonRestart?.(mode,facing);endLoading(generation);
  }
  async function loadIslandResource(load,generation){
    try{return await load();}
    catch(error){
      // A transient dependency failure invalidates the template cache. Only
      // retry once after the failed leases have been released by the loader.
      if(error?.code!=='asset-dependency-failed'||generation!==token)throw error;
      return load();
    }
  }
  async function loadCaveWave(wave){
    if(wave==='boss'&&spirit)return;
    if(cavePending.has(wave)||caveWaves.has(wave))return;
    const generation=token;
    cavePending.add(wave);loading=true;ui.setLoading(true);
    try{
      if(wave==='boss'){
        await loadIslandResource(warmRetinue,generation);
        if(token!==generation)return;
        const next=await loadIslandResource(()=>loadCaveSpiritEncounter({scene:world.scene,opponents,openingSkill:bossOpeningSkill,rematch:seenArrival,onContact(target,amount,context){
          const at=target.actor.position;
          // Meet a pair of pearls to pay for the next lightning cast.
          if(target.counterable)energy=Math.min(100,energy+10);
          const hit=describeImpact({skill:context?.skill,amount,nominal:amount,from:context?.source??motor.position,
            to:at,heading:context?.heading,target:target.id});
          enemyEffects.contact(at,target.height,hit);
          islandFeedback?.contact(at,target.height,target.counterable,context?.element??context?.skill);
          impacts.record(hit);
        }}),generation);
        if(token===generation)spirit=next;else next.dispose();
      }else{
        await Promise.all(getCaveWave(wave).map(({id,role,position},index)=>{
          const {x,z}=position,y=position.y??world.ground(x,z);
          return spawn(id,{x,y,z},index,false,generation,role,wave);
        }));
        if(token===generation)caveWaves.add(wave);
      }
    }catch(error){
      if(token===generation){caveLoadError=true;console.error('[NYC] Cave encounter load failed',error);}
    }finally{
      if(token===generation){
        cavePending.delete(wave);
        if(!cavePending.size)endLoading(generation);
      }
    }
  }
  function caveEvent({state,event,destination}){
    if(!event)return;
    if(event==='exit-unbound'&&returnToLab&&state.exitOpen){
      memoryCave.reset();
      onExit();
      return;
    }
    if(event==='exit-transfer'){
      memoryCave.reset();
      onCaveExit(destination);
      return;
    }
    if(event.startsWith('zone:')){
      const point=state.phase==='fork-return'?CAVE_LAYOUT.fork.returnSpawn:undefined;
      loadCaveZone(state,point,combat.playerHP);
      return;
    }
    showCaveState(state);
    if(event.startsWith('spawn:')){
      void loadCaveWave(event.slice(6));
      return;
    }
    caveNotice=event==='victory'&&islandFeedback?null:event;caveNoticeTime=3.6;
    if(state.locked){combat.reset({health:combat.playerHP});onCaveInvestigated?.();}
  }
  function investigateCave(){
    if(!active||mode!=='memory-cave'||loading||caveInputLocked()||!motor.grounded||combat.getState().role)return false;
    const result=memoryCave.interact(motor.position);
    if(!result.event)return false;
    motor.velocity.x=motor.velocity.z=0;onCaveInvestigated?.();
    caveEvent(result);
    return true;
  }
  function caveInputLocked(){
    return active&&mode==='memory-cave'&&(memoryCave.getState().locked||caveLoadError||!combat.playerHP);
  }
  function spiritQuake(state,p){
    if(reducedMotion?.matches)return;
    if(state.phase==='forming')groundPitch+=chainImpact(state);
    const contact=state.lastBossHit;
    if(contact&&state.time-contact.at<.21){
      const age=state.time-contact.at,weight=Math.min(1,contact.amount/15);
      groundPitch+=weight*.011*Math.cos(age*38)*(1-age/.21)**2;
    }
    for(const impact of state.impacts){
      const palm=impact.kind==='seal',duration=palm ? .48 : .24;
      if(impact.age>=duration)continue;
      const distance=Math.hypot(impact.x-p.x,impact.z-p.z);
      const weight=Math.max(0,1-distance/(palm?32:16))*(1-impact.age/duration)**2;
      groundPitch+=weight*(palm ? .038 : .015)*Math.cos(impact.age*44);
      groundRoll+=weight*(palm ? .014 : .006)*Math.sin(impact.age*57);
    }
    const rupture=state.bloodTide?.stage==='impact' ? state.bloodTide :
      state.clasp?.stage==='burst' ? state.clasp : null;
    if(rupture){
      const wall=rupture===state.bloodTide;
      const age=rupture.age,envelope=Math.max(0,1-age/(wall?1.12:.76))**1.6*(wall&&rupture.absorbed?.56:1);
      groundPitch+=envelope*(wall ? .078 : .056)*Math.cos(age*34);
      groundRoll+=envelope*(wall ? .037 : .026)*Math.sin(age*43);
    }
  }
  function updateCave(dt,advance,preparing){
    const step=advance&&!loading&&!caveLoadError&&combat.playerHP>0;
    groundPitch=groundRoll=0;
    if(!combat.playerHP){
      syncRetinue(null);
      if(advance&&terminalImpactTime>0&&spirit){
        const span=Math.min(terminalImpactTime,dt),p=motor.position;
        terminalImpactTime-=span;
        const result=spirit.update(span,{x:p.x,y:p.y,z:p.z,invulnerable:true});
        spiritQuake(result.state,p);
        world.updateMemoryCave?.(span);
      }
    }
    if(step){
      let state=memoryCave.getState();
      const trial=CAVE_LAYOUT.trial;
      if(state.zone==='trial'&&motor.position.z<trial.lavaStart.z&&motor.position.z>trial.lavaEnd.z&&motor.position.y<=trial.fallResetY){
        combat.receiveDamage(14,null,{dot:true});
        const safeZ=state.phase==='shore'||state.phase==='shore-clear'?CAVE_LAYOUT.trial.shore.z:CAVE_LAYOUT.trial.lavaStart.z+2.5;
        motor.reset();motor.position.set(0,world.ground(0,safeZ),safeZ);
        onDungeonRestart?.(mode);caveNotice='lava';caveNoticeTime=2;
      }
      if(combat.playerHP>0){
        if(spirit&&aiEnabled){
          const p=motor.position;
          const previous=spirit.getState();
          const result=spirit.update(dt,{x:p.x,y:p.y,z:p.z,invulnerable:immune(),
            counterRange:equipment?.weapon==='rapier'?3.5:2.55});
          spiritQuake(result.state,p);
          syncRetinue(result.state.clasp);
          const duel=result.state;
          if(duel.phase==='forming')soundArrival(previous.progress,duel,impactAudio);
          else seenArrival=true;
          if(duel.wristBroken)feats.add('破腕');
          // A killing return clears the ritual immediately, before it can
          // expose a follow-up. Credit the contact even on that last frame.
          if(duel.lastBossHit?.reaction==='tideReturn'||duel.bloodTide?.returnImpactAge>=0)feats.add('逆潮');
          if(duel.lastBossHit?.reaction==='sparkBreak'||duel.clasp?.stage==='broken')feats.add('破掌');
          if(duel.lastBossHit?.reaction==='emberBreak')feats.add('断潮');
          if(duel.phase==='dying'&&clearTime==null){
            // Compare first attempts and rematches from the first cast.
            clearTime=Math.max(0,duel.time-duel.elapsed-spirit.formationSeconds);
            nextInput=null;
          }
          for(const hit of result.hits){
            const amount=hit.fatal?combat.playerHP:hit.amount;
            event({type:'damage',id:'DivineAvatar',skill:hit.skill,amount,knockdown:hit.knockdown,
              bypassDodge:hit.bypassDodge,source:{x:hit.x,y:hit.y,z:hit.z}});
            if((hit.fatal||hit.knockdown)&&combat.playerHP===0)
              terminalImpactTime=Math.max(0,result.state.duration-result.state.elapsed)+.05;
          }
          if(result.state.finished){
            spirit.dispose();spirit=null;
            caveEvent(memoryCave.clearWave('boss'));
          }
        }
        for(const wave of caveWaves){
          if(units.some(unit=>unit.caveWave===wave&&unit.agent.hp>0))continue;
          caveWaves.delete(wave);
          caveEvent(memoryCave.clearWave(wave));
        }
        caveEvent(memoryCave.update(motor.position,dt,motor.grounded));
      }
      state=memoryCave.getState();
      showCaveState(state);
      world.updateMemoryCave?.(dt);
      caveNoticeTime=Math.max(0,caveNoticeTime-dt);
      let hint=memoryCave.getInteraction(motor.position);
      if(caveNotice==='clue'?hint!=='clue':caveNoticeTime===0)caveNotice=null;
      if(state.locked||(!motor.grounded||combat.getState().role)&&hint!=='right-blocked')hint=null;
      ui.setCaveHint(hint,caveNotice,state.litTorches);
    }
    const state=memoryCave.getState();
    caveOverlay.update(state);
    if(!combat.playerHP||caveLoadError)ui.setCaveHint(null,null);
    const alive=units.filter(unit=>unit.agent.hp>0);
    const boss=spirit?.getState();
    const riteChase=chaseOpen(boss?.opening?.reason);
    const ember=boss?.surge?.target;
    const current=boss?combat.getState():null;
    const queued=nextInput?.press;
    ui.setCaveBattle({phase:state.phase,hp:combat.playerHP,maxHP:combat.maxPlayerHP,loading,error:caveLoadError,
      island:!!islandFeedback,grounded:motor.grounded,defeatSkill,returnToLab,preparing,
      exit:state.exitOpen?CAVE_LAYOUT.boss.exit:null,clearTime,feats,
      emberQ:!!ember&&combat.quickTarget(1,viewYaw)?.key===ember.key,
      emberE:!!ember&&combat.quickTarget(2,viewYaw)?.key===ember.key,
      trials:alive.filter(unit=>unit.caveWave!=='ranged').length,boss,position:motor.position,yaw:viewYaw,
      rapier:equipment?.weapon==='rapier',energy,cooldown:Math.max(0,abilityUntil-time),
      canCounter:!!boss&&combat.counterReady(viewYaw),
      role:current?.role,recoveryLeft:combat.recoveryLeft,followWindow,
      queuedArt:queued?.skill?'form-'+queued.skill:queued?.mystic?.id??null,
      vaultCue:sweepCue(boss?.wrist,motor.position,motor.grounded),
      tideFollow:canQueueTide(boss)&&canFollow(current?.role),
      pursuit:boss?.opening?.remaining>=.4&&!boss.opening.spent&&
        (riteChase||spirit.aimedAtHeart('rift',motor.position,viewYaw+Math.PI)),
      near:!!boss&&opponents.some(o=>riftCandidate(o,motor.position,viewYaw)),
      feedback:current?.feedback??''});
  }
  function interact({quiet=false}={}){
    if(mode!=='practice'||loading||player.hp<=0)return false;
    if(!status.has('Grabbed')&&tryDisableArenaConduit(type,motor.position,world.fieldPosition,
      units.map(unit=>unit.agent),aiWorld.hasLOS))return true;
    let handled=false;
    for(const {agent}of [...units,...friends]){
      if(status.has('Grabbed'))handled=agent.registerEscapePress()||handled;
      else handled=agent.interact()||handled;
    }
    if(!handled&&!quiet)ui.message('靠近 NPC 或地脉导管后按 E；被钩住时连按 E / 左键挣脱');
    return handled;
  }
  function beforeMove(dt,input,impulse,yaw){
    islandFeedback?.restorePose();
    viewYaw=yaw;
    if(loading)return {actionMove:{x:0,z:0,heading:yaw+Math.PI}};
    if(caveInputLocked()){
      const cave=memoryCave.getState(),angle=cave.zone==='fork'?-Math.PI*.82:Math.PI;
      const distance=cave.autoWalk&&combat.playerHP>0?dt*2.1:0;
      return {actionMove:{x:Math.sin(angle)*distance,z:Math.cos(angle)*distance,heading:distance?angle:avatar.group?.rotation.y??yaw+Math.PI}};
    }
    if(run?.finished)return combat.beforeMove(dt,input,impulse,yaw);
    const grabbed=status.has('Grabbed');
    if(grabbed&&impulse.punch){for(const {agent}of units)agent.registerEscapePress();impulse={...impulse,punch:false};}
    combat.setConstraints({speedMultiplier:status.movementMultiplier(),abilityLocked:status.abilitiesBlocked(),
      locked:status.has('Grabbed')||status.has('Staggered'),dodgeWindowMultiplier:status.dodgeWindowMultiplier()});
    settleLightning();
    const previous=combat.getState().role;
    const duel=islandFeedback?spirit?.getState():null;
    // Re-submit one early press through the normal energy and status checks.
    // An interrupt, a room change or a dodge always invalidates the buffer.
    if(islandFeedback){
      const press=impulse.skill||impulse.mystic||impulse.punch;
      const counter=impulse.punch&&combat.counterReady(yaw);
      const wrist=duel?.wrist;
      const responseKey=duel?.clasp?.linkTarget?.key??(duel?.bloodTide?.primed?duel.bloodTide.key:null);
      const ritualOpen=duel?.opening&&!duel.opening.spent&&chaseOpen(duel.opening.reason)&&duel.opening.remaining>.4;
      const returning=canQueueTide(duel);
      const emberKey=duel?.surge?.target?.key;
      if(nextInput&&(time>nextInput.until||nextInput.weapon!==equipment?.weapon||
        (nextInput.emberKey&&nextInput.emberKey!==emberKey)||
        (nextInput.wristKey&&(wrist?.key!==nextInput.wristKey||wrist.stage!=='bound'))||
        (nextInput.ritualKey&&nextInput.ritualKey!==responseKey)||
        (nextInput.chase!=null&&((!ritualOpen&&!returning)||nextInput.chase!==duel?.sequence))||
        (previous&&previous!==nextInput.role)))nextInput=null;
      if(counter||impulse.dodge||grabbed||impulse.jump||status.abilitiesBlocked()||!combat.playerHP||duel?.phase==='dying')nextInput=null;
      else if(press){
        nextInput=null;
        const link=wrist?.stage==='bound'&&wrist.near&&
          (previous?.startsWith('dodge-')&&impulse.skill===1||
            /^(rapier-)?skill-1$/.test(previous)&&impulse.skill===2);
        // Carry the key only into the same spark, ward or opening. A late
        // cast after the target has changed would lock movement unnecessarily.
        const pull=impulse.skill===1&&responseKey;
        const pursue=impulse.mystic?.id==='rift'&&!impulse.mystic.aimed&&(ritualOpen||returning);
        const ember=(impulse.skill===1||impulse.skill===2)&&emberKey;
        const landing=!previous&&!motor.grounded&&motor.velocity.y<0&&
          (motor.vaulting||motor.position.y<.95);
        if(pursue&&returning&&canFollow(previous)){
          // Queue only after an actual return hit. The command belongs
          // to that wave and cannot leak into a later attack or a new room.
          nextInput={until:time+followLifetime,weapon:equipment?.weapon,chase:duel.sequence,
            role:previous,landing:!motor.grounded,press:{mystic:impulse.mystic}};
          impulse={...impulse,mystic:undefined};
        }else if(landing&&!impulse.mystic?.aimed&&(impulse.skill||pursue||impulse.mystic?.id==='thunder')){
          nextInput={until:time+(motor.vaulting?followLifetime:.27),landing:true,weapon:equipment?.weapon,emberKey:ember,ritualKey:pull,
            chase:pursue?duel.sequence:null,press:{skill:impulse.skill,mystic:impulse.mystic}};
          impulse={...impulse,skill:undefined,mystic:undefined};
        }else if(previous&&canFollow(previous)&&
          (impulse.skill||impulse.mystic||(impulse.punch&&previous.includes('skill')))){
          nextInput={until:time+followLifetime,role:previous,weapon:equipment?.weapon,
            ritualKey:pull,emberKey:ember,wristKey:link?wrist.key:null,chase:pursue?duel.sequence:null,
            press:{skill:impulse.skill,mystic:impulse.mystic,punch:impulse.punch}};
        }
      }else if(nextInput&&!previous&&(nextInput.chase==null||ritualOpen)&&
        (!nextInput.landing||motor.grounded)&&time>=(nextInput.after??0)){
        impulse={...impulse,...nextInput.press};
        nextInput=null;
      }
    }
    const legacyLightning=equipment?.weapon!=='rapier'&&impulse.skill===2;
    const lightning=legacyLightning||impulse.mystic?.id==='thunder';
    if(lightning&&!previous&&(energy<20||time<abilityUntil)){
      if(islandFeedback&&energy>=20&&abilityUntil-time<=.16){
        nextInput={after:abilityUntil,until:abilityUntil+.09,weapon:equipment?.weapon,
          press:{skill:impulse.skill,mystic:impulse.mystic}};
      }else if(!islandFeedback)ui.message(energy<20?'灵能不足：雷击需要 20 点灵能':'雷击冷却中：'+(abilityUntil-time).toFixed(1)+' 秒');
      impulse={...impulse,skill:legacyLightning?undefined:impulse.skill,mystic:impulse.mystic?.id==='thunder'?undefined:impulse.mystic};
    }
    const movement=combat.beforeMove(dt,input,impulse,yaw);
    if(movement.jump&&sweepCue(duel?.wrist,motor.position,motor.grounded)==='jump')movement.vault=true;
    if(lightning&&!previous&&['skill-2','thunder'].includes(combat.getState().role)){
      energy-=20;abilityUntil=time+2;
      if(islandFeedback)lightningHold={role:combat.getState().role,until:abilityUntil,serial:combat.lightningSerial};
    }
    settleLightning();
    return movement;
  }
  function update(dt,moving,advance=true,preparing=false){
    const finished=run?.finished;
    world.updateDetail?.(motor.position,advance&&!loading?dt:0);
    const cave=mode==='memory-cave',fighting=run||cave;
    if(advance&&!loading&&!finished){
      time+=dt;
      status.tick(dt,(amount,source,id)=>{
        if(immune()||!combat.playerHP)return;
        const hit=combat.receiveDamage(amount,source,{dot:true});
        if(hit&&islandFeedback&&!combat.playerHP)defeatSkill=id;
      });
      const awake=aiEnabled&&(!cave||!caveInputLocked());
      if(fighting&&awake)attackSlots.update(dt);
      for(const {agent}of [...units,...friends])agent.update(dt,{active:awake});
      if(fighting&&awake)separateDungeonEnemies(units.filter(u=>!cave||u.caveRole!=='ranged').map(u=>u.agent),aiWorld.move,radius,dt);
      if(pullX||pullZ){
        const p={x:motor.position.x,y:motor.position.y,z:motor.position.z};
        moveArenaEnemy(world,p,pullX,pullZ,motor.radius,motor.height);motor.position.x=p.x;motor.position.z=p.z;
        pullX=pullZ=0;
      }
    }
    const heading=combat.update(advance&&!loading?dt:0,moving,advance&&!loading);
    settleLightning();
    if(advance&&!loading){
      impacts.finishFrame(viewYaw,reducedMotion?.matches);
      ui.showHurt(impacts.hurtLevel,impacts.hurtDirection,viewYaw);
    }
    if(run&&advance&&!loading&&!finished)advanceDungeon(dt);
    const states=[];
    for(const unit of [...units,...friends]){
      const {agent,model,warning}=unit,state=agent.getState();
      if(fighting&&state.hp<=0&&advance)unit.deadTime+=dt;
      model.group.visible=unit.deadTime<2.2;
      if(model.group.visible)model.update(advance?dt:0,state);
      if(model.siphonSocket&&state.telegraph?.kind==='Siphon'){unit.siphonOrigin??=new T.Vector3();state.siphonOrigin=model.siphonSocket.getWorldPosition(unit.siphonOrigin);}
      warning.update(state,!run?.finished);
      if(!state.friendly)states.push(state);
    }
    const hazardous=run?.finished?[]:states;
    zones.update(hazardous);
    enemyEffects.update(advance&&!loading?dt:0,hazardous,motor.position);
    if(cave){updateCave(dt,advance,preparing);return heading;}
    uiTime+=dt;if((refreshUI||uiTime>.08)&&!loading){const span=uiTime;uiTime=0;refreshUI=false;ui.update(span,{states,player:combat.getState(),statuses:status.snapshot(),energy,weapon:equipment?.weapon,
      dungeon:run?.snapshot(states.filter(s=>s.hp>0).length)});}
    return heading;
  }
  return {get world(){return world;},get motor(){return motor;},get combat(){return combat;},prepare,enter,leave,reset,select,interact,investigateCave,beforeMove,update,
    frameDelta(dt,realDt){return impacts.frameDelta(dt,realDt,reducedMotion?.matches);},
    kickCamera:impacts.kick,
    frameIslandCast(camera,distance){islandFeedback?.frame(camera,combat.skillAiming,distance);},
    withCamera(camera,draw){
      const amount=mode==='memory-cave'&&!reducedMotion?.matches?memoryCave.getState().shake:0;
      const pitch=spirit?groundPitch:0,roll=spirit?groundRoll:0;
      const frame=()=>{
        caveMist.update(world.scene,camera,avatar.group,mode==='memory-cave'?memoryCave.getState().fog:0,time);
        return draw();
      };
      if(!amount&&!pitch&&!roll)return impacts.withCamera(camera,frame);
      const rotation=camera.quaternion.clone();
      try{camera.rotateX(Math.sin(time*41)*.012*amount+pitch);camera.rotateZ(Math.sin(time*56)*.008*amount+roll);return impacts.withCamera(camera,frame);}
      finally{camera.quaternion.copy(rotation);camera.updateMatrixWorld();}
    },
    // A paused/cancelled input stream cannot carry an old attack into the
    // next window. Leave projectiles that have already left the hand alone.
    cancelFollowUp(){nextInput=null;},
    settleImpact(){impacts.settle();ui.showHurt(0);},
    afterAvatar(yaw,advance){
      combat.afterAvatar(yaw,advance);
      if(advance&&islandFeedback){
        const state=spirit?.getState();
        if(state){
          state.canCounter=combat.counterReady(yaw);
          state.vaultProgress=motor.vaultProgress;
        }
        islandFeedback.draw(time,motor.position,combat.presentation,state,spirit?.sockets,reducedMotion?.matches);
      }
    },
    get active(){return active;},get loading(){return loading;},get caveInputLocked(){return caveInputLocked();},
    get caveViewState(){return active&&mode==='memory-cave'?memoryCave.getState():null;},
    get spiritViewState(){return spirit?.getState()??null;},
    getState(){return {active,loading,mode,type:mode==='memory-cave'?mode:run?'dungeon-1':type,dungeon:run?.snapshot(units.filter(unit=>unit.agent.hp>0).length),
      cave:mode==='memory-cave'?memoryCave.getState():undefined,spirit:spirit?.getState(),counterReady:!!spirit&&combat.counterReady(viewYaw),energy,lightningCooldown:Math.max(0,abilityUntil-time),statuses:status.snapshot(),enemies:units.map(unit=>unit.agent.getState()),effects:enemyEffects?.getStats(),impact:impacts.snapshot(),events:events.slice(-12)};},
    setAIEnabled(value){aiEnabled=!!value;},
    dispose(){if(active)leave();++token;for(const room of rooms.values()){room.islandFeedback?.dispose();room.enemyEffects.dispose?.();room.combat.clearSceneEffects();room.combat.disposeEffects();room.zones.clear();}rooms.clear();ui.dispose?.();caveOverlay.dispose?.();caveMist.dispose();},
  };
}
