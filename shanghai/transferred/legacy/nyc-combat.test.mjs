import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Group, MathUtils, PerspectiveCamera, Scene, Vector3} from 'three';
import {createCombat} from './nyc-combat.js';
import {createSwordProjectiles, swordEnergy} from './nyc-sword-projectiles.js';
import {createMotor} from './nyc-motor.js';
import {createEquipment} from './nyc-equipment.js';
import {createEnemyAgent} from './enemy-system/ai.js';
import {getDungeonEnemyDefinition} from './enemy-system/definitions.js';

const dt = 1 / 60;
const still = {moveX: 0, moveZ: 0, sprint: false};
const durations = {
  'dodge-forward': .667, 'dodge-left': .667, 'dodge-right': .667, 'dodge-back': .667,
  punch: .864, 'charged-punch': 1.033, hurt: .733, death: 1.5,
  'skill-1': 1.433, 'skill-2': 1.017, 'skill-3': 3.25,
  'meditate-enter': 1.7, 'meditate-rise': 2.6, 'meditate-idle': 3.333,
  'slash-1':1.6,'slash-2':1.566667,'slash-3':1.6,
  'rapier-skill-1':2.466667,'rapier-skill-2':2.8,'rapier-skill-3':3.333333,
  knockdown:1.5,rise:1.233333,
};

function setup(colliders = [], patrolHome, mystic = false, opponents, assets = {}, feedback = {}) {
  const scene = new Scene();
  const world = {
    spawn: new Vector3(),
    bounds: {minX: -25, maxX: 25, minZ: -25, maxZ: 25},
    colliders,
  };
  const motor = createMotor(world, world.spawn);
  const played = [];
  let clip;
  const avatar = {
    group:new Group(),
    getActionDuration: role => durations[role] ?? null,
    getActionProgress: role => clip?.role === role ? clip.progress : null,
    playAction(role, options) {
      played.push({role, ...options});
      clip = {...options, role, progress: options.startFraction ?? (options.reverse ? 1 : 0)};
      return true;
    },
    clearAction() { clip = null; },
    update() {
      if (!clip) return;
      const next = clip.progress + dt / durations[clip.role] * (clip.reverse ? -1 : 1);
      clip.progress = clip.loop ? MathUtils.euclideanModulo(next, 1) : MathUtils.clamp(next, 0, 1);
    },
  };
  const visuals = [];
  const effectDetails = [];
  const effects = {
    play(role,position,heading,range,width,impactTime) { visuals.push(role);effectDetails.push({role,range,width,impactTime}); },
    update() {},
    clear() { visuals.length = 0; },
  };
  const mysticContext=mystic?{camera:new PerspectiveCamera(),assets}:undefined;
  let combat;
  const equipment=createEquipment({canChange:()=>combat?.canChangeEquipment()??true,apply:()=>true});
  combat = createCombat({scene,world,motor,avatar,effects,patrolHome,mysticContext,opponents,equipment,...feedback});

  function step(impulse = {}, {input = still, yaw = 0, npc = false} = {}) {
    const movement = combat.beforeMove(dt, input, impulse, yaw);
    const moving = motor.update(dt, movement, yaw);
    const heading = combat.update(dt, moving, npc);
    avatar.update();
    return heading;
  }

  function advance(seconds, options) {
    for (let frame = 0; frame < Math.ceil(seconds / dt); frame++) step({}, options);
  }

  function until(predicate, options, maxFrames = 650) {
    for (let frame = 0; frame < maxFrames; frame++) {
      if (predicate(combat.getState())) return;
      step({}, options);
    }
    assert.fail('Combat did not reach the expected state.');
  }

  return {combat,equipment,avatar,motor,played,visuals,effectDetails,step,advance,until,scene};
}

function opponent(id,x,z,hp=100){
  const actor=new Group(),rig=new Group(),hits=[];actor.name=id;actor.position.set(x,0,z);actor.add(rig);
  return {id,actor,rig,hits,maxHP:hp,get hp(){return hp;},receiveDamage(damage,context){
    if(hp<=0)return false;hits.push({damage,context});hp=Math.max(0,hp-damage);return true;
  }};
}

test('ending a dungeon preserves the final swing, drops queued combat and allows walking and a fresh retry',()=>{
  const target=opponent('rat',0,-1);
  const {equipment,combat,motor,played,step,advance}=setup([],undefined,true,[target]);
  equipment.setWeapon('rapier');
  step({punch:true});step({punch:true});
  assert.equal(combat.getState().role,'slash-1');
  combat.finishEncounter();
  assert.equal(combat.getState().role,'slash-1');
  assert.equal(combat.getState().comboReady,false);
  assert.equal(combat.getState().comboNext,null);
  advance(2,{npc:true});
  assert.equal(combat.getState().role,null);
  assert.equal(target.hits.length,0);
  assert.deepEqual(played.map(c=>c.role),['slash-1']);
  assert.equal(combat.receiveDamage(9,target.actor.position),false);
  const start=motor.position.clone();
  for(const input of [{skill:1},{punch:true},{dodge:'right'},{mystic:{id:'thunder'}}]){
    step(input,{input:{moveX:1,moveZ:0},npc:true});
    assert.equal(combat.getState().role,null);
  }
  assert.ok(motor.position.distanceTo(start)>0);
  combat.reset();
  step({punch:true});
  assert.equal(combat.getState().role,'slash-1');
});

test('settling defeat cancels a pending dodge and retains the death pose',()=>{
  const {combat,equipment,played,step,advance}=setup([],undefined,true,[]);
  equipment.setWeapon('rapier');step({punch:true});advance(.62);step({dodge:'left'});
  assert.equal(combat.receiveDamage(100,{x:0,z:2}),true);
  combat.finishEncounter();
  for(let i=0;i<120;i++)step({dodge:'right',skill:2},{npc:true});
  assert.equal(combat.getState().role,'death');
  assert.ok(!played.some(c=>c.role.startsWith('dodge')));
});

test('pump patrol stays at its post beyond sight, approaches from range and resets at that post', () => {
  const post=new Vector3(0,0,-12);
  const {combat,motor,advance}=setup([],post);
  advance(.8,{npc:true});
  assert.deepEqual(combat.getState().npcPosition,post.toArray());
  motor.position.z=-6;
  advance(.8,{npc:true});
  assert.ok(combat.getState().npcPosition[2]>post.z+.5);
  combat.reset();
  assert.deepEqual(combat.getState().npcPosition,post.toArray());
  assert.equal(combat.getState().npcHP,96);
  motor.position.fromArray(combat.getState().zone);
  assert.equal(combat.meditate(),false);
});

