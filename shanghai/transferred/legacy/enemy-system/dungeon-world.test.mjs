import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createDungeonWorld} from './dungeon-world.js';
import {createDungeonRun,powerStations} from './dungeon.js';
import {moveArenaEnemy} from './arena-world.js';
import {createMotor,cameraClearance} from '../nyc-motor.js';

const near=(value,target,epsilon=1e-7)=>assert.ok(Math.abs(value-target)<epsilon,`${value} != ${target}`);
const blocked=(world,x,z,r=.32,y=0)=>world.colliders.some(b=>b.max.y>y+.07&&b.min.y<y+1.75&&
  Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z))<r);

test('dungeon spawn, stages and wave sites follow the forward industrial route',()=>{
  const w=createDungeonWorld();
  assert.equal(w.scene.name,'副本一 · 回收通道');
  near(w.spawn.z,14);near(w.spawn.x,0);near(w.spawnHeading,Math.PI);
  assert.deepEqual(w.spawnFacing.toArray(),[0,0,-1]);
  assert.ok(w.bounds.maxX-w.bounds.minX>=40,'crane court opens out beyond the narrow loading entrance');
  assert.deepEqual(w.stages.map(s=>s.name),['卸货口','分拣线','压机房']);
  assert.equal(w.stages[1].triggerZ,-9);assert.equal(w.stages[2].triggerZ,-31);
  for(const s of w.stages)for(const p of s.enemySpawns){
    assert.ok(w.isPlayable(p.x,p.z));assert.equal(blocked(w,p.x,p.z,.95),false,`${s.name} blocked spawn`);
  }
  assert.ok(w.stages[0].enemySpawns.every(p=>p.z>=5&&p.z<=8));
  assert.ok(w.stages[1].enemySpawns.every(p=>p.z>=-20&&p.z<=-15));
  assert.ok(w.stages[2].enemySpawns.every(p=>p.z>=-46&&p.z<=-38));
});

test('closed gates precede their next trigger and stop enemy pursuit across the whole width',()=>{
  const w=createDungeonWorld();
  assert.deepEqual(w.gates.map(g=>g.z),[-6,-28]);
  assert.ok(w.gates.every((g,i)=>g.z>w.stages[i+1].triggerZ&&g.closed));
  for(const gate of w.gates)for(let x=w.bounds.minX+.65;x<=w.bounds.maxX-.65;x+=.5){
    const p={x,y:0,z:gate.z+2};moveArenaEnemy(w,p,0,-4,.48);
    assert.ok(p.z>gate.z+.7,`gate${gate.index} bypass at${x}`);
  }
});

test('opening gates preserves every shared collider array and unrelated collider',()=>{
  const w=createDungeonWorld(),reference=w.colliders,original=w.colliders.length;
  const external=new T.Box3(new T.Vector3(9,0,18),new T.Vector3(10,1,19));reference.push(external);
  assert.equal(w.cameraColliders,reference);assert.equal(w.solidsNear(0,0),reference);
  w.setStage(0,true);assert.deepEqual(w.gates.map(g=>g.closed),[false,true]);
  assert.equal(reference.length,original);assert.ok(reference.includes(external));
  w.setStage(1,false);assert.deepEqual(w.gates.map(g=>g.closed),[false,true]);
  w.setStage(1,true);assert.deepEqual(w.gates.map(g=>g.closed),[false,false]);
  assert.equal(reference.length,original-1);assert.equal(w.colliders,reference);assert.equal(w.cameraColliders,reference);
  for(let i=0;i<4;i++){w.setStage(0,false);w.setStage(2,true);}
  assert.equal(reference.length,original-1);assert.ok(reference.includes(external));
  w.setStage(0,false);assert.equal(reference.length,original+1);assert.deepEqual(w.gates.map(g=>g.closed),[true,true]);
});

