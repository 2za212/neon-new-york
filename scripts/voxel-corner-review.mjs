import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';

const read='shanghai.player';
const views=[
  {name:'qijieli-doorstep',x:174.85,z:-684.74,yaw:Math.PI},
  {name:'qijieli-corner',x:170.8,z:-683.95,yaw:1.88},
  {name:'qijieli-street',x:165,z:-683.07,yaw:1.7},
];

export default async function(play,checkpoints=views){
  const page=play.page, state=()=>play.state(read);
  const result=[];
  for(const view of checkpoints){
    const slot='voxel-review-'+randomUUID();
    const save=evolve(evolve(fresh(),{type:'leaveHome'}),{type:'cityMove',id:view.site??'terrace',x:view.x,z:view.z});
    await page.evaluate(({key,slot,save})=>{
      const url=new URL(location.href);
      url.searchParams.set('play','cultivation');
      url.searchParams.set('cultivation-slot',slot);
      history.replaceState(null,'',url);
      localStorage.setItem(key+'.'+slot,JSON.stringify(save));
    },{key:SAVE_KEY,slot,save});
    await play.reload();
    await play.waitFor(s=>s?.ready&&s.mode==='street'&&Math.hypot(s.position[0]-view.x,s.position[2]-view.z)<.5,{read,timeoutMs:150000});
    await page.locator('html[data-forgeax-input="open"]').waitFor();
    await play.waitFor(s=>s.cityDetails?.architecture?.loaded>0&&s.cityDetails.architecture.loaded===s.cityDetails.architecture.wanted,{read,timeoutMs:30000});
    const rect=await page.locator('canvas#app').boundingBox();
    const cx=rect.x+rect.width*.5, cy=rect.y+rect.height*.53;
    for(let attempt=0;attempt<6;attempt++){
      const delta=view.yaw-(await state()).yaw;
      const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
      if(Math.abs(angle)<.012) break;
      const dx=Math.max(-rect.width*.28,Math.min(rect.width*.28,-angle/.006));
      await page.mouse.move(cx,cy);
      await page.mouse.down();
      await page.mouse.move(cx+dx,cy);
      await page.mouse.up();
    }
    if(view.lookUp){
      await page.mouse.move(cx,cy);
      await page.mouse.down();
      await page.mouse.move(cx,cy-view.lookUp);
      await page.mouse.up();
    }
    await play.advance(1.15);
    const before=await state();
    assert.equal(before.eyeLevel,false);
    assert.ok(Math.abs(Math.sin((before.yaw-view.yaw)*.5))<.02,`Incorrect heading at ${view.name}: ${before.yaw}`);
    await play.screenshot(view.name);
    result.push({name:view.name,position:before.position,yaw:before.yaw,details:before.cityDetails});
  }
  if(checkpoints!==views) return {views:result};
  const before=await state();
  await page.keyboard.down('KeyW');
  try{await play.advance(.65);}finally{await page.keyboard.up('KeyW');}
  const after=await state();
  assert.ok(Math.hypot(after.position[0]-before.position[0],after.position[2]-before.position[2])>.15,'The player must be able to walk past the corner');
  return {views:result,walkedFrom:before.position,walkedTo:after.position};
}