test('four dodges travel their weapon-specific distance once in the pressed camera direction', () => {
  const directions=[
    ['forward','x',-1,1.45,2.90],['left','z',1,1.22,2.90],
    ['right','z',-1,1.22,2.90],['back','x',1,1.33,2.30],
  ];
  for(const weapon of [null,'rapier'])for(const [dodge,axis,sign,unarmed,armed] of directions){
    const {combat, equipment, motor, played, step, advance} = setup();
    equipment.setWeapon(weapon);
    const options = {yaw: Math.PI / 2};
    step({dodge}, options);
    assert.equal(combat.getState().role, `dodge-${dodge}`);
    advance(1, {yaw: options.yaw + .6});
    assert.equal(combat.getState().role, null);
    assert.deepEqual(played.map(clip => clip.role), [`dodge-${dodge}`]);
    assert.ok(Math.abs(motor.position[axis]-sign*(weapon?armed:unarmed))<1e-8,dodge);
    assert.ok(Math.abs(motor.position[axis === 'x' ? 'z' : 'x']) < 1e-8, dodge);
    const finalPosition = motor.position.clone();
    advance(.4, options);
    assert.deepEqual(motor.position.toArray(), finalPosition.toArray());
  }
});

test('the longer sword dodge stops before a thin wall with the player capsule intact',()=>{
  const wall=new Box3(new Vector3(.95,0,-2),new Vector3(1.01,3,2));
  const {combat,equipment,motor,step,advance}=setup([wall]);
  equipment.setWeapon('rapier');step({dodge:'right'});advance(1);
  assert.ok(motor.position.x>.5 && motor.position.x<=wall.min.x-motor.radius+1e-6);
  assert.equal(combat.getState().role,null);
});

test('one dodge tapped just before a sword recovery ends starts exactly once after recovery',()=>{
  const {combat,equipment,step,advance,played,motor}=setup([],undefined,true,[]);
  equipment.setWeapon('rapier');step({punch:true});
  advance(38*dt); // Clip clock .650s; this slash recovers at .720s.
  step({dodge:'right'},{yaw:Math.PI/2});
  assert.equal(combat.getState().role,'slash-1');
  assert.equal(combat.isInvulnerable(),false);
  advance(3*dt);assert.equal(combat.getState().role,'slash-1');
  step();assert.equal(combat.getState().role,'dodge-right');
  assert.equal(combat.isInvulnerable(),true);
  advance(1);
  assert.deepEqual(played.map(a=>a.role),['slash-1','dodge-right']);
  assert.ok(Math.abs(motor.position.x)<1e-8);
  assert.ok(Math.abs(motor.position.z+2.9)<1e-8);
});

test('a committed sword dodge locks its direction, cannot chain itself and loses its buffer when input is cleared',()=>{
  for(const cancel of [false,true]){
    const {combat,equipment,played,step,advance}=setup();
    equipment.setWeapon('rapier');
    assert.equal(combat.getState().dodgeWindow,'ready');
    step({punch:true});assert.equal(combat.getState().dodgeWindow,'blocked');
    advance(38*dt);assert.equal(combat.getState().dodgeWindow,'buffer');
    step({dodge:'left',punch:true});step({dodge:'right'});
    assert.equal(combat.getState().dodgeWindow,'buffered');
    if(cancel)combat.clearBufferedDodge();
    advance(.14);
    if(!cancel){
      assert.equal(combat.getState().role,'dodge-left');
      assert.equal(combat.getState().dodgeWindow,'blocked');
      advance(.5);step({dodge:'back'});advance(.3);
    }
    assert.deepEqual(played.map(a=>a.role),cancel?['slash-1']:['slash-1','dodge-left']);
    assert.equal(combat.getState().dodgeWindow,'ready');
  }
});

test('sword dodge needs living grounded control, has priority over attacks and cannot be stored during incapacitation',()=>{
  const {combat,equipment,played,step,advance}=setup();
  equipment.setWeapon('rapier');
  step({jump:true});assert.equal(combat.getState().dodgeWindow,'blocked');
  step({dodge:'left'});advance(1);
  combat.receiveDamage(3,{x:2,z:5},{knockdown:true});step({dodge:'forward'});
  assert.equal(combat.getState().dodgeWindow,'blocked');
  advance(1.6);assert.equal(combat.getState().role,'rise');
  step({dodge:'back'});advance(1.4);
  combat.setConstraints({locked:true});step({dodge:'forward'});
  assert.equal(combat.getState().dodgeWindow,'blocked');
  combat.setConstraints();step({dodge:'right',skill:1,jump:true,punch:true});
  assert.deepEqual(played.map(a=>a.role),['knockdown','rise','dodge-right']);
  advance(1);combat.receiveDamage(100,{x:0,z:1});step({dodge:'left'});
  assert.equal(combat.getState().dodgeWindow,'blocked');assert.equal(combat.getState().role,'death');
});

test('a late dodge from hit recovery works once, while early, interrupted and locked inputs expire',()=>{
  for(const scenario of ['late','early','interrupted','locked','reset']){
    const {combat,step,advance,played}=setup([],undefined,true,[]);
    combat.receiveDamage(5,{x:3,z:0});
    advance(scenario==='early'?.35:.65);
    step({dodge:'left'});
    if(scenario==='interrupted')combat.receiveDamage(5,{x:3,z:0});
    if(scenario==='locked'){combat.setConstraints({locked:true});step();combat.setConstraints();}
    if(scenario==='reset')combat.reset();
    advance(1.8);
    assert.equal(played.filter(a=>a.role==='dodge-left').length,scenario==='late'?1:0,scenario);
  }
});

test('a single punch hits once after startup and leaves the player in place', () => {
  const {combat, motor, played, step, advance} = setup();
  motor.position.z = -2;
  step({punch: true});
  assert.equal(combat.getState().role, 'punch');
  assert.equal(combat.getState().npcHP, 200);
  advance(.5);
  assert.equal(combat.getState().npcHP, 188);
  advance(1);
  assert.equal(combat.getState().npcHP, 188);
  assert.equal(combat.getState().role, null);
  assert.deepEqual(played.map(clip => clip.role), ['punch']);
  assert.equal(motor.position.z, -2);
});

test('a second click queues a charged punch and step during the first swing', () => {
  const {combat, motor, played, step, advance, until} = setup();
  motor.position.z = -2;
  step({punch: true});
  advance(.2);
  step({punch: true});
  assert.equal(combat.getState().role, 'punch');
  until(state => state.role === 'charged-punch');
  assert.equal(motor.position.z, -2);
  advance(1.25);
  assert.ok(motor.position.z < -2.5);
  assert.ok(combat.getState().npcPosition[2] < motor.position.z);
  assert.equal(combat.getState().npcHP, 160);
  assert.deepEqual(played.map(clip => clip.role), ['punch', 'charged-punch']);
});

test('the charged punch stays planted during windup and dashes once on release', () => {
  const wall = new Box3(new Vector3(-1, 0, -1.1), new Vector3(1, 2, -1.04));
  for (const blocked of [false, true]) {
    const {combat, motor, step, advance, until} = setup(blocked ? [wall] : []);
    step({punch: true});
    step({punch: true});
    until(state => state.role === 'charged-punch');
    advance(.55);
    assert.equal(motor.position.z, 0);
    assert.equal(combat.getState().npcHP, 200);

    advance(.14);
    if (blocked) {
      assert.ok(motor.position.z >= wall.max.z + motor.radius - 1e-8);
      assert.ok(motor.position.z < -.6);
      assert.equal(combat.getState().npcHP, 200);
    } else {
      assert.ok(Math.abs(motor.position.z + 2.5) < 1e-8);
      assert.equal(combat.getState().npcHP, 172);
    }
    const positionAfterRelease = motor.position.clone();
    advance(.75);
    assert.deepEqual(motor.position.toArray(), positionAfterRelease.toArray());
    assert.equal(combat.getState().role, null);
  }
});

