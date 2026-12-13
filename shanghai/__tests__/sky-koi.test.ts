import {it,expect} from 'vitest';
import {emitKoi} from '../sky-koi.ts';

function buffers(){
 return {position:[] as number[],normal:[] as number[],uv:[] as number[],uv1:[] as number[],indices:[] as number[]};
}

it('appends one main koi and two smaller koi in one surface batch with outward winding',()=>{
 const mesh=buffers();
 const {position,normal,uv,uv1,indices}=mesh;
 for(const length of [4.8,1.5,1.1]){
  const first=position.length/3,offset=indices.length;
  emitKoi(mesh,11,7,8,length*.55,length,length*.67);
  let valid=true;
  for(let f=offset;f<indices.length;f+=3){
   const a=indices[f]*3,b=indices[f+1]*3,c=indices[f+2]*3;
   const ux=position[b]-position[a],uy=position[b+1]-position[a+1],uz=position[b+2]-position[a+2];
   const vx=position[c]-position[a],vy=position[c+1]-position[a+1],vz=position[c+2]-position[a+2];
   const area=(uy*vz-uz*vy)*normal[a]+(uz*vx-ux*vz)*normal[a+1]+(ux*vy-uy*vx)*normal[a+2];
   if(!(area>0)||Math.min(a,b,c)<first*3)valid=false;
  }
  expect(valid).toBe(true);
 }
 expect(indices.length/3).toBeLessThan(7500);
 expect(normal.length).toBe(position.length);
 expect(uv.length).toBe(position.length/3*2);
 expect(uv1.length).toBe(uv.length);
 expect(uv.every(Number.isFinite)&&uv1.every(Number.isFinite)).toBe(true);
 expect([...new Set(uv1.filter((_,i)=>i%2===0))].sort()).toEqual([210,211,212,213,214,215,216,217,218,219]);
});

it.each([4.8,1.1])('keeps a gold bezel, pearl glint and ink pupil on both flanks at length %d',length=>{
 const mesh=buffers();
 emitKoi(mesh,0,0,0,0,length);
 for(const side of [-1,1]){
  const tags=new Set<number>();
  for(let v=0;v<mesh.position.length/3;v++)
   if(mesh.normal[v*3+2]===side&&mesh.uv[v*2]<10&&mesh.uv[v*2+1]>=-3&&mesh.uv[v*2+1]<=5)
    tags.add(mesh.uv1[v*2]);
  expect([214,215,216].every(t=>tags.has(t))).toBe(true);
 }
});

it('rotates +X to +Z and keeps the body anchored as scale and glint phase vary',()=>{
 const a=buffers(),b=buffers();
 emitKoi(a,0,0,0,0,4.8);
 emitKoi(b,3,4,5,Math.PI/2,3.6,.73);
 let error=0;
 for(let i=0;i<a.uv1.length;i+=2){
  if(a.uv1[i]>=218)continue;
  const p=i/2*3;
  error=Math.max(error,Math.abs(b.position[p]-3+.75*a.position[p+2]),
   Math.abs(b.position[p+1]-4-.75*a.position[p+1]),Math.abs(b.position[p+2]-5-.75*a.position[p]),
   Math.abs(b.uv1[i+1]-.73));
 }
 expect(error).toBeLessThan(1e-10);
});
