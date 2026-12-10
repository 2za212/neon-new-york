import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotor} from '../nyc-motor.js';
import {createMemoryCaveWorld} from './memory-cave.js';
import {CAVE_LAYOUT as places} from './memory-cave-layout.mjs';
import {createMemoryCaveProgress, MEMORY_CAVE_TORCHES} from './memory-cave-progress.mjs';

const {fork, trial, torches, boss} = places;
function enterHall(run) {
  assert.equal(run.update(fork.leftFog).event, 'fog');
  assert.equal(run.update(fork.leftFog, 2).event, 'zone:trial');
  run.update(trial.spawn, 3);
}
function openStoneDoor(run) {
  assert.equal(run.interact(trial.gateApproach).event, 'door-shake');
  assert.equal(run.update(trial.gateApproach, 3).event, 'spawn:rats-1');
  for (const wave of ['rats-1', 'rats-2', 'rats-3']) run.clearWave(wave);
}
function enterPuzzle(run) {
  enterHall(run);
  openStoneDoor(run);
  run.update(trial.shore);
  run.clearWave('shore');
  assert.equal(run.update(trial.shoreFog).event, 'zone:torches');
}
function torch(run, id) {return run.interact(MEMORY_CAVE_TORCHES.find(point => point.id === id));}

test('fog, contact with the door, the three rat waves and reaching solid shore each gate the next stage', () => {
  const run=createMemoryCaveProgress();
  assert.equal(run.interact(fork.rightGateApproach).event, 'right-blocked');
  assert.equal(run.interact(fork.rightFog).event, null);
  enterHall(run);
  assert.equal(run.getState().locked, false);
  assert.equal(run.clearWave('rats-3').state.stoneOpen, false);
  assert.equal(run.interact(trial.spawn).event, null);
  assert.equal(run.interact(trial.gateApproach).event, 'door-shake');
  assert.equal(run.update(trial.gateApproach, 1).state.shake, 1);
  assert.equal(run.update(trial.gateApproach, 2).event, 'spawn:rats-1');
  assert.equal(run.clearWave('rats-2').event, null);
  assert.equal(run.clearWave('rats-1').event, 'spawn:rats-2');
  assert.equal(run.clearWave('rats-2').event, 'spawn:rats-3');
  assert.equal(run.clearWave('rats-3').event, 'spawn:ranged');
  assert.equal(run.getState().stoneOpen, true);
  assert.equal(run.update(trial.shore, .03, false).event, null);
  assert.equal(run.update(trial.shore, .03, true).event, 'spawn:shore');
  assert.equal(run.update(trial.shoreFog).event, null);
  run.clearWave('shore');
  assert.equal(run.getState().shoreOpen, true);
  assert.equal(run.update(trial.shoreFog).event, 'zone:torches');
});

test('wrong and duplicate flames, the blackout, player-triggered boss and central exit obey the run order', () => {
  const run=createMemoryCaveProgress();
  enterPuzzle(run);
  assert.equal(run.interact(torches.clue).event,'clue');
  assert.equal(torch(run,'rain').event,'lit');
  assert.equal(torch(run,'rain').event,'already-lit');
  assert.equal(torch(run,'leaf').event,'wrong');
  assert.deepEqual(run.getState().litTorches,[]);
  for (const id of ['rain','sprout','flower']) assert.equal(torch(run,id).event,'lit');
  const fourth=torch(run,'leaf');
  assert.equal(fourth.event,'torches-complete');
  assert.equal(fourth.state.litTorches.length,4);
  assert.equal(fourth.state.rightUnlocked,false);
  assert.equal(run.update(torches.center,.81).state.litTorches.length,0);
  assert.equal(run.update(torches.center,.27).event,'zone:fork');
  run.update(fork.returnSpawn,.7);
  assert.equal(run.getState().rightUnlocked,true);
  assert.equal(run.update(fork.rightFog).event,null);
  assert.equal(run.interact(fork.rightFog).event,'zone:boss');
  assert.equal(run.update(boss.spawn).event,null);
  assert.equal(run.update(boss.center).event,'spawn:boss');
  assert.equal(run.interact(boss.exit).event,null);
  assert.equal(run.clearWave('boss').event,'victory');
  assert.equal(run.interact(boss.exit).event,'exit-unbound');
  assert.equal(run.interact(boss.spawn).event,null);
  try {
    boss.exitDestination={x:4,z:2};
    assert.deepEqual(run.interact(boss.exit),{state:run.getState(),event:'exit-transfer',destination:{x:4,z:2}});
  } finally {boss.exitDestination=null;}
  assert.equal(run.reset().rightUnlocked,false);
});

test('checkpoint retry restores the correct wave, opposite bank and return to fork', () => {
  const run=createMemoryCaveProgress();
  enterHall(run);
  run.interact(trial.gateApproach);
  run.update(trial.gateApproach,2.1);
  run.clearWave('rats-1');
  run.retry();
  assert.deepEqual(run.getCheckpoint().waves,['rats-2']);
  run.clearWave('rats-2');run.clearWave('rats-3');
  assert.ok(run.getCheckpoint().position.z > trial.lavaStart.z);
  run.update(trial.shore);
  assert.deepEqual(run.getCheckpoint().waves,['shore']);
  assert.ok(run.getCheckpoint().position.z < trial.lavaEnd.z);
  run.clearWave('shore');run.update(trial.shoreFog);
  for(const id of ['rain','sprout','flower','leaf'])torch(run,id);
  assert.equal(run.retry().state.rightUnlocked,true);
  assert.deepEqual(run.getCheckpoint().position, fork.returnSpawn);
});

test('the starting fork has a divider and the right passage stays blocked until the black fog lifts', () => {
  const world=createMemoryCaveWorld('fork');
  const motor=createMotor(world,world.spawn);
  for(let i=0;i<360;i++)motor.update(1/30,{moveX:0,moveZ:1,sprint:true},0);
  assert.ok(motor.position.z < -6 && motor.position.z > -21);
  assert.equal(world.isPlayable(fork.rightFog.x,fork.rightFog.z,.31),false);
  world.setRightGateOpen(true);
  assert.equal(world.isPlayable(fork.rightFog.x,fork.rightFog.z,.31),true);
});