test('a click during the recovery window charges, while a late click starts a new punch', () => {
  for (const [wait, expected] of [[.2, 'charged-punch'], [.7, 'punch']]) {
    const {combat, step, advance, until} = setup();
    step({punch: true});
    until(state => state.role === null);
    assert.equal(combat.getState().comboReady, true);
    advance(wait);
    step({punch: true});
    assert.equal(combat.getState().role, expected);
  }
});

test('three skills launch their respective effects and apply damage after startup', () => {
  for (const [key, damage] of [[1, 24], [2, 32], [3, 40]]) {
    const {combat, visuals, step, advance} = setup();
    const role = `skill-${key}`;
    step({skill: key});
    assert.equal(combat.getState().role, role);
    assert.deepEqual(visuals, [role]);
    assert.equal(combat.getState().npcHP, 200);
    advance(durations[role] + .2);
    assert.equal(combat.getState().npcHP, 200 - damage);
    assert.equal(combat.getState().role, null);
  }
  const wall = new Box3(new Vector3(-1, 0, -2.1), new Vector3(1, 3, -1.9));
  const blocked = setup([wall]);
  blocked.step({skill: 2});
  blocked.advance(1.4);
  assert.equal(blocked.combat.getState().npcHP, 200);
});

test('meditation is gated by the zone and exits in reverse from the current phase', () => {
  const {combat, motor, played, advance, until} = setup();
  assert.equal(combat.meditate(), false);
  motor.position.fromArray(combat.getState().zone);
  assert.equal(combat.meditate(), true);
  advance(.4, {input: {moveX: 1, moveZ: 0, sprint: true}});
  assert.deepEqual(motor.position.toArray(), combat.getState().zone);
  assert.equal(combat.meditate(), true);
  assert.equal(played.at(-1).role, 'meditate-enter');
  assert.equal(played.at(-1).reverse, true);
  assert.ok(played.at(-1).startFraction > .2 && played.at(-1).startFraction < .3);
  until(state => state.role === null);

  played.length = 0;
  assert.equal(combat.meditate(), true);
  until(state => state.role === 'meditate-idle');
  advance(.4);
  assert.equal(combat.meditate(), true);
  const reverseIdle = played.at(-1);
  assert.equal(reverseIdle.role, 'meditate-idle');
  assert.equal(reverseIdle.reverse, true);
  assert.ok(reverseIdle.startFraction > 0 && reverseIdle.startFraction < .3);
  until(state => state.role === null);
  assert.deepEqual(played.map(({role, loop = false, reverse = false}) => [role, loop, reverse]), [
    ['meditate-enter', false, false], ['meditate-rise', false, false], ['meditate-idle', true, false],
    ['meditate-idle', false, true], ['meditate-rise', false, true], ['meditate-enter', false, true],
  ]);
});

test('NPC damage turns the player toward the attacker, locks death and resets cleanly', () => {
  const {combat, motor, played, visuals, step, advance, until} = setup();
  motor.position.set(.65, 0, -2.5);
  const options = {npc: true};
  until(state => state.playerHP < 100, options);
  const hurt = combat.getState();
  assert.equal(hurt.role, 'hurt');
  assert.equal(hurt.playerHP, 84);
  const [npcX, , npcZ] = hurt.npcPosition;
  assert.ok(Math.abs(hurt.heading - Math.atan2(npcX - motor.position.x, npcZ - motor.position.z)) < 1e-8);
  until(state => state.role === 'death', options, 950);
  assert.equal(combat.getState().playerHP, 0);
  assert.deepEqual(played.at(-1), {role: 'death', hold: true});
  const deadPosition = motor.position.clone();
  const moving = {npc: true, input: {moveX: 1, moveZ: 1, sprint: true}};
  step({punch: true, dodge: 'forward', skill: 1, jump: true}, moving);
  advance(2, moving);
  assert.equal(combat.getState().role, 'death');
  assert.deepEqual(motor.position.toArray(), deadPosition.toArray());

  motor.reset();
  combat.reset();
  const reset = combat.getState();
  assert.equal(reset.role, null);
  assert.equal(reset.playerHP, 100);
  assert.equal(reset.npcHP, 200);
  assert.equal(reset.npcPhase, 'idle');
  assert.equal(reset.feedback, '');
  assert.deepEqual(visuals, []);
  assert.deepEqual(motor.position.toArray(), [0, 0, 0]);
});

test('instant slash moves the actual player once and leaves the player at the landing', () => {
  const target=opponent('stationary target',0,-3.6,200);
  const {combat,motor,step,until,advance}=setup([],undefined,true,[target]);
  const npc={npc:true};
  step({mystic:{id:'rift',aimed:false}},npc);
  until(state=>state.mystic.last?.id==='rift',npc);
  assert.equal(combat.getState().npcHP,158);
  const landing=motor.position.toArray();
  assert.deepEqual(combat.getState().mystic.last.landing,landing);
  assert.ok(Math.hypot(landing[0],landing[2])>3);
  advance(.12,npc);
  assert.deepEqual(motor.position.toArray(),landing);
});

test('a solid wall blocks the slash and keeps the player at the cast position', () => {
  const wall=new Box3(new Vector3(-3,0,-2),new Vector3(3,2,-1.8));
  const {combat,motor,step,advance}=setup([wall],undefined,true);
  step({mystic:{id:'rift',aimed:false}},{npc:true});
  advance(.8,{npc:true});
  assert.equal(combat.getState().npcHP,200);
  assert.equal(combat.getState().mystic.id,null);
  assert.deepEqual(motor.position.toArray(),[0,0,0]);
});

test('arena opponents receive melee and basic spell hits while the original dummy stays disabled',()=>{
  const a=opponent('a',-.18,-1.4),b=opponent('b',.18,-1.5);
  const {combat,scene,step,advance}=setup([],undefined,false,[a,b]);
  assert.equal(scene.getObjectByName('练习傀儡').visible,false);
  assert.equal(combat.meditate(),false);
  step({punch:true});advance(1);
  assert.equal(a.hp,88);assert.equal(b.hp,88);
  step({skill:2});advance(1.4);
  assert.equal(a.hp,56);assert.equal(b.hp,56);
  assert.equal(a.hits.at(-1).context.lightning,true);
  assert.equal(a.hits.at(-1).context.skill,'skill-2');
  assert.equal(combat.getState().npcHP,112);
  advance(3,{npc:true});assert.equal(combat.getState().playerHP,100);
});

test('a sword can graze a giant boss flank outside normal centre reach',()=>{
  const hound=opponent('giant',2.6,-1.8),normal=opponent('normal',2.6,-1.8);
  hound.hitRadius=1.55;
  const {equipment,step,advance}=setup([],undefined,false,[hound,normal]);
  equipment.setWeapon('rapier');
  step({punch:true});advance(1.0);
  assert.equal(hound.hp,84);
  assert.equal(normal.hp,100);
});