test('cleared gates allow forward travel and emergency retreat through the full central route',()=>{
  const w=createDungeonWorld();w.setStage(1,true);
  for(const x of [-3,0,3]){
    const p={x,y:0,z:14};moveArenaEnemy(w,p,0,-64,.65,2.2);
    near(p.z,-50);near(p.x,x);moveArenaEnemy(w,p,0,64,.65,2.2);near(p.z,14);
  }
});

test('each encounter keeps a substantial lateral dodge area and wide continuous centre lane',()=>{
  const w=createDungeonWorld();w.setStage(2,false);
  for(const z of [6,-17.5,-42]){
    const p={x:-4.8,y:0,z};moveArenaEnemy(w,p,9.6,0,.6);near(p.x,4.8);
  }
  for(let z=18;z>=-50;z-=.5)for(const x of [-3,0,3])assert.equal(blocked(w,x,z,.7),false,`${x},${z}`);
});

test('normal sprint jump cannot cross either closed gate or its side seam',()=>{
  const w=createDungeonWorld();
  for(const gate of w.gates)for(const x of [-10.2,0,10.2]){
    const motor=createMotor(w,new T.Vector3(x,0,gate.z+1.6));
    for(let frame=0;frame<180;frame++)motor.update(1/60,{moveX:0,moveZ:1,sprint:true,jump:frame%35===0},0);
    assert.ok(motor.position.z>gate.z+.55,`jumped gate${gate.index} at${x}`);
    assert.ok(motor.position.y<1.2);
  }
});

test('real player motor can sprint through opened gates and return to the entrance',()=>{
  const w=createDungeonWorld();w.setStage(2,false);
  const motor=createMotor(w,w.spawn);
  for(let frame=0;frame<640;frame++)motor.update(1/60,{moveX:0,moveZ:1,sprint:true},0);
  assert.ok(motor.position.z<-49);near(motor.position.x,0);near(motor.position.y,0);
  for(let frame=0;frame<820;frame++)motor.update(1/60,{moveX:0,moveZ:-1,sprint:true},0);
  assert.ok(motor.position.z>14);assert.ok(motor.position.z<=w.bounds.maxZ-motor.radius);
});

test('closed gates block camera rays and opened gates restore the same camera boom',()=>{
  const w=createDungeonWorld();
  for(const gate of w.gates){
    w.setStage(0,false);
    const target=new T.Vector3(0,1.3,gate.z+2),desired=new T.Vector3(0,2.6,gate.z-4);
    const length=target.distanceTo(desired);
    assert.ok(cameraClearance(target,desired,w.cameraColliders)<length-1);
    w.setStage(gate.index,true);near(cameraClearance(target,desired,w.cameraColliders),length);
  }
  const target=new T.Vector3(0,1.4,14),desired=new T.Vector3(0,3,20);
  near(cameraClearance(target,desired,w.cameraColliders),target.distanceTo(desired));
});

test('completion feedback and scenario markers reset without changing physical routes',()=>{
  const w=createDungeonWorld();w.setStage(2,false);
  const count=w.colliders.length;
  assert.equal(w.scene.getObjectByName('清理完成').visible,false);
  w.setStage(2,true);assert.equal(w.getStage().complete,true);
  assert.equal(w.scene.getObjectByName('清理完成').visible,true);
  assert.equal(w.scene.getObjectByName('回收通道结算区').userData.complete,true);
  w.setScenario('RampantMutant');assert.equal(w.scene.getObjectByName('地脉导管').visible,true);
  assert.ok(w.scene.getObjectByName('地脉导管').position.equals(w.fieldPosition));
  w.setScenario('Overseer');assert.equal(w.scene.getObjectByName('地脉导管').visible,false);
  assert.equal(w.scene.getObjectByName('抽取舱测试点').visible,true);
  assert.equal(w.colliders.length,count);
  w.setStage(0,false);assert.equal(w.getStage().complete,false);assert.equal(w.scene.getObjectByName('清理完成').visible,false);
  assert.throws(()=>w.setStage(3),RangeError);assert.throws(()=>w.setStage(-1),RangeError);
});

