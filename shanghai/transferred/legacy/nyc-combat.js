import * as T from 'three';
import {cameraClearance, createMotor} from './nyc-motor.js';
import {createMysticSkills} from './combat-skills/runtime.js';
import {legacySkillSpecs} from './combat-skills/legacy-skills.js';
import {createSwordProjectiles,swordEnergy} from './nyc-sword-projectiles.js';
import {describeImpact} from './enemy-system/impact.js';
import {islandCastFocus,castStride} from './island-cast-focus.js';
import {getSwordAirCut} from './enemy-system/impact-audio.js';

const attacks = {
  punch: {damage: 12, range: 1.7, width: .78, hit: .43},
  'charged-punch': {damage: 28, range: 2.0, width: .9, hit: 19 / 30},
  'skill-1': {damage: 24, range: 5, width: 1.1, hit: .57},
  'skill-2': {damage: 32, range: 7, width: .95, hit: .56},
  'skill-3': {damage: 40, range: 6.5, width: 2.4, hit: .67},
};
// Separate role names keep Q/E/R sword clips distinct from the seven mystic
// skills, which still request the original skill-1/2/3 casting animations.
const rapierAttacks = {
  'slash-1': {damage: 16, range: 2.8, width: 1.5, hits: [[.34 / 1.6, .47 / 1.6]],
    chain: .58 / 1.6, recover: .72 / 1.6},
  'slash-2': {damage: 20, range: 2.9, width: 1.6, hits: [[.36 / 1.566667, .48 / 1.566667]],
    chain: .57 / 1.566667, recover: .72 / 1.566667},
  'slash-3': {damage: 28, range: 3, width: 1.7, hits: [[.40 / 1.6, .51 / 1.6]],
    recover: .76 / 1.6},
  'rapier-skill-1': {damage: 8, range: 3, width: 1.8, recover: 1.90 / 2.466667,
    hits: [[.30 / 2.466667, .40 / 2.466667], [.72 / 2.466667, .84 / 2.466667],
      [1.23 / 2.466667, 1.34 / 2.466667]]},
  'rapier-skill-2': {damage: 8, range: 3.2, width: 1.9, recover: 2.30 / 2.8,
    hits: [[.26 / 2.8, .35 / 2.8], [.72 / 2.8, .84 / 2.8],
      [1.17 / 2.8, 1.27 / 2.8], [1.69 / 2.8, 1.80 / 2.8]]},
  'rapier-skill-3': {damage: 5, range: 3.2, width: 1.5, recover: 2.76 / 3.333333,
    hits: [[.26 / 3.333333, .33 / 3.333333], [.53 / 3.333333, .61 / 3.333333],
      [.86 / 3.333333, .95 / 3.333333], [1.16 / 3.333333, 1.25 / 3.333333],
      [1.43 / 3.333333, 1.53 / 3.333333], [2.10 / 3.333333, 2.20 / 3.333333, 15]]},
};
const slashes = ['slash-1', 'slash-2', 'slash-3'];
const dodges = {
  forward: {x:0,z:1,unarmed:1.45,rapier:2.90},
  left:    {x:-1,z:0,unarmed:1.22,rapier:2.90},
  right:   {x:1,z:0,unarmed:1.22,rapier:2.90},
  back:    {x:0,z:-1,unarmed:1.33,rapier:2.30},
};
const skills = ['skill-1', 'skill-2', 'skill-3'];
const thunder=legacySkillSpecs.find(s=>s.id==='thunder');
const meditation = ['meditate-enter', 'meditate-rise', 'meditate-idle'];
const maxPlayerHP = 100;
const npcDamage = 16;
const comboWindow = .55;
const dodgeBufferWindow = .12;
// In A_Attack2 the pushing foot and punching arm release together here.
const chargedDash = {start: 17 / 30, end: 20 / 30, distance: 2.5};

export function hasCombatClips(avatar) {
  return [...Object.keys(attacks), ...Object.keys(dodges).map(direction => `dodge-${direction}`),
    ...meditation, 'hurt', 'death'].every(role => avatar.getActionDuration(role) > 0);
}