test('a rapier swing can catch the furnace armour while a strike outside its flank misses',()=>{
  const heavy=opponent('overseer',2.5,-1.6),outside=opponent('past armour',2.85,-1.6);
  const scout=opponent('patrol',2.5,-1.6);
  heavy.hitRadius=outside.hitRadius=getDungeonEnemyDefinition('Overseer').hitRadius;
  scout.hitRadius=getDungeonEnemyDefinition('Patrol').hitRadius??0;
  const {equipment,step,advance}=setup([],undefined,false,[heavy,scout,outside]);
  equipment.setWeapon('rapier');step({punch:true});advance(1);
  assert.deepEqual([heavy.hits.length,scout.hits.length,outside.hits.length],[1,0,0]);
});

test('seven-skill hits route to the correct opponents and a stable roster can be filled after creation',()=>{
  const opponents=[],a=opponent('front',0,-3),b=opponent('rear',0,-5);
  const {combat,step,advance}=setup([],undefined,true,opponents);
  opponents.push(a,b);
  step({mystic:{id:'flare',aimed:false}},{npc:true});advance(2.7,{npc:true});
  assert.equal(a.hp,63);assert.equal(b.hp,76);
  assert.equal(a.hits.length,1);assert.equal(b.hits.length,1);
  assert.equal(a.hits[0].context.skill,'flare');
  assert.equal(a.hits[0].context.lightning,false);
  assert.equal(combat.getState().npcHP,139);
});

test('external damage faces the attacker, ongoing damage avoids hit stun and lethal damage remains final',()=>{
  const {combat,played,advance,step,motor}=setup([],undefined,true,[]);
  assert.equal(combat.receiveDamage(0,{x:3,z:0}),false);
  combat.receiveDamage(4,{x:3,z:0},{dot:true});
  assert.equal(combat.getState().playerHP,96);assert.equal(combat.getState().role,null);
  assert.deepEqual(played,[]);
  combat.receiveDamage(10,{x:3,z:0});
  assert.equal(combat.getState().role,'hurt');
  combat.receiveDamage(.01035,{x:3,z:0},{dot:true});
  assert.equal(combat.getState().feedback,'受到 10 点伤害');
  assert.ok(Math.abs(combat.getState().heading-Math.PI/2)<1e-8);
  advance(1);combat.receiveDamage(1000,{x:-2,z:0},{dot:true});
  assert.equal(combat.getState().role,'death');
  const p=motor.position.clone();step({punch:true,mystic:{id:'flare'},jump:true},{input:{moveX:1,moveZ:1}});
  advance(1);assert.deepEqual(motor.position.toArray(),p.toArray());
  assert.equal(combat.receiveDamage(1,{x:0,z:0}),false);
});

test('status constraints slow movement, suppress skills and expose the reduced dodge immunity',()=>{
  const normal=setup(),slow=setup();
  slow.combat.setConstraints({speedMultiplier:.5,abilityLocked:true,dodgeWindowMultiplier:.5});
  const moving={input:{moveX:1,moveZ:0,sprint:false}};
  normal.advance(1,moving);slow.advance(1,moving);
  assert.ok(Math.abs(slow.motor.position.x/normal.motor.position.x-.5)<.01);
  slow.step({skill:1,mystic:{id:'flare',aimed:false}});
  assert.equal(slow.combat.getState().role,null);
  slow.step({dodge:'forward'});assert.equal(slow.combat.isInvulnerable(),true);
  slow.advance(.3);assert.equal(slow.combat.isInvulnerable(),false);
  assert.equal(slow.combat.receiveDamage(5,{x:0,z:0}),true);
  slow.advance(1);
  slow.combat.setConstraints({locked:true});
  const p=slow.motor.position.clone();slow.advance(1,moving);
  assert.deepEqual(slow.motor.position.toArray(),p.toArray());
});

test('a locking status interrupts the queued attack before it can deal damage',()=>{
  const target=opponent('target',0,-1.2),{combat,step,advance}=setup([],undefined,false,[target]);
  step({punch:true});step({punch:true});combat.setConstraints({locked:true});
  advance(1);assert.equal(target.hp,100);assert.equal(combat.getState().role,null);
  combat.setConstraints();advance(.2);assert.equal(target.hp,100);
});

test('invulnerable opponents reject hits and armored feedback reports actual damage',()=>{
  const immune=opponent('immune',0,-1.2);
  immune.receiveDamage=()=>0;
  const first=setup([],undefined,false,[immune]);
  first.step({punch:true});first.advance(.5);
  assert.equal(immune.hp,100);assert.equal(first.combat.getState().feedback,'');
  const armor=opponent('armored',0,-1.2),apply=armor.receiveDamage;
  armor.receiveDamage=(damage,context)=>{apply(damage*.25,context);return damage*.25;};
  const second=setup([],undefined,false,[armor]);
  second.step({punch:true});second.advance(.5);
  assert.equal(armor.hp,97);assert.equal(second.combat.getState().feedback,'armored受到 3 点伤害');
});

test('zero accepted damage is omitted from seven-skill hit records',()=>{
  const immune=opponent('immune',0,-3);immune.receiveDamage=()=>0;
  const {combat,step,advance}=setup([],undefined,true,[immune]);
  step({mystic:{id:'flare',aimed:false}},{npc:true});advance(2.7,{npc:true});
  assert.deepEqual(combat.getState().mystic.last.hits,[]);
  assert.equal(immune.hp,100);
});

test('staggering locks player input while preserving the hit animation and passive knockback',()=>{
  const target=opponent('target',0,-1.2),{combat,motor,played,step,advance}=setup([],undefined,false,[target]);
  combat.receiveDamage(10,{x:3,z:0},{knockback:{x:-2.4,z:0}});
  combat.setConstraints({locked:true});
  step({punch:true,skill:1,jump:true},{input:{moveX:1,moveZ:1,sprint:true}});
  assert.equal(combat.getState().role,'hurt');
  advance(.8,{input:{moveX:1,moveZ:0}});
  assert.ok(motor.position.x<-2.3);assert.ok(Math.abs(motor.position.z)<1e-8);
  assert.deepEqual(played.map(clip=>clip.role),['hurt']);assert.equal(target.hp,100);
  const p=motor.position.clone();advance(.5,{input:{moveX:1,moveZ:1}});
  assert.deepEqual(motor.position.toArray(),p.toArray());
  combat.setConstraints();advance(.4,{input:{moveX:1,moveZ:0}});
  assert.ok(motor.position.x>p.x+.2);
});

