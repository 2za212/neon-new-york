import assert from 'node:assert/strict';
import reviewBuildings from './voxel-corner-review.mjs';
import {walkToRooftop} from './rooftop-walk-review.mjs';

const read='shanghai.player';
const views=[
 {name:'starter-setback-apartment',site:'home',x:193.12,z:-702.19,yaw:2.5724,lookUp:112},
 {name:'west-setback-apartment',site:'crew',x:-980.55,z:904.98,yaw:2.2801,lookUp:106},
 {name:'east-setback-apartment',site:'inland',x:727.93,z:917.11,yaw:-2.7522,lookUp:96},
];

export default async function(play){
 const {page}=play;
 const state=()=>play.state(read);
 const wait=(test,timeoutMs=45000)=>play.waitFor(test,{read,timeoutMs});
 const button=name=>page.getByRole('button',{name,exact:true});
 const buildings=await reviewBuildings(play,views);
 assert.equal(buildings.views.length,3);
 assert.ok(buildings.views.every(view=>view.details.architecture.failures===0));
 await play.step('沿街移动后从低空看完整外廊与屋顶',async()=>{
  const start=await state();
  assert.equal(start.cultivation.stage,1);
  await page.keyboard.down('KeyW');
  try{await play.advance(.72);}finally{await page.keyboard.up('KeyW');}
  const street=await state();
  assert.ok(Math.hypot(street.position[0]-start.position[0],street.position[2]-start.position[2])>.35);
  await button('身法').click({timeout:65000});
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>street.position[1]+5);
  await play.advance(.25);
  await play.screenshot('east-setback-roof-low-flight');
  await button('收起').click();
  await wait(s=>!s.city?.flight&&Math.abs(s.position[1]-street.position[1])<.4);
 });
 await reviewBuildings(play,[
  {name:'starter-apartment-door',site:'terrace',x:175.15,z:-685.09,yaw:Math.PI},
 ]);
 const rooftop=await play.step('开场住宅出门后可从外梯上到原有天台',()=>walkToRooftop(play,{guided:false,awakening:false}));
 assert.equal((await state()).cultivation.stage,1);
 assert.ok(rooftop.position[1]>=31);
 return {buildings,rooftop};
}
