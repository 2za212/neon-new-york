import {schoolWalk} from '../shanghai/school-walk.js';

export async function walkToSchool(play){
 const page=play.page,read='shanghai.player',state=()=>play.state(read);
 const street=()=>play.waitFor(s=>s.ready&&s.mode==='street'&&s.city?.target==='school'&&!s.cultivation.active,{read,timeoutMs:150000});
 const frame=page.locator('canvas#app');
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const distance=(p,[x,z])=>Math.hypot(p[0]-x,p[2]-z);
 async function turn(angle){
  const rect=await frame.boundingBox();
  for(let i=0;i<5;i++){
   const diff=wrap(angle-(await state()).yaw);
   if(Math.abs(diff)<.008)return;
   const cx=rect.x+rect.width*.50,cy=rect.y+rect.height*.53;
   const dx=Math.max(-rect.width*.28,Math.min(rect.width*.28,-diff/.006));
   await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+dx,cy);await page.mouse.up();
  }
 }
 async function walk(goal){
  for(let i=0;i<22;i++){
   const s=await state(),p=s.position,dist=distance(p,goal);
   if(!s.city||s.mode!=='street'||s.cultivation.active)throw Error('步行途中离开街道');
   if(dist<.32)return;
   await turn(Math.atan2(p[0]-goal[0],p[2]-goal[1]));
   const run=dist>4;
   if(run)await page.keyboard.down('ShiftLeft');
   await page.keyboard.down('KeyW');
   try{await play.advance(Math.max(.05,(dist-(run?1.4:.16))/(run?6.6:1.35)),{stepSeconds:.05});}
   finally{await page.keyboard.up('KeyW');if(run)await page.keyboard.up('ShiftLeft');}
  }
  throw Error('街道行走受阻 '+JSON.stringify({goal,at:(await state()).position}));
 }
 await street();
 if(distance((await state()).position,schoolWalk[0])>.4)throw Error('出门位置与住宅不符');
 const hud=page.locator('#city-journey');
 if(await hud.locator('.vital.mp').isVisible()||await hud.locator('.street-quest').isVisible())throw Error('上学途中出现了重复的任务或未解锁的数值');
 await hud.getByRole('button',{name:'全城线路'}).click();
 await page.getByRole('button',{name:'收起地图'}).click();
 await play.screenshot('school-walk-apartment-street');
 await play.keyboard.press('KeyE');
 await play.waitFor(s=>s.mode==='home'&&!s.city&&!s.cultivation.active,{read});
 await play.keyboard.press('KeyE');await street();
 for(const [i,goal] of schoolWalk.entries()){
  if(i===0)continue;
  if(i===schoolWalk.length-1){
   await walk([goal[0],goal[1]+6.8]);
   const here=(await state()).position;await turn(Math.atan2(here[0]-goal[0],here[2]-goal[1]));
   await play.keyboard.press('KeyE');
   if((await state()).cultivation.active)throw Error('在校门外提前进了体育馆');
   await play.screenshot('school-walk-campus-gate');
  }
  await walk(goal);
  if(i===8){
   await play.keyboard.press('KeyE');
   await play.keyboard.press('KeyM');
   await page.getByRole('dialog',{name:'上学路线'}).waitFor();
   if(await page.getByRole('button',{name:'乘车到站'}).isVisible())throw Error('上学路线提供了传送');
   await play.screenshot('school-walk-neighbourhood-route');
   await page.getByRole('button',{name:'收起地图'}).click();
   await play.advance(3.2);
   const before=(await state()).position;
   await play.reload();await street();
   if(distance((await state()).position,[before[0],before[2]])>1)throw Error('刷新后没有回到原来的街道');
  }
 }
 await page.getByRole('button',{name:'进校门'}).waitFor();
 await play.keyboard.press('KeyE');
 await play.waitFor(s=>s.cultivation.active&&s.cultivation.area==='school'&&!s.city,{read});
}
