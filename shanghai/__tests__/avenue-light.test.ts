import {it,expect} from 'vitest';
import {avenueLighting} from '../avenue-light.ts';
import {cityBuffer} from '../graphics-profile.ts';
import fronts from '../occupied-fronts.json';

it('uses existing panes and route points, preserves the skyline and stays within the street light map',()=>{
 const seen=new Set<string>();
 let count=0;
 const result=avenueLighting((x,z,nx,nz,w,h,color,gain,drift,clouds)=>{
  if(!Number.isFinite(x+z+w+h+gain)||Math.abs(Math.hypot(nx,nz)-1)>.005||
   w<2||h<2||gain<=0||gain>1||clouds||drift||!color||color.some(c=>c<0||c>1))throw Error('Broken street light at '+x+','+z);
  if(x>=-1920&&x<=1920&&z>=-1140&&z<=1410)seen.add(Math.floor(x/256)+'_'+Math.floor(z/256));
  count++;
 });
 expect(result.cases).toEqual(Object.values(fronts).reduce((sum,v)=>sum+v.length/9,0));
 expect(result.pairs).toBeGreaterThan(400);
 expect(count).toEqual(result.cases+result.pairs*2);
 expect(seen.size).toBeGreaterThan(100);
});
it('preserves aspect and limits pixel count on square, narrow and ultrawide displays',()=>{
 for(const a of [926/848,1280/600,854/471,9/16,16/9]){
  const [w,h]=cityBuffer(1088,a);
  expect(Math.abs(w/h-a)).toBeLessThan(.005);
  expect(w*h).toBeLessThanOrEqual(1088*612);
 }
 expect(cityBuffer(864,16/9)).toEqual([864,486]);
 expect(cityBuffer(0,1)).toEqual([0,0]);
});
