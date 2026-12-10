import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Scene,Vector3} from 'three';
import {createEnemyEffects,ENEMY_EFFECT_LIMITS} from './effects.js';
import {enemyDefinitions,enemyTypes} from './definitions.js';

const player={x:0,y:0,z:3},dt=1/60;

test('contact marks stay on the struck side, survive the killing blow and stay bounded across a wave',()=>{
  const {scene,fx}=setup(),position={x:4,y:1,z:3};
  const impact={direction:{x:4,z:0},amount:12,strength:1,kind:'blade',target:'rat'};
  fx.contact(position,1,{...impact,amount:0});assert.equal(fx.getStats().pendingEvents,0);
  for(let i=0;i<10;i++)fx.contact(position,1,impact);
  position.x=40;impact.direction.x=-1;
  fx.update(dt,[{id:'rat',hp:0,state:'Dead'}]);
  const marks=fx.getStats().effects;
  assert.equal(marks.length,8);assert.deepEqual(marks[0].origin,{x:3.61,y:1.62,z:3});
  assert.deepEqual(marks[0].direction,{x:1,y:0,z:0});assert.equal(marks[0].owner,'rat');
  assert.ok(scene.getObjectByName('EnemyFX/cyan').count>0);
  const stopped=matrices(scene);fx.update(0,[]);assert.deepEqual(matrices(scene),stopped);
  fx.reset();fx.update(dt,[]);assert.equal(fx.getStats().instances,0);
  fx.contact(position,1,{...impact,armored:true});fx.update(dt,[]);
  assert.ok(scene.getObjectByName('EnemyFX/gold').count>0);assert.equal(scene.getObjectByName('EnemyFX/cyan').count,0);
  for(let i=0;i<3;i++)fx.update(.1,[]);assert.equal(fx.getStats().instances,0);
  fx.dispose();
});
function snapshot(type,skill,phase='Active',extra={}){
  const definition=enemyDefinitions[type],attack=definition.attacks.find(a=>a.kind===skill);
  return {id:type+'-1',type,hp:definition.maxHP,state:phase,position:{x:0,y:0,z:0},heading:Math.PI,
    target:true,time:2,attackTime:phase==='Windup'?.2:attack.windup,elapsed:phase==='Windup'?.2:0,
    remaining:phase==='Windup'?attack.windup-.2:attack.active,skill,attack:{...attack},fields:[],
    telegraph:{...attack,origin:{x:0,y:0,z:0},direction:{x:0,y:0,z:1},total:phase==='Windup'?attack.windup:attack.active},...extra};
}
function setup(){const scene=new Scene(),fx=createEnemyEffects(scene);return {scene,fx};}
function matrices(scene){return scene.getObjectByName('敌人招式特效').children.filter(mesh=>mesh.isInstancedMesh).map(mesh=>
  Array.from(mesh.instanceMatrix.array.slice(0,mesh.count*16)));}

test('all sixteen defined skills produce phase-appropriate visible geometry without changing gameplay data',()=>{
  const {scene,fx}=setup();let covered=0;
  for(const type of enemyTypes)for(const attack of enemyDefinitions[type].attacks){
    fx.reset();let state=snapshot(type,attack.kind);
    if(attack.kind==='Beam')state={...state,state:'Chase',fields:[{kind:'regeneration',origin:{x:0,y:0,z:-6},range:5.2}]};
    if(attack.kind==='ChainExplosion'){
      state={...state,state:'Dead',hp:0};
      fx.handleEvent({type:'scenario',id:state.id,name:'MutantChainExploded',center:{x:0,y:0,z:0},radius:4.3},player);
    }
    if(attack.kind==='BurstShot')fx.handleEvent({type:'projectile',id:state.id,shot:1,origin:{x:0,y:0,z:0},direction:{x:0,y:0,z:1},range:11},player);
    const before=structuredClone(state),position={...player};fx.update(dt,[state],position);
    assert.ok(fx.getStats().instances+fx.getStats().strokeSections>0,type+'/'+attack.kind+' has a visible effect');
    assert.deepEqual(state,before);assert.deepEqual(position,player);covered++;
  }
  assert.equal(covered,16);assert.equal(scene.children.filter(child=>child.isLight).length,0);fx.dispose();
});

