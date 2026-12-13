import {expect,it} from 'vitest';
import {hasStreetFloor,immediateCells} from '../street-coverage.ts';
import {arcadeAtlas} from '../arcade-texture.ts';
import roads from '../routes.json';
import roofs from '../roof-caps.json';

const cells=new Map(Object.keys(roofs).map(key=>{
 const [x,z]=key.split('_').map(s=>Number(s)*256+128);
 return [key,{key,x:x!,z:z!}] as const;
}));
const at=(x:number,z:number)=>Array.from(cells.values(),tile=>({tile,distance:Math.hypot(tile.x-x,tile.z-z)})).sort((a,b)=>a.distance-b.distance);
it('enters the residence or market without waiting for the second ring',()=>{
 for(const [x,z] of [[175,-685],[138,-186]] as const){
  const order=at(x,z),first=immediateCells(order,x,z);
  expect(first).toHaveLength(1);
  expect(order.filter(d=>d.distance<310).length).toBeGreaterThan(3);
  expect(hasStreetFloor(cells,x,z,()=>false)).toBe(false);
  expect(hasStreetFloor(cells,x,z,k=>k===first[0]!.tile.key)).toBe(true);
 }
});
it('holds all crossing tiles at a four-way boundary and never admits NaN',()=>{
 const x=256,z=-256,entry=immediateCells(at(x,z),x,z);
 expect(entry).toHaveLength(4);
 for(const current of entry)expect(hasStreetFloor(cells,x,z,key=>key!==current.tile.key)).toBe(false);
 expect(hasStreetFloor(cells,x,z,()=>true)).toBe(true);
 expect(hasStreetFloor(cells,NaN,z,()=>true)).toBe(false);
});
it('the principal routes share the existing atlas, with no spill into type plates',()=>{
 const atlas=arcadeAtlas(),pixels=atlas.data as Uint8Array;
 expect(pixels.length).toBe(2048*2048*4);
 expect(pixels.subarray(640*2048*4,664*2048*4).every(v=>v===0)).toBe(true);
 for(const road of roads){
  let lit=0;
  for(const q of road.points){
   const x=Math.floor((q[0]!+1920)/1.875),z=672+Math.floor((q[1]!+1140)/1.875);
   const ptr=(x+z*2048)*4;
   if(Math.max(pixels[ptr]!,pixels[ptr+1]!,pixels[ptr+2]!)>20)lit++;
  }
  expect(lit/road.points.length).toBeGreaterThan(.22);
 }
});
