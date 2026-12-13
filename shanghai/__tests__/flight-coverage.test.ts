import {expect,it} from 'vitest';
import {cruiseBudget,flightCoverage} from '../district-read-ahead.ts';

const centre={x:128,z:128},east={x:384,z:128},north={x:128,z:-128};
const northEast={x:384,z:-128},far={x:640,z:128};
const normal=()=>2*1024*1024;

it('prioritises an approaching district over closer blocks behind the flight path',()=>{
 const wanted=[north,far,east,centre];
 const order=flightCoverage(wanted,155,52,27,0,32,normal);
 expect(order).toEqual([centre,east,north]);
 expect(wanted).toEqual([north,far,east,centre]);
 expect(flightCoverage(wanted,155,52,0,-25,32,normal)).toEqual([centre,north,east]);
});

it('includes a new diagonal crossing even when the nearby ring does not yet cover it',()=>{
 const x=130,z=126;
 expect(Math.hypot(northEast.x-x,northEast.z-z)).toBeGreaterThan(320);
 expect(flightCoverage([northEast],x,z,24,-24,48,normal)).toEqual([northEast]);
 expect(flightCoverage([northEast],x,z,0,0,48,normal)).toEqual([]);
});

it('keeps massive downtown upgrades out of a speculative slot, but accepts them on approach',()=>{
 const dense=()=>22*1024*1024;
 expect(flightCoverage([centre,east],165,128,25,0,40,dense)).toEqual([centre]);
 expect(flightCoverage([centre,east],230,128,25,0,40,dense)).toEqual([centre,east]);
});

it('never tries to catch up in bursts and still makes progress after repeated late frames',()=>{
 expect(cruiseBudget(true,16,1000,0,normal(),true)).toBe(false);
 expect(cruiseBudget(true,235,180,25,normal(),false)).toBe(true);
 expect(cruiseBudget(false,235,180,25,normal(),false)).toBe(false);
 expect(cruiseBudget(true,235,180,125,normal(),true)).toBe(false);
 expect(cruiseBudget(true,235,180,25,7*1024*1024,true)).toBe(false);
 expect(cruiseBudget(true,235,32,25,normal(),true)).toBe(false);
 expect(cruiseBudget(true,235,100,25,normal(),true)).toBe(true);
 expect(cruiseBudget(true,235,100,25,normal(),false)).toBe(false);
 expect(cruiseBudget(false,2200,1,350,normal(),false)).toBe(true);
});

it('can fill the near ring during continuous movement without a package worker',()=>{
 const grid=Array.from({length:11},(_,i)=>({x:128+i*256,z:128}));
 const resident=new Set([grid[0]!,grid[1]!]);
 let elapsed=0,admissions=0;
 for(let step=0;step<750;step++){
  const x=128+step*2;
  const next=flightCoverage(grid.filter(t=>!resident.has(t)),x,128,22,0,40,normal)[0];
  elapsed+=50;
  if(next&&cruiseBudget(false,elapsed,40,48,normal(),Math.abs(next.x-x)<170)){
   resident.add(next);admissions++;elapsed=0;
  }
  expect(resident.has(grid[Math.floor(x/256)]!)).toBe(true);
 }
 expect(admissions).toBeGreaterThanOrEqual(5);
});
