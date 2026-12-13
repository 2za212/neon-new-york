import caps from './roof-caps.json';
import {rooftopPlans} from './roof-program.ts';

// Each row follows its source roof in survey order. Values after the district
// and family are seven-tuples [local X, Z, width, depth, base, top, finish].
export const urbanProfiles:Record<string,number[][]>=rooftopPlans;
export const profileStart=2, profileStride=7;
const blocks:Record<string,number[][]>=caps;
type Envelope={x:number;y:number;z:number;c:number;s:number;row:number[]};
const grid=new Map<number,Envelope[]>();
const key=(x:number,z:number)=>x+4096*z;
const cell=(n:number)=>Math.floor(n/12);
for(const [tile,rows] of Object.entries(blocks)){
 const profiles=urbanProfiles[tile]!;
 for(let i=0;i<rows.length;i++){
  const row=profiles[i]!;
  if(row.length===profileStart)continue;
  const [x,y,z,w,d,a]=rows[i] as [number,number,number,number,number,number];
  const c=Math.cos(a),s=Math.sin(a),entry={x,y,z,c,s,row};
  const X=(Math.abs(w*c)+Math.abs(d*s))*.5,Z=(Math.abs(w*s)+Math.abs(d*c))*.5;
  for(let u=cell(x-X);u<=cell(x+X);u++)for(let v=cell(z-Z);v<=cell(z+Z);v++){
   const k=key(u,v);
   const bucket=grid.get(k);
   if(bucket)bucket.push(entry);else grid.set(k,[entry]);
  }
 }
}

// Shared by flight, camera obstruction, walking and saved-position recovery.
// Probe rotated footprints directly. No resampling a narrow top to a wide cell.
export function profileColumn(x:number,z:number,original=0){
 const list=grid.get(key(cell(x),cell(z)));
 if(!list)return original;
 let top=original;
 for(let j=0;j<list.length;j++){
  const q=list[j]!,dx=x-q.x,dz=z-q.z,p=q.row;
  const u=dx*q.c+dz*q.s,v=dz*q.c-dx*q.s;
  for(let i=profileStart;i<p.length;i+=profileStride){
   const inside=Math.abs(u-p[i]!)<=p[i+2]!*.5&&Math.abs(v-p[i+1]!)<=p[i+3]!*.5;
   if(inside)top=Math.max(top,q.y+p[i+5]!);
   else if(i===profileStart)break; // all upper steps fit on the first deck
  }
 }
 return top;
}
