import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {SITES} from '../shanghai/city-cultivation.js';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import verifyNpcTask from './npc-task-acceptance-play.mjs';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';
import reviewBuildings from './voxel-corner-review.mjs';

const read='shanghai.player';
const station={id:'station',x:937.9,z:1116.31,yaw:-.15};

export default async function(play){
  const {page}=play;
  const state=()=>play.state(read);
  const wait=(test,timeoutMs=45000)=>play.waitFor(test,{read,timeoutMs});
  const button=name=>page.getByRole('button',{name,exact:true});
  const school=SITES.school;

  const footViews=await reviewBuildings(play,[
    {name:'west-market-regular-frontage',site:'fish',x:-363.6,z:102.63,yaw:-2.097},
    {name:'school-gate-regular-view',site:school.id,x:school.x,z:school.z+5.6,yaw:0},
  ]);
  for(const view of footViews.views)assert.equal(view.details.architecture.failures,0);
  const npc=await verifyNpcTask(play);

  let save=fresh();
  for(const event of [
    ...sitOnTerrace,{type:'awake'},{type:'roofMove',x:158,z:-671},
    {type:'descendRoof',y:0},{type:'cityMove',...station},
  ])save=evolve(save,event);
  save.flags.accepted='research';
  save.trackedPlace='school';
  await page.evaluate(({key,slot,save})=>{
    const url=new URL(location.href);
    url.searchParams.set('play','cultivation');
    url.searchParams.set('cultivation-slot',slot);
    history.replaceState(null,'',url);
    localStorage.setItem(key+'.'+slot,JSON.stringify(save));
  },{key:SAVE_KEY,slot:'voxel-quality-'+randomUUID(),save});
  await play.reload();
  await wait(s=>s?.ready&&s.mode==='street'&&s.city?.target===station.id,150000);
  await wait(s=>s.cityDetails.architecture.loaded>0&&s.cityDetails.architecture.loaded===s.cityDetails.architecture.wanted);

  await play.step('旧存档原有任务仍会迁移出任务栏',async()=>{
    assert.equal((await state()).cultivation.accepted,undefined);
    assert.equal((await state()).cultivation.quest,null);
    await button('任务').click();
    const journal=page.getByRole('dialog',{name:'任务',exact:true});
    await journal.getByText('暂无任务',{exact:true}).waitFor();
    await journal.getByRole('button',{name:'关闭',exact:true}).click();
  });

  const rendering=await play.step('同一工场从街面到悬停再到收翼，保持建筑细节',async()=>{
    const frame=await page.locator('canvas#app').boundingBox();
    const cx=frame.x+frame.width*.5,cy=frame.y+frame.height*.53;
    for(let i=0;i<6;i++){
      const delta=station.yaw-(await state()).yaw;
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
      if(Math.abs(turn)<.012)break;
      const limit=frame.width*.28;
      await page.mouse.move(cx,cy);
      await page.mouse.down();
      await page.mouse.move(cx+Math.max(-limit,Math.min(limit,-turn/.006)),cy);
      await page.mouse.up();
    }
    await play.advance(.5);
    const ground=await state();
    assert.ok(Math.abs(Math.sin((ground.yaw-station.yaw)*.5))<.02);
    assert.equal(ground.cityDetails.groundDetailHidden,false);
    assert.equal(ground.cityDetails.architecture.failures,0);
    await play.screenshot('east-works-street');

    await button('身法').click({timeout:65000});
    await wait(s=>s.city?.flight==='flight');
    await play.advance(.3);
    const hover=await state();
    assert.ok(Math.hypot(hover.position[0]-ground.position[0],hover.position[2]-ground.position[2])<.5);
    assert.ok(hover.position[1]-ground.position[1]>5);
    assert.equal(hover.cityDetails.groundDetailHidden,true);
    assert.equal(hover.cityDetails.architecture.loaded,ground.cityDetails.architecture.loaded);
    assert.equal(hover.cityDetails.architecture.failures,0);
    await play.screenshot('east-works-airborne');

    await button('收起').click();
    await wait(s=>!s.city?.flight&&s.cityDetails.groundDetailHidden===false);
    await play.advance(.5);
    const landed=await state();
    assert.ok(Math.abs(landed.position[1]-ground.position[1])<.35);
    assert.equal(landed.cityDetails.architecture.loaded,ground.cityDetails.architecture.loaded);
    await play.screenshot('east-works-landed');
    return {
      street:ground.cityDetails,airborne:hover.cityDetails,landed:landed.cityDetails,
      heights:[ground.position[1],hover.position[1],landed.position[1]],
    };
  });
  return {footViews,npc,legacyTaskRemoved:true,rendering};
}
