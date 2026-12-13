import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {roadTraffic,skyTraffic,trafficBlocks} from '../traffic.js';
import {streetWall} from '../street-walls.js';
import {roadMesh} from '../fleet-surface.ts';

function simulation(){
 const cars=[];
 const tick=roadTraffic(kind=>{
  const car={kind,position:{set(x,y,z){this.x=x;this.y=y;this.z=z;}},rotation:{y:0}};
  cars.push(car);return car;
 });
 tick(0);
 return {cars,tick};
}

it('starts the roads separately from aircraft and ferries and stops short of a crossing player',()=>{
 const {cars,tick}=simulation();
 const sky=[];
 skyTraffic(kind=>{sky.push(kind);return {position:{set(){}},rotation:{y:0}};})(0);
 expect(sky).toContain('metro');
 expect(sky).not.toContain('taxi');
 const market=cars.filter(({position:p})=>Math.hypot(p.x-121,p.z+187)<90);
 expect(market.length).toBeGreaterThanOrEqual(6);
 const taxi=market[0],p=taxi.position;
 const actor={x:p.x+12*Math.cos(taxi.rotation.y),y:p.y,z:p.z-12*Math.sin(taxi.rotation.y)};
 expect(trafficBlocks(p.x,p.z,p.y)).toBe(true);
 expect(trafficBlocks(p.x,p.z,10)).toBe(false);
 for(let step=1;step<120;step++){
  tick(step/12,actor);
  expect(trafficBlocks(actor.x,actor.z,actor.y)).toBe(false);
  expect(p.y).toBeGreaterThan(-1);
 }
 expect(Math.hypot(p.x-actor.x,p.z-actor.z)).toBeLessThan(4);
 for(let step=120;step<200;step++)tick(step/12);
 expect(Math.hypot(p.x-actor.x,p.z-actor.z)).toBeGreaterThan(15);
});

it('keeps the rolling fleet and its corners clear of the baked street walls',()=>{
 const {cars,tick}=simulation();
 expect(cars.length).toBeGreaterThan(160);
 expect(cars.length).toBeLessThan(230);
 for(let step=0;step<1900;step++){
  tick(step*.15);
  if(step%2)continue;
  for(const {rotation,position:p} of cars){
   const dx=Math.cos(rotation.y),dz=-Math.sin(rotation.y);
   if(!Number.isFinite(dx+dz+p.x+p.y+p.z))throw Error('invalid road sample');
   for(const a of [-3.51,0,3.51])for(const b of [-1.12,1.12]){
    const x=p.x+dx*a-dz*b,z=p.z+dz*a+dx*b;
    if(streetWall(x,z))throw Error(`street wall at ${x},${z}`);
   }
  }
 }
});

// Decode only the float accessors needed by the four moving models. The
// source meshes and their structure must remain unchanged after decoration.
it('seats all lamp lenses beyond the body and leaves shared fleet geometry intact',()=>{
 const b=readFileSync(new URL('../city/fleet.glb',import.meta.url));
 const off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 const take=i=>{
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  return new Float32Array(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC2'?2:3));
 };
 let count=0;
 for(const m of doc.meshes){
  if(!/moving-(taxi|coach|van|bus)$/.test(m.name))continue;
  count++;
  const a=m.primitives[0].attributes;
  const attributes={position:take(a.POSITION),normal:take(a.NORMAL),uv1:take(a.TEXCOORD_1)};
  const original=attributes.position.slice();
  const index=doc.accessors[m.primitives[0].indices],view=doc.bufferViews[index.bufferView];
  const T=index.componentType===5125?Uint32Array:Uint16Array;
  const indices=new T(b.buffer,b.byteOffset+off+8+(view.byteOffset||0)+(index.byteOffset||0),index.count);
  const mesh=roadMesh({attributes,indices,submeshes:[{indexOffset:0,indexCount:indices.length,topology:'triangle-list',materialSlot:0}]},m.name);
  const out=mesh.attributes;
  expect(mesh.indices.length).toBe(indices.length+18);
  expect(out.position.length).toBe(original.length+24);
  expect(mesh.vertices.length).toBeGreaterThan(0);
  expect(mesh.vertices.every(Number.isFinite)).toBe(true);
  const xs=tag=>Array.from(out.position).filter((_,i)=>i%3===0&&out.uv1[i/3*2]===tag);
  for(const tag of [221,222,223,224,226,227,228,229,230])expect(xs(tag).length).toBeGreaterThan(0);
  expect(Math.max(...xs(223))).toBeGreaterThan(Math.max(...xs(221)));
  expect(Math.min(...xs(224))).toBeLessThan(Math.min(...xs(221)));
  expect(original).toEqual(attributes.position);
  expect(out.uv1).not.toBe(attributes.uv1);
 }
 expect(count).toBe(4);
});