test('equipping a rapier retains movement-facing turns and leaves the unarmed combo available after unequipping', () => {
  const {combat, equipment, motor, step, advance, until} = setup();
  assert.equal(equipment.setWeapon('rapier'), true);
  const heading = step({}, {input: {moveX: 1, moveZ: 0}, yaw: 0});
  assert.equal(combat.getState().weapon, 'rapier');
  assert.ok(heading < Math.PI && heading > Math.PI/2);
  advance(.3);
  assert.equal(equipment.setWeapon(null), true);
  step({punch: true});
  assert.equal(combat.getState().role, 'punch');
  assert.equal(equipment.setWeapon('rapier'), false);
  until(state => state.role === null);
  assert.equal(equipment.setWeapon('rapier'), true);
  step({punch: true});
  assert.equal(combat.getState().role, 'slash-1');
  motor.velocity.y = 4;
  step();
  assert.equal(equipment.setWeapon(null), false);
});

test('sword travel matches unarmed turns, and the next sword skill follows the character after the camera orbits', () => {
  const armed=setup(), unarmed=setup();
  armed.equipment.setWeapon('rapier');
  for (const [moveX,moveZ,sprint] of [[-1,0,false],[-1,1,false],[0,-1,false],[1,0,true],[1,1,true],[1,0,false]]) {
    const input={moveX,moveZ,sprint}, yaw=.35;
    for(let i=0;i<48;i++){
      const facing=armed.step({}, {input,yaw});
      assert.ok(Math.abs(facing-unarmed.step({}, {input,yaw}))<1e-8);
    }
    const desired=Math.atan2(moveX,-moveZ)+yaw;
    assert.ok(Math.cos(armed.combat.getState().heading-desired)>.999);
  }
  armed.advance(.6,{yaw:.35});
  const facing=armed.combat.getState().heading;
  const sampled=[];
  armed.avatar.getBladeSweep=(role,time,heading)=>{sampled.push(heading);return null;};
  armed.advance(.3,{yaw:2.2});
  armed.step({skill:1},{yaw:2.2});
  armed.advance(2.5,{yaw:2.2});
  assert.equal(sampled.length,3);
  assert.ok(sampled.every(angle=>Math.cos(angle-facing)>.99999));
});

test('rapier slashes require three clicks and buffer at most the next single slash', () => {
  const {combat, equipment, motor, played, step, advance, until} = setup();
  equipment.setWeapon('rapier');
  motor.position.z = -2;
  step({punch: true});
  assert.equal(combat.getState().role, 'slash-1');
  step({punch: true});
  step({punch: true});
  until(state => state.role === 'slash-2');
  until(state => state.role === null);
  assert.equal(combat.getState().npcHP, 164);
  assert.deepEqual(played.map(item => item.role), ['slash-1', 'slash-2']);
  assert.equal(combat.getState().comboNext, 'slash-3');
  step({punch: true});
  assert.equal(combat.getState().role, 'slash-3');
  step({punch: true});
  until(state => state.role === null);
  assert.equal(combat.getState().npcHP, 136);
  assert.equal(combat.getState().comboReady, false);
  advance(.1);
  step({punch: true});
  assert.equal(combat.getState().role, 'slash-1');
});

test('each basic sword swing sounds once before contact, even in open air; an interrupted windup is silent',()=>{
  const sounds=[];
  const {combat,equipment,step,advance,until}=setup([],undefined,false,[],{},{
    onSwordSwing:role=>sounds.push(role),
  });
  equipment.setWeapon('rapier');
  step({punch:true});
  advance(.12);
  combat.receiveDamage(8);
  advance(1);
  assert.deepEqual(sounds,[]);
  for(const [i,lead] of [.031,.031,.050].entries()){
    const role='slash-'+(i+1),contact=[.34,.36,.40][i];
    step({punch:true});
    advance(contact-lead-3*dt);
    assert.equal(sounds.length,i);
    advance(2*dt);
    assert.equal(sounds.at(-1),role);
    until(s=>s.role===null);
    assert.equal(sounds.length,i+1);
  }
});

test('a single sword click ends after one slash and an expired combo begins at the first slash', () => {
  const {combat, equipment, played, step, advance, until} = setup();
  equipment.setWeapon('rapier');
  step({punch: true});
  until(state => state.role === null);
  assert.deepEqual(played.map(item => item.role), ['slash-1']);
  advance(.6);
  step({punch: true});
  assert.equal(combat.getState().role, 'slash-1');
  assert.deepEqual(played.map(item => item.role), ['slash-1', 'slash-1']);
});

test('weapon skills cut air exactly at each strike, and leaving a scene or interrupting stops future cuts',()=>{
  for(const [skill,count] of [[1,3],[2,4],[3,6]]){
    const sounds=[],run=setup([],undefined,true,[],{},{
      onSwordSwing:(role,index)=>sounds.push([role,index]),
    });
    run.equipment.setWeapon('rapier');
    run.step({skill});run.until(s=>s.role===null);
    assert.deepEqual(sounds,Array.from({length:count},(_,i)=>['rapier-skill-'+skill,i]));
    for(const interrupt of [()=>run.combat.clearSceneEffects(),()=>run.combat.receiveDamage(8)]){
      sounds.length=0;run.step({skill});run.until(()=>sounds.length===1);
      interrupt();run.advance(3);
      assert.equal(sounds.length,1);
    }
  }
});

test('rapier QER skills hit once per sword strike without the unarmed spell effects', () => {
  for (const [skill, hits, damage] of [[1,3,24],[2,4,32],[3,6,40]]) {
    const {combat,equipment,motor,visuals,effectDetails,step,advance}=setup();
    equipment.setWeapon('rapier');motor.position.z=-1.2;step({skill});
    assert.equal(combat.getState().npcHP,200);
    const changes=new Set();
    for(let frame=0;frame<240;frame++){step();const hp=combat.getState().npcHP;if(hp<200)changes.add(hp);}
    assert.equal(changes.size,hits);assert.equal(combat.getState().npcHP,200-damage);
    assert.deepEqual(visuals,[]);assert.deepEqual(effectDetails,[]);
    advance(.4);assert.equal(combat.getState().npcHP,200-damage);
  }
});

test('buffered sword attacks skip recovery after completing their damage swing',()=>{
  const {combat,equipment,motor,step,advance}=setup();equipment.setWeapon('rapier');motor.position.z=-1;
  step({punch:true});step({punch:true});advance(.48);
  assert.equal(combat.getState().role,'slash-1');assert.equal(combat.getState().npcHP,184);
  advance(.1);assert.equal(combat.getState().role,'slash-2');
  step({punch:true});advance(.58);assert.equal(combat.getState().role,'slash-3');
});

test('sword skills stop at walls and at the maximum reach of their energy',()=>{
  for(const blocked of [false,true])for(const skill of [1,2,3]){
    const wall=new Box3(new Vector3(-2,0,-2.8),new Vector3(2,3,-2.6));
    const {combat,equipment,motor,step,advance}=setup(blocked?[wall]:[]);
    equipment.setWeapon('rapier');motor.position.z=blocked?-1.1:14;
    step({skill});advance(4);assert.equal(combat.getState().npcHP,200);
  }
});

