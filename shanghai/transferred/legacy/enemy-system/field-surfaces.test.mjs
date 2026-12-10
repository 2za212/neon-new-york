import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Scene} from 'three';
import {createArenaZones} from './field-surfaces.js';

const field=(kind,range,remaining=4)=>({kind,origin:{x:-3,y:2,z:7},range,remaining,total:8});
test('ground hazards keep their full radius on raised ground throughout the actual countdown',()=>{
  const scene=new Scene(),zones=createArenaZones(scene);
  zones.update([{time:3,fields:[field('explosion',6,8),field('electric',1.9,2)]}]);
  const mesh=scene.children[0],geometry=mesh.geometry,attributes=geometry.attributes.fieldData;
  assert.equal(mesh.count,2);
  const pose=new Matrix4();
  mesh.getMatrixAt(0,pose);
  assert.deepEqual([pose.elements[0],pose.elements[10],pose.elements[12],pose.elements[14]],[6,6,-3,7]);
  assert.ok(Math.abs(pose.elements[13]-2.033)<1e-6);
  assert.equal(attributes.getZ(0),0);assert.equal(attributes.getZ(1),.75);
  zones.update([{time:10.8,fields:[field('explosion',6,.2)]}]);
  assert.equal(mesh.geometry,geometry);assert.equal(mesh.count,1);
  assert.ok(Math.abs(attributes.getZ(0)-.975)<1e-6);
  mesh.getMatrixAt(0,pose);assert.equal(pose.elements[0],6);
  zones.clear();assert.equal(mesh.visible,false);
  zones.dispose();assert.equal(scene.children.length,0);
});

test('overlapping pools survive caster death and release their drawing slots on expiry or room change',()=>{
  const scene=new Scene(),zones=createArenaZones(scene);
  zones.update([{hp:0,time:3,fields:Array.from({length:19},()=>field('acid',.9))}]);
  assert.equal(scene.children[0].count,19);assert.equal(scene.children.length,1);
  zones.update([{hp:0,time:5,fields:[]}]);
  assert.equal(scene.children[0].visible,false);
  zones.update([{fields:[field('regeneration',5.2)]}]);
  assert.equal(scene.children[0].count,1);assert.equal(scene.children[0].geometry.attributes.fieldData.getX(0),1);
  zones.dispose();
});
