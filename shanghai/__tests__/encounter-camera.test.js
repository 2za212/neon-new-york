import {expect,it} from 'vitest';
import {encounterBearing} from '../encounter-camera.js';

it('keeps both dock animals off the player silhouette as they close straight ahead',()=>{
 const player={x:0,z:5},animals=[{x:-1.6,z:-3},{x:1.6,z:-4.6}];
 const yaw=encounterBearing(0,player,animals);
 for(const e of animals){
  const angle=Math.atan2(e.x-player.x,e.z-player.z);
  expect(Math.abs(Math.sin(angle-yaw))).toBeGreaterThan(.54);
 }
});
it('leaves an already clear camera angle alone',()=>{
 expect(encounterBearing(1,{x:0,z:1},[{x:0,z:0}])).toBe(1);
});