test('Q and E send their own element forward with each swing and do not double-hit at blade range',()=>{
  for(const [skill,element,count] of [[1,'water',3],[2,'fire',4]]){
    const melee=opponent('melee',0,-1.5),line=opponent('line',0,-4.8);
    const far=opponent('far',0,-11),side=opponent('side',2.5,-4.8);
    const {combat,equipment,step,advance}=setup([],undefined,false,[melee,line,far,side]);
    equipment.setWeapon('rapier');step({skill});advance(.32);
    assert.equal(line.hits.length,0,'the wave needs time to travel');
    advance(3);
    for(const target of [melee,line]){
      assert.equal(target.hits.length,count);
      assert.ok(target.hits.every(h=>h.damage===8&&h.context.element===element&&h.context.skill==='rapier-skill-'+skill));
    }
    assert.equal(far.hits.length,element==='water'?3:0);
    assert.equal(side.hits.length,0);
    assert.ok(!combat.getState().role);
  }
});

test('an interrupted windup cannot launch a wave; an emitted wave flies on until contact or a scene reset',()=>{
  for(const when of ['windup','launched','reset','end','leave']){
    const rat=opponent('rat',0,-5);
    const {combat,equipment,step,advance}=setup([],undefined,false,[rat]);
    equipment.setWeapon('rapier');step({skill:1});advance(when==='windup'?.1:.34);
    if(when==='reset')combat.reset();
    else if(when==='end')combat.finishEncounter();
    else if(when==='leave')combat.clearSceneEffects();
    else combat.receiveDamage(5,{x:0,z:1});
    advance(3);
    assert.equal(rat.hits.length,when==='launched'?1:0,when);
  }
});

test('a rising trail finishes on the animation clock before spending the rest of the frame in flight',()=>{
  const scene=new Scene(), shots=createSwordProjectiles({scene,world:{colliders:[]},targets:[]});
  const outer=[new Vector3(.7,.2,.4),new Vector3(.9,.7,.4),new Vector3(.4,1.9,.4)];
  const inner=outer.map(p=>p.clone().add(new Vector3(-.6,0,0)));
  const tip=outer[1],base=inner[1];
  const blade={tip,base,previousTip:tip.clone().add(new Vector3(0,0,-.08)),
    previousBase:base.clone().add(new Vector3(0,0,-.08)),trace:outer,traceBases:inner,
    trailTips:outer,trailBases:inner,traceTimes:[0,.25,1],tracePhase:.25,trailStart:1,trailEnd:1.12};
  const fast=1.5;
  const size=swordEnergy['rapier-skill-2'].sweepScale;
  const finalTip=outer[2].clone().sub(tip).multiplyScalar(size).add(tip);
  shots.launch('rapier-skill-2',0,new Vector3(),blade,new Set(),8,0,true,fast);
  const group=scene.getObjectByName('火属性剑气'),mesh=group.children[0],start=group.position.clone();
  const {uv,position}=mesh.geometry.attributes;
  const last=Array.from({length:uv.count},(_,i)=>i).find(i=>uv.getX(i)===1&&uv.getY(i)===0);
  const endPoint=()=>mesh.localToWorld(new Vector3().fromBufferAttribute(position,last));
  shots.update(.017); // The marker frame is displayed at its exact authored time.
  shots.update(.024);
  assert.ok(group.position.equals(start));
  assert.ok(endPoint().distanceTo(tip.clone().lerp(finalTip,.4))<1e-5);
  shots.update(.041); // 36 ms completes the stroke, leaving 5 ms of flight.
  const distance=.005*swordEnergy['rapier-skill-2'].speed;
  assert.ok(Math.abs(group.position.z-start.z-distance)<1e-7);
  assert.ok(endPoint().distanceTo(finalTip.clone().add(new Vector3(0,0,distance)))<1e-5);
});

test('each Q/E cut samples the exact outward pose once after scaling clip time to gameplay time',()=>{
  for(const skill of [1,2]){
    const run=setup(),role='rapier-skill-'+skill,marks=swordEnergy[role].releases;
    const samples=[];
    run.avatar.getAuthoredActionDuration=key=>durations[key];
    run.avatar.getActionDuration=key=>durations[key]/1.3;
    let clock=0;
    run.avatar.getBladeSweep=(key,time,heading,feet)=>{
      assert.equal(key,role);
      assert.equal(feet,run.motor.position);
      assert.ok(Number.isFinite(heading));
      samples.push({time,clock});
      return null;
    };
    run.equipment.setWeapon('rapier');
    for(let frame=0;frame<150;frame++){
      clock+=dt;
      run.step(frame===0?{skill}:{});
    }
    assert.deepEqual(samples.map(sample=>sample.time),marks);
    for(const {time,clock} of samples) assert.ok(clock>=time/1.3 && clock<time/1.3+dt+1e-8);
  }
});

test('street and pump combat send camera cues at release, contact and direct injury',()=>{
  for (const blocked of [false,true]) {
    const releases=[],contacts=[];
    const walls=blocked?[new Box3(new Vector3(-2,0,-.7),new Vector3(2,2,-.6))]:[];
    const demo=setup(walls,new Vector3(0,0,-5),false,undefined,{},{
      onImpact:hit=>contacts.push(hit),onSwordRelease:event=>releases.push(event.element),
    });
    demo.avatar.getBladePosition=out=>out.set(0,.9,-.8);
    demo.equipment.setWeapon('rapier');
    demo.step({skill:1});
    assert.deepEqual(releases,[]);assert.deepEqual(contacts,[]);
    demo.advance(3);
    assert.deepEqual(releases,blocked?[]:['water','water','water']);
    assert.deepEqual(contacts.map(hit=>hit.kind),blocked?[]:['blade','blade','blade']);
    const count=contacts.length;
    demo.combat.receiveDamage(2,{x:1,z:0},{dot:true});
    demo.combat.receiveDamage(8,{x:1,z:0});
    assert.equal(contacts.length,count+1);
    assert.equal(contacts.at(-1).kind,'hurt');
    assert.equal(contacts.at(-1).direction.x,1);
  }
});

test('cover shields a target at the edge of a travelling wave and a blade cannot launch through a wall',()=>{
  const corner=new Box3(new Vector3(.24,0,-6),new Vector3(1,2.5,-3));
  const wall=new Box3(new Vector3(-2,0,-.26),new Vector3(2,2,-.21));
  const hidden=opponent('behind a corner',.85,-4.5),near=opponent('open',0,-4.5);
  const a=setup([corner],undefined,false,[hidden,near]);
  a.equipment.setWeapon('rapier');a.step({skill:2});a.advance(3);
  assert.equal(near.hits.length,4);assert.equal(hidden.hits.length,0);
  const blocked=opponent('behind a thin wall',0,-4);
  const b=setup([wall],undefined,false,[blocked]);
  b.avatar.getBladePosition=out=>out.set(0,.9,-.8);
  b.equipment.setWeapon('rapier');b.step({skill:1});b.advance(3);
  assert.equal(blocked.hits.length,0);
});

