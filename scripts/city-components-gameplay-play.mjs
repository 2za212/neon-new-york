import assert from 'node:assert/strict';
import starter from './starter-qi-play.mjs';
import streetAndFlight from './voxel-quality-play.mjs';
import reviewBuildings from './voxel-corner-review.mjs';
import {walkToRooftop} from './rooftop-walk-review.mjs';

export default async function(play){
 const opening=await starter(play);
 const routes=await streetAndFlight(play);
 await reviewBuildings(play,[
  {name:'apartment-exterior-before-rooftop-walk',site:'terrace',x:175.15,z:-685.09,yaw:Math.PI},
 ]);
 const rooftop=await play.step('沿住宅外梯走上现有修行天台',()=>walkToRooftop(play,{guided:false,awakening:false}));
 assert.ok(rooftop.position[1]>=31);
 assert.equal((await play.state('shanghai.player')).cultivation.stage,1);
 await play.screenshot('existing-roof-deck');
 return {opening,routes,rooftop};
}