function createDummy(scene, patrol) {
  const group = new T.Group();
  group.name = patrol ? '失控巡检机' : '练习傀儡';
  const rig = new T.Group();
  group.add(rig);
  const box = new T.BoxGeometry(1, 1, 1);
  const wood = new T.MeshStandardMaterial({color: '#956447', roughness: .92});
  const cloth = new T.MeshStandardMaterial({color: '#802f37', roughness: .85});
  const armor = new T.MeshStandardMaterial({color: '#495662', roughness: .65, metalness: .28});
  const eyes = new T.MeshBasicMaterial({color: '#ffc77a'});
  function part(parent, material, x, y, z, sx, sy, sz) {
    const mesh = new T.Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  part(rig, cloth, 0, 1.05, 0, .52, .52, .26);
  part(rig, armor, 0, .85, 0, .56, .095, .28);
  part(rig, wood, 0, 1.48, 0, .39, .35, .34);
  part(rig, armor, 0, 1.64, 0, .43, .09, .37);
  if(patrol){
    wood.color.setHex(0x506c70);cloth.color.setHex(0xbd8248);
    part(rig,armor,0,1.18,-.22,.68,.66,.28);
    part(rig,eyes,0,1.53,.197,.34,.08,.045);
    for(const side of [-1,1])part(rig,cloth,side*.34,1.28,0,.30,.22,.41);
  }
  const limbs = [];
  for (const side of [-1, 1]) {
    part(rig, eyes, side * .085, 1.51, .173, .075, .046, .008);
    const arm = new T.Group(), leg = new T.Group();
    arm.position.set(side * .35, 1.26, 0);
    leg.position.set(side * .15, .76, 0);
    rig.add(arm, leg);
    part(arm, armor, 0, -.12, 0, .18, .30, .21);
    part(arm, wood, 0, -.37, .02, .17, .24, .19);
    part(leg, cloth, 0, -.31, 0, .21, .62, .22);
    part(leg, armor, 0, -.68, .043, .24, .16, .31);
    limbs.push({arm, leg, side});
  }
  scene.add(group);
  return {group, rig, limbs, eyes};
}

function travel(action, dt, from, to, meters) {
  const phase = time => T.MathUtils.clamp((time / action.duration - from) / (to - from), 0, 1);
  return meters * (phase(action.elapsed + dt) - phase(action.elapsed));
}

export function createCombat({scene, world, motor, avatar, effects, islandDuel=false, islandSpirit, patrolHome, mysticContext, opponents, equipment, onImpact, onSwordRelease, onSwordSwing}) {
  const home = patrolHome || world.spawn.clone().add(new T.Vector3(0, 0, -3.6));
  const maxNpcHP=patrolHome?96:200, enemyName=patrolHome?'巡检机':'傀儡';
  const npcMotor = createMotor(world, home, 2.25);
  const npc = createDummy(scene,!!patrolHome);
  npc.group.visible=!opponents;
  const zone = world.spawn.clone().add(new T.Vector3(-2.8, 0, 2.6));
  zone.y = motor.groundAt(zone.x, zone.z, world.spawn.y + .45);
  const zoneRadius = 1.25;
  const circle = new T.Mesh(
    new T.RingGeometry(zoneRadius - .065, zoneRadius, 40),
    new T.MeshBasicMaterial({color: '#79e3d5', transparent: true, opacity: .72, side: T.DoubleSide, depthWrite: false}),
  );
  circle.name = '打坐区';
  circle.rotation.x = -Math.PI / 2;
  circle.position.copy(zone).y += .028;
  circle.userData.excludeFromAO = true;
  scene.add(circle);
  circle.visible=!patrolHome&&!opponents;
  const rayFrom = new T.Vector3(), rayTo = new T.Vector3();
  const wallColliders = world.cameraColliders || world.colliders;
  let action, time, playerHP, npcHP, npcPhase, npcTimer, npcAggro, npcHitTimer, npcFall;
  let comboUntil, queuedCombo, comboNext, heading, lastDamage, lastDamageTimer, weaponMode;
  let encounterEnded;
  let npcStrikeCount = 0, swordSeries=0, lightningSerial=0;
  let constraints={speedMultiplier:1,abilityLocked:false,locked:false,dodgeWindowMultiplier:1};
  const hurtPush=new T.Vector3();
  const launchPush=new T.Vector3();
  const dummyTarget={id:'enemy',actor:npc.group,rig:npc.rig,maxHP:maxNpcHP,get hp(){return npcHP;}};
  const targets=opponents??[dummyTarget];
  if(islandDuel)effects.prepareFrost?.(attacks['skill-1'].range,attacks['skill-1'].width);
  const bladePosition=new T.Vector3();
  const castingHand=islandSpirit?avatar.group?.getObjectByName('hand_r'):null;
  // A linked spark / primed tide belongs to the gesture, even after the
  // first cut consumes the HUD prompt. Ordinary shots still test the lane.
  function canReachHeart(role,from,yaw,reach,width,series){
    if(!islandSpirit?.()?.aimedAtHeart(role,from,yaw,series))return false;
    if(action?.riteAim&&action.role===role&&action.series===series)return true;
    return !targets.some(target=>{
      if(!target.hp||target.counterable)return false;
      const p=target.actor.position,x=p.x-from.x,z=p.z-from.z,r=target.hitRadius??0;
      const along=x*Math.sin(yaw)+z*Math.cos(yaw);
      return along>=-.22-r&&along<=reach+r&&Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw))<=width+r;
    });
  }
  function quickTarget(skill,yaw){
    if(!islandDuel)return null;
    const state=islandSpirit?.()?.getState?.();
    if(!state?.hp||state.phase==='forming')return null;
    const from=motor.position;
    const lock=(kind,point,key)=>({kind,point,key,heading:Math.atan2(point.x-from.x,point.z-from.z)});
    if(skill===1){
      const spark=state.clasp?.linkTarget;
      if(spark)return lock('spark',spark,spark.key);
      if(state.bloodTide?.primed)return lock('tide',state.origin,state.bloodTide.key);
    }
    if(skill==='thunder')return islandCastFocus(state,targets,from,yaw+Math.PI,thunder.range,thunder.radius);
    if(skill!==1&&skill!==2)return null;
    const wrist=state.wrist;
    if(wrist?.stage==='bound'&&wrist.near)return lock('wrist',wrist.point,wrist.key);
    const blade=weaponMode==='rapier';
    const spec=blade?swordEnergy['rapier-skill-'+skill]:attacks['skill-'+skill];
    return islandCastFocus(state,targets,from,yaw+Math.PI,spec.range,spec.width,blade?0:.45);
  }
  function directBlade(wave){
    if(action?.series===wave.series&&action?.emberKey){
      return islandSpirit()?.releaseArt(wave.skill,wave.origin,wave.heading,wave.finisher,wave.orientation,wave.series,action.emberKey);
    }
    if(!canReachHeart(wave.skill,motor.position,wave.heading,wave.spec.range,wave.spec.width,wave.series))return false;
    return islandSpirit().releaseArt(wave.skill,wave.origin,wave.heading,wave.finisher,wave.orientation,wave.series);
  }
  // Keep the translucent wake in the world-space group skipped by city AO.
  const projectiles=createSwordProjectiles({scene:effects.group??scene,world,targets,casterPosition:motor.position,onRelease:onSwordRelease,directBlade:islandSpirit?directBlade:null,
    hit:(target,damage,context)=>opponents?damageOpponent(target,damage,context):damageNPC(damage,.32,context)});

  const mystic=mysticContext&&createMysticSkills({scene,world,motor,avatar,...mysticContext,
    enemies:targets,islandSpirit,quickTarget,castRate:islandDuel?1.69:undefined,
    onThunder:()=>{if(islandDuel)lightningSerial++;},
    hit:(damage,target,context)=>opponents?damageOpponent(target,damage,context):damageNPC(damage,.42,context),feedback:setDamage,
  });

  function reset({health=maxPlayerHP}={}) {
    mystic?.stop();
    projectiles.clear();
    encounterEnded = false;
    action = null;
    time = comboUntil = npcTimer = npcHitTimer = npcFall = lastDamageTimer = 0;
    weaponMode = equipment?.weapon ?? null;
    comboNext = null;
    npcStrikeCount = 0;
    heading = Math.PI;
    playerHP = T.MathUtils.clamp(health,0,maxPlayerHP);
    npcHP = maxNpcHP;
    npcPhase = 'idle';
    npcAggro = queuedCombo = false;
    hurtPush.set(0,0,0);
    launchPush.set(0,0,0);
    lastDamage = '';
    npcMotor.reset();
    npc.group.position.copy(npcMotor.position);
    npc.group.rotation.y = 0;
    npc.rig.rotation.x = 0;
    for (const {arm, leg} of npc.limbs) arm.rotation.x = leg.rotation.x = 0;
    avatar.clearAction();
    effects.clear();
  }
  reset();

  function clearCombo() {
    comboUntil = 0;
    comboNext = null;
    queuedCombo = false;
  }

  function finishEncounter() {
    encounterEnded = true;
    projectiles.clear();
    clearCombo();
    clearBufferedDodge();
    if (!playerHP) mystic?.stop();
  }

  function syncEquipment() {
    const next = equipment?.weapon ?? null;
    if (next === weaponMode) return;
    weaponMode = next;
    clearCombo();
    if (!action) avatar.clearAction();
  }

  function canChangeEquipment() {
    return playerHP > 0 && motor.grounded && !constraints.locked && !action && !mystic?.action && !mystic?.aiming;
  }

  function zoneDistance() {
    return Math.hypot(motor.position.x - zone.x, motor.position.z - zone.z);
  }

  function canMeditate() {
    return !opponents && !patrolHome && zoneDistance() <= zoneRadius && motor.grounded && Math.abs(motor.position.y - zone.y) < .3;
  }

  function begin(role, options = {}) {
    const clip = avatar.getActionDuration(role);
    if(!clip)return false;
    // Keep mesh animation, the contact marker, sound and delayed effects on
    // one clock. Do not speed up physics, enemy movement or invulnerability.
    const speed = !islandDuel ? 1 : skills.includes(role) ? 1.65 :
      role.startsWith('rapier-skill-') ? 1.42 : slashes.includes(role) ? 1.23 :
      role==='punch'||role==='charged-punch' ? 1.35 : role==='hurt' ? 1.32 : 1;
    const duration = clip / speed;
    if(!avatar.playAction(role,speed===1?options:{...options,duration}))return false;
    if(swordEnergy[action?.role])projectiles.cancelDrawing();
    const span = options.startFraction ?? (options.reverse ? 1 : 0);
    const recovery = rapierAttacks[role]?.recover ?? (islandDuel&&skills.includes(role)?.86:1);
    action = {role, duration,series:islandDuel&&swordEnergy[role]?++swordSeries:undefined, elapsed: 0, end: options.reverse ? span * duration : duration * recovery,
      reversed: Boolean(options.reverse), loop: Boolean(options.loop), hit: false, hitTargets: new Map(),nextSwing:0};
    return true;
  }

  function endAction() {
    if(swordEnergy[action?.role])projectiles.cancelDrawing();
    action = null;
    avatar.clearAction();
  }

  function meditate() {
    if (playerHP <= 0) return true;
    const stage = meditation.indexOf(action?.role);
    if (stage !== -1) {
      if (!action.reversed) {
        const startFraction = avatar.getActionProgress(action.role) ?? 1;
        if (startFraction <= .001 && stage > 0) begin(meditation[stage - 1], {reverse: true});
        else if (startFraction <= .001) endAction();
        else begin(action.role, {reverse: true, startFraction});
      }
      return true;
    }
    if (!canMeditate()) return false;
    if (!action && !mystic?.action) {
      clearCombo();
      begin(meditation[0]);
    }
    return true;
  }

  function setDamage(text) {
    lastDamage = text;
    lastDamageTimer = 1.8;
  }

  function clearSight(from, to) {
    rayFrom.copy(from).y += .9;
    rayTo.copy(to).y += .9;
    return cameraClearance(rayFrom, rayTo, wallColliders, .04) >= rayFrom.distanceTo(rayTo) - .06;
  }

  function isInvulnerable() {
    return !!action?.role.startsWith('dodge-') && action.elapsed / action.duration < .76*constraints.dodgeWindowMultiplier;
  }

  function receiveDamage(damage,source,{dot=false,knockback,knockdown=false,impulse,bypassDodge=false}={}) {
    syncEquipment();
    if (encounterEnded||!Number.isFinite(damage)||damage<=0||!playerHP||(!bypassDodge&&isInvulnerable())) return false;
    const before=playerHP;
    playerHP=Math.max(0,playerHP-damage);
    if(!dot)onImpact?.(describeImpact({amount:before-playerHP,nominal:damage,from:motor.position,
      to:source?.position??source,heading,incoming:true,heavy:knockdown,killed:!playerHP}));
    if(dot&&playerHP){if(!lastDamageTimer)setDamage('持续伤害中');return true;}
    if(mystic?.action)mystic.stop();
    if (skills.includes(action?.role) && !action.hit && !action.heart) effects.clear();
    clearCombo();
    const attacker=source?.position??source;
    if(Number.isFinite(attacker?.x)&&Number.isFinite(attacker?.z)&&
      Math.hypot(attacker.x-motor.position.x,attacker.z-motor.position.z)>.001)
      heading = Math.atan2(attacker.x - motor.position.x, attacker.z - motor.position.z);
    hurtPush.set(Number.isFinite(knockback?.x)?knockback.x:-Math.sin(heading)*.55,0,
      Number.isFinite(knockback?.z)?knockback.z:-Math.cos(heading)*.55);
    if (!playerHP) {
      projectiles.clear();
      launchPush.set(0,0,0);
      begin('death', {hold:true});
    } else if (!['knockdown','rise'].includes(action?.role)) {
      if (knockdown && avatar.getActionDuration('knockdown') > 0 && avatar.getActionDuration('rise') > 0) {
        begin('knockdown', {hold:true});
        const push=impulse??knockback;
        launchPush.set(Number.isFinite(push?.x)?push.x:-Math.sin(heading)*3.4,
          Number.isFinite(push?.y)?push.y:4.2,Number.isFinite(push?.z)?push.z:-Math.cos(heading)*3.4);
        motor.velocity.y=Math.max(motor.velocity.y,launchPush.y);
      } else begin('hurt');
    }
    setDamage(playerHP ? `受到 ${Number(damage.toFixed(1))} 点伤害` : '角色倒下');
    return true;
  }

  function hitPlayer() {
    const heavy=weaponMode==='rapier'&&(npcStrikeCount+1)%3===0;
    const accepted=receiveDamage(patrolHome?10:npcDamage,npcMotor.position,{knockdown:heavy});
    if(accepted)npcStrikeCount++;
    return accepted;
  }

  function damageOpponent(target,damage,context) {
    if(encounterEnded||!target?.hp||typeof target.receiveDamage!=='function')return false;
    const accepted=target.receiveDamage(damage,context);
    if(accepted===false||typeof accepted==='number'&&accepted<=0)return false;
    const dealt=typeof accepted==='number'?accepted:damage;
    const name=target.name??target.actor?.name??target.id;
    const label=Number(dealt.toFixed(1));
    setDamage(target.hp?`${name}受到 ${label} 点伤害`:`${name}已击倒 · ${label} 点伤害`);
    return true;
  }

  function nearestTarget() {
    return targets.filter(target=>target.hp).sort((a,b)=>a.actor.position.distanceToSquared(motor.position)-b.actor.position.distanceToSquared(motor.position))[0];
  }

  function strike(spec,touched) {
    let accepted=0;
    for(const target of targets){
      if(!target.hp||touched?.has(target))continue;
      const p=opponents?target.actor.position:npcMotor.position;
      const dx=p.x-motor.position.x,dz=p.z-motor.position.z;
      const forward=dx*Math.sin(heading)+dz*Math.cos(heading),lateral=dx*Math.cos(heading)-dz*Math.sin(heading);
      const radius=target.hitRadius??0;
      const inRange=action.impact?Math.hypot(p.x-action.impact.x,p.z-action.impact.z)<=spec.width+radius:
        Math.hypot(Math.max(0,-.22-forward,forward-spec.range),Math.max(0,Math.abs(lateral)-spec.width))<=radius&&
        (!rapierAttacks[action.role]||Math.hypot(dx,dz)<=spec.range+radius);
      if(!inRange||Math.abs(p.y-motor.position.y)>1.05||!clearSight(motor.position,p))continue;
      // A window belongs to each individual target. Late arrivals can still
      // enter the swing, while contact during invulnerability consumes that hit.
      touched?.add(target);
      if(opponents){
        const skill=action.role,context={skill,lightning:skill==='skill-2',source:motor.position.clone(),heading};
        if(swordEnergy[skill])context.element=swordEnergy[skill].element;
        if(damageOpponent(target,spec.damage,context))accepted++;
      }else{
        damageNPC(spec.damage,spec===attacks.punch?.86:.32,{skill:action.role});accepted++;
      }
    }
    return accepted>0;
  }

  function damageNPC(damage,recovery,context){
    if(!npcHP)return;
    const before=npcHP;
    npcHP=Math.max(0,npcHP-damage);
    onImpact?.(describeImpact({skill:context?.skill,amount:before-npcHP,nominal:damage,
      from:motor.position,to:npcMotor.position,heading,killed:!npcHP,target:enemyName}));
    npcAggro=true;
    npcHitTimer=.25;
    npcPhase=npcHP?'recover':'dead';
    npcTimer=npcHP?recovery:0;
    setDamage(npcHP?enemyName+'受到 '+damage+' 点伤害':enemyName+'已击倒 · '+damage+' 点伤害');
  }

  function counterAt(spec,facing){
    return opponents?.some(target=>{
      if(!target.counterable||!target.hp)return false;
      const p=target.actor.position,dx=p.x-motor.position.x,dz=p.z-motor.position.z;
      const forward=dx*Math.sin(facing)+dz*Math.cos(facing);
      return forward>0&&Math.abs(dx*Math.cos(facing)-dz*Math.sin(facing))<spec.width+target.hitRadius&&
        Math.hypot(dx,dz)<=spec.range+target.hitRadius&&Math.abs(p.y-motor.position.y)<=1.05&&clearSight(motor.position,p);
    })??false;
  }

  // The HUD and the button use the very same overlap, facing and animation
  // gate. An early press may meet the pearl during the first 110ms of windup.
  function counterReady(yaw){
    if(!islandDuel||!playerHP||!motor.grounded||encounterEnded||constraints.locked||
       (mystic?.action&&!mystic.canRecover)||action&&dodgeWindow()!=='ready')return false;
    return counterAt(weaponMode==='rapier'?rapierAttacks['slash-1']:attacks.punch,yaw+Math.PI);
  }

  function attack(role,timedCounter=false,focus=null) {
    clearCombo();
    const spec=rapierAttacks[role]??attacks[role];
    let contact=0;
    if(timedCounter&&counterAt(spec,heading))contact=spec.hits?.[0][0]??spec.hit;
    if(!begin(role,contact?{startFraction:contact}:{}))return;
    action.elapsed=contact*action.duration;
    // Lock the turn before drawing the first trail. A rapier string uses
    // this heading for every blade, including the final outward cut.
    if(focus){
      const {kind,point}=focus;
      const gap=Math.hypot(point.x-motor.position.x,point.z-motor.position.z);
      if(gap>.01)heading=focus.heading;
      if(kind==='wrist'){
        action.wristStep=role.endsWith('1')?Math.min(.72,Math.max(0,gap-2.1)):-.36;
      }else if(kind==='spark'||kind==='tide'){
        action.riteAim=true;
        action.heart=true;
      }else{
        const blade=swordEnergy[role];
        const stride=blade?.57:.48;
        action.stride=Math.min(stride,Math.max(0,gap-1.45));
        if(kind==='ember'){
          if(blade){action.emberKey=focus.key;action.heart=true;}
          else action.aimPoint=new T.Vector3(point.x,motor.position.y,point.z);
        }
      }
    }
    action.anticipate=islandDuel&&timedCounter&&!contact&&(role==='punch'||role==='slash-1');
    if (skills.includes(role)) {
      let range = spec.range, effectHeading = heading;
      if (role === 'skill-3') {
        const candidate=nearestTarget(),at=candidate?.actor.position??npcMotor.position;
        const dx = at.x - motor.position.x, dz = at.z - motor.position.z;
        const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
        const lateral = dx * Math.cos(heading) - dz * Math.sin(heading);
        const distance = Math.hypot(dx, dz);
        if (candidate?.hp && forward > .2 && Math.abs(lateral) <= spec.width && distance <= range &&
            clearSight(motor.position, at)) {
          range = distance;
          effectHeading = Math.atan2(dx, dz);
        }
        action.impact = new T.Vector3(
          motor.position.x + range * Math.sin(effectHeading), motor.position.y,
          motor.position.z + range * Math.cos(effectHeading),
        );
      }
      action.heart=!action.aimPoint&&canReachHeart(role,motor.position,effectHeading,range,spec.width);
      if(!action.heart)effects.play(role, motor.position, effectHeading, range, spec.width, action.duration * spec.hit);
    }
  }

  function startDodge(direction,yaw){
    clearCombo();
    if(begin(`dodge-${direction}`,islandDuel?{voxelEcho:true}:undefined)){
      action.yaw=yaw;
      const dodge=dodges[direction];
      // Clear a 3.3 m final star from its centre with one committed step.
      action.dodgeDistance=islandDuel?3.75:weaponMode==='rapier'?dodge.rapier:dodge.unarmed;
      heading=yaw+Math.PI;
    }
  }

  function clearBufferedDodge(){
    if(action){action.bufferedDodge=null;action.guardInput=null;action.jumpQueued=false;}
  }

  function recoveryGate(){
    if(!islandDuel||!action)return Infinity;
    const first=rapierAttacks[action.role]?.hits[0][1]??attacks[action.role]?.hit;
    return first===undefined?Infinity:first*action.duration+.055-action.elapsed;
  }
  function dodgeWindow(){
    if(encounterEnded||!playerHP||!motor.grounded||constraints.locked||mystic?.action)return 'blocked';
    if(!action)return 'ready';
    if(action.bufferedDodge)return 'buffered';
    const role=action.role;
    // In the duel a committed sword cut can be traded for defence. Keep
    // released blades in flight, but surrender the rest of the combo.
    if(recoveryGate()<=0)return 'ready';
    const canBuffer=role==='hurt'||Object.hasOwn(attacks,role)||Object.hasOwn(rapierAttacks,role);
    return canBuffer&&action.end-action.elapsed<=(islandDuel?.2:dodgeBufferWindow)?'buffer':'blocked';
  }

  function choose(input, impulse, yaw) {
    if (!playerHP || !motor.grounded) return;
    // Remember a defensive tap just before the first blade leaves the hand.
    // It belongs to this action only. A hit/stun or weapon change discards it.
    const gate=recoveryGate();
    if(action?.guardInput&&(impulse.dodge||impulse.punch||impulse.skill||impulse.mystic))action.guardInput=null;
    if(gate<=0&&action.guardInput){
      const guard=action.guardInput;
      action.guardInput=null;
      if(guard.dodge||guard.punch&&counterReady(yaw))impulse=guard;
    }
    if(gate>0&&gate<=.165&&(impulse.dodge||impulse.punch&&counterAt(weaponMode==='rapier'?rapierAttacks['slash-1']:attacks.punch,yaw+Math.PI))){
      action.guardInput={dodge:impulse.dodge,punch:impulse.punch};
      queuedCombo=false;
      return;
    }
    if(impulse.dodge&&Object.hasOwn(dodges,impulse.dodge)){
      const window=dodgeWindow();
      if(window==='ready'){startDodge(impulse.dodge,yaw);return;}
      if(window==='buffer'){
        action.bufferedDodge={direction:impulse.dodge,yaw};
        queuedCombo=false;
        return;
      }
    }
    if(islandDuel&&!impulse.dodge){
      const early=action?.anticipate&&action.elapsed<=.11&&!action.bufferedDodge;
      if((impulse.punch&&counterReady(yaw))||
        (early&&counterAt(rapierAttacks[action.role]??attacks[action.role],yaw+Math.PI))){
        heading=yaw+Math.PI;
        attack(weaponMode==='rapier'?'slash-1':'punch',true);
        return;
      }
    }
    if (action) {
      if(!action.bufferedDodge && impulse.punch && (action.role === 'punch' || slashes.includes(action.role) && action.role !== 'slash-3'))queuedCombo = true;
      return;
    }
    if (impulse.skill) {
      attack(weaponMode==='rapier'?`rapier-skill-${impulse.skill}`:skills[impulse.skill - 1],false,quickTarget(impulse.skill,yaw));
    } else if (impulse.punch) {
      attack(comboUntil>time&&comboNext?comboNext:weaponMode==='rapier'?'slash-1':'punch',true);
    } else if (input.moveX || input.moveZ || impulse.jump)clearCombo();
  }

  function beforeMove(dt, input, impulse, yaw) {
    syncEquipment();
    if(encounterEnded)impulse={jump:impulse.jump,blockMystic:true};
    if(constraints.locked){
      mystic?.stop();
      if(!['hurt','knockdown','rise'].includes(action?.role))return {actionMove:{x:0,z:0,heading}};
      input={};impulse={};
    }
    if(constraints.abilityLocked)impulse={...impulse,mystic:null,skill:null,blockMystic:true};
    const spirit=islandSpirit?.()?.getState?.();
    const wrist=spirit?.wrist;
    if(islandDuel&&motor.grounded&&!constraints.locked){
      // Give an imminent hazard priority over an unreleased spell. Once
      // launched, the wave is independent and stays in flight on escape.
      const escape=impulse.jump||impulse.dodge;
      const danger=spirit?.surge?.jumpNow||wrist?.broken&&(wrist.stage==='windup'||wrist.stage==='sweep')||
        spirit?.circles?.some(m=>m.status==='warn'&&m.progress>.19&&
          Math.hypot(m.x-motor.position.x,m.z-motor.position.z)<=m.radius+.36);
      if(action&&/^(rapier-)?skill-[12]$/.test(action.role)){
        const gate=recoveryGate();
        if(impulse.dodge||impulse.punch||impulse.skill||impulse.mystic)action.jumpQueued=false;
        if(impulse.jump&&gate>0&&gate<=.17)action.jumpQueued=true;
        if((escape&&danger)||(impulse.jump||action.jumpQueued)&&gate<=0){
          const jump=impulse.jump||action.jumpQueued;
          if(skills.includes(action.role)&&!action.hit&&!action.heart)effects.clear();
          clearCombo();endAction();
          if(jump)impulse={jump:true,blockMystic:true};
        }
      }
      if(mystic?.action&&(mystic.canRecover&&(escape||impulse.punch&&counterReady(yaw))||
        escape&&danger&&mystic.action==='thunder')){
        mystic.stop();
        if(impulse.jump)impulse={jump:true,blockMystic:true};
      }
    }
    const castMove=mystic?.beforeMove(dt,input,impulse,yaw,
      playerHP>0&&motor.grounded&&!action&&!impulse.dodge&&!impulse.punch&&!impulse.skill&&!impulse.blockMystic);
    if(castMove){clearCombo();return castMove;}
    choose(input, impulse, yaw);
    if (!action) {
      const strength=Math.max(0,Math.min(1,constraints.speedMultiplier));
      const length=Math.max(1,Math.hypot(input.moveX||0,input.moveZ||0));
      const look=wrist?.stage==='bound'&&wrist.near?wrist.point:
        wrist&&wrist.stage!=='trace'?spirit.origin:null;
      const turn=look&&!input.moveX&&!input.moveZ&&!impulse.jump;
      return {...input,moveX:(input.moveX||0)/length*strength,moveZ:(input.moveZ||0)/length*strength,jump:impulse.jump,
        ...(turn&&{facing:Math.atan2(look.x-motor.position.x,look.z-motor.position.z)})};
    }
    const dodge = action.role.startsWith('dodge-') ? dodges[action.role.slice(6)] : null;
    let x = 0, z = 0;
    if (dodge) {
      let distance;
      if(islandDuel){
        const ease=t=>1-(1-Math.min(1,t/(action.duration*.69)))**1.65;
        distance=(ease(action.elapsed+dt)-ease(action.elapsed))*action.dodgeDistance;
      }else distance=travel(action,dt,.08,.72,action.dodgeDistance);
      // Match the pressed camera-relative direction while the clip faces its
      // local dodge direction, including moving backward without turning around.
      const angle = action.yaw;
      x = distance * (Math.cos(angle) * dodge.x - Math.sin(angle) * dodge.z);
      z = distance * (-Math.sin(angle) * dodge.x - Math.cos(angle) * dodge.z);
    } else if (action.wristStep!==undefined) {
      // Move the actual capsule with the planting foot. The motor handles
      // arena limits and collision, even at a slanted edge of the island.
      const distance=travel(action,dt,.035,action.wristStep>0?.19:.245,action.wristStep);
      x=Math.sin(heading)*distance;z=Math.cos(heading)*distance;
    } else if (action.stride) {
      const {role,elapsed,duration,stride}=action,markers=rapierAttacks[role]?.hits;
      const step=castStride(role,(elapsed+dt)/duration,markers)-castStride(role,elapsed/duration,markers);
      x=Math.sin(heading)*step*stride;z=Math.cos(heading)*step*stride;
      // Never pull the planted foot back into a warning just cleared.
      if(spirit?.circles?.some(mark=>mark.status==='warn'&&
        Math.hypot(motor.position.x+x-mark.x,motor.position.z+z-mark.z)<=mark.radius+.05&&
        Math.hypot(motor.position.x-mark.x,motor.position.z-mark.z)>mark.radius))x=z=0;
    } else if (action.role === 'knockdown') {
      const decay=Math.exp(-action.elapsed*5);
      x=launchPush.x*decay*dt;z=launchPush.z*decay*dt;
    } else if (action.role === 'hurt') {
      const fraction = travel(action, dt, .04, .56, 1);
      x = hurtPush.x * fraction;
      z = hurtPush.z * fraction;
    } else if (action.role === 'charged-punch') {
      const distance = travel(action, dt, chargedDash.start, chargedDash.end, chargedDash.distance);
      const sin = Math.sin(heading), cos = Math.cos(heading);
      const candidate=nearestTarget(),at=candidate?.actor.position??npcMotor.position;
      const dx = at.x - motor.position.x, dz = at.z - motor.position.z;
      const forward = dx * sin + dz * cos;
      const lateral = dx * cos - dz * sin;
      const nearTarget = candidate?.hp && forward >= 0 && Math.abs(lateral) < .48 &&
        Math.abs(at.y - motor.position.y) < .8;
      const step = nearTarget ? Math.min(distance, Math.max(0, forward - .6)) : distance;
      x = sin * step;
      z = cos * step;
    }
    return {actionMove: {x, z, heading, airborne:action.role==='knockdown'}};
  }

  function updateNPC(dt, active) {
    if(opponents)return;
    const position = npcMotor.position;
    const dx = motor.position.x - position.x, dz = motor.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    const height = Math.abs(motor.position.y - position.y);
    npcHitTimer = Math.max(0, npcHitTimer - dt);
    let speed = 0;
    if (active && npcHP && playerHP) {
      if (distance < (patrolHome?7:2) && height < 1 && clearSight(position, motor.position)) npcAggro = true;
      if (distance > 10 || position.distanceTo(home) > 9) npcAggro = false;
      npcTimer -= dt;
      if (npcPhase === 'windup' && npcTimer <= 0) {
        if (distance <= 1.85 && height < 1.05 && clearSight(position, motor.position)) hitPlayer();
        npcPhase = 'recover';
        npcTimer = patrolHome?1.45:.86;
      } else if (npcPhase === 'recover' && npcTimer <= 0) {
        npcPhase = 'idle';
      } else if (npcPhase === 'idle') {
        if (npcAggro && distance <= 1.65 && height < 1.05 && clearSight(position, motor.position)) {
          npcPhase = 'windup';
          npcTimer = patrolHome?1.0:.48;
        } else {
          const destination = npcAggro ? motor.position : home;
          const x = destination.x - position.x, z = destination.z - position.z;
          if (Math.hypot(x, z) > (npcAggro ? 1.35 : .18)) {
            const facing = Math.atan2(x, z);
            speed = npcMotor.update(dt, {moveX: 0, moveZ: 1}, facing - Math.PI).speed;
            npc.group.rotation.y = facing;
          }
        }
      }
      if (npcAggro) npc.group.rotation.y = Math.atan2(dx, dz);
    }
    npc.group.position.copy(position);
    if (!npcHP) npcFall = Math.min(1, npcFall + dt * 3);
    npc.rig.rotation.x = npcFall * -Math.PI / 2 - npcHitTimer * .45;
    npc.eyes.color.set(npcPhase === 'windup' ? '#ff581c' : '#ffc77a');
    for (const {arm, leg, side} of npc.limbs) {
      const swing = Math.sin(time * 13) * side * Math.min(.6, speed * .3);
      leg.rotation.x = swing;
      arm.rotation.x = npcPhase !== 'windup' ? -swing : side === 1 ? -1.25 : -.35;
    }
  }

  function update(dt, moving, active = true) {
    syncEquipment();
    time += dt;
    lastDamageTimer = Math.max(0, lastDamageTimer - dt);
    mystic?.update(dt,active);
    if (!action) heading = mystic?.action?mystic.heading:moving.heading;
    if (action && action.role !== 'death') {
      const previousElapsed=action.elapsed;
      action.elapsed += dt;
      const spec = rapierAttacks[action.role]??attacks[action.role];
      if(spec?.hits){
        spec.hits.forEach(([start,end,damage=spec.damage],index)=>{
          if(index===action.nextSwing && !encounterEnded && dt>0){
            const sound=getSwordAirCut(action.role,index);
            // The peak of the recording meets the first contact frame even
            // on a miss. An interrupted action discards all remaining cues.
            if(sound && action.elapsed>=start*action.duration-sound.peak/sound.rate){
              action.nextSwing++;
              if(action.elapsed<=end*action.duration+1/60)onSwordSwing?.(action.role,index);
            }
          }
          const melee=action.elapsed>=action.duration*start&&previousElapsed<=action.duration*end;
          const energy=swordEnergy[action.role];
          const marker=energy?.releases[index];
          // Start drawing when the original sword trail begins. Each energy
          // wave announces its actual release when the last section is drawn.
          const drawTime=energy?(avatar.getBladeTrailStart?.(action.role,marker)??marker):Infinity;
          const playbackRate=energy?(avatar.getAuthoredActionDuration?.(action.role)??action.duration)/action.duration:1;
          const drawAt=drawTime/playbackRate;
          const startDrawing=!encounterEnded&&previousElapsed<drawAt&&action.elapsed>=drawAt;
          if(!melee&&!startDrawing)return;
          let touched=action.hitTargets.get(index);
          if(!touched){
            touched=new Set();action.hitTargets.set(index,touched);
          }
          if(startDrawing){
            const sweep=avatar.getBladeSweep?.(action.role,drawTime,heading,motor.position);
            const blade=sweep??avatar.getBladePosition?.(bladePosition);
            const remainder=Math.min(dt,action.elapsed-drawAt);
            const showRelease=Boolean(sweep&&avatar.presentBladeRelease);
            if(projectiles.launch(action.role,heading,motor.position,blade,touched,damage,remainder,showRelease,playbackRate,index===spec.hits.length-1,action.series)){
              if(showRelease)avatar.presentBladeRelease(action.role,drawTime,remainder);
            }
          }
          if(melee&&!action.heart){
            const close=strike({...spec,damage},touched);
            if(!close&&!touched.size&&!action.hit&&action.role==='slash-3'){
              action.hit=true;
              if(canReachHeart(action.role,motor.position,heading,spec.range,spec.width)){
                const from=avatar.getBladePosition?.(bladePosition)??bladePosition.copy(motor.position).setY(motor.position.y+1);
                action.heart=islandSpirit().releaseArt(action.role,from,heading,true);
              }
            }
          }
        });
      } else if (spec && !action.hit && action.elapsed >= action.duration * spec.hit) {
        action.hit = true;
        if(action.heart){
          const from=castingHand?.getWorldPosition(bladePosition)??bladePosition.copy(motor.position);
          if(!castingHand)from.y+=1;
          action.heart=!!islandSpirit?.()?.releaseArt(action.role,from,heading);
        }
        if(islandDuel&&action.role==='skill-2')lightningSerial++;
        if(!action.heart&&!strike(spec)&&action.role==='charged-punch'&&
          canReachHeart(action.role,motor.position,heading,spec.range,spec.width)){
          const from=castingHand?.getWorldPosition(bladePosition)??bladePosition.copy(motor.position).setY(motor.position.y+1);
          action.heart=islandSpirit().releaseArt(action.role,from,heading,true);
        }
      }
      const chainReady=queuedCombo&&spec?.chain&&action.elapsed>=action.duration*spec.chain;
      if (!action.loop && (chainReady||action.elapsed>=action.end)) {
        const {role,reversed,bufferedDodge}=action;
        if(role==='knockdown'){
          if(motor.grounded){launchPush.set(0,0,0);begin('rise');}
        }else if(bufferedDodge&&dodgeWindow()==='buffered'){
          endAction();
          startDodge(bufferedDodge.direction,bufferedDodge.yaw);
        }else{
          const stage = meditation.indexOf(role);
          if (stage !== -1) {
            const next = stage + (reversed ? -1 : 1);
            if (!meditation[next]) endAction();
            else begin(meditation[next], {reverse: reversed, loop: !reversed && next === 2});
          } else if (queuedCombo && (role==='punch'||slashes.includes(role)&&role!=='slash-3')) {
            attack(role==='punch'?'charged-punch':slashes[slashes.indexOf(role)+1]);
            // The mixer advances the newly queued clip later in this same frame.
            action.elapsed = dt;
          } else {
            if(!encounterEnded&&(role==='punch'||slashes.includes(role)&&role!=='slash-3')){
              comboUntil=time+comboWindow;
              comboNext=role==='punch'?'charged-punch':slashes[slashes.indexOf(role)+1];
            }else clearCombo();
            endAction();
          }
        }
      }
    }
    projectiles.update(dt);
    updateNPC(dt, active);
    effects.update(dt);
    return heading;
  }

  function getState() {
    const selected=opponents?nearestTarget():dummyTarget;
    return {
      role: action?.role ?? mystic?.action ?? null,
      mystic: mystic?.state??null,
      reversed: action?.reversed ?? false,
      playerHP, maxPlayerHP, npcHP:opponents?targets.reduce((sum,target)=>sum+target.hp,0):npcHP,
      maxNpcHP:opponents?targets.reduce((sum,target)=>sum+(target.maxHP??target.hp),0):maxNpcHP,
      npcPhase:opponents?(selected?.state??(selected?'active':'dead')):npcPhase,
      npcPosition:(selected?.actor.position??npcMotor.position).toArray(),
      heading, zone: zone.toArray(), zoneDistance: zoneDistance(), canMeditate: canMeditate(),
      weapon:weaponMode,
      dodgeWindow:dodgeWindow(),
      comboReady:!encounterEnded&&(action?.role==='punch'||slashes.includes(action?.role)&&action.role!=='slash-3'||comboUntil>time),
      comboNext:encounterEnded?null:action?.role==='punch'?'charged-punch':
        slashes.includes(action?.role)?slashes[slashes.indexOf(action.role)+1]??null:comboNext,
      npcHeavyAttack:!opponents&&npcPhase==='windup'&&weaponMode==='rapier'&&(npcStrikeCount+1)%3===0,
      feedback: lastDamageTimer > 0 ? lastDamage : '',
    };
  }

  function setConstraints(value={}) {
    const wasLocked=constraints.locked;
    constraints={speedMultiplier:1,abilityLocked:false,locked:false,dodgeWindowMultiplier:1,...value};
    if(!Number.isFinite(constraints.speedMultiplier))constraints.speedMultiplier=1;
    if(!Number.isFinite(constraints.dodgeWindowMultiplier))constraints.dodgeWindowMultiplier=1;
    if(constraints.locked&&!wasLocked){
      mystic?.stop();clearCombo();
      clearBufferedDodge();
      if(action&&!['hurt','death','knockdown','rise'].includes(action.role))endAction();
    }
  }

  return {beforeMove,update,meditate,reset,finishEncounter,getState,canChangeEquipment,
    get playerHP(){return playerHP;},get maxPlayerHP(){return maxPlayerHP;},
    receiveDamage,isInvulnerable,clearBufferedDodge,counterReady,quickTarget,
    get lightningSerial(){return lightningSerial;},
    setConstraints,
    afterAvatar(yaw,active){mystic?.afterAvatar(yaw,active);},
    interruptMystic(){mystic?.stop();},
    disposeEffects(){effects.dispose?.();},
    clearSceneEffects(){mystic?.stop();projectiles.clear();if(rapierAttacks[action?.role]){clearCombo();endAction();}},
    // Read-only animation data for the island renderer. Keep its accents on
    // the authored contact markers, including the separate hits of a combo.
    get recoveryLeft(){
      if(action)return Math.max(0,action.end-action.elapsed);
      const cast=mystic?.presentation;
      return cast?Math.max(0,cast.duration-cast.age):Infinity;
    },
    get presentation(){
      if(!action)return mystic?.presentation??null;
      const {role,elapsed:age,duration}=action;
      const spec=rapierAttacks[role]??attacks[role];
      const markers=spec?.hits;
      const marker=markers?.find(([,end])=>end*duration>=age)??markers?.at(-1);
      return {role,age,duration,heading,contact:(marker?.[0]??spec?.hit??.35)*duration,
        range:spec?.range,width:spec?.width,impact:(action.aimPoint??action.impact)?.clone(),heart:action.heart};
    },
    get skillAiming(){return mystic?.aiming??null;},
  };
}
