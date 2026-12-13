import {it,expect} from 'vitest';
import addresses from '../arcade-sites.json';
import roofs from '../roof-caps.json';
import {arcadeAtlas} from '../arcade-texture.ts';
import {festivalPlaces,fishShoal,localShuttle,mountMarquees,sevenStreet} from '../arcade.ts';
import {overheadDisplay} from '../arcade-clearance.ts';

it('covers all registered areas and keeps billboard backs, deck and flight guards aligned',()=>{
 expect(Object.keys(addresses).sort()).toEqual(Object.keys(roofs).sort());
 const codes=new Set<number>();
 for(const [key,items] of Object.entries(addresses)){
  const out={position:[] as number[],normal:[] as number[],uv:[] as number[],uv1:[] as number[],indices:[] as number[]};
  mountMarquees(out,key);
  expect(out.position.every(Number.isFinite)).toBe(true);
  expect(out.indices.every(i=>i>=0&&i*3<out.position.length)).toBe(true);
  expect(out.indices.length%6).toBe(0);
  for(const row of items){
   const [x,z,nx,nz,b,w,h,id,t,flat,gap,bracket,top]=row as [number,number,number,number,number,number,number,number,number,number,number,number,number];
   if(Math.abs(nx*nx+nz*nz-1)>.001||b<3.6||w<1||h<1||id<0||id>63||t>5||top<=0||bracket<=0)throw Error('Invalid attachment '+row);
   const reach=gap+(flat?.19:w*.5);
   if(overheadDisplay(x+nx*reach,z+nz*reach)<b+h-.005)throw Error('Flight obstruction missing '+row);
   codes.add(id);
  }
 }
 expect(codes.size).toBeGreaterThan(50);
 expect(overheadDisplay(...sevenStreet(-35.62,0))).toBeGreaterThan(10);
 expect(overheadDisplay(...sevenStreet(22,4.7))).toBe(0);
});
it('has 64 separate typeset displays with a clean atlas gutter and a real light field',()=>{
 const image=arcadeAtlas().data as Uint8Array;
 expect(image.length).toBe(2048*2048*4);
 for(let i=0;i<64;i++){
  let count=0;
  for(let y=0;y<68;y++)for(let x=0;x<240;x++){
   const k=(x+8+(i%8)*256+2048*(y+6+(i>>3)*80))*4;
   if(image[k]||image[k+1]||image[k+2])count++;
  }
  expect(count).toBeGreaterThan(350);
 }
 const [x,z]=sevenStreet(5.5,8.9);
 const index=4*(Math.floor((x+1920)/1.875)+2048*(672+Math.floor((z+1140)/1.875)));
 expect(image[index]).toBeGreaterThan(99);
 expect(image.slice(2048*644*4,2048*656*4).some(n=>n>0)).toBe(false);
});
it('shares one shoal and one shuttle mesh with finite geometry and world placements',()=>{
 for(const mesh of [fishShoal(),localShuttle()]){
  expect(mesh.submeshes).toHaveLength(1);
  expect(mesh.vertices.every(Number.isFinite)).toBe(true);
  expect(mesh.indices!.length).toBeLessThan(24000);
 }
 expect(festivalPlaces.length).toBeGreaterThan(10);
 expect(festivalPlaces.every(row=>row.every(Number.isFinite))).toBe(true);
});