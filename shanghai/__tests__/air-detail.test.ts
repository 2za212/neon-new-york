import {deferClimbingRead} from '../air-detail.ts';
import {it,expect} from 'vitest';
import {clearOfRoofs,highCruise} from '../air-detail.ts';
import caps from '../roof-caps.json';
import air from '../city-air-lods.json';
import sizes from '../city-district-bytes.json';

it('only starts high cruise above the upper threshold and exits for approach or landing',()=>{
 expect(highCruise(true,78,false)).toBe(false);
 expect(highCruise(true,79,false)).toBe(true);
 expect(highCruise(true,69,true)).toBe(true);
 expect(highCruise(true,63,true)).toBe(false);
 expect(highCruise(false,140,true)).toBe(false);
 expect(clearOfRoofs('missing',0,500,0)).toBe(false);
 expect(clearOfRoofs('-1_-3',-68,103,-538)).toBe(true);
});
it('blocks an air swap alongside every surveyed tower including oblique roof edges',()=>{
 for(const [key,rows] of Object.entries(caps)){
  for(const row of rows){
   const [x,y,z,w,d,angle]=row as [number,number,number,number,number,number];
   const X=x+.5*(w*Math.cos(angle)-d*Math.sin(angle));
   const Z=z+.5*(w*Math.sin(angle)+d*Math.cos(angle));
   if(clearOfRoofs(key,X,y+40,Z)||clearOfRoofs(key,x,y-4,z))throw Error('unsafe roof: '+key);
  }
 }
});
it('only adds uniquely addressed, smaller city meshes and keeps the street catalog',()=>{
 const ids=new Set<string>(),original:Record<string,number>=sizes;
 let total=0,reduced=0;
 for(const [key,m] of Object.entries(air.districts)){
  ids.add(m.guid);
  expect(m.triangles).toBeGreaterThan(0);
  expect(m.triangles).toBeLessThan(m.sourceTriangles);
  expect(m.bytes).toBeLessThan(original[key]!);
  total+=original[key]!;reduced+=m.bytes;
 }
 expect(ids.size).toBe(Object.keys(air.districts).length);
 expect(ids.size).toBeGreaterThan(90);
 expect(reduced).toBeLessThan(total*.28);
});

it('waits for the lighter air mesh only on a covered, non-urgent approach',()=>{
 const block=8*1024*1024,airBlock=block*.27;
 expect(deferClimbingRead(18,69,137,block,airBlock,true)).toBe(true);
 for(const [rise,height,gap,bytes,proxy] of [[-10,65,150,airBlock,true],[13,66,60,airBlock,true],
  [20,81,130,airBlock,true],[28,68,132,airBlock,false],[20,69,120,0,true],[22,71,150,block,true]] as const){
  expect(deferClimbingRead(rise,height,gap,block,bytes,proxy)).toBe(false);
 }
});
