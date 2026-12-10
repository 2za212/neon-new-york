import test from 'node:test';
import assert from 'node:assert/strict';
import {createDungeonRun,separateDungeonEnemies,powerStations} from './dungeon.js';
import {createDungeonWorld} from './dungeon-world.js';
import {getDungeonEnemyDefinition} from './definitions.js';

test('opening ranges from five to ten rats; advancing needs both a clear and crossing the next gate',()=>{
  for(let i=0;i<6;i++){
    const run=createDungeonRun(()=>(i+.1)/6);
    const initial=run.start();
    assert.equal(initial.batch.length,5+i);
    assert.ok(initial.batch.every(e=>e.id==='CyberRat'));
    assert.equal(run.start(),undefined);
    const tick=(z,alive)=>run.update(.1,z,alive,80);
    assert.equal(tick(-10,1),undefined);
    assert.equal(tick(8,0).type,'open-gate');
    assert.equal(tick(-8,0),undefined);
    assert.deepEqual(tick(-9,0).batch.map(e=>e.id).sort(),['CyberRat','CyberRat','CyberRat','Patrol','Patrol']);
    assert.equal(tick(-33,1),undefined);
    assert.equal(tick(-19,0).type,'power-offline');
    assert.equal(tick(-40,0),undefined,'running north cannot skip the power room');
    assert.equal(tick(powerStations[1],0).type,'wrong-station');
    assert.equal(tick(powerStations[1],0),undefined,'standing on a switch does not repeat the message');
    assert.equal(tick({...powerStations[0],y:1.2},0),undefined);
    assert.equal(tick(powerStations[0],0).type,'power-station');
    assert.equal(tick(powerStations[0],0),undefined);
    assert.equal(tick(powerStations[1],0).type,'open-gate');
    assert.equal(tick(-30.9,0),undefined);
    assert.deepEqual(tick(-31,0).batch.map(e=>e.id),['Overseer']);
    assert.equal(run.update(1,-40,0,80),undefined);
    assert.deepEqual(run.update(1.41,-40,0,80).batch.map(e=>e.id),['CyberRat','CyberRat','Patrol']);
    assert.equal(tick(-40,1),undefined);
    assert.equal(tick(-40,0).type,'victory');
    assert.equal(tick(-40,0),undefined);
    const end=run.snapshot(0);
    assert.equal(end.defeated,end.total);
    assert.equal(end.total,14+i);
  }
});

test('defeat takes priority over a wave clear and a fresh run has no progress from an earlier attempt',()=>{
  const run=createDungeonRun(()=>0);run.start();
  assert.equal(run.update(.1,8,0,0).type,'defeat');
  assert.equal(run.update(5,-31,0,100),undefined);
  assert.equal(run.snapshot(0).phase,'lost');
  const fresh=createDungeonRun(()=>0);fresh.start();
  assert.deepEqual(fresh.snapshot(5),{sector:0,phase:'battle',total:14,defeated:0,elapsed:0,rats:5,power:0});
  fresh.fail();assert.equal(fresh.update(5,-31,0,100),undefined);
  assert.equal(fresh.snapshot(0).defeated,0);
});

test('a failed escort load counts only enemies the player actually defeated',()=>{
  for(const eliteAlive of [0,1]){
    const run=createDungeonRun(()=>0);run.start();
    run.update(.1,8,0,100);run.update(.1,-9,0,100);
    run.update(.1,-19,0,100);for(const p of powerStations)run.update(.1,p,0,100);
    run.update(.1,-31,0,100);
    assert.equal(run.update(2.5,-40,eliteAlive,100).type,'spawn');
    run.fail();
    assert.equal(run.snapshot(0).defeated,11-eliteAlive);
  }
});

test('actual encounter placements clear map colliders for each enemy body',()=>{
  const world=createDungeonWorld(),run=createDungeonRun(()=>.999);
  const radius={CyberRat:.38,Patrol:.75,Overseer:getDungeonEnemyDefinition('Overseer').bodyRadius};
  function check(batch){
    for(const {id,position:{x,z}} of batch){
      assert.ok(world.isPlayable(x,z));
      assert.ok(world.colliders.every(box=>Math.hypot(Math.max(box.min.x-x,0,x-box.max.x),
        Math.max(box.min.z-z,0,z-box.max.z))>radius[id]));
    }
  }
  check(run.start().batch);
  run.update(.1,14,0,100);world.setStage(0,true);check(run.update(.1,-9,0,100).batch);
  run.update(.1,-20,0,100);for(const p of powerStations)run.update(.1,p,0,100);
  world.setStage(1,true);check(run.update(.1,-31,0,100).batch);
  check(run.update(2.5,-40,1,100).batch);
});

test('waiting rats separate from each other without sliding an enemy away from its locked warning',()=>{
  const units=['Windup','Chase','Chase'].map(state=>({state,hp:20,position:{x:0,z:0},definition:{id:'CyberRat'}}));
  const move=(p,x,z)=>{p.x+=x;p.z+=z;};
  for(let frame=0;frame<120;frame++)separateDungeonEnemies(units,move,{CyberRat:.38},1/60);
  assert.deepEqual(units[0].position,{x:0,z:0});
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
    assert.ok(Math.abs(units[i].position.x-units[j].position.x)>.74);
  }
});