test('hammer impact starts on Active once, while an interrupted windup produces no impact',()=>{
  const {fx}=setup(),windup=snapshot('Executioner','HammerSlam','Windup');
  fx.update(dt,[windup],player);assert.equal(fx.getStats().bursts,0);
  fx.update(dt,[{...windup,state:'Recovery',telegraph:null,elapsed:0}],player);
  assert.equal(fx.getStats().bursts,0);assert.equal(fx.getStats().particles,0);
  fx.update(dt,[{...windup,attackTime:0,elapsed:0}],player);
  const active={...windup,state:'Active',attackTime:1.1};fx.update(dt,[active],player);
  const emitted=fx.getStats().emitted;
  assert.equal(fx.getStats().effects.filter(value=>value.kind==='shockwave').length,1);
  for(let i=1;i<=5;i++)fx.update(dt,[{...active,attackTime:1.1+i*dt,elapsed:i*dt}],player);
  assert.equal(fx.getStats().emitted,emitted);fx.dispose();
});

test('locked ground origin and +Z direction survive live position and telegraph mutations',()=>{
  const {fx}=setup(),windup=snapshot('RampantMutant','CeilingDrop','Windup',{
    position:{x:-12,y:0,z:9},telegraph:{origin:{x:4,y:0,z:-7},direction:{x:1,y:0,z:0},total:1}});
  fx.update(dt,[windup],player);
  windup.telegraph.origin.x=100;windup.telegraph.direction.x=-1;windup.position.z=100;
  fx.update(dt,[{...windup,state:'Active',attackTime:1.1}],player);
  const impact=fx.getStats().effects.find(value=>value.kind==='shockwave');
  assert.deepEqual(impact.origin,{x:4,y:0,z:-7});assert.deepEqual(impact.direction,{x:1,y:0,z:0});fx.dispose();
});

test('projectile events clone their coordinates and draw the full locked ray on the damage frame',()=>{
  const {scene,fx}=setup(),event={type:'projectile',id:'Patrol-1',shot:1,range:11,
    origin:{x:3,y:0,z:-7},direction:{x:1,y:0,z:0}};
  fx.handleEvent(event,player);event.origin.x=100;event.direction.x=-1;
  const state=snapshot('Patrol','BurstShot');fx.update(dt,[state],player);
  const shot=fx.getStats().effects.find(value=>value.kind==='pulse');
  assert.deepEqual(shot.origin,{x:3,y:.85,z:-7});assert.deepEqual(shot.direction,{x:1,y:0,z:0});
  const mesh=scene.getObjectByName('EnemyFX/cyan'),matrix=new Matrix4(),position=new Vector3();
  mesh.getMatrixAt(0,matrix);position.setFromMatrixPosition(matrix);
  assert.ok(Math.abs(position.x-8.5)<1e-6);assert.ok(Math.abs(position.z+7)<1e-6);
  assert.ok(Math.abs(new Vector3().setFromMatrixColumn(matrix,1).length()-11)<1e-6);
  for(const shot of [2,3])fx.handleEvent({...event,shot,origin:{x:3,y:0,z:-7},direction:{x:1,y:0,z:0}},player);
  fx.update(dt,[state],player);assert.equal(fx.getStats().effects.filter(value=>value.kind==='pulse').length,3);
  fx.handleEvent({...event,shot:3},player);fx.update(dt,[state],player);
  assert.equal(fx.getStats().effects.filter(value=>value.kind==='pulse').length,3);fx.dispose();
});

test('dt zero freezes particles, lifetime, matrices and event consumption',()=>{
  const {scene,fx}=setup(),state=snapshot('CyberRat','AcidSpit');
  fx.update(dt,[state],player);const before=fx.getStats(),beforeMatrices=matrices(scene);
  fx.update(0,[{...state,state:'Dead',hp:0}],{x:90,y:0,z:90});
  assert.deepEqual(fx.getStats(),before);assert.deepEqual(matrices(scene),beforeMatrices);
  fx.handleEvent({type:'scenario',id:state.id,name:'FurnaceExploded',center:state.position,radius:10});
  const paused=fx.getStats();fx.update(0,[],player);assert.deepEqual(fx.getStats(),paused);
  assert.equal(paused.pendingEvents,1);fx.dispose();
});

