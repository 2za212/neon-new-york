import {it,expect} from 'vitest';
import joins from '../road-junctions.json';
import {roofLights} from '../roof-lights.ts';

it('keeps junctions and their stop bars inside the original district draw at both detail levels',()=>{
 let triangles=0,paint=0;
 const heights=new Set<number>();
 for(const [key,raw] of Object.entries(joins)){
  const data=new Int16Array(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer);
  expect(data.length%7).toBe(0);
  const detailed=roofLights(key)!,skyline=roofLights(key,true)!;
  expect(detailed.submeshes).toHaveLength(1);
  expect(skyline.submeshes).toHaveLength(1);
  const a=detailed.attributes as Record<string,Float32Array>,b=skyline.attributes as Record<string,Float32Array>;
  // In silhouette mode the original low-detail pavement also has style
  // 122, so use the final N recorded road triangles in their original order.
  const points:number[]=[];
  for(let j=0;j<b.uv1.length;j+=2)if(b.uv1[j]===122&&b.uv1[j+1]===47)points.push(j*1.5);
  let cursor=points.length-data.length/7*3,idx=0;
  for(let j=0;j<a.uv1.length;j+=2){
   if(Math.abs(a.uv1[j]-47.3)>.001)continue;
   const pos=j*1.5,code=data[idx];
   const road=(code&1)?.262:-.083;
   heights.add(road);
   for(let k=0;k<3;k++){
    const d=pos+k*3,f=points[cursor++];
    for(let c=0;c<3;c++)if(a.position[d+c]!==b.position[f+c])throw Error('LOD seam in '+key);
    const clearance=a.position[d+1]-road;
    if(Math.abs(clearance-((code&(4<<k))?-.004:.059))>.0001)throw Error('Incorrect road datum '+key);
    if(a.uv1[j+k*2+1]!==((code&2)?18:7))throw Error('Stop line tag '+key);
   }
   const p=a.position;
   if((p[pos+5]-p[pos+2])*(p[pos+6]-p[pos])<=(p[pos+3]-p[pos])*(p[pos+8]-p[pos+2]))
    throw Error('Collapsed surface in '+key);
   if(code&2)paint++;
   idx+=7;triangles++;j+=4;
  }
  expect(idx).toBe(data.length);
 }
 expect(heights.size).toBe(2);
 expect(triangles).toBeGreaterThan(5000);
 expect(triangles).toBeLessThan(8000);
 expect(paint).toBeGreaterThan(600);
},20000);

it('covers the crossing kerbs in the recorded fork, keeping the lamp island open',()=>{
 const {position:p,uv1}=roofLights('1_-2')!.attributes as Record<string,Float32Array>;
 const signed=(v:number,w:number,x:number,z:number)=>(p[w+2]-p[v+2])*(x-p[v])-(p[w]-p[v])*(z-p[v+2]);
 function count(x:number,z:number){
  let hits=0;
  for(let j=0;j<uv1.length;j+=2){
   if(Math.abs(uv1[j]-47.3)>.001)continue;
   const v=j*1.5;
   if(signed(v,v+3,x,z)>=0&&signed(v+3,v+6,x,z)>=0&&signed(v+6,v,x,z)>=0){
    if(Math.min(p[v+1],p[v+4],p[v+7])<=-.038)throw Error('Exposed kerb');
    hits++;
   }
   j+=4;
  }
  return hits;
 }
 // The two original diagonal paths cross each other's traffic lanes.
 for(const [x,z] of [[341.04,-294.4],[343.21,-291.61],[344.25,-293.43],[348.2,-288.04],[350.18,-294.95]]){
  expect(count(x,z)).toBe(1);
 }
 expect(count(334.619,-295.019)).toBe(0);
});
