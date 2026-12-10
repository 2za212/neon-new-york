import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createEnemyAI} from './ai.js';
import {getDungeonEnemyDefinition} from './definitions.js';
import {createDungeonWorld} from './dungeon-world.js';
import {createDungeonPursuit} from './dungeon-pursuit.js';
import {moveArenaEnemy} from './arena-world.js';
import {cameraClearance} from '../nyc-motor.js';

const p=(x,z)=>({x,y:0,z});
const radius={CyberRat:.38,Patrol:.75,Overseer:getDungeonEnemyDefinition('Overseer').bodyRadius};
function encounter(map,type,position,target){
  const warnings=[],damage=[],player={position:target,hp:100,maxHP:100};
  const definition=getDungeonEnemyDefinition(type),body=radius[type],height=definition.bodyHeight??1.8;
  const hasLOS=(from,to)=>{
    const a=new Vector3(from.x,.8,from.z),b=new Vector3(to.x,.8,to.z);
    return cameraClearance(a,b,map.colliders,.035)>=a.distanceTo(b)-.06;
  };
  const agent=createEnemyAI({definition,position,player,
    world:{hasLOS,pursuitWaypoint:(actor,goal)=>map.pursuitWaypoint(actor,goal,body),
      move:(at,dx,dz)=>moveArenaEnemy(map,at,dx,dz,body,height)},
    events(event){
      if(event.name==='AttackTelegraph')warnings.push(event.agent.getState().time);
      if(event.type==='damage')damage.push(event.agent.getState().time);
    }});
  function step(){
    agent.update(1/60);
    for(const {min,max} of map.colliders)if(max.y>.06&&min.y<height){
      const dx=Math.max(min.x-position.x,0,position.x-max.x),dz=Math.max(min.z-position.z,0,position.z-max.z);
      assert.ok(Math.hypot(dx,dz)>=body-1e-8,'enemy body entered solid cover');
    }
  }
  agent.alertToTarget();return {agent,step,hasLOS,warnings,damage,player};
}

test('rats and patrols flank actual cover before acquiring a firing line and telegraphing',()=>{
  const map=createDungeonWorld();
  for(const [sector,type,from,goal] of [
    [0,'CyberRat',p(-4.1,5.4),p(-6.7,-4.5)],[0,'CyberRat',p(4.3,5),p(6.7,-4.5)],
    [1,'Patrol',p(-3.5,-19),p(-7.1,-26.4)],[1,'Patrol',p(3.8,-18),p(7.1,-26.4)],
    [1,'Patrol',p(-3.5,-19),p(-6.5,-26.4)],
    // A player can stand almost flush with the box even when the heavy cannot.
    [1,'Overseer',p(-3.5,-19),p(-6.2,-25.96)],
  ]){
    map.setStage(sector,false);
    const run=encounter(map,type,from,goal);
    assert.equal(run.hasLOS(from,goal),false);
    for(let i=0;i<600&&!run.warnings.length;i++)run.step();
    assert.equal(run.warnings.length,1,type+' failed to find a clear firing line');
    assert.equal(run.hasLOS(from,goal),true);
    assert.equal(run.damage.length,0,'cover must protect until a full windup');
    assert.ok(run.agent.getState().telegraph.total>=.7);
  }
});

test('furnace chassis fits both open gates and must steer around overhead steel that clears the scout',()=>{
  const world=createDungeonWorld(),definition=getDungeonEnemyDefinition('Overseer');
  world.setStage(1,true);
  const position=p(0,14);
  moveArenaEnemy(world,position,0,-55,definition.bodyRadius,definition.bodyHeight);
  assert.ok(Math.abs(position.z+41)<1e-6,'the elite can cross both thresholds to the press room');

  const steel=world.colliders.find(b=>b.userData?.name==='铸钢压机立柱'&&b.min.y>1.8);
  assert.ok(steel&&steel.min.y<definition.bodyHeight);
  const bay={bounds:world.bounds,colliders:[steel]};
  const waypoint=createDungeonPursuit(bay);
  const x=(steel.min.x+steel.max.x)/2,from=p(x,steel.max.z+3),goal=p(x,steel.min.z-3);
  // Same width deliberately isolates vertical clearance and the route cache key.
  assert.equal(waypoint({position:from},goal,definition.bodyRadius),goal);
  const detour=waypoint({position:from,definition},goal,definition.bodyRadius);
  assert.ok(detour&&Math.abs(detour.x-x)>definition.bodyRadius,'wide upper armour must clear the overhang');
});

test('closed gate denies pursuit, home leash still expires and opening the gate invalidates the route',()=>{
  const map=createDungeonWorld(),home=p(0,4),goal=p(0,-10),run=encounter(map,'CyberRat',{...home},goal);
  assert.equal(map.pursuitWaypoint(run.agent,goal,radius.CyberRat),undefined);
  for(let i=0;i<60*43;i++)run.step();
  assert.equal(run.warnings.length,0);assert.equal(run.damage.length,0);
  assert.equal(run.agent.state,'Idle');assert.ok(Math.hypot(home.x-run.agent.position.x,home.z-run.agent.position.z)<1.01);
  map.setStage(0,true);
  assert.deepEqual(map.pursuitWaypoint(run.agent,goal,radius.CyberRat),goal);
  run.agent.alertToTarget();
  for(let i=0;i<900&&!run.warnings.length;i++)run.step();
  assert.equal(run.warnings.length,1);
  map.setStage(0,false);
  assert.equal(map.pursuitWaypoint({position:home},goal,radius.CyberRat),undefined);
});
