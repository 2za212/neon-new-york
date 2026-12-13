import {describe,expect,it} from 'vitest';
import {roofLights} from '../roof-lights.ts';
import caps from '../roof-caps.json';
import inlays from '../roof-inlays.json';
import paving from '../skyline-paving.json';
import stations from '../skyline-lanes.json';

describe('city travel geometry',()=>{
 it('preserves signed lane positions and station distances on distant road faces',()=>{
  const data:Record<string,string>=stations;
  let lanes=0;
  for(const [key,raw] of Object.entries(paving)){
   const P=new Int16Array(Uint8Array.from(atob(raw),v=>v.charCodeAt(0)).buffer);
   const UV=new Int16Array(Uint8Array.from(atob(data[key]??''),v=>v.charCodeAt(0)).buffer);
   let index=0;
   for(let i=0;i<P.length;i+=10){
    if(P[i]!==47)continue;
    const width=UV[index++]!;
    if(!(width>=5&&width<=11))throw Error('Invalid projected width '+key);
    for(let j=0;j<3;j++){
     const u=UV[index++]!,v=UV[index++]!;
     if(!(u>=0&&Math.abs(Math.abs(v)*.001-width*.5)<.35))throw Error('Invalid lane UV '+key);
    }
    lanes++;
   }
   expect(index).toBe(UV.length);
  }
  expect(lanes).toBeGreaterThan(5600);
 });
 it('uses surviving roof edges and valid, upward paved triangles',()=>{
  let faces=0;
  for(const raw of Object.values(paving)){
   const a=new Int16Array(Uint8Array.from(atob(raw),v=>v.charCodeAt(0)).buffer);
   expect(a.length%10).toBe(0);
   for(let i=0;i<a.length;i+=10){
    const x=a[i+4]!-a[i+1]!,z=a[i+6]!-a[i+3]!,u=a[i+7]!-a[i+1]!,v=a[i+9]!-a[i+3]!;
    if(z*u-x*v<=0)throw Error('Reversed or collapsed road triangle');
    faces++;
   }
  }
  expect(faces).toBeGreaterThan(10000);
  for(const rows of Object.values(caps))expect(rows.every(a=>a.length===6&&a.every(Number.isFinite)&&a[3]!>0&&a[4]!>0)).toBe(true);
 });
 it('maps entry hardware and close-up sign panels into the local mesh',()=>{
  const door=roofLights('0_-3')!;
  const shop=roofLights('0_-1')!;
  const tags=(uv:Float32Array)=>new Set(uv.filter((_,i)=>!(i%2)));
  expect(tags(door.attributes.uv1 as Float32Array).has(124)).toBe(true);
  expect(tags(shop.attributes.uv1 as Float32Array).has(123)).toBe(true);
  expect((shop.attributes.normal as Float32Array).every(Number.isFinite)).toBe(true);
 });
 it('fits the plate inside the surveyed roof and clears the central service cabinet',()=>{
  const rows=new Map(Object.values(caps).flat().map(r=>[r.slice(0,3).join(','),r]));
  for(const [key,[x,z,d]] of Object.entries(inlays)){
   const r=rows.get(key)!;
   expect(Math.abs(x!)+d!*.5).toBeLessThan(r[3]!*.5-.7);
   expect(Math.abs(z!)+d!*.5).toBeLessThan(r[4]!*.5-.7);
  }
  const [offset,,span]=inlays['120.526,32.15,-146.033'];
  expect(Math.abs(offset!)).toBeGreaterThan(span!*.5);
 });
 it('keeps the engraved landing plates and fins registered during a flyby',()=>{
  const stamped=(skyline:boolean)=>{
   const m=roofLights('0_-1',skyline)!;
   const v=m.attributes.position as Float32Array;
   const ids=m.attributes.uv1 as Float32Array;
   const mask=m.attributes.uv as Float32Array;
   const found:number[]=[];
   for(let i=0;i<ids.length;i+=2){
    if(ids[i]!==127&&ids[i]!==128)continue;
    const j=i*1.5;
    found.push(ids[i]!,v[j]!,v[j+1]!,v[j+2]!,mask[i]!,mask[i+1]!);
   }
   return found;
  };
  const local=stamped(false);
  expect(local).toContain(127);
  expect(local).toContain(128);
  expect(stamped(true)).toEqual(local);
 });
 it('batches two lanterns without blocking the doorway or clipping the nameplate',()=>{
  const front=roofLights('0_-3')!;
  const v=front.attributes.position as Float32Array,ids=front.attributes.uv1 as Float32Array;
  const sides=new Set<number>();
  for(let i=0;i<ids.length;i+=2){
   if(ids[i]!==124||ids[i+1]!==12)continue;
   const dx=v[i*1.5]!-175.16;
   sides.add(Math.sign(dx));
   expect(Math.abs(dx)).toBeGreaterThan(3);
   expect(v[i*1.5+1]).toBeGreaterThan(1.8);
  }
  expect(sides.size).toBe(2);
  expect(front.submeshes).toHaveLength(1);
 });
 it('keeps the roof trim separate from the skyline and roads',()=>{
  expect(roofLights('missing',true)).toBeUndefined();
  for(const skyline of [false,true]){
   const m=roofLights('0_-1',skyline)!;
   const pos=m.attributes.position as Float32Array;
   const style=m.attributes.uv1 as Float32Array;
   expect(pos.every(Number.isFinite)).toBe(true);
   expect(style.length*3).toBe(pos.length*2);
   const tags=new Set(style.filter((_,i)=>!(i%2)));
   expect(tags.has(113)).toBe(!skyline);
   expect(tags.has(121)).toBe(skyline);
   expect(tags.has(122)).toBe(skyline);
   expect(m.submeshes[0]!.indexCount%3).toBe(0);
  }
 });
});
