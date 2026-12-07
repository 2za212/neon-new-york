import {expect,it} from 'vitest';
import {SITES} from '../city-cultivation.js';
import {streetHeight} from '../city-ground.js';
import {streetWall} from '../street-walls.js';
import {schoolGateWall} from '../school-gate.js';
import {rooftopDirections,rooftopWalk} from '../school-walk.js';
import {createStore,evolve,fresh,SAVE_KEY} from '../cultivation-state.js';
import grid from '../walk-grid.json';

it('keeps both the doorstep and building lift on one connected ground route',()=>{
 const [doorX,,doorZ]=grid.door;
 expect(Math.hypot(rooftopWalk[0][0]-doorX,rooftopWalk[0][1]-doorZ)).toBeLessThan(.01);
 expect(rooftopWalk.at(-1)).toEqual([SITES.terrace.x,SITES.terrace.z]);
 let total=0;
 for(let i=1;i<rooftopWalk.length;i++){
  const [a,b]=rooftopWalk[i-1],[dx,dz]=[rooftopWalk[i][0]-a,rooftopWalk[i][1]-b];
  const length=Math.hypot(dx,dz),steps=Math.ceil(length/.1);
  for(let j=0;j<=steps;j++){
   const x=a+dx*j/steps,z=b+dz*j/steps,h=streetHeight(x,z);
   if(h===null||h>1.8||h< -1.3||streetWall(x,z)||schoolGateWall(x,z))throw Error('Blocked pavement at '+[x,z]);
  }
  total+=length;
 }
 expect(rooftopDirections(...rooftopWalk[0]).remaining).toBeCloseTo(total);
 expect(rooftopDirections(...rooftopWalk.at(-1)).remaining).toBeCloseTo(0);
});

it('saves the front door on departure and requires actual contact at the lift and the rooftop cushion',()=>{
 let s=evolve(fresh(),{type:'leaveHome'});
 expect(s.city).toMatchObject({mode:'street',roofWalk:true,x:SITES.home.x,z:SITES.home.z,target:'terrace'});
 expect(()=>evolve(s,{type:'travel',id:'school'})).toThrow();
 expect(()=>evolve(s,{type:'cityVisit',id:'school',x:SITES.school.x,z:SITES.school.z})).toThrow();
 s=evolve(s,{type:'cityVisit',id:'home',x:s.city.x,z:s.city.z});
 s=evolve(s,{type:'returnHome'});
 expect(s.city.mode).toBe('doorway');
 s=evolve(s,{type:'leaveHome'});
 expect(()=>evolve(s,{type:'awake'})).toThrow();
 for(const type of ['cityMove','cityVisit'])s=evolve(s,{type,id:'terrace',x:SITES.terrace.x,z:SITES.terrace.z});
 s=evolve(s,{type:'ascendRoof'});
 expect(()=>evolve(s,{type:'sitOnRoof'})).toThrow();
 s=evolve(s,{type:'roofMove',x:170,z:-671});
 s=evolve(s,{type:'sitOnRoof'});s=evolve(s,{type:'awake'});
 expect(s.flags.spiritRoot).toBe(true);expect(s.stage).toBe(1);
 expect(s.city.roofWalk).toBeUndefined();expect(()=>evolve(s,{type:'awake'})).toThrow();
});

it('redirects an unfinished school commute at the saved location and lets old gym saves leave on foot',()=>{
 function loadOld(city){
  const old={...fresh(),area:'school',flags:{leftHome:true},city};
  return createStore({getItem:key=>key===SAVE_KEY?JSON.stringify(old):null}).data;
 }
 const street=loadOld({mode:'street',site:'home',target:'school',schoolWalk:true,x:187,z:-382});
 expect(street.city).toMatchObject({mode:'street',target:'terrace',roofWalk:true,x:187,z:-382});
 expect(street.city.schoolWalk).toBeUndefined();
 const gym=loadOld(undefined);
 expect(gym.stage).toBe(0);
 expect(gym.city).toMatchObject({mode:'street',target:'terrace',roofWalk:true,x:SITES.school.x,z:SITES.school.z});
});
