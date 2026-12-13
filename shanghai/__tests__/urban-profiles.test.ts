import {it,expect} from 'vitest';
import caps from '../roof-caps.json';
import inlays from '../roof-inlays.json';
import {profileColumn,urbanProfiles,profileStart,profileStride} from '../urban-profiles.ts';
import {roofLights} from '../roof-lights.ts';

it('registers fitted solids in every surveyed tile, leaving the crane plates accessible',()=>{
 const families=new Set<number>();
 const plates=new Set(Object.keys(inlays));
 let elevations=0,solidCount=0;
 for(const [tile,rows] of Object.entries(caps)){
  const info=urbanProfiles[tile]!;
  expect(info.length).toBe(rows.length);
  expect(info.some(p=>p[1]!>0)).toBe(true);
  for(let j=0;j<rows.length;j++){
   const [x,y,z,w,d,a]=rows[j] as [number,number,number,number,number,number];
   const p=info[j]!;
   if(plates.has([x,y,z].join(','))){
    expect(p.length).toBe(2);
    plates.delete([x,y,z].join(','));
   }
   if(!p[1])continue;
   elevations++;
   families.add(p[1]);
   const c=Math.cos(a),s=Math.sin(a);
   for(let i=profileStart;i<p.length;i+=profileStride){
    const u=p[i]!,v=p[i+1]!,W=p[i+2]!,D=p[i+3]!,base=p[i+4]!,top=p[i+5]!;
    const location=tile+'/'+j+'/'+i;
    if(!(W>0&&D>0&&top>base&&top<=27&&Math.abs(u)+W*.5<=w*.5-.65&&Math.abs(v)+D*.5<=d*.5-.65))
     throw Error('Unbounded '+location);
    let seated=base===0;
    for(let k=profileStart;k<i;k+=profileStride){
     if(p[k+5]===base&&Math.abs(p[k]!-u)+W*.5<=p[k+2]!*.5+.001&&Math.abs(p[k+1]!-v)+D*.5<=p[k+3]!*.5+.001)seated=true;
    }
    if(!seated)throw Error('Floating '+location);
    const result=profileColumn(x+c*u-s*v,z+s*u+c*v);
    if(result<y+top-.0001||i+profileStride===p.length&&Math.abs(result-y-top)>.0001)
     throw Error('Unregistered top '+location);
    solidCount++;
   }
  }
 }
 expect(plates.size).toBe(0);
 expect(families.size).toBe(10);
 expect(elevations).toBeGreaterThan(5000);
 expect(solidCount).toBeGreaterThan(15000);
});

it('keeps all silhouette vertices and UVs registered in the distant mesh',()=>{
 for(const key of Object.keys(urbanProfiles)){
  const close=roofLights(key)!,far=roofLights(key,true)!;
  expect(close.submeshes).toHaveLength(1);
  expect(far.submeshes).toHaveLength(1);
  // Solids follow their individual building in each mode. Skip the other
  // faces independently to compare all of them without snapshotting floats.
  const A=close.attributes,B=far.attributes;
  const a=A.uv1 as Float32Array,b=B.uv1 as Float32Array;
  let r=0,seen=0;
  for(let l=0;l<a.length;l+=2){
   if(a[l]!<129||a[l]!>144)continue;
   while(r<b.length&&(b[r]!<129||b[r]!>144))r+=2;
   if(r===b.length)throw Error('Missing top '+key);
   for(const name of ['position','normal','uv','uv1'] as const){
    const stride=name.startsWith('uv')?2:3;
    const ax=A[name] as Float32Array,bx=B[name] as Float32Array;
    for(let m=0;m<stride;m++)if(ax[l/2*stride+m]!==bx[r/2*stride+m])throw Error('LOD mismatch '+key);
   }
   r+=2;seen++;
  }
  const required=urbanProfiles[key]!.reduce((n,p)=>n+(p.length-profileStart)/profileStride,0)*20;
  expect(seen).toBe(required);
  while(r<b.length&&(b[r]!<129||b[r]!>144))r+=2;
  expect(r).toBe(b.length);
 }
},30000);