test('both power alleys are traversable on foot and open the final court; replay powers them down',()=>{
  const w=createDungeonWorld(),motor=createMotor(w,w.spawn),run=createDungeonRun(()=>0);
  run.start();run.update(.1,motor.position,0,100);w.setStage(0,true);
  function walk(x,z,step){
    for(let frame=0;frame<500;frame++){
      const dx=x-motor.position.x,dz=z-motor.position.z,d=Math.hypot(dx,dz);
      if(d<.07)return;
      motor.update(1/60,{moveX:0,moveZ:0,actionMove:{x:dx/d*.095,z:dz/d*.095,heading:0}},0);
      step?.();
    }
    assert.fail('unreachable '+x+','+z+' from '+motor.position.toArray());
  }
  walk(0,-10);assert.equal(run.update(.1,motor.position,0,100).type,'spawn');
  w.setStage(1,false);assert.equal(run.update(.1,motor.position,0,100).type,'power-offline');w.setPower(0);
  const received=[];
  function tick(){
    const e=run.update(1/60,motor.position,0,100);
    if(!e)return;
    received.push(e.type);
    if(e.type==='power-station')w.setPower(e.power);
    if(e.type==='open-gate')w.setStage(1,true);
  }
  walk(0,-13,tick);walk(-14,-13,tick);walk(-5,-13,tick);walk(0,-19,tick);walk(14,-19,tick);walk(14,-22,tick);
  assert.deepEqual(received,['power-station','open-gate']);
  assert.equal(w.gates[1].closed,false);
  walk(14,-19);walk(0,-19);walk(0,-36);assert.equal(run.update(.1,motor.position,0,100).batch[0].id,'Overseer');
  for(const z of [-38,-48,-58])for(let x=-15;x<=15;x+=1)assert.equal(blocked(w,x,z,1.1),false);
  w.setStage(0,false);
  for(const p of powerStations)assert.equal(w.scene.getObjectByName(p.name+'踏板').userData.state,'off');
  assert.ok(w.gates.every(g=>g.closed));
});

test('inspection deck supports both stair approaches, pursuit at height and shoulder camera clearance',()=>{
  const w=createDungeonWorld();w.setStage(1,false);
  for(const [from,dir] of [[-16,1],[-4,-1]]){
    const z=-9.15,motor=createMotor(w,new T.Vector3(from,0,z));
    const body={x:from,y:0,z},agent={position:body};
    let maxPlayer=0,maxEnemy=0;
    for(let i=0;i<120;i++){
      const goal={x:from+dir*12,y:0,z};
      assert.ok(w.pursuitWaypoint(agent,goal,.75));
      moveArenaEnemy(w,body,.1*dir,0,.75,1.8);
      maxEnemy=Math.max(maxEnemy,body.y);
    }
    let sawDeck=false;
    for(let i=0;i<360&&Math.abs(motor.position.x-from)<12;i++){
      motor.update(1/60,{moveX:dir,moveZ:0},0);
      maxPlayer=Math.max(maxPlayer,motor.position.y);
      if(!sawDeck&&motor.position.y>1.1){
        sawDeck=true;
        const target=motor.position.clone().add(new T.Vector3(0,1.3,0));
        const view=target.clone().add(new T.Vector3(4,1,0));
        near(cameraClearance(target,view,w.cameraColliders),target.distanceTo(view));
      }
    }
    near(maxPlayer,1.12);near(maxEnemy,1.12);near(body.x,from+12*dir);
    for(let i=0;i<35;i++)motor.update(1/60,{moveX:0,moveZ:0},0);
    near(body.y,0);near(motor.position.y,0);
    assert.ok((motor.position.x-from)*dir>=12);
    assert.ok(w.gates[1].closed);
  }
});
