import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';
import rifts from './rift-exploration-play.mjs';

export default async function(play){
 const read='shanghai.player',page=play.page,state=()=>play.state(read);
 const wait=fn=>play.waitFor(fn,{read,timeoutMs:35000});
 const button=name=>page.getByRole('button',{name,exact:true});
 let save=fresh();
 for(const e of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:170,z:-671}])save=evolve(save,e);
 await page.evaluate(({key,slot,save})=>{
  const u=new URL(location.href);u.searchParams.set('play','cultivation');u.searchParams.set('cultivation-slot',slot);
  history.replaceState(null,'',u);localStorage.setItem(key+'.'+slot,JSON.stringify(save));
 },{key:SAVE_KEY,slot:randomUUID(),save});
 await play.reload();
 await wait(s=>s.ready&&s.city?.roof==='roof');
 await play.step('天台展翼、升降并落回屋顶',async()=>{
  assert.equal(await button('遁').isVisible(),false);
  assert.equal(await page.locator('.flight-controls').getByRole('button',{name:/上升|下降/}).count(),0);
  const origin=(await state()).position;
  await button('身法').click();
  await wait(s=>s.city?.flight==='launch'&&s.position[1]>32.1);
  await play.screenshot('wing-takeoff');
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>36&&s.nativePose?.clip==='Glide');
  await play.advance(.32);
  const hover=await state();
  assert.ok(Math.hypot(hover.position[0]-origin[0],hover.position[2]-origin[2])<.12,'起飞后松开方向应原地悬停');
  for(const name of ['全城线路','技法','物品','街道菜单'])assert.equal(await button(name).isVisible(),true);
  assert.ok((await page.locator('#city-journey .street-quest').textContent()).trim());
  await button('全城线路').click();
  assert.equal(await button('乘车到站').isEnabled(),false);
  await page.keyboard.press('Escape');
  assert.equal((await state()).city.flight,'flight');
  await button('物品').click();
  await page.getByRole('dialog',{name:'随身物品'}).waitFor();
  await button('关闭').click();
  await page.keyboard.down('KeyD');
  try{await play.advance(.22);}finally{await page.keyboard.up('KeyD');}
  const turned=await state();
  assert.ok(turned.yaw<hover.yaw-.13,'D 应改变飞行朝向');
  assert.ok(Math.hypot(turned.position[0]-hover.position[0],turned.position[2]-hover.position[2])<.12,'悬停转向不应横移');
  await button('收起').click();
  await wait(s=>s.city?.flight==='land'&&s.position[1]>36);
  await play.advance(.32);
  const falling=await state();
  assert.equal(falling.city.flight,'land');
  assert.ok(falling.position[1]<hover.position[1]&&falling.position[1]>31.4,'收翼应经过空中下坠阶段');
  await wait(s=>s.city?.flight==='impact'&&Math.abs(s.position[1]-31.14)<.12);
  await wait(s=>s.city?.roof==='roof'&&!s.city.flight&&Math.abs(s.position[1]-31.14)<.12);
  assert.equal(await button('神识').isEnabled(),true);
  for(const name of ['全城线路','技法','物品','街道菜单'])assert.equal(await button(name).isVisible(),true);
 });
 await play.step('展翼飞过屋顶并施展风雷遁',async()=>{
  const [x,,z]=(await state()).position;
  let flightHeight;
  const rect=await page.locator('canvas#app').boundingBox();
  const mx=rect.x+rect.width*.50,my=rect.y+rect.height*.60;
  const turn=async (pixels,vertical=0)=>{
   await page.mouse.move(mx,my);await page.mouse.down();
   await page.mouse.move(mx+pixels,my+vertical,{steps:5});await page.mouse.up();
  };
  await button('身法').click();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  try{
   await wait(s=>s.city?.flight==='flight'&&s.position[0]>x+8);
   flightHeight=(await state()).position[1];
   await play.advance(.52);
   await wait(s=>s.nativePose?.clip==='Glide'&&s.nativePose.time>.65);
   await play.screenshot('wing-airflow');
   await turn(125);
   await play.advance(.37);
   const turning=(await state()).position;
   assert.ok(turning[2]-z>1,'加速转弯时应划出弧线');
   await play.screenshot('banked-turn');
   await turn(-125);
  }finally{await page.keyboard.up('ShiftLeft');await page.keyboard.up('KeyW');}
  await play.advance(.50);
  const before=(await state()).position;
  await play.advance(.28);
  const release=(await state()).position;
  assert.ok(Math.hypot(before[0]-x,before[2]-z)>8);
  assert.ok(Math.hypot(release[0]-before[0],release[2]-before[2])<.18,'松开前进后应减速至悬停');
  await play.screenshot('glide-after-release');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyS');
  let stopped;
  try{
   await play.advance(.5);
   const braked=(await state()).position;
   await play.advance(.28);
   stopped=(await state()).position;
   assert.ok(Math.hypot(stopped[0]-braked[0],stopped[2]-braked[2])<.4,'按住 S 刹车后应稳住悬停');
  }finally{await page.keyboard.up('KeyS');}
  await wait(s=>s.position[0]>stopped[0]+2);
  await page.keyboard.up('KeyW');
  const resumed=(await state()).position;
  await button('遁').click();
  await wait(s=>s.city?.flight==='dash'&&s.position[0]>resumed[0]+4);
  await play.screenshot('wind-thunder-dash');
  await wait(s=>s.city?.flight==='flight');
  const after=(await state()).position;
  assert.ok(after[0]-resumed[0]>26);
  assert.ok(Math.abs(after[1]-flightHeight)<1);
  await play.screenshot('dash-exit-wake');
  await page.keyboard.down('KeyW');
  try{
   await turn(0,-68);
   await wait(s=>s.position[1]>after[1]+5);
   const climb=(await state()).position;
   await turn(0,130);
   await wait(s=>s.position[1]<climb[1]-1.5);
  }finally{await page.keyboard.up('KeyW');}
  await play.reload();await wait(s=>s.ready&&s.city?.roof==='roof'&&!s.city.flight);
 });
 await play.step('空中神识扫过并在场景标识入口',async()=>{
  await button('身法').click();
  await wait(s=>s.city?.flight==='flight');
  await button('神识').click();
  await wait(s=>s.city?.flight==='flight'&&s.city.senseRadius>5&&s.city.senseRadius<24);
  await play.screenshot('airborne-spirit-wave');
  await wait(s=>s.city?.senseRadius>43&&s.city.senseRadius<80);
  await play.screenshot('airborne-spirit-contact');
  await wait(s=>s.city?.flight==='flight'&&s.city.senseRadius===null&&s.cultivation.discoveredRifts.length===3);
  assert.equal(await page.getByRole('dialog',{name:'神识'}).count(),0);
  assert.equal(await button('神识').isEnabled(),true);
 });
 return {flight:true,dash:true,roofLanding:true,...await rifts(play)};
}
