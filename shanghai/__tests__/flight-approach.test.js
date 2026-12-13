import {describe,it,expect} from 'vitest';
import {limitApproach,wingRoom} from '../flight-clearance.js';

describe('street clearance in flight',()=>{
 it('approaches the ledge with room to turn even on long frames',()=>{
  for(const dt of [1/120,1/60,1/24,.09,.151]){
   const p={x:0,y:46,z:15},v={x:0,y:0,z:-46};
   for(let i=0;i<2/dt;i++){
    v.z+=(1-Math.exp(-4.8*dt))*(-46-v.z);
    limitApproach(p,v,dt,(_x,z)=>z<0?65:0);
    expect(v.z).toBeLessThanOrEqual(0);
    expect(v.x).toBe(0);
    expect(p.y).toBe(46);
    p.z+=dt*v.z;
   }
   expect(p.z).toBeGreaterThan(1.05);
   expect(p.z).toBeLessThan(2.5);
  }
 });
 it('keeps tangential input and vertical control, and releases once above the crown',()=>{
  const p={x:0,y:60,z:1.1},v={x:7,y:3,z:-21};
  const roof=(_x,z)=>z<0?62:0;
  limitApproach(p,v,1/60,roof);
  expect(v.x).toBe(7);expect(v.y).toBe(3);expect(Math.abs(v.z)).toBeLessThan(1.6);
  p.y=64;v.z=-21;
  limitApproach(p,v,1/60,roof);
  expect(v.z).toBe(-21);
 });
 it('allows a turn to fold only near a projecting side wall',()=>{
  const p={x:3,y:42,z:0},wall=(x)=>x>4?50:0;
  expect(wingRoom(p,0,wall)).toBeLessThan(.1);
  expect(wingRoom(p,Math.PI/2,wall)).toBe(1);
  expect(wingRoom({...p,y:51},0,wall)).toBe(1);
 });
});
