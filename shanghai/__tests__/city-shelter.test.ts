import {expect,it} from 'vitest';
import {cityShelter,moonHorizon} from '../city-shelter.ts';
import {moonDirection} from '../sky-weather.ts';

it('projects the roof away from the moon, decays uphill and stops at ground level',()=>{
 const w=147,h=91,field=new Float32Array(w*h);
 for(let i=4;i<10;i++)for(let j=12;j<18;j++)field[i+j*w]=26;
 const mask=moonHorizon(field,w,h);
 const rise=moonDirection[2]/moonDirection[0];
 const delta=1.5*moonDirection[1]/Math.abs(moonDirection[0]);
 for(const d of [2,7,22,41,75]){
  const x=9+d,z=15+Math.round(d*rise);
  expect(mask[x+z*w]).toBeCloseTo(Math.max(0,26-delta*d),3);
  expect(mask[x+(z+8)*w]).toBe(0);
 }
 expect(mask[3+15*w]).toBe(0);
 expect(mask.every(n=>Number.isFinite(n)&&n>=0)).toBe(true);
});

it('bakes registered heights, shade, lamp mounts and exposure across the whole survey',()=>{
 const atlas=cityShelter(),bytes=atlas.data as Uint8Array;
 expect(bytes.length).toBe(2560*1700*4);
 const at=(x:number,z:number)=>4*(Math.floor((x+1920)/1.5)+Math.floor((z+1140)/1.5)*2560);
 const tower=at(-77,606.35);
 expect(bytes[tower+1]).toBeGreaterThan(163);
 expect(bytes[tower+2]).toBeGreaterThan(65);
 expect(bytes[at(175.16-3.55,-683.34)+3]).toBeGreaterThan(45);
 const cells=[0,0,0,0];
 for(let i=0;i<bytes.length;i++)if(bytes[i]!>=16)cells[i%4]++;
 expect(cells[0]).toBeGreaterThan(130000);
 expect(cells[1]).toBeGreaterThan(90000);
 expect(cells[2]).toBeGreaterThan(400000);
 expect(cells[3]).toBeGreaterThan(5000);
},25000);
