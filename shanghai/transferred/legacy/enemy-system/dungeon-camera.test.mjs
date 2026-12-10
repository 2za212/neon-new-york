import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createDungeonWorld} from './dungeon-world.js';
import {findDungeonCameraFallback} from './dungeon-camera.js';
import {cameraClearance} from '../nyc-motor.js';

function fallbackAt(world,x,z,yaw=0,feet=0){
  const target=new T.Vector3(x,feet+1.25,z);
  const boom=6.95, pitch=.215, horizontal=boom*Math.cos(pitch);
  const desired=target.clone().add(new T.Vector3(Math.sin(yaw)*horizontal,boom*Math.sin(pitch),Math.cos(yaw)*horizontal));
  return {target,desired,result:findDungeonCameraFallback(target,desired,world)};
}
function safe(target,result){
  assert.ok(result,'expected a dungeon fallback');
  assert.ok(result.distance>=2.4);
  assert.ok(result.position.toArray().every(Number.isFinite));
  assert.ok(cameraClearance(target,result.position,result.colliders)>=target.distanceTo(result.position)-1e-6,'camera ray crosses a padded wall');
  for(const box of result.colliders){
    assert.ok(!box.clone().expandByScalar(.24).containsPoint(result.position),'camera probe inside a wall or raised door');
  }
}

test('rear-wall regression: ordinary zero boom becomes a safe visible shoulder',()=>{
  const world=createDungeonWorld();
  const {target,desired,result}=fallbackAt(world,4.1618,20.69);
  assert.equal(cameraClearance(target,desired,world.colliders),0);
  safe(target,result);
  assert.ok(result.position.y>target.y);
});

test('every outer wall and corner retains a full safe alternate camera',()=>{
  const world=createDungeonWorld();world.setStage(2,false);
  for(const [x,z,yaw] of [[0,20.69,0],[0,-65.69,Math.PI],[-10.94,14,-Math.PI/2],[10.94,14,Math.PI/2],
    [-10.94,20.69,-Math.PI/4],[10.94,20.69,Math.PI/4],[-20.69,-65.69,-3*Math.PI/4],[20.69,-65.69,3*Math.PI/4]]){
    const {target,result}=fallbackAt(world,x,z,yaw);safe(target,result);
  }
});

test('closed gate approached from either side keeps the camera on the safe side',()=>{
  const world=createDungeonWorld();
  for(const gate of world.gates)for(const sign of [-1,1]){
    const {target,result}=fallbackAt(world,0,gate.z+sign*.59,sign<0?0:Math.PI);safe(target,result);
    assert.equal(Math.sign(result.position.z-gate.z),sign);
  }
});

test('jumping under an open gate cannot put the alternate camera in its raised panel',()=>{
  const world=createDungeonWorld();world.setStage(2,false);
  for(const gate of world.gates){
    // Add a close side obstacle to request a fallback directly below the leaf.
    const obstacle=new T.Box3(new T.Vector3(.31,0,gate.z-2),new T.Vector3(1,5.4,gate.z+2));
    world.colliders.push(obstacle);
    const {target,result}=fallbackAt(world,0,gate.z,Math.PI/2,1.05);safe(target,result);
    assert.ok(result.colliders.some(b=>b.min.y>5),'raised geometry included in camera-only solids');
    world.colliders.splice(world.colliders.indexOf(obstacle),1);
  }
});

test('side covers yield safe shoulders without altering movement or camera arrays',()=>{
  const world=createDungeonWorld(),reference=world.colliders,count=reference.length;
  for(const [x,z,yaw] of [[-6, .21,Math.PI],[6,.21,Math.PI],[-6,-22.19,Math.PI],[6,-22.19,Math.PI]]){
    const {target,result}=fallbackAt(world,x,z,yaw);safe(target,result);
  }
  assert.equal(world.colliders,reference);assert.equal(world.cameraColliders,reference);assert.equal(reference.length,count);
});

test('normal dungeon boom and non-dungeon worlds never request fallback',()=>{
  const world=createDungeonWorld();
  assert.equal(fallbackAt(world,0,14).result,null);
  const target=new T.Vector3(0,1.25,0),desired=new T.Vector3(0,2,6);
  assert.equal(findDungeonCameraFallback(target,desired,{colliders:world.colliders}),null);
});