test('a partially covered lane shields the target beyond cover and hits stop at the specified range',()=>{
  const barrier=new Box3(new Vector3(.48,0,-2.2),new Vector3(1.2,2,-1.85));
  for(const [skill,metres,hits] of [[1,12,3],[2,9.5,4]]){
    const sheltered=opponent('sheltered',1,-4.2),visible=opponent('other lane',-.5,-4.2);
    const atLimit=opponent('at maximum reach',0,-metres),beyond=opponent('four cm beyond',0,-metres-.04);
    const run=setup([barrier],undefined,false,[sheltered,visible,atLimit,beyond]);
    run.avatar.getBladePosition=out=>out.set(0,.9,0);
    run.equipment.setWeapon('rapier');run.step({skill});run.advance(3);
    assert.equal(sheltered.hits.length,0);
    assert.equal(visible.hits.length,hits);
    assert.equal(atLimit.hits.length,hits);assert.equal(beyond.hits.length,0);
  }
});

test('an extended sword window reaches a target near its edge only once',()=>{
  const {combat,equipment,motor,step,advance}=setup();equipment.setWeapon('rapier');motor.position.z=-.9;
  step({punch:true});advance(.4);assert.equal(combat.getState().npcHP,184);
  advance(.5);assert.equal(combat.getState().npcHP,184);
});

test('damage clears the rapier combo and equipment changes remain blocked through knockdown and rise', () => {
  const {combat, equipment, motor, played, step, until} = setup();
  equipment.setWeapon('rapier');
  step({punch: true});
  step({punch: true});
  const attacker = new Vector3(3, 0, 2);
  assert.equal(combat.receiveDamage(10, attacker), true);
  assert.equal(combat.getState().role, 'hurt');
  assert.equal(combat.getState().comboReady, false);
  until(state => state.role === null);
  assert.equal(played.some(item => item.role === 'slash-2'), false);
  assert.equal(combat.receiveDamage(10, attacker, {knockdown: true, impulse: new Vector3(-3, 16, 0)}), true);
  assert.equal(combat.getState().role, 'knockdown');
  assert.equal(equipment.setWeapon(null), false);
  step();
  assert.equal(motor.grounded, false);
  until(() => !motor.grounded && motor.velocity.y < 0);
  assert.equal(combat.getState().role, 'knockdown');
  until(() => !motor.grounded && motor.velocity.y < -12);
  assert.equal(combat.getState().role, 'knockdown');
  step({punch: true, skill: 2, dodge: 'forward', jump: true});
  until(state => state.role === 'rise');
  assert.equal(motor.grounded, true);
  assert.equal(equipment.setWeapon(null), false);
  until(state => state.role === null);
  assert.equal(equipment.setWeapon(null), true);
});

test('a lethal hit interrupts knockdown or rise and death blocks all action inputs', () => {
  for (const stage of ['knockdown', 'rise']) {
    const {combat, equipment, motor, step, advance, until} = setup();
    equipment.setWeapon('rapier');
    step();
    combat.receiveDamage(5, new Vector3(0, 0, -3), {knockdown: true});
    if (stage === 'rise') until(state => state.role === 'rise');
    assert.equal(combat.receiveDamage(1000, new Vector3(1, 0, -3)), true);
    assert.equal(combat.getState().role, 'death');
    assert.equal(equipment.setWeapon(null), false);
    advance(1.5);
    const position = motor.position.clone();
    step({punch: true, skill: 1, dodge: 'forward', jump: true}, {input: {moveX: 1, moveZ: 1}});
    assert.deepEqual(motor.position.toArray(), position.toArray());
    assert.equal(combat.getState().role, 'death');
    combat.reset();
    assert.equal(combat.getState().weapon, 'rapier');
    assert.equal(combat.canChangeEquipment(), true);
  }
});

test('the third NPC hit knocks the equipped rapier user down', () => {
  const {combat, equipment, motor, until} = setup();
  equipment.setWeapon('rapier');
  motor.position.z = -2.5;
  until(state => state.npcHeavyAttack, {npc: true}, 1000);
  until(state => state.role === 'knockdown', {npc: true}, 100);
  assert.equal(combat.getState().playerHP, 52);
});

test('each opponent owns its sword window, including late arrivals and a roster filled during the swing',()=>{
  const a=opponent('first',0,-1.5),b=opponent('late',0,-4),targets=[a,b];
  const {equipment,step,advance}=setup([],undefined,false,targets);
  equipment.setWeapon('rapier');step({punch:true});advance(.34);
  assert.equal(a.hp,84);assert.equal(b.hp,100);
  b.actor.position.z=-1.6;
  const c=opponent('new',.4,-1.5);targets.push(c);advance(.04);
  assert.equal(b.hp,84);assert.equal(c.hp,84);
  a.actor.position.z=-5;advance(.02);a.actor.position.z=-1.5;advance(.5);
  for(const target of targets){assert.equal(target.hits.length,1);assert.equal(target.hits[0].context.skill,'slash-1');}
});

test('QER sword windows hit every live opponent once per segment and never become lightning spells',()=>{
  for(const [skill,segments,damage] of [[1,3,24],[2,4,32],[3,6,40]]){
    const targets=[opponent('a',-.3,-1.5),opponent('b',.3,-1.7)];
    const {combat,equipment,step,advance,visuals}=setup([],undefined,false,targets);
    equipment.setWeapon('rapier');step({skill});
    assert.equal(combat.getState().role,`rapier-skill-${skill}`);advance(4);
    for(const target of targets){
      assert.equal(target.hp,100-damage);assert.equal(target.hits.length,segments);
      assert.ok(target.hits.every(hit=>hit.context.skill===`rapier-skill-${skill}`&&!hit.context.lightning));
    }
    assert.deepEqual(visuals,[]);
  }
});

test('opponent sword contacts respect the radial reach, height and a blocking wall',()=>{
  const near=opponent('near',0,-2.5),corner=opponent('corner',1.5,-2.7),high=opponent('high',0,-1.4);
  high.actor.position.y=2;
  const first=setup([],undefined,false,[near,corner,high]);
  first.equipment.setWeapon('rapier');first.step({punch:true});first.advance(1);
  assert.equal(near.hp,84);assert.equal(corner.hp,100);assert.equal(high.hp,100);
  const wall=new Box3(new Vector3(-2,0,-.9),new Vector3(2,3,-.7));
  const behind=opponent('behind',0,-1.5),second=setup([wall],undefined,false,[behind]);
  second.equipment.setWeapon('rapier');second.step({skill:2});second.advance(3);
  assert.equal(behind.hp,100);
});

test('an invulnerable contact consumes only that target window and armor reports actual sword damage',()=>{
  const immune=opponent('immune',-.3,-1.5),other=opponent('other',.3,-1.5),apply=immune.receiveDamage;
  let protectedNow=true;
  immune.receiveDamage=(damage,context)=>protectedNow?0:apply(damage*.5,context);
  const {equipment,step,advance,until,combat}=setup([],undefined,false,[immune,other]);
  equipment.setWeapon('rapier');step({punch:true});advance(.34);
  protectedNow=false;advance(.08);
  assert.equal(immune.hp,100);assert.equal(other.hp,84);
  until(s=>s.role===null);step({punch:true});advance(.42);
  assert.equal(immune.hp,90);assert.equal(immune.hits.length,1);assert.equal(other.hp,64);
  assert.equal(combat.getState().npcHP,154);
});

