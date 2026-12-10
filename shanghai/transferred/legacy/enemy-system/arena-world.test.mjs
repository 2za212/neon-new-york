import test from 'node:test';
import assert from 'node:assert/strict';
import {createArenaWorld,moveArenaEnemy} from './arena-world.js';
import {createEnemyAgent} from './ai.js';
import {tryDisableArenaConduit} from './arena.js';

test('enemy pursuit cannot tunnel through the arena shelter or boundary',()=>{
  const world=createArenaWorld(),position={x:-7,y:0,z:5};
  moveArenaEnemy(world,position,0,-10,.48);
  assert.ok(position.z>0);
  const edge={x:0,y:0,z:0};moveArenaEnemy(world,edge,200,0,.5);
  assert.ok(edge.x<=world.bounds.maxX-.5);
});
test('the central arena corridor connects player spawn and enemy position',()=>{
  const world=createArenaWorld(),position={...world.spawn};
  moveArenaEnemy(world,position,0,-20,.48);
  assert.ok(position.z<-4);assert.equal(position.x,0);assert.equal(position.y,0);
});
test('patrol reinforcements remain engaged when the player crosses the combat line',()=>{
  const world=createArenaWorld(),position={...world.reinforcementEntry};
  const player={position:{x:0,y:0,z:8},hp:100,maxHP:100};
  const agent=createEnemyAgent({definition:'Patrol',position,player,reinforcement:true,
    world:{hasLOS:()=>true,move:(p,dx,dz)=>moveArenaEnemy(world,p,dx,dz,.75)},events:()=>{}});
  const start=Math.hypot(position.x-player.position.x,position.z-player.position.z);
  agent.alertToTarget();for(let i=0;i<10;i++)agent.update(.1);
  assert.equal(agent.getState().state,'Chase');
  assert.ok(Math.hypot(position.x-player.position.x,position.z-player.position.z)<start-1);
});

test('conduit interaction stays at the fixed field after mutants chase away',()=>{
  const world=createArenaWorld(),player={position:{x:0,y:0,z:-4},hp:100,maxHP:100};
  const agents=[-1,1].map(x=>createEnemyAgent({definition:'RampantMutant',position:{x:x*12,y:0,z:8},
    fieldPosition:world.fieldPosition,player}));
  assert.ok(agents.every(agent=>!agent.interact()));
  assert.equal(tryDisableArenaConduit('Overseer',player.position,world.fieldPosition,agents,()=>true),false);
  assert.equal(tryDisableArenaConduit('RampantMutant',{x:0,y:0,z:0},world.fieldPosition,agents,()=>true),false);
  assert.equal(tryDisableArenaConduit('RampantMutant',player.position,world.fieldPosition,agents,()=>false),false);
  assert.ok(agents.every(agent=>agent.getState().beamDisabledRemaining===0));
  assert.equal(tryDisableArenaConduit('RampantMutant',player.position,world.fieldPosition,agents,()=>true),true);
  assert.ok(agents.every(agent=>agent.getState().beamDisabledRemaining===15));
  assert.equal(tryDisableArenaConduit('RampantMutant',{x:0,y:0,z:0},world.fieldPosition,agents,()=>true),false);
  assert.equal(tryDisableArenaConduit('RampantMutant',player.position,world.fieldPosition,agents,()=>false),false);
  assert.equal(tryDisableArenaConduit('Overseer',player.position,world.fieldPosition,agents,()=>true),false);
  agents.forEach(agent=>agent.receiveDamage(1000));
  assert.equal(tryDisableArenaConduit('RampantMutant',player.position,world.fieldPosition,agents,()=>true),false);
});

test('scenario markers identify conduit and chamber without blocking the chase corridor',()=>{
  const world=createArenaWorld(),conduit=world.scene.getObjectByName('地脉导管'),chamber=world.scene.getObjectByName('抽取舱测试点');
  assert.equal(conduit.visible,false);assert.equal(chamber.visible,false);
  world.setScenario('RampantMutant');assert.equal(conduit.visible,true);assert.equal(chamber.visible,false);
  assert.ok(conduit.position.equals(world.fieldPosition));
  const position={x:0,y:0,z:-3};moveArenaEnemy(world,position,0,-6,.55);
  assert.ok(Math.abs(position.z+9)<1e-8);
  world.setScenario('Overseer');assert.equal(conduit.visible,false);assert.equal(chamber.visible,true);
  assert.ok(chamber.position.equals(world.chamberPosition));
  world.setScenario('CyberRat');assert.equal(conduit.visible,false);assert.equal(chamber.visible,false);
});
