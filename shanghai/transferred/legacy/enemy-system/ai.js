import {getEnemyDefinition} from './definitions.js';
import {createStatusSet} from './status.js';

const point = p => ({x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0});
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const direction = (a,b,fallback = {x:0,y:0,z:1}) => {
  const length=distance(a,b);return length>.00001?{x:(b.x-a.x)/length,y:0,z:(b.z-a.z)/length}:{...fallback};
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const casts = new Set(['AcidSpit','ExecutionHook','BurstShot','Reinforce','Siphon','Deposit','ChainExplosion','Beam','DivineExecution']);
const attackingStates=new Set(['Windup','Active','GrabHold']);
const controlAttacks=new Set(['Siphon','StunBaton','ExecutionHook','HammerSlam']);
const areaAttacks=new Set(['AcidSpit','Stomp','HammerSlam','ChainExplosion','Deposit']);

/** Shared by one encounter. Tick once BEFORE its agents; reset on exit/restart.
 * request/release are closures and can be passed directly as agent callbacks.
 */
export function createEnemyAttackCoordinator({maxAttackers=2,startGap=.55,controlExclusive=true,maxAreaAttacks=1,queueTimeout=.35}={}) {
  const active=new Map(),queue=new Map();let now=0,lastStart=-Infinity,ticket=0;
  const prune=()=>{
    for(const [agent,entry] of queue)if(now-entry.seen>queueTimeout||agent.hp<=0)queue.delete(agent);
    for(const agent of active.keys())if(agent.hp<=0)active.delete(agent);
  };
  const pressure=attack=>({control:controlAttacks.has(attack.kind)||(attack.staggerDuration??0)>0,area:areaAttacks.has(attack.kind)});
  function requestAttackSlot(agent,attack) {
    if(!agent||agent.hp<=0)return false;
    if(active.has(agent))return true;
    prune();
    const old=queue.get(agent);queue.set(agent,{...old,seen:now,ticket:old?.ticket??ticket++,attack});
    const first=[...queue].sort((a,b)=>a[1].ticket-b[1].ticket)[0]?.[0];
    if(first!==agent||now-lastStart<startGap||active.size>=Math.max(1,maxAttackers))return false;
    const kind=pressure(attack),held=[...active.values()];
    if(controlExclusive&&(kind.control&&active.size>0||held.some(v=>v.control)))return false;
    if(kind.area&&held.filter(v=>v.area).length>=maxAreaAttacks)return false;
    active.set(agent,{...kind,kind:attack.kind,started:now});queue.delete(agent);lastStart=now;return true;
  }
  function releaseAttackSlot(agent){active.delete(agent);queue.delete(agent);}
  return {requestAttackSlot,releaseAttackSlot,
    update(dt){if(Number.isFinite(dt))now+=Math.max(0,dt);prune();},
    reset(){active.clear();queue.clear();now=0;lastStart=-Infinity;ticket=0;},
    getState:()=>({time:now,active:[...active].map(([a,v])=>({id:a.id??a.definition?.id,...v})),waiting:queue.size}),
  };
}

export function containsEnemyAttack(spec, origin, facing, target) {
  if (Math.abs((target.y??0)-(origin.y??0))>1.7) return false;
  const dx=target.x-origin.x,dz=target.z-origin.z,d=Math.hypot(dx,dz);
  if(d<(spec.innerRadius??0))return false;
  if(spec.shape==='circle')return d<=spec.range;
  if(spec.shape==='cone')return d<=spec.range&&(d<.01||(dx*facing.x+dz*facing.z)/d>=Math.cos((spec.angle??90)*Math.PI/360));
  const forward=dx*facing.x+dz*facing.z,side=dx*facing.z-dz*facing.x;
  return forward>=0&&forward<=spec.range&&Math.abs(side)<=(spec.width??.7);
}

/** Port of AZeroEnemyCharacter. All player effects are emitted; the host owns player HP and collision. */
export function createEnemyAI(options = {}) {
  const definition=getEnemyDefinition(options.definition??options.type??'CyberRat');
  const dungeon=(options.combatProfile??definition.combatProfile)==='dungeon';
  const position=options.position??{x:0,y:0,z:0},home=point(options.home??position);
  const player=options.player??{position:{x:0,y:0,z:0},hp:100,maxHP:100};
  const world=options.world??{},listener=options.onEvent??options.events??(()=>{});
  const id=options.id??definition.id,homeHeading=options.heading??0;
  const statuses=createStatusSet(),patrolPoints=(options.patrolPoints??[]).map(point);
  const fieldPosition=point(options.fieldPosition??home);
  const ownsField=options.ownsRegenerationField??true;
  const packSlot=options.packSlot??0;
  let api,now,hp,armor,armorReduction,shield,shieldUntil,heading,state,remaining,elapsed;
  let target,cursor,index,current,lockedOrigin,lockedDirection,hit,hitAnyone,shots,attackStarted;
  let projectileSlope=0;
  let cooldowns,pools,discoveries,lockdown,detection,lostSight,alertUntil,startedAt;
  let restart,coreExposed,attackSpeed,electricAt,explosionTriggered,explosionAt,explosionRemaining;
  let pendingReinforcements,spawnedReinforcements,escapePresses,grabbed,pileupUntil,beamDisabledUntil;
  let savedArmor,depositShield,clawHits,lastClaw,patrolIndex,protectionSent;
  let buffUntil,moveBoost,attackBoost,lastHeal,animationRole,animationSerial,animationStarted,hitAnimationUntil,interactUntil;
  let attackLeaseHeld=false,waitingForAttackSlot=false,attackTimings=null,nextAttackAt=0,accumulator=0;
  let dashTravel=0;
  const orbitSign=[...String(id)].reduce((n,c)=>n+c.charCodeAt(0),packSlot)%2?1:-1;
  const source=()=>({...point(position),id});
  const emit=(type,details={})=>listener({type,agent:api,id,source:source(),...details});
  const allies=()=>typeof options.allies==='function'?options.allies():options.allies??[];
  const playerAlive=()=>player&&(player.hp??player.health??100)>0;
  const playerInvulnerable=()=>typeof player.isInvulnerable==='function'?player.isInvulnerable():
    typeof player.invulnerable==='function'?player.invulnerable():!!player.invulnerable;
  const hasLOS=(a,b)=>world.hasLOS?world.hasLOS(a,b,api):true;
  const canSee=()=>playerAlive()&&distance(position,player.position)<=definition.detectionRange&&hasLOS(position,player.position);
  const facing=()=>({x:Math.sin(heading),y:0,z:Math.cos(heading)});
  function animate(role,restartClip=false) {
    if(animationRole!==role||restartClip){animationRole=role;animationSerial++;animationStarted=now;}
  }
  function setState(next,duration=0) {
    if(!attackingStates.has(next))releaseAttackSlot(next.toLowerCase());
    state=next;remaining=Math.max(0,duration);elapsed=0;
    if(!['Chase','Returning','Windup','Active','Recovery','GrabHold'].includes(next))animate(next==='Dead'?'Death':next==='ArmorRestart'?'Cast':'Idle');
    emit('state',{state,skill:current?.kind??null,duration:remaining});
  }
  function releaseAttackSlot(reason) {
    const requested=attackLeaseHeld||waitingForAttackSlot;
    attackLeaseHeld=false;waitingForAttackSlot=false;
    if(requested&&api)options.releaseAttackSlot?.(api,reason);
  }
  function move(dx,dz) {
    if(world.move){const next=world.move(position,dx,dz,api);if(next&&next!==position)Object.assign(position,point(next));}
    else {position.x+=dx;position.z+=dz;}
  }
  function toward(destination,dt,multiplier=1) {
    const d=direction(position,destination),length=distance(position,destination);
    const movement=definition.speed*statuses.movementMultiplier()*(now<buffUntil?moveBoost:1)*dt*multiplier;
    if(length>.001&&movement>0){move(d.x*Math.min(length,movement),d.z*Math.min(length,movement));heading=Math.atan2(d.x,d.z);animate('Walk');}
  }
  function approachTarget(dt,waiting=false) {
    if(!dungeon){toward(player.position,dt);return;}
    const external=options.getApproachPosition?.(api,point(player.position),waiting);
    if(external){toward(external,dt,.7);return;}
    let desired=definition.preferredRange??2;
    if(!waiting){
      const ready=definition.attacks.filter((a,i)=>now>=cooldowns[i]&&!['Beam','Deposit','Reinforce'].includes(a.kind));
      if(ready.length)desired=Math.min(desired,Math.max(...ready.map(a=>(a.maxRange??a.range*.95)-.3)));
    }
    desired=Math.max(definition.spacingRange??1,desired);
    const away=direction(player.position,position,{x:orbitSign,y:0,z:0}),d=distance(position,player.position);
    if(Math.abs(d-desired)>.3){
      toward({x:player.position.x+away.x*desired,y:position.y,z:player.position.z+away.z*desired},dt,d<desired?.8:.7);
    }else{
      const pace=Math.min(.45,definition.speed*.2)*statuses.movementMultiplier()*dt;
      move(away.z*orbitSign*pace,-away.x*orbitSign*pace);animate(pace>0?'Walk':'Idle');
    }
    const face=direction(position,player.position);heading=Math.atan2(face.x,face.z);
  }
  function surrounded() {
    const angles=allies().filter(a=>a.definition.id==='RampantMutant'&&a.hp>0&&distance(a.position,player.position)<5.5)
      .map(a=>Math.atan2(a.position.x-player.position.x,a.position.z-player.position.z)).sort((a,b)=>a-b);
    if(angles.length<3)return false;
    let gap=0;for(let i=0;i<angles.length;i++)gap=Math.max(gap,(angles[i+1]??angles[0]+Math.PI*2)-angles[i]);
    return gap<210*Math.PI/180;
  }
  const effectiveSpeed=()=>Math.max(.1,attackSpeed*(now<buffUntil?attackBoost:1)*(current?.kind==='PackPounce'&&surrounded()?2:1));
  function status(id,duration,magnitude=1,dps=0) {emit('status',{status:{id,duration,magnitude,dps}});}
  function damage(amount,extra={}) {if(amount>0&&playerAlive()&&!playerInvulnerable())emit('damage',{amount,statuses:[],...extra});}
  function releaseGrab(escaped) {
    if(grabbed){emit('remove-status',{status:'Grabbed'});if(!escaped)damage(.5*(definition.executionUsesMaximumHealth?(player.maxHP??100):(player.hp??100)),{bypassArmor:true});}
    grabbed=false;
  }
  function standDown(){
    if(hp<=0)return;
    releaseGrab(true);target=false;current=null;pendingReinforcements=-1;
    setState('Idle');
  }
  function reset() {
    releaseAttackSlot('reset');
    now=0;hp=definition.maxHP;armor=definition.armorPoints;armorReduction=definition.armorReduction;shield=0;shieldUntil=0;
    heading=homeHeading;state='Idle';remaining=elapsed=0;target=false;cursor=0;index=-1;current=null;
    lockedOrigin=point(position);lockedDirection=facing();hit=hitAnyone=false;shots=0;attackStarted=0;
    cooldowns=definition.attacks.map(()=>0);pools=[];discoveries=0;lockdown=false;detection=lostSight=alertUntil=startedAt=0;
    restart=coreExposed=false;attackSpeed=1;electricAt=0;explosionTriggered=false;explosionAt=-1;explosionRemaining=-1;
    pendingReinforcements=-1;spawnedReinforcements=options.reinforcement?definition.maxReinforcements:0;
    escapePresses=0;grabbed=false;pileupUntil=beamDisabledUntil=0;savedArmor=-1;depositShield=false;clawHits=lastClaw=patrolIndex=0;
    protectionSent=false;buffUntil=lastHeal=0;moveBoost=attackBoost=1;animationRole='Idle';animationSerial=0;animationStarted=hitAnimationUntil=interactUntil=0;
    attackTimings=null;nextAttackAt=accumulator=dashTravel=0;
    statuses.clear();Object.assign(position,home);
  }
  reset();
  function alert(duration=definition.alertSeconds) {
    if(definition.friendly||hp<=0)return;
    target=true;alertUntil=now+duration;
    if(state==='Idle'||state==='Returning')setState('Chase');
  }
  function chooseAttack() {
    if(!target||statuses.abilitiesBlocked()||dungeon&&now<nextAttackAt)return -1;
    const d=distance(position,player.position);
    let best=-1,bestScore=-Infinity;
    for(let offset=0;offset<definition.attacks.length;offset++){
      const i=(cursor+offset)%definition.attacks.length,a=definition.attacks[i];
      if(now<cooldowns[i]||a.kind==='Beam')continue;
      if(a.kind==='Reinforce'&&(spawnedReinforcements>=definition.maxReinforcements||pendingReinforcements>0))continue;
      if(a.kind==='PackPounce'&&(now-startedAt)%1.2<packSlot*.22)continue;
      if(d>a.range*.95&&!['CeilingDrop','Reinforce','Deposit'].includes(a.kind))continue;
      if(a.kind==='ArmSweep'&&d<a.innerRadius)continue;
      if(dungeon){
        if(d<(a.minRange??0)||d>(a.maxRange??a.range*.95))continue;
        if(a.kind==='Deposit'&&(hp/definition.maxHP>(definition.depositHealthThreshold??.65)||
          definition.requireChamberForDeposit&&(!options.chamberPosition||distance(position,options.chamberPosition)>(definition.depositChamberRange??4))))continue;
        const score=(a.priority??0)-(current?.kind===a.kind?1:0)-offset*.001;
        if(score>bestScore){best=i;bestScore=score;}
        continue;
      }
      return i;
    }
    return best;
  }
  function beginAttack(i) {
    if(!definition.attacks[i]||!target)return false;
    const candidate=definition.attacks[i];
    if(options.requestAttackSlot?.(api,candidate)===false){waitingForAttackSlot=true;return false;}
    attackLeaseHeld=typeof options.requestAttackSlot==='function';waitingForAttackSlot=false;
    index=i;current=definition.attacks[i];cursor=(i+1)%definition.attacks.length;
    lockedOrigin=point(current.kind==='CeilingDrop'?player.position:position);
    lockedDirection=direction(position,player.position,facing());heading=Math.atan2(lockedDirection.x,lockedDirection.z);
    if(current.projectileSpeed)projectileSlope=(player.position.y-position.y)/Math.max(.5,distance(position,player.position));
    hit=hitAnyone=false;shots=0;protectionSent=false;attackStarted=now;dashTravel=0;
    const speed=effectiveSpeed();
    const closingRate=dungeon&&!['Siphon','Deposit'].includes(current.kind)?1.10:1;
    attackTimings={windup:Math.max(dungeon?(definition.minimumWindup??.7):.05,current.windup/speed),
      active:current.kind==='Siphon'?definition.siphonDuration:current.active,
      recovery:Math.max(.05,current.recovery/(speed*closingRate))};
    setState('Windup',attackTimings.windup);animate(current.kind,true);
    emit('scenario',{name:'AttackTelegraph',skill:current.kind});return true;
  }
  function pool(center,dps){const value={center:point(center),radius:definition.poolRadius,remaining:definition.poolDuration,dps};pools.push(value);emit('pool',{pool:{...value}});}
  function finishAttack() {
    if(!current)return;
    if(current.kind==='AcidSpit')pool({x:lockedOrigin.x+lockedDirection.x*current.range*.75,y:lockedOrigin.y,z:lockedOrigin.z+lockedDirection.z*current.range*.75},current.dps);
    if(current.kind==='Stomp')pool({x:lockedOrigin.x+current.range*.7,y:lockedOrigin.y,z:lockedOrigin.z},4);
    if(current.kind==='PackPounce'&&!hitAnyone)pileupUntil=now+1;
    if(index>=0)cooldowns[index]=now+current.cooldown/effectiveSpeed();
    const recovery=dungeon?attackTimings.recovery:Math.max(.05,current.recovery/effectiveSpeed());
    setState('Recovery',recovery);
    if(dungeon)nextAttackAt=now+recovery+(definition.postAttackGap??.35);
    if(['Deposit','Siphon'].includes(current.kind)){savedArmor=armorReduction;armorReduction=0;shield=0;}
  }
  function kill() {
    releaseGrab(true);hp=0;pendingReinforcements=-1;
    if(definition.deathCancelsExplosion){explosionAt=-1;explosionRemaining=-1;}
    setState('Dead');emit('scenario',{name:'EnemyDied'});
  }
  function explode(overseer) {
    const center=point(overseer?position:lockedOrigin),radius=overseer?definition.explosionRadius:current.range;
    if(containsEnemyAttack({shape:'circle',range:radius},center,lockedDirection,player.position))
      damage(overseer?(hasLOS(center,player.position)?(definition.explosionDamage??(player.maxHP??100)*2):definition.coveredExplosionDamage):current.damage,{bypassArmor:true});
    if(!overseer){pool(center,6);for(const ally of allies())if(ally!==api&&ally.getState().type==='RampantMutant'&&distance(ally.getState().position,center)<=radius*1.3)ally.startForcedChainExplosion();}
    emit('scenario',{name:overseer?'FurnaceExploded':'MutantChainExploded',center,radius});kill();
  }
  function applyHit() {
    if(playerInvulnerable())return;
    hitAnyone=true;
    if(current.kind==='ExecutionHook'){
      grabbed=true;escapePresses=0;status('Grabbed',definition.hookEscapeSeconds+.1,0);
      setState('GrabHold',definition.hookEscapeSeconds);return;
    }
    const effects=[];
    const effect=(id,duration=current.statusDuration,magnitude=1,dps=0)=>effects.push({id,duration,magnitude,dps});
    if(current.kind==='HammerSlam')effect('Staggered',definition.hammerKnockdown,0);
    if(current.kind==='Stomp'&&current.staggerDuration>0)effect('Staggered',current.staggerDuration,0);
    if(['ClawPounce','PackPounce','HammerSlam'].includes(current.kind)){
      if(now-lastClaw>7)clawHits=0;lastClaw=now;clawHits++;
      if(clawHits>=2||current.kind==='PackPounce'){effect(current.kind==='HammerSlam'?'Tinnitus':'Bleeding',current.statusDuration,1,current.kind==='HammerSlam'?0:current.dps);clawHits=0;}
    }
    if(current.kind==='AcidSpit')effect('Corrosion',current.statusDuration,1,current.dps);
    if(current.kind==='BurstShot')effect('Slow',current.statusDuration,current.slowMultiplier);
    if(current.kind==='StunBaton')effect('Paralysis',current.statusDuration,current.slowMultiplier);
    if(current.kind==='CeilingDrop')effect('Staggered',1.5,0);
    const away=direction(lockedOrigin,player.position,lockedDirection);
    damage(current.damage,{statuses:effects,knockback:{x:away.x*current.knockback,y:.7,z:away.z*current.knockback},skill:current.kind});
    if(current.kind==='ArmSweep'){
      const end={x:player.position.x+away.x*2.5,y:player.position.y,z:player.position.z+away.z*2.5};
      if(!hasLOS(player.position,end))damage(current.damage*.35,{skill:'WallImpact'});
    }
  }
  function checkHit(newBurst=false,sweep=null) {
    if(newBurst)hit=false;
    if(hit||!playerAlive()||['Reinforce','Deposit','DivineExecution'].includes(current.kind))return;
    if(!containsEnemyAttack(current,lockedOrigin,lockedDirection,player.position)||(current.requireLOS&&!hasLOS(lockedOrigin,player.position)))return;
    if(sweep){
      const forward=p=>(p.x-lockedOrigin.x)*lockedDirection.x+(p.z-lockedOrigin.z)*lockedDirection.z;
      const progress=forward(player.position),padding=current.contactPadding??.18;
      if(progress<Math.max(0,forward(sweep.from)-padding)||progress>Math.min(current.range,forward(sweep.to)+padding))return;
    }
    hit=true;applyHit();
  }
  function activateAttack() {
    setState('Active',attackTimings.active);
    if(current.kind==='Reinforce'){
      pendingReinforcements=now+definition.reinforcementDelay;
      for(const ally of allies())ally.alertToTarget?.(definition.alertSeconds);
      emit('scenario',{name:'ReinforcementsRequested'});
    }else if(current.kind==='Deposit'){
      hp=Math.min(definition.maxHP,hp+definition.maxHP*.18);depositShield=true;
      emit('scenario',{name:'DepositCompleted_ConcentrationIncrease'});
    }else if(current.kind==='DivineExecution')emit('scenario',{name:'DivineExecutionProtected_ZeroDamage'});
    else if(current.kind==='ChainExplosion'){explode(false);return;}
    if(!['BurstShot','Siphon',...(dungeon?['ClawPounce','PackPounce']:[])].includes(current.kind))checkHit();
  }
  function tryInterrupt() {
    if(hp<=0)return false;
    const allowed=(state==='Windup'&&current?.interruptible)||(state==='Active'&&['Siphon','Beam','AcidSpit'].includes(current?.kind))||state==='GrabHold';
    if(!allowed)return false;
    releaseGrab(true);if(current.kind==='Beam')disableBeam();
    if(index>=0)cooldowns[index]=now+current.cooldown;
    const recovery=current.kind==='Siphon'?2:Math.max(.6,current.recovery);
    setState('Recovery',recovery);animate('Hit',true);
    if(dungeon)nextAttackAt=now+recovery+(definition.postAttackGap??.35);
    if(['Siphon','Deposit'].includes(current.kind)){savedArmor=armorReduction;armorReduction=0;shield=0;}
    emit('scenario',{name:'AttackInterrupted'});return true;
  }
  function receiveDamage(amount,options={}) {
    if(!(amount>0)||hp<=0||definition.id==='DivineAvatar')return 0;
    let actual=amount;
    if((options.lightning||options.element==='lightning')&&now<pileupUntil)actual*=2;
    if(!options.bypassArmor){actual*=(1-clamp(armorReduction,0,.95))*(1-clamp(shield,0,.95));const absorbed=Math.min(armor,armorReduction>0?actual*.5:0);armor-=absorbed;actual-=absorbed;}
    actual=Math.min(hp,actual);hp-=actual;
    if(!definition.friendly)alert();
    if(hp<=0){kill();return actual;}
    const exposed=['Siphon','Deposit'].includes(current?.kind)&&['Windup','Active'].includes(state);
    if(options.interrupt||exposed)tryInterrupt();
    else if(state==='Idle'||state==='Chase'){animate('Hit',true);hitAnimationUntil=now+.3;}
    emit('damaged',{amount:actual,hp});return actual;
  }
  function disableBeam() {
    beamDisabledUntil=now+definition.beamDisabledSeconds;
    for(const ally of allies())if(ally!==api&&ally.getState().type==='RampantMutant'&&distance(ally.getState().fieldPosition,position)<=ally.definition.beamRadius+4)ally.disableOwnBeam?.(definition.beamDisabledSeconds);
    emit('scenario',{name:'ConduitDisabled15Seconds'});
  }
  function registerEscapePress() {
    if(state!=='GrabHold'||!grabbed)return false;
    if(++escapePresses>=definition.escapePresses){releaseGrab(true);cooldowns[index]=now+current.cooldown;setState('Recovery',.8);animate('Hit',true);emit('scenario',{name:'HookEscaped'});}
    return true;
  }
  function startForcedChainExplosion() {
    if(hp<=0||current?.kind==='ChainExplosion'&&['Windup','Active'].includes(state))return false;
    const i=definition.attacks.findIndex(a=>a.kind==='ChainExplosion');target=true;return beginAttack(i);
  }
  function regeneration(dt) {
    if(definition.id!=='RampantMutant'||!ownsField||now<beamDisabledUntil)return;
    for(const ally of allies())if(ally.getState().type==='RampantMutant'&&ally.getState().hp>0&&containsEnemyAttack({shape:'circle',range:definition.beamRadius},fieldPosition,lockedDirection,ally.position))
      ally.receiveRegeneration(dt,definition);
    if(containsEnemyAttack({shape:'circle',range:definition.beamRadius},fieldPosition,lockedDirection,player.position))damage(definition.beamCorrosion*dt,{bypassArmor:true,periodic:true,skill:'RegenerationField'});
  }
  function phases(dt) {
    if(pendingReinforcements>0&&now>=pendingReinforcements){
      pendingReinforcements=-1;const count=Math.min(2,definition.maxReinforcements-spawnedReinforcements);
      const entry=options.reinforcementEntry??{x:home.x+definition.reinforcementRadius,y:home.y,z:home.z};
      if(count>0)emit('reinforcement',{count,enemyType:definition.id,positions:Array.from({length:count},(_,i)=>({x:entry.x,y:entry.y,z:entry.z+(i?1:-1)*.9})),alertSeconds:definition.alertSeconds});
      spawnedReinforcements+=count;
    }
    if(definition.id==='DivineAvatar'&&target&&state!=='Returning')status('DivineSuppression',.25,definition.divineMove);
    if(definition.id==='Executioner'&&!restart&&hp/definition.maxHP<=definition.armorRestartThreshold){
      restart=coreExposed=true;armor=definition.armorPoints;armorReduction=0;releaseGrab(true);
      setState('ArmorRestart',definition.armorRestartSeconds);electricAt=now+.5;emit('scenario',{name:'ArmorRestart_CoreExposed'});
    }
    if(definition.id==='Overseer'&&!explosionTriggered&&hp/definition.maxHP<=definition.explosionThreshold){
      explosionTriggered=true;explosionAt=now+definition.explosionCountdown;
      if(dungeon&&definition.holdDuringExplosion){releaseGrab(true);setState('Overload',definition.explosionCountdown);animate('Cast',true);}
      emit('scenario',{name:'FurnaceCountdownStarted'});
    }
    if(explosionAt>0){explosionRemaining=Math.max(0,explosionAt-now);if(now>=explosionAt){explosionAt=-1;explode(true);return;}}
    if(coreExposed&&now>=electricAt){electricAt=now+Math.max(.05,definition.electricPeriod);if(containsEnemyAttack({shape:'circle',range:definition.electricRadius},position,facing(),player.position))damage(definition.electricDamage,{skill:'RestartElectricField'});}
    if(state==='ArmorRestart'&&remaining<=0){attackSpeed=definition.restartAttackSpeed;setState('Chase');}
    regeneration(dt);
  }
  function advanceProjectile(dt) {
    if(hit)return;
    const target=player.position,dx=target.x-lockedOrigin.x,dz=target.z-lockedOrigin.z;
    const along=dx*lockedDirection.x+dz*lockedDirection.z,side=dx*lockedDirection.z-dz*lockedDirection.x;
    const to=Math.min(current.range,current.projectileSpeed*elapsed),from=Math.max(0,(elapsed-dt)*current.projectileSpeed);
    const y=lockedOrigin.y+.85+along*projectileSlope;
    if(Math.abs(side)<=current.width+.18&&along>=from-.22&&along<=to+.22&&
      y>=target.y+.12&&y<=target.y+1.65&&hasLOS(lockedOrigin,target)){
      hit=true;damage(current.damage,{skill:current.kind});
    }
  }
  function tickAttack(dt) {
    if(state==='Windup'){
      if(current.kind==='DivineExecution'&&remaining<=.2&&!protectionSent){protectionSent=true;emit('grant-invulnerability',{duration:.5});emit('scenario',{name:'DivineProtection_0_2SecondsBeforeHit'});}
      if(remaining<=0)activateAttack();return;
    }
    if(state!=='Active')return;
    let sweep=null;
    if(['ClawPounce','PackPounce'].includes(current.kind)){
      const span=dungeon?Math.min(dt,Math.max(0,remaining+dt)):dt;
      const stride=dungeon?Math.min(current.range-dashTravel,current.range/Math.max(.05,current.active)*span):current.range/Math.max(.05,current.active)*dt;
      const from=point(position);move(lockedDirection.x*stride,lockedDirection.z*stride);dashTravel+=stride;
      if(dungeon)sweep={from,to:point(position)};
    }
    if(current.projectileSpeed)advanceProjectile(dt);
    else if(current.kind==='BurstShot'){
      const wanted=Math.min(3,1+Math.floor(elapsed/.25));while(shots<wanted){checkHit(true);shots++;emit('projectile',{skill:current.kind,shot:shots,origin:point(lockedOrigin),direction:point(lockedDirection),range:current.range});}
    }else if(current.kind==='Siphon'){
      if(dungeon&&playerInvulnerable()){finishAttack();return;}
      if(containsEnemyAttack(current,lockedOrigin,lockedDirection,player.position)&&hasLOS(lockedOrigin,player.position)){
        emit('drain',{energy:definition.siphonEnergyPerSecond*dt,cooldownExtension:definition.siphonCooldownPerSecond*dt});
        const end=options.chamberPosition??{x:position.x+lockedDirection.x*1.2,y:position.y,z:position.z+lockedDirection.z*1.2};
        const d=direction(player.position,end);emit('pull',{x:d.x*definition.siphonPullSpeed*dt,z:d.z*definition.siphonPullSpeed*dt});
        if(options.chamberPosition&&distance(player.position,end)<1.3){emit('scenario',{name:'ExtractionChamberReached'});finishAttack();return;}
      }else {finishAttack();return;}
    }else checkHit(false,sweep);
    if(state==='Active'&&remaining<=0)finishAttack();
  }
  function step(dt) {
    now+=dt;remaining-=dt;elapsed+=dt;
    if(now>=shieldUntil)shield=0;
    statuses.tick(dt,(amount)=>receiveDamage(amount,{bypassArmor:true}));
    pools=pools.filter(pool=>{const span=Math.min(dt,pool.remaining);pool.remaining-=dt;
      if(containsEnemyAttack({shape:'circle',range:pool.radius},pool.center,lockedDirection,player.position))damage(pool.dps*span,{bypassArmor:true,periodic:true,skill:'AcidPool'});
      return pool.remaining>0;});
    if(hp<=0){if(explosionAt>0&&now>=explosionAt){explosionAt=-1;explode(true);}return;}
    phases(dt);if(hp<=0)return;
    if(definition.friendly){if(now>=interactUntil)animate('Idle');return;}
    if(dungeon&&!playerAlive()){
      if(target||attackingStates.has(state)){releaseGrab(true);target=false;setState('Returning');}
      return;
    }
    if(statuses.has('Staggered')||state==='ArmorRestart'||state==='Overload')return;
    if(state==='GrabHold'){
      const end={x:position.x+Math.sin(heading)*1.1,y:position.y,z:position.z+Math.cos(heading)*1.1},d=direction(player.position,end);
      if(grabbed)emit('pull',{x:d.x*5*dt,z:d.z*5*dt});
      if(remaining<=0){releaseGrab(false);finishAttack();}return;
    }
    if(state==='Windup'||state==='Active'){tickAttack(dt);return;}
    if(state==='Recovery'){
      if(remaining<=0){if(savedArmor>=0){armorReduction=savedArmor;savedArmor=-1;}if(depositShield){depositShield=false;shield=definition.shieldReduction;shieldUntil=now+definition.shieldDuration;}setState('Chase');}
      return;
    }
    if(state==='Returning'){
      const waypoint=dungeon&&!hasLOS(position,home)?world.pursuitWaypoint?.(api,home):null;
      toward(waypoint??home,dt);if(distance(position,home)<1){setState('Idle');target=false;animate('Idle');}return;
    }
    if(state==='Idle'){
      let visible=canSee();
      if(definition.id==='Patrol'){
        const cycle=(now-startedAt)%(definition.scanPeriod+definition.patrolBlind),blind=cycle>=definition.scanPeriod;
        heading=homeHeading+Math.sin(cycle/Math.max(.5,definition.scanPeriod)*Math.PI*2)*65*Math.PI/180;
        const to=direction(position,player.position),f=facing();visible=visible&&!blind&&(f.x*to.x+f.z*to.z)>=Math.cos(definition.scanHalfAngle*Math.PI/180);
        detection=visible?detection+dt:0;visible=visible&&detection>=definition.patrolReaction;
      }
      if(visible){target=true;lostSight=0;discoveries++;
        if(definition.id==='Patrol'){
          if(discoveries>=definition.lockdownDiscoveries){lockdown=true;emit('scenario',{name:'LockdownRequested'});}
          for(const ally of allies())if(ally!==api&&distance(ally.position,position)<definition.detectionRange)ally.alertToTarget?.(definition.alertSeconds);
        }
        setState('Chase');return;
      }
      if(patrolPoints.length){if(distance(position,patrolPoints[patrolIndex])<1)patrolIndex=(patrolIndex+1)%patrolPoints.length;toward(patrolPoints[patrolIndex],dt);}
      else animate('Idle');return;
    }
    if(!target){setState('Idle');return;}
    if(!playerAlive()){target=false;setState('Returning');return;}
    lostSight=canSee()?0:lostSight+dt;
    if(distance(position,home)>definition.homeLeashRange||distance(position,player.position)>definition.loseTargetRange||lostSight>=definition.loseSightSeconds&&now>=alertUntil){target=false;detection=0;setState('Returning');return;}
    const attack=chooseAttack(),visible=hasLOS(position,player.position);
    if(attack>=0&&visible){
      if(beginAttack(attack))return;
    }else if(waitingForAttackSlot)releaseAttackSlot('not-ready');
    if(now>=hitAnimationUntil){
      const waypoint=dungeon&&!visible?world.pursuitWaypoint?.(api,player.position):null;
      if(waypoint)toward(waypoint,dt,.7);
      else approachTarget(dt,waitingForAttackSlot);
    }
  }
  function update(delta,context={}) {
    const active=typeof context==='boolean'?context:context.active??true;if(!active||!Number.isFinite(delta)||delta<=0)return;
    if(!dungeon){step(Math.min(delta,.1));return;}
    accumulator+=Math.min(delta,.25);
    const fixed=1/60;
    while(accumulator+1e-9>=fixed){accumulator=Math.max(0,accumulator-fixed);step(fixed);}
  }
  function interact() {
    if(distance(position,player.position)>4||!hasLOS(position,player.position))return false;
    if(state==='GrabHold')return registerEscapePress();
    if(definition.id==='RampantMutant'){disableBeam();return true;}
    if(definition.friendly){animate('Interact',true);interactUntil=now+1;emit('interaction',{name:definition.name,text:`${definition.name}：互动接口已就绪，正式对白、任务或交易内容等待设定补齐。`});return true;}
    return false;
  }
  function getState() {
    const telegraph=['Windup','Active'].includes(state)&&current?{...current,origin:point(lockedOrigin),direction:point(lockedDirection),phase:state.toLowerCase(),remaining,total:attackTimings[state==='Windup'?'windup':'active']}:null;
    if (telegraph?.projectileSpeed) telegraph.projectileSlope=projectileSlope;
    const fields=pools.map(p=>({kind:'acid',shape:'circle',origin:point(p.center),range:p.radius,remaining:p.remaining,total:definition.poolDuration}));
    if(hp>0&&definition.id==='RampantMutant'&&ownsField&&now>=beamDisabledUntil)fields.push({kind:'regeneration',shape:'circle',origin:point(fieldPosition),range:definition.beamRadius});
    if(hp>0&&coreExposed)fields.push({kind:'electric',shape:'circle',origin:point(position),range:definition.electricRadius,remaining:Math.max(0,electricAt-now),total:Math.max(.05,definition.electricPeriod)});
    if(explosionAt>0)fields.push({kind:'explosion',shape:'circle',origin:point(position),range:definition.explosionRadius,remaining:explosionRemaining,total:definition.explosionCountdown});
    let scan=null;
    if(hp>0&&definition.id==='Patrol'&&state==='Idle'&&(now-startedAt)%(definition.scanPeriod+definition.patrolBlind)<definition.scanPeriod)scan={shape:'cone',origin:point(position),direction:facing(),range:definition.detectionRange,angle:definition.scanHalfAngle*2,detected:detection>0};
    const projectile=current?.projectileSpeed&&state==='Active'&&!hit?{
      travel:Math.min(current.range,current.projectileSpeed*elapsed),slope:projectileSlope,
    }:null;
    return {id,type:definition.id,name:definition.name,model:definition.model,scale:definition.scale,position,home:point(home),heading,projectile,
      hp,maxHP:definition.maxHP,armor,armorReduction,shield,state,remaining,elapsed,time:now,target,skill:current?.kind??null,
      attack:current?{...current}:null,telegraph,fields,scan,coreExposed,discoveries,lockdown,escapePresses,explosionRemaining,waitingForAttackSlot,
      beamDisabledRemaining:Math.max(0,beamDisabledUntil-now),fieldPosition:point(fieldPosition),pileupRemaining:Math.max(0,pileupUntil-now),
      animationRole,animationGenericRole:casts.has(animationRole)?'Cast':definition.attacks.some(a=>a.kind===animationRole)?'Attack':animationRole,
      animationSerial,animationTime:Math.max(0,now-animationStarted),animationDuration:current&&(animationRole===current.kind)?dungeon?attackTimings.windup+attackTimings.active+attackTimings.recovery:current.windup/effectiveSpeed()+current.active+current.recovery/effectiveSpeed():null,
      attackTime:current?now-attackStarted:0,statuses:statuses.snapshot(),invulnerable:definition.id==='DivineAvatar',friendly:!!definition.friendly};
  }
  api={id,definition,position,get hp(){return hp;},get state(){return state;},update,receiveDamage,getState,snapshot:getState,reset,standDown,interact,tryInterrupt,registerEscapePress,
    get armored(){return armorReduction>0||shield>0;},
    disableBeam,startForcedChainExplosion,alertToTarget:alert,
    disableOwnBeam:duration=>{beamDisabledUntil=now+duration;},
    addStatus:(...args)=>statuses.add(...args),
    receiveRegeneration:(dt,from)=>{if(hp<=0)return;if(lastHeal<now){hp=Math.min(definition.maxHP,hp+from.beamHeal*dt);lastHeal=now;}if(now>=buffUntil)moveBoost=attackBoost=1;buffUntil=now+.15;moveBoost=Math.max(moveBoost,from.beamMove);attackBoost=Math.max(attackBoost,from.beamAttack);},
  };
  return api;
}
export const createEnemyAgent=createEnemyAI;