test('damage, locking, reset and dodging leave no queued or delayed sword damage',()=>{
  for(const interrupt of ['damage','locked','reset']){
    const target=opponent(interrupt,0,-1.4),run=setup([],undefined,true,[target]);
    run.equipment.setWeapon('rapier');run.step({punch:true});run.step({punch:true});
    if(interrupt==='damage')run.combat.receiveDamage(10,{x:2,z:0});
    if(interrupt==='locked')run.combat.setConstraints({locked:true});
    if(interrupt==='reset')run.combat.reset();
    run.advance(2);assert.equal(target.hp,100);assert.equal(run.combat.getState().comboReady,false);
    assert.equal(run.played.some(action=>action.role==='slash-2'),false);
  }
  const dodge=setup();dodge.equipment.setWeapon('rapier');dodge.step({dodge:'left'});
  assert.equal(dodge.combat.receiveDamage(20,{x:0,z:-3},{knockdown:true}),false);
  assert.equal(dodge.combat.getState().role,'dodge-left');assert.equal(dodge.combat.playerHP,100);
});

test('holding an equipment-independent mystic aim blocks switching equipment until cancelled',()=>{
  const {equipment,combat,step}=setup([],undefined,true,[]);
  equipment.setWeapon('rapier');step({}, {input:{...still,skillAim:'flare'}});
  assert.equal(combat.skillAiming,'flare');assert.equal(equipment.setWeapon(null),false);
  combat.interruptMystic();assert.equal(equipment.setWeapon(null),true);
});

test('holding a sword preserves the original mystic casting roles, hit routes and combo reset',()=>{
  for(const [id,role] of [['rift','skill-2'],['flare','skill-1'],['fist','punch'],['gravity','skill-3'],['palm','punch'],['sword','skill-2']]){
    const target=opponent(id,0,-3),assets={blade:{model:new Group()}};
    const {combat,equipment,played,step,advance,visuals}=setup([],undefined,true,[target],assets);
    equipment.setWeapon('rapier');step({mystic:{id,aimed:false}},{npc:true});
    assert.equal(combat.getState().role,id);assert.equal(equipment.setWeapon(null),false);
    advance(4,{npc:true});
    assert.ok(played.some(clip=>clip.role===role),id);
    assert.equal(played.some(clip=>clip.role.startsWith('rapier-skill-')),false);
    assert.ok(target.hp<100,id);assert.ok(target.hits.every(hit=>hit.context.skill===id));
    assert.deepEqual(visuals,[]);
    step({punch:true});assert.equal(combat.getState().role,'slash-1');
  }
});

test('a status lock preserves knockdown travel and rise while lethal damage remains final',()=>{
  const {combat,equipment,motor,step,advance,until}=setup([],undefined,true,[]);
  equipment.setWeapon('rapier');
  combat.receiveDamage(5,{x:3,z:0},{knockdown:true,impulse:{x:-3,y:6,z:0}});
  combat.setConstraints({locked:true});step({skill:1,punch:true,jump:true});
  assert.equal(combat.getState().role,'knockdown');assert.ok(motor.position.x<0);
  until(s=>s.role==='rise');assert.equal(equipment.setWeapon(null),false);
  combat.receiveDamage(1000,{x:3,z:0},{dot:true});advance(2);
  assert.equal(combat.getState().role,'death');assert.equal(combat.playerHP,0);
});

test('a real overseer accepts physical sword hits, interrupts siphon and exposes armor for following segments',()=>{
  const targets=[],run=setup([],undefined,false,targets),actor=new Group();actor.position.z=-2.8;
  const definition=getDungeonEnemyDefinition('Overseer');definition.attacks=definition.attacks.filter(a=>a.kind==='Siphon');
  const agent=createEnemyAgent({definition,position:actor.position,
    player:{position:run.motor.position,get hp(){return run.combat.playerHP;}},world:{hasLOS:()=>true}});
  const hits=[];
  targets.push({id:'overseer',actor,maxHP:definition.maxHP,get hp(){return agent.hp;},get state(){return agent.state;},
    receiveDamage(amount,context){hits.push(context);return agent.receiveDamage(amount,{...context,interrupt:!!context.lightning});}});
  agent.alertToTarget();agent.update(dt);assert.equal(agent.state,'Windup');
  run.equipment.setWeapon('rapier');run.step({skill:1});run.advance(.35);
  assert.equal(agent.state,'Recovery');assert.equal(agent.getState().armorReduction,0);
  assert.ok(Math.abs(agent.hp-113.2)<1e-8);run.advance(2.2);
  assert.ok(Math.abs(agent.hp-97.2)<1e-8);assert.equal(hits.length,3);
  assert.ok(hits.every(context=>context.skill==='rapier-skill-1'&&!context.lightning));
});

test('a real dungeon rat dies to the sword combo once and ignores later segments',()=>{
  const targets=[],run=setup([],undefined,false,targets),actor=new Group();actor.position.z=-1.5;
  const definition=getDungeonEnemyDefinition('CyberRat'),agent=createEnemyAgent({definition,position:actor.position});
  let calls=0;
  targets.push({id:'rat',actor,maxHP:definition.maxHP,get hp(){return agent.hp;},get state(){return agent.state;},
    receiveDamage(amount,context){calls++;return agent.receiveDamage(amount,context);}});
  run.equipment.setWeapon('rapier');run.step({punch:true});run.step({punch:true});
  run.until(s=>s.role==='slash-2');run.step({punch:true});run.advance(2);
  assert.equal(agent.state,'Dead');assert.equal(agent.hp,0);assert.equal(calls,2);
  assert.equal(run.combat.getState().npcHP,0);assert.equal(run.combat.getState().playerHP,100);
});


test('an immediate spirit parry requires a close incoming pearl in front of an available melee attack',()=>{
  for(const weapon of ['rapier',null]){
    for(const [z,counterable,expected] of [[-1.4,true,true],[1.4,true,false],[-8,true,false],[-1.4,false,false]]){
      const bead=opponent('pearl',0,z);bead.hitRadius=.85;bead.counterable=counterable;
      const {equipment,played,step}=setup([],undefined,false,[bead]);
      if(weapon)equipment.setWeapon(weapon);
      step();step({punch:true});
      assert.equal(bead.hits.length,Number(expected));
      assert.equal((played.at(-1).startFraction??0)>0,expected);
    }
  }
});


test('an island-wide rite can knock down or defeat a dodging player once',()=>{
  for(const lethal of [false,true]){
    const {combat,step}=setup();
    step({dodge:'left'});
    assert.ok(combat.isInvulnerable());
    assert.equal(combat.receiveDamage(10,null),false);
    assert.ok(combat.receiveDamage(lethal?combat.playerHP:63,null,{bypassDodge:true,knockdown:!lethal}));
    assert.equal(combat.playerHP,lethal?0:37);
    assert.equal(combat.getState().role,lethal?'death':'knockdown');
    if(lethal)assert.equal(combat.receiveDamage(63,null,{bypassDodge:true}),false);
  }
});
