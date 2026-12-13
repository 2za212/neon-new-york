import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRapierAfterimages} from './nyc-rapier-afterimages.js';

function rig(){
  const scene=new T.Scene(),actor=new T.Group(),body=new T.Group(),parent=new T.Group();
  scene.add(actor);actor.add(body,parent);
  const geometry=new T.BufferGeometry(),bone=new T.Bone();
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 0,1,0, .25,1.25,0],3));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0],4));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(12),4));
  const skin=new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());body.add(skin);
  skin.add(bone);skin.bind(new T.Skeleton([bone]));
  const sword=new T.Mesh(new T.BoxGeometry(.05,.75,.04),new T.MeshBasicMaterial());
  sword.position.set(.2,.87,0);bone.add(sword);
  const preference={matches:false};
  const ghosts=createRapierAfterimages({actor,body,sword,parent,reducedMotion:preference});
  return {scene,actor,bone,skin,sword,preference,ghosts,group:parent.getObjectByName('Rapier dodge afterimages')};
}

test('afterimages freeze the actual skinned pose and held blade in world space',()=>{
  const {scene,actor,bone,skin,sword,ghosts,group}=rig();
  actor.position.set(1,0,-4);actor.rotation.y=.3;
  ghosts.begin();
  actor.position.x+=.8;bone.rotation.z=.54;ghosts.update(1/60);scene.updateMatrixWorld(true);
  const slot=group.children[0],points=slot.children[0];
  const worldPoint=i=>points.localToWorld(new T.Vector3().fromBufferAttribute(points.geometry.attributes.position,i));
  const correct=skin.localToWorld(skin.getVertexPosition(2,new T.Vector3()));
  const blade=sword.getWorldPosition(new T.Vector3());
  assert.ok(worldPoint(2).distanceTo(correct)<1e-6);
  assert.ok(slot.children[1].getWorldPosition(new T.Vector3()).distanceTo(blade)<1e-6);
  assert.equal(points.material.opacity,.25);assert.equal(slot.children[1].material.opacity,.31);
  actor.rotation.y=-1.3;bone.rotation.z=-.7;actor.position.z+=.1;
  ghosts.update(1/60);scene.updateMatrixWorld(true);
  assert.ok(worldPoint(2).distanceTo(correct)<1e-6);
  assert.ok(points.material.opacity<.25);
  assert.ok(slot.children[1].getWorldPosition(new T.Vector3()).distanceTo(blade)<1e-6);
  assert.ok(sword.getWorldPosition(new T.Vector3()).distanceTo(blade)>.1);
});

test('island step freezes voxel samples, then the ordinary dodge returns to points',()=>{
  const {scene,actor,skin,bone,ghosts,group}=rig();
  ghosts.begin(true);actor.position.x=.87;bone.rotation.z=.6;
  ghosts.update(.016);scene.updateMatrixWorld(true);
  const slot=group.children[0],pool=slot.getObjectByName('踏虚 · 身影');
  assert.equal(pool.material.blending,T.AdditiveBlending);
  assert.equal(pool.geometry.hasAttribute('color'),false);
  assert.equal(slot.children[1].visible,false);
  assert.equal(pool.count,ghosts.stats.pointsPerEcho);
  assert.equal(slot.children[0].visible,false);
  const at=()=>{const m=new T.Matrix4();pool.getMatrixAt(2,m);return pool.localToWorld(new T.Vector3().setFromMatrixPosition(m));};
  const expected=skin.localToWorld(skin.getVertexPosition(2,new T.Vector3()));
  assert.ok(at().distanceTo(expected)<1e-6);
  const alpha=pool.material.opacity;
  actor.position.z+=1;bone.rotation.z=-.7;ghosts.update(.032);scene.updateMatrixWorld(true);
  assert.ok(at().distanceTo(expected)<1e-6);
  assert.equal(ghosts.stats.active,2);
  assert.ok(pool.material.opacity<alpha);
  ghosts.begin();actor.position.x+=.87;ghosts.update(.016);
  assert.equal(slot.children[0].visible,true);assert.equal(pool.visible,false);
  assert.equal(slot.children[1].visible,true);
});

test('emission requires real movement, stays bounded and stops on reset, scene exit and reduced motion',()=>{
  const {actor,scene,preference,ghosts,group}=rig();
  ghosts.begin();
  for(let i=0;i<30;i++)ghosts.update(1/60);
  assert.equal(ghosts.stats.spawned,0);
  for(let i=0;i<6;i++){actor.position.z-=.42;ghosts.update(.025);}
  assert.equal(ghosts.stats.spawned,2);assert.equal(ghosts.stats.active,2);
  ghosts.update(0);assert.equal(ghosts.stats.active,2);
  ghosts.update(.20);assert.equal(ghosts.stats.active,0);
  actor.position.z-=1;ghosts.update(.01);assert.equal(ghosts.stats.active,0);
  ghosts.begin();actor.position.z-=.8;ghosts.update(.01);assert.equal(ghosts.stats.active,1);
  preference.matches=true;ghosts.update(1/60);assert.equal(group.visible,false);
  ghosts.begin();actor.position.z-=1;ghosts.update(1/60);assert.equal(ghosts.stats.spawned,0);
  preference.matches=false;ghosts.begin();actor.position.x+=.8;ghosts.update(1/60);
  scene.remove(actor);assert.equal(group.visible,false);
  scene.add(actor);ghosts.begin();actor.position.x+=.8;ghosts.update(1/60);
  ghosts.clear();assert.equal(group.visible,false);assert.equal(ghosts.stats.active,0);
});