test('siphon and hook links clear on recovery or death, while living acid hazards outlast their caster',()=>{
  const {fx}=setup(),state=snapshot('Overseer','Siphon');
  fx.handleEvent({type:'damage',id:state.id,amount:10,skill:'Siphon'},player);
  fx.update(dt,[state],player);assert.ok(fx.getStats().persistent.some(value=>value.kind==='siphon'));
  fx.update(dt,[{...state,state:'Recovery',telegraph:null}],player);
  assert.ok(!fx.getStats().persistent.some(value=>value.kind==='siphon'));
  const acid={kind:'acid',origin:{x:2,y:0,z:3},range:1.4};
  fx.update(dt,[{...state,state:'Dead',hp:0,fields:[acid]}],player);
  assert.equal(fx.getStats().particles,0);assert.equal(fx.getStats().bursts,0);
  assert.deepEqual(fx.getStats().persistent.map(value=>value.kind),['acid']);assert.ok(fx.getStats().instances>0);
  fx.update(dt,[{...state,state:'Dead',hp:0,fields:[]}],player);assert.equal(fx.getStats().instances,0);
  const hook=snapshot('Executioner','ExecutionHook','Windup');fx.update(dt,[hook],player);
  fx.update(dt,[{...hook,state:'Recovery',telegraph:null}],player);
  assert.ok(!fx.getStats().persistent.some(value=>value.kind==='hook'));
  fx.update(dt,[{...hook,state:'GrabHold',telegraph:null}],player);
  assert.ok(fx.getStats().persistent.some(value=>value.kind==='hook'));
  fx.update(dt,[{...hook,state:'Dead',hp:0,telegraph:null}],player);
  assert.ok(!fx.getStats().persistent.some(value=>value.kind==='hook'));fx.dispose();
});

test('same-frame explosion and death keep one finite detonation, then reset removes it immediately',()=>{
  const {fx}=setup(),state=snapshot('RampantMutant','ChainExplosion','Dead',{hp:0});
  fx.handleEvent({type:'scenario',id:state.id,name:'MutantChainExploded',center:{x:2,y:0,z:4},radius:4.3});
  fx.handleEvent({type:'scenario',id:state.id,name:'EnemyDied'});fx.update(dt,[state],player);
  assert.equal(fx.getStats().effects.filter(value=>value.kind==='explosion').length,1);
  assert.ok(fx.getStats().particles>0);
  for(let i=0;i<20;i++)fx.update(.1,[state],player);
  assert.equal(fx.getStats().instances,0);assert.equal(fx.getStats().particles,0);
  fx.handleEvent({type:'scenario',id:state.id,name:'FurnaceExploded',center:state.position,radius:10});
  fx.update(dt,[state],player);fx.reset();
  assert.equal(fx.getStats().instances,0);assert.equal(fx.getStats().pendingEvents,0);assert.equal(fx.getStats().emitted,0);fx.dispose();
});

test('event storms remain bounded and all transient geometry expires',()=>{
  const {fx}=setup();
  for(let i=0;i<1000;i++)fx.handleEvent({type:'projectile',id:'Patrol-1',shot:i,origin:{x:0,y:0,z:0},direction:{x:0,y:0,z:1},range:11});
  assert.equal(fx.getStats().pendingEvents,ENEMY_EFFECT_LIMITS.events);fx.update(dt,[],player);
  const stats=fx.getStats();
  assert.ok(stats.bursts<=ENEMY_EFFECT_LIMITS.bursts);assert.ok(stats.particles<=ENEMY_EFFECT_LIMITS.particles);
  assert.ok(stats.instances<=ENEMY_EFFECT_LIMITS.instances);assert.ok(stats.draws<=8);assert.ok(stats.dropped>0);
  for(let i=0;i<15;i++)fx.update(.1,[],player);
  assert.equal(fx.getStats().instances,0);assert.equal(fx.getStats().particles,0);assert.equal(fx.getStats().bursts,0);fx.dispose();
});

test('reset reuses geometry, and dispose releases shared materials and each instance buffer exactly once',()=>{
  const {scene,fx}=setup(),root=scene.getObjectByName('敌人招式特效'),meshes=root.children.filter(mesh=>mesh.isInstancedMesh);
  const geometry=meshes[0].geometry;let geometries=0,materials=0,buffers=0;
  assert.ok(meshes.every(mesh=>mesh.geometry===geometry));geometry.addEventListener('dispose',()=>geometries++);
  meshes.forEach(mesh=>{mesh.material.addEventListener('dispose',()=>materials++);mesh.addEventListener('dispose',()=>buffers++);});
  fx.update(dt,[snapshot('DivineAvatar','DivineExecution')],player);fx.reset();
  assert.equal(fx.getStats().instances,0);assert.equal(meshes[0].geometry,geometry);assert.equal(geometries,0);
  fx.dispose();fx.dispose();fx.update(dt,[snapshot('DivineAvatar','DivineExecution')],player);
  assert.equal(geometries,1);assert.equal(materials,8);assert.equal(buffers,8);
  assert.equal(scene.getObjectByName('敌人招式特效'),undefined);assert.equal(fx.getStats().disposed,true);assert.equal(fx.getStats().instances,0);
});
