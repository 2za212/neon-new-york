import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

// Read authored geometry. Both source bakers use 24 vertices per cuboid.
function cuboids(source,name){
 const raw=readFileSync(new URL('../'+source+'.glb',import.meta.url));
 const start=20+raw.readUInt32LE(12);
 const doc=JSON.parse(raw.toString('utf8',20,start));
 const mesh=doc.meshes.find(m=>m.name===name);
 const position=doc.accessors[mesh.primitives[0].attributes.POSITION];
 const chunk=doc.bufferViews[position.bufferView];
 const vertices=new Float32Array(raw.buffer,raw.byteOffset+start+8+(chunk.byteOffset??0)+(position.byteOffset??0),position.count*3);
 const out=[];
 for(let v=0;v<vertices.length;v+=72){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<72;i++){
   const axis=i%3;
   lo[axis]=Math.min(lo[axis],vertices[v+i]);
   hi[axis]=Math.max(hi[axis],vertices[v+i]);
  }
  if(!lo.every((x,i)=>Number.isFinite(x)&&x<hi[i]))throw Error('Invalid box at '+v/72);
  out.push({lo,hi});
 }
 return out;
}
const shell=cuboids('residence','Qijieli201');
const landing=cuboids('walkable','landing');
const all=[...shell,...landing];

function overlaps(a,b,epsilon=0){
 for(let i=0;i<3;i++)if(a.lo[i]>b.hi[i]+epsilon||b.lo[i]>a.hi[i]+epsilon)return false;
 return true;
}
describe('Qijieli 201 architecture',()=>{
 it('leaves the front door unobstructed when its animated leaf opens',()=>{
  const opening={lo:[7.22,.04,5.38],hi:[8.211,2.066,5.619]};
  expect(all.filter(b=>overlaps(b,opening))).toEqual([]);
 });
 it('does not cover the apartment number and second-floor sign',()=>{
  const sign={lo:[7.29,4.34,-2.529],hi:[7.97,4.62,-2.335]};
  expect(all.filter(b=>overlaps(b,sign))).toEqual([]);
 });
 it('keeps a load path from every trim piece to the shell',()=>{
  // A tolerance of 2 mm accommodates the small offsets on face trims.
  const unseen=new Set(all);
  const stack=[shell[0]];
  unseen.delete(shell[0]);
  while(stack.length){
   const p=stack.pop();
   for(const q of unseen)if(overlaps(p,q,.002)){
    stack.push(q);unseen.delete(q);
   }
  }
  expect([...unseen].slice(0,4)).toEqual([]);
 });
 it('keeps all original tread levels and hides their open backs',()=>{
  for(let i=0;i<18;i++){
   const y=2.89-.17*i,z=-.755+.29*i;
   const riser={lo:[7.799,y+.05,z-.143],hi:[7.801,y+.08,z-.142]};
   const tread={lo:[7.799,y-.02,z],hi:[7.801,y-.01,z+.001]};
   expect(shell.some(b=>overlaps(b,riser))).toBe(true);
   expect(shell.some(b=>overlaps(b,tread)&&Math.abs(b.hi[1]-y)<.001)).toBe(true);
  }
 });
});
