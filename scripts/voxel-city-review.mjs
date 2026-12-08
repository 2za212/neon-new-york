import assert from 'node:assert/strict';
import residence from './residence-review.mjs';
import reviewCorner from './voxel-corner-review.mjs';

const read='shanghai.player';

export default async function(play){
  const page=play.page, state=()=>play.state(read);
  const wait=(test,timeoutMs=45000)=>play.waitFor(test,{read,timeoutMs});
  const button=name=>page.getByRole('button',{name,exact:true});

  async function face(angle){
    const frame=await page.locator('canvas#app').boundingBox();
    const x=frame.x+frame.width*.5, y=frame.y+frame.height*.53;
    for(let i=0;i<6;i++){
      const delta=angle-(await state()).yaw;
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
      if(Math.abs(turn)<.012) return;
      const limit=frame.width*.28;
      const dx=Math.max(-limit,Math.min(limit,-turn/.006));
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+dx,y);
      await page.mouse.up();
    }
  }

  await residence(play,{continueTour:true,opening:true,guidedRoof:false});
  await play.step('从天台返回街面，走到石阶洞',async()=>{
    await wait(s=>s.ready&&s.city&&!s.city.roof&&s.cultivation.stage===1);
    await button('神识').click();
    await wait(s=>s.cultivation.discoveredRifts.includes('rift-stair')&&s.city?.senseRadius===null);
    const entrance=button('进入石阶洞');
    for(let i=0;i<25&&!(await entrance.isVisible());i++){
      const [x,,z]=(await state()).position;
      await face(Math.atan2(x-158,z+681));
      await page.keyboard.down('KeyW');
      try{await play.advance(.34);}finally{await page.keyboard.up('KeyW');}
    }
    await entrance.waitFor();
    await play.screenshot('first-rift-threshold');
    await entrance.click();
    await wait(s=>s.cultivation.battle?.id==='rift-stair');
    assert.ok((await state()).cultivation.battle.enemies.some(enemy=>enemy.hp>0));
    await play.screenshot('entered-first-rift');
  });

  const city=await reviewCorner(play);
  assert.ok(city.walkedTo[0]<city.walkedFrom[0]);
  const regions=await reviewCorner(play,[
    {name:'voxel-east-works',site:'station',x:937.9,z:1116.31,yaw:-.15},
    {name:'voxel-west-market',site:'fish',x:-363.6,z:102.63,yaw:-2.097},
  ]);
  return {openedFromHome:true,rodeLift:true,awakened:true,entered:'rift-stair',city,regions};
}
