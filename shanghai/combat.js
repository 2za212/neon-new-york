import * as T from './spatial.js';import {Pose} from './spatial.js';import {createMotor,cameraClearance} from './motor.js';import {createMysticSkills} from './skills.js';
const attacks = {
  'slash-1':{damage:13,range:2.8,width:1.15,hit:.34},
  'slash-2':{damage:17,range:2.9,width:1.24,hit:.36},
  'slash-3':{damage:23,range:3,width:1.36,hit:.40},
  punch: {damage: 12, range: 1.7, width: .78, hit: .43},
  'charged-punch': {damage: 28, range: 2.0, width: .9, hit: 19 / 30},
  'skill-1': {damage: 24, range: 5, width: 1.1, hit: .57},
  'skill-2': {damage: 32, range: 7, width: .95, hit: .56},
  'skill-3': {damage: 40, range: 6.5, width: 2.4, hit: .67},
};
const dodges = {
  forward: [0, 1, 1.25], left: [-1, 0, 1.05],
  right: [1, 0, 1.05], back: [0, -1, 1.15],
};
const skills = ['skill-1', 'skill-2', 'skill-3'];
const meditation = ['meditate-enter', 'meditate-rise', 'meditate-idle'];
const maxPlayerHP = 100;
const npcDamage = 16;
const comboWindow = .55;
// In A_Attack2 the pushing foot and punching arm release together here.
const chargedDash = {start: 17 / 30, end: 20 / 30, distance: 2.5};

export function hasCombatClips(avatar) {
  return [...Object.keys(attacks), ...Object.keys(dodges).map(direction => `dodge-${direction}`),
    ...meditation, 'hurt', 'death'].every(role => avatar.getActionDuration(role) > 0);
}

function createDummy(scene,patrol){return scene.dummy(patrol)}
function travel(action, dt, from, to, meters) {
  const phase = time => T.MathUtils.clamp((time / action.duration - from) / (to - from), 0, 1);
  return meters * (phase(action.elapsed + dt) - phase(action.elapsed));
}

