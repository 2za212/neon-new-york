import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Scene,Vector3} from 'three';
import {coverEndpoint,createAttackStrokes,maxAttackStrokeSections} from './attack-visuals.js';
import {createEnemyEffects} from './effects.js';

test('attack ribbons have pointed ends, continuous joins and only upload live vertices',()=>{
  const scene=new Scene(),fx=createAttackStrokes(scene),mesh=scene.children[0];
  fx.draw('violet',.14,.8,16,t=>({x:t,y:Math.sin(Math.PI*t),z:t*t}));
  fx.finish();
  assert.equal(fx.sections,16);assert.equal(mesh.geometry.drawRange.count,96);
  const {position,heading,stroke}=mesh.geometry.attributes;
  assert.equal(stroke.getY(0),0);assert.equal(stroke.getY(63),0);
  assert.ok(stroke.getY(30)>.13);
  for(let i=1;i<16;i++){
    for(const attr of [position,heading]){
      const previous=new Vector3().fromBufferAttribute(attr,4*i-2);
      assert.ok(previous.equals(new Vector3().fromBufferAttribute(attr,4*i)));
    }
  }
  assert.equal(position.updateRanges[0].count,16*4*3);
  fx.draw('amber',.1,1,maxAttackStrokeSections,()=>new Vector3());
  assert.equal(fx.sections,16,'one oversized request must not erase an existing attack');
  fx.reset();assert.equal(mesh.visible,false);assert.equal(mesh.geometry.drawRange.count,0);
  let freed=0;mesh.geometry.addEventListener('dispose',()=>freed++);
  fx.dispose();assert.equal(freed,1);assert.equal(scene.children.length,0);
});

test('cover uses physical ray length on slopes and does not mutate the cast',()=>{
  const start={x:-2,y:3,z:6},end={x:-2,y:6,z:10};
  assert.deepEqual(coverEndpoint(start,end,()=>2.5),{x:-2,y:4.5,z:8});
  assert.equal(coverEndpoint(start,end,()=>5),end);
  assert.deepEqual(coverEndpoint(start,end,()=>0),start);
  assert.deepEqual(start,{x:-2,y:3,z:6});assert.deepEqual(end,{x:-2,y:6,z:10});
});

test('patrol draws to first cover on the damage frame, and a cave dart disappears at the same cover',()=>{
  const scene=new Scene(),fx=createEnemyEffects(scene,{visibleDistance:(a,b)=>Math.min(2,Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z))});
  fx.handleEvent({type:'projectile',id:'patrol',shot:1,range:9,origin:{x:4,y:1,z:0},direction:{x:0,z:1}});
  fx.update(.016,[]);
  const beam=scene.getObjectByName('EnemyFX/cyan'),matrix=new Matrix4();beam.getMatrixAt(0,matrix);
  const midpoint=new Vector3().setFromMatrixPosition(matrix),length=new Vector3().setFromMatrixColumn(matrix,1).length();
  assert.ok(Math.abs(midpoint.z-1)<1e-6&&Math.abs(length-2)<1e-6);
  fx.reset();
  const start={x:0,y:4,z:0},shot={id:'ledge',hp:30,type:'Patrol',state:'Active',skill:'BurstShot',
    attack:{kind:'BurstShot',range:12},position:start,telegraph:{origin:start,direction:{x:0,z:1}}};
  fx.update(.016,[{...shot,projectile:{travel:.9,slope:-.6}}]);
  assert.ok(fx.getStats().strokeSections>0);
  fx.update(.016,[{...shot,projectile:{travel:2.8,slope:-.6}}]);
  assert.equal(fx.getStats().strokeSections,0);assert.equal(fx.getStats().instances,0);
  fx.dispose();
});

test('the siphon only attaches along its active aimed lane and drops on interruption',()=>{
  const scene=new Scene(),fx=createEnemyEffects(scene);
  const origin={x:0,y:.2,z:0},direction={x:1,z:0},skill={kind:'Siphon',range:6.5,width:.45,shape:'line'};
    const siphonOrigin={x:1.18,y:1.26,z:.08};
    const active={id:'heavy',hp:90,state:'Active',position:origin,attack:skill,telegraph:{origin,direction},siphonOrigin};
  fx.update(.016,[active],{x:4,y:.2,z:2});assert.equal(fx.getStats().strokeSections,0);
  fx.update(.016,[active],{x:4,y:.2,z:.1});assert.ok(fx.getStats().strokeSections>=36);
    assert.deepEqual(fx.getStats().persistent.find(field=>field.kind==='siphon').origin,siphonOrigin);
  fx.update(.016,[{...active,state:'Recovery'}],{x:4,y:.2,z:.1});
  assert.equal(fx.getStats().strokeSections,0);
  fx.dispose();
});

test('acid bubbles stay at the pool surface and ripple after bursting',()=>{
  const scene=new Scene(),fx=createEnemyEffects(scene),center={x:-2,y:3,z:1};
  const state={id:'rat',hp:0,state:'Dead',fields:[{kind:'acid',range:.9,origin:center}]};
  fx.handleEvent({type:'pool',id:'rat',pool:{center}});
  let sawRipple=false,delta=0;
  const bubbles=scene.getObjectByName('EnemyFX/acid'),matrix=new Matrix4();
  for(let frame=0;frame<150;frame++){
    fx.update(1/60,[state]);
    if(fx.getStats().strokeSections)sawRipple=true;
    if(frame>20&&frame%2===0)delta+=bubbles.count;
    assert.ok(bubbles.count<=9);
    for(let i=0;i<bubbles.count;i++){
      bubbles.getMatrixAt(i,matrix);
      assert.ok(matrix.elements[13]<center.y+.13);
      assert.ok(new Vector3().setFromMatrixColumn(matrix,0).length()<.075);
    }
  }
  assert.ok(sawRipple&&delta>0);
  fx.dispose();
});
