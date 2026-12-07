import {expect,it} from 'vitest';
import {SITES} from '../city-cultivation.js';
import {streetHeight} from '../city-ground.js';
import {streetWall} from '../street-walls.js';
import {schoolGateWall} from '../school-gate.js';
import {schoolDirections,schoolWalk} from '../school-walk.js';
import {evolve,fresh} from '../cultivation-state.js';
import grid from '../walk-grid.json';

it('keeps both the doorstep and school entrance on one connected ground route',()=>{
 const [doorX,,doorZ]=grid.door;
 expect(Math.hypot(schoolWalk[0][0]-doorX,schoolWalk[0][1]-doorZ)).toBeLessThan(.01);
 expect(schoolWalk.at(-1)).toEqual([SITES.school.x,SITES.school.z]);
 let total=0;
 for(let i=1;i<schoolWalk.length;i++){
  const [a,b]=schoolWalk[i-1],[dx,dz]=[schoolWalk[i][0]-a,schoolWalk[i][1]-b];
  const length=Math.hypot(dx,dz),steps=Math.ceil(length/.1);
  for(let j=0;j<=steps;j++){
   const x=a+dx*j/steps,z=b+dz*j/steps,h=streetHeight(x,z);
   if(h===null||h>1.8||h< -1.3||streetWall(x,z)||schoolGateWall(x,z))throw Error('Blocked pavement at '+[x,z]);
  }
  total+=length;
 }
 expect(schoolDirections(...schoolWalk[0]).remaining).toBeCloseTo(total);
 expect(schoolDirections(...schoolWalk.at(-1)).remaining).toBeCloseTo(0);
});

it('saves the front door on departure and requires actual contact at the school gate',()=>{
 let s=evolve(fresh(),{type:'leaveHome'});
 expect(s.city).toMatchObject({mode:'street',schoolWalk:true,x:SITES.home.x,z:SITES.home.z,target:'school'});
 expect(()=>evolve(s,{type:'travel',id:'school'})).toThrow();
 expect(()=>evolve(s,{type:'cityVisit',id:'school',x:SITES.school.x,z:SITES.school.z})).toThrow();
 s=evolve(s,{type:'cityVisit',id:'home',x:s.city.x,z:s.city.z});
 s=evolve(s,{type:'returnHome'});
 expect(s.city.mode).toBe('doorway');
 s=evolve(s,{type:'leaveHome'});
 for(const type of ['cityMove','cityVisit'])s=evolve(s,{type,id:'school',x:SITES.school.x,z:SITES.school.z});
 s=evolve(s,{type:'travel',id:'school'});
 expect(s.city.mode).toBe('activity');
 expect(s.city.schoolWalk).toBeUndefined();
});