export function createCombat({scene, world, motor, avatar, effects, patrolHome, mysticContext}) {
  const home = patrolHome || world.spawn.clone().add(new T.Vector3(0, 0, -3.6));
  const maxNpcHP=patrolHome?96:200, enemyName=patrolHome?'巡检机':'傀儡';
  let npcAltitude=0,allyTimer=0,beamTime=0,slashIndex=0,slashExpiry=0;
  const npcMotor=createMotor({...world,ground:()=>npcAltitude},home,2.25);
  const ally=scene.officer();ally.name='巡航支援队友';ally.scale.setScalar(.92);scene.add(ally);
  const weapon=scene.weapon();scene.add(weapon);let wrist;
  avatar.group.traverse(o=>{if(o.isBone&&o.name==='hand_r')wrist=o;});
  const trace=scene.trace();
  scene.add(trace);trace.visible=false;
  const muzzle=new T.Vector3(),impact=new T.Vector3(),wing=new T.Vector3();
  const npc = createDummy(scene,!!patrolHome);
  const zone = world.spawn.clone().add(new T.Vector3(-2.8, 0, 2.6));
  zone.y = motor.groundAt(zone.x, zone.z, world.spawn.y + .45);
  const zoneRadius = 1.25;
  const circle=new Pose();
  circle.name = '打坐区';
  circle.rotation.x = -Math.PI / 2;
  circle.position.copy(zone).y += .028;
  circle.userData.excludeFromAO = true;
  scene.add(circle);
  circle.visible=!patrolHome;
  const rayFrom = new T.Vector3(), rayTo = new T.Vector3();
  const wallColliders = world.cameraColliders || world.colliders;
  const vitals=mysticContext.session;let action, time, npcPhase, npcTimer, npcAggro, npcHitTimer, npcFall;
  let pendingCast=null,dodgeCasts=0;
  let comboUntil, queuedCombo, heading, lastDamage, lastDamageTimer;

  const mystic=mysticContext&&createMysticSkills({scene,world,motor,avatar,...mysticContext,
    enemy:{id:'enemy',actor:npc.group,rig:npc.rig,get hp(){return vitals.npcHP;}},
    hit:damage=>damageNPC(damage,.42),feedback:setDamage,
  });

  function reset() {
    pendingCast=null;dodgeCasts=0;mystic?.stop();npcAltitude=0;allyTimer=2.8;beamTime=0;trace.visible=false;slashIndex=0;slashExpiry=0;
    ally.position.copy(motor.position);ally.position.x-=1.7;
    action = null;
    time = comboUntil = npcTimer = npcHitTimer = npcFall = lastDamageTimer = 0;
    heading = Math.PI;
    vitals.reset(maxPlayerHP,maxNpcHP);
    npcPhase = 'idle';
    npcAggro = queuedCombo = false;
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

  function zoneDistance() {
    return Math.hypot(motor.position.x - zone.x, motor.position.z - zone.z);
  }

  function canMeditate() {
    return !patrolHome && zoneDistance() <= zoneRadius && motor.grounded && Math.abs(motor.position.y - zone.y) < .3;
  }

  function begin(role, options = {}) {
    const duration = avatar.getActionDuration(role);
    if (!duration || !avatar.playAction(role, options)) return false;
    const span = options.startFraction ?? (options.reverse ? 1 : 0);
    action = {role, duration, elapsed: 0, end: options.reverse ? span * duration : duration,
      reversed: Boolean(options.reverse), loop: Boolean(options.loop), hit: false};
    return true;
  }

  function endAction() {
    action = null;
    avatar.clearAction();
  }

  function meditate() {
    if (vitals.playerHP <= 0) return true;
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
      comboUntil = 0;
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

  function hitPlayer() {
    if (!vitals.playerHP || (action?.role.startsWith('dodge-') && action.elapsed / action.duration < .76)) return;
    pendingCast=null;if(mystic?.action)mystic.stop();
    if (skills.includes(action?.role) && !action.hit) effects.clear();
    const damage=patrolHome?10:npcDamage;
    vitals.hurtPlayer(damage);
    comboUntil = 0;
    queuedCombo = false;
    heading = Math.atan2(npcMotor.position.x - motor.position.x, npcMotor.position.z - motor.position.z);
    begin(vitals.playerHP ? 'hurt' : 'death', {hold: !vitals.playerHP});
    setDamage(vitals.playerHP ? `受到 ${damage} 点伤害` : '角色倒下');
  }

  function strike(spec) {
    if (!vitals.npcHP) return;
    const dx = npcMotor.position.x - motor.position.x, dz = npcMotor.position.z - motor.position.z;
    const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
    const lateral = dx * Math.cos(heading) - dz * Math.sin(heading);
    const impact = action.impact;
    const inRange = impact
      ? Math.hypot(npcMotor.position.x - impact.x, npcMotor.position.z - impact.z) <= spec.width
      : forward >= -.22 && forward <= spec.range && Math.abs(lateral) <= spec.width;
    if (!inRange || Math.abs(npcMotor.position.y - motor.position.y) > 1.05 ||
        !clearSight(motor.position, npcMotor.position)) return;
    damageNPC(spec.damage,spec===attacks.punch?.86:.32);
  }

  function damageNPC(damage,recovery){
    if(!vitals.npcHP)return;
    vitals.hitEnemy(damage);
    npcAggro=true;
    npcHitTimer=.25;
    npcPhase=vitals.npcHP?'recover':'dead';
    npcTimer=vitals.npcHP?recovery:0;
    setDamage(vitals.npcHP?enemyName+'受到 '+damage+' 点伤害':enemyName+'已击倒 · '+damage+' 点伤害');
  }

  function attack(role) {
    queuedCombo = false;
    comboUntil = 0;
    if (!begin(role)) return;
    if (skills.includes(role)) {
      const spec = attacks[role];
      let range = spec.range, effectHeading = heading;
      if (role === 'skill-3') {
        const dx = npcMotor.position.x - motor.position.x, dz = npcMotor.position.z - motor.position.z;
        const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
        const lateral = dx * Math.cos(heading) - dz * Math.sin(heading);
        const distance = Math.hypot(dx, dz);
        if (vitals.npcHP && forward > .2 && Math.abs(lateral) <= spec.width && distance <= range &&
            clearSight(motor.position, npcMotor.position)) {
          range = distance;
          effectHeading = Math.atan2(dx, dz);
        }
        action.impact = new T.Vector3(
          motor.position.x + range * Math.sin(effectHeading), motor.position.y,
          motor.position.z + range * Math.cos(effectHeading),
        );
      }
      effects.play(role, motor.position, effectHeading, range, spec.width, action.duration * spec.hit);
    }
  }

  function choose(input, impulse, yaw) {
    if (!vitals.playerHP || !motor.grounded) return;
    if (action) {
      if ((action.role==='punch'&&impulse.punch)||(action.role.startsWith('slash-')&&impulse.slash))queuedCombo=true;
      return;
    }
    if (impulse.dodge) {
      comboUntil = 0;
      if (begin(`dodge-${impulse.dodge}`)) {
        action.yaw = yaw;
        heading = yaw + Math.PI;
      }
    } else if(impulse.slash){
      if(time>slashExpiry)slashIndex=0;
      attack('slash-'+(1+slashIndex));heading=yaw+Math.PI;
    } else if (impulse.skill) {
      attack(skills[impulse.skill - 1]);
    } else if (impulse.punch) {
      attack(comboUntil > time ? 'charged-punch' : 'punch');
    } else if (input.moveX || input.moveZ || impulse.jump) comboUntil = 0;
  }

  function beforeMove(dt, input, impulse, yaw) {
    const dodging=action?.role.startsWith('dodge-');
    if(dodging&&impulse.mystic&&action.duration-action.elapsed<=.24){
      pendingCast={request:{...impulse.mystic},yaw};
    }
    const recovery=!action&&pendingCast;
    if(recovery)pendingCast=null;
    const castInput=recovery&&!impulse.mystic?{...impulse,mystic:recovery.request}:impulse;
    const castMove=mystic?.beforeMove(dt,input,castInput,castInput!==impulse?recovery.yaw:yaw,
      vitals.playerHP>0&&motor.grounded&&!action&&!impulse.dodge&&!impulse.blockMystic&&(recovery||(!impulse.slash&&!impulse.punch&&!impulse.skill)));
    if(castMove){if(castInput!==impulse)dodgeCasts++;return castMove;}
    choose(input, impulse, yaw);
    if (!action) return {...input, jump: impulse.jump};
    const dodge = action.role.startsWith('dodge-') ? dodges[action.role.slice(6)] : null;
    let x = 0, z = 0;
    if (dodge) {
      const distance = travel(action, dt, .08, .72, dodge[2]);
      // Match the pressed camera-relative direction while the clip faces its
      // local dodge direction, including moving backward without turning around.
      const angle = action.yaw;
      x = distance * (Math.cos(angle) * dodge[0] - Math.sin(angle) * dodge[1]);
      z = distance * (-Math.sin(angle) * dodge[0] - Math.cos(angle) * dodge[1]);
    } else if (action.role === 'hurt') {
      const distance = travel(action, dt, .04, .56, .55);
      x = -Math.sin(heading) * distance;
      z = -Math.cos(heading) * distance;
    } else if (action.role === 'charged-punch') {
      const distance = travel(action, dt, chargedDash.start, chargedDash.end, chargedDash.distance);
      const sin = Math.sin(heading), cos = Math.cos(heading);
      const dx = npcMotor.position.x - motor.position.x, dz = npcMotor.position.z - motor.position.z;
      const forward = dx * sin + dz * cos;
      const lateral = dx * cos - dz * sin;
      const nearTarget = vitals.npcHP && forward >= 0 && Math.abs(lateral) < .48 &&
        Math.abs(npcMotor.position.y - motor.position.y) < .8;
      const step = nearTarget ? Math.min(distance, Math.max(0, forward - .6)) : distance;
      x = sin * step;
      z = cos * step;
    }
    return {actionMove: {x, z, heading}};
  }

  function updateNPC(dt, active) {
    const position = npcMotor.position;
    const dx = motor.position.x - position.x, dz = motor.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    const height = Math.abs(motor.position.y - position.y);
    npcHitTimer = Math.max(0, npcHitTimer - dt);
    let speed = 0;
    if (active && vitals.npcHP && vitals.playerHP) {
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
    if (!vitals.npcHP) npcFall = Math.min(1, npcFall + dt * 3);
    npc.rig.rotation.x = npcFall * -Math.PI / 2 - npcHitTimer * .45;
    npc.signal?.(npcPhase==='windup',1-npcTimer/(patrolHome?1:.48));
    npc.eyes.color.set(npcPhase === 'windup' ? '#ff581c' : '#ffc77a');
    for (const {arm, leg, side} of npc.limbs) {
      const swing = Math.sin(time * 13) * side * Math.min(.6, speed * .3);
      leg.rotation.x = swing;
      arm.rotation.x = npcPhase !== 'windup' ? -swing : side === 1 ? -1.25 : -.35;
    }
  }

  function update(dt, moving, active = true) {
    time += dt;
    lastDamageTimer = Math.max(0, lastDamageTimer - dt);
    mystic?.update(dt,active);
    if (!action) heading = mystic?.action?mystic.heading:moving.heading;
    if (action && action.role !== 'death') {
      action.elapsed += dt;
      const spec = attacks[action.role];
      if (spec && !action.hit && action.elapsed >= action.duration * spec.hit) {
        action.hit = true;
        strike(spec);
      }
      if (!action.loop && action.elapsed >= action.end) {
        const {role, reversed} = action;
        const stage = meditation.indexOf(role);
        if (stage !== -1) {
          const next = stage + (reversed ? -1 : 1);
          if (!meditation[next]) endAction();
          else begin(meditation[next], {reverse: reversed, loop: !reversed && next === 2});
        } else if(role.startsWith('slash-')){
          slashIndex=(Number(role.at(-1)))%3;slashExpiry=time+.53;
          if(queuedCombo){attack('slash-'+(1+slashIndex));}else endAction();
        } else if (role === 'punch' && queuedCombo) {
          attack('charged-punch');
          // The mixer advances the newly queued clip later in this same frame.
          action.elapsed = dt;
        } else {
          if (role === 'punch') comboUntil = time + comboWindow;
          endAction();
        }
      }
    }
    npcAltitude+=T.MathUtils.clamp(motor.position.y-npcAltitude,-3.0*dt,3.0*dt);
    updateNPC(dt,active);
    if(!npcMotor.grounded||Math.abs(npcAltitude-npcMotor.position.y)>.01)
      npcMotor.update(dt,{moveX:0,moveZ:0},0);
    wing.copy(motor.position);wing.x-=1.75;wing.z-=.70;wing.y+=.22;
    ally.position.lerp(wing,1-Math.exp(-4*dt));ally.lookAt(npcMotor.position.x,ally.position.y,npcMotor.position.z);
    allyTimer-=dt;beamTime-=dt;
    if(active&&npcAggro&&vitals.playerHP&&vitals.npcHP&&allyTimer<=0&&ally.position.distanceTo(npcMotor.position)<7){
      allyTimer=3.0;beamTime=.17;muzzle.copy(ally.position);muzzle.y+=1.05;impact.copy(npcMotor.position);impact.y+=.95;
      trace.position.lerpVectors(muzzle,impact,.5);trace.scale.z=muzzle.distanceTo(impact);trace.lookAt(impact);damageNPC(5,.18);
    }
    trace.visible=beamTime>0;
    effects.update(dt);
    return heading;
  }

  function getState() {
    return {
      role: action?.role ?? mystic?.action ?? null,
      mystic: mystic?.state??null,
      reversed: action?.reversed ?? false,
      playerHP:vitals.playerHP, maxPlayerHP, npcHP:vitals.npcHP, maxNpcHP,
      dodgeCasts,dodgeRemaining:action?.role.startsWith('dodge-')?action.duration-action.elapsed:0,npcPhase, npcPosition: npcMotor.position.toArray(),
      heading, zone: zone.toArray(), zoneDistance: zoneDistance(), canMeditate: canMeditate(),
      comboReady: action?.role === 'punch' || comboUntil > time,
      feedback: lastDamageTimer > 0 ? lastDamage : '',
    };
  }

  return {beforeMove,update,meditate,reset,getState,
    afterAvatar(yaw,active){
      mystic?.afterAvatar(yaw,active);
      if(wrist){avatar.group.updateMatrixWorld(true);wrist.getWorldPosition(weapon.position);weapon.rotation.set(-1,yaw,0);}
    },
    clearInput(){pendingCast=null;},
    get cameraOpponent(){return vitals.npcHP?npcMotor.position:null;},
    interruptMystic(){pendingCast=null;mystic?.stop();},
    get skillAiming(){return mystic?.aiming??null;},
  };
}
