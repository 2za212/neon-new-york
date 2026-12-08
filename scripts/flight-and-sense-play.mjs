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
  await button('身法').click();
  await wait(s=>s.city?.flight==='launch'&&s.position[1]>32.1);
  await play.screenshot('wing-takeoff');
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>36&&s.nativePose?.clip==='Glide');
  await play.screenshot('spread-wings');
  const hover=await state();
  await page.keyboard.down('KeyD');
  try{await play.advance(.22);}finally{await page.keyboard.up('KeyD');}
  const turned=await state();
  assert.ok(turned.yaw<hover.yaw-.13,'D 应改变飞行朝向');
  assert.ok(Math.hypot(turned.position[0]-hover.position[0],turned.position[2]-hover.position[2])<.12,'悬停转向不应横移');
  await button('降落').click();
  await wait(s=>s.city?.roof==='roof'&&!s.city.flight&&Math.abs(s.position[1]-31.14)<.12);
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
  await page.keyboard.down('KeyW');await page.keyboard.down('ShiftLeft');
  try{
   await button('身法').click();
   await wait(s=>s.city?.flight==='launch'&&s.position[0]>x+2);
   await wait(s=>s.city?.flight==='flight');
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
  const release=(await state()).position;
  await play.advance(.32);
  const before=(await state()).position;
  assert.ok(Math.hypot(before[0]-x,before[2]-z)>8);
  assert.ok(Math.hypot(before[0]-release[0],before[2]-release[2])>2,'松开方向键后应短暂滑行');
  await play.screenshot('glide-after-release');
  await page.keyboard.down('KeyS');
  try{await play.advance(.38);}finally{await page.keyboard.up('KeyS');}
  const braked=(await state()).position;
  await play.advance(.28);
  const stopped=(await state()).position;
  assert.ok(Math.hypot(stopped[0]-braked[0],stopped[2]-braked[2])<.4,'按 S 刹车后应稳住悬停');
  await button('遁').click();
  await wait(s=>s.city?.flight==='dash'&&s.position[0]>stopped[0]+4);
  await play.screenshot('wind-thunder-dash');
  await wait(s=>s.city?.flight==='flight');
  const after=(await state()).position;
  assert.ok(after[0]-stopped[0]>26);
  assert.ok(Math.abs(after[1]-flightHeight)<1);
  await play.screenshot('dash-exit-wake');
  await turn(0,-52);
  await page.keyboard.down('KeyW');
  try{
   await play.advance(.68);
   const climb=(await state()).position;
   assert.ok(climb[1]>after[1]+1.4,'抬头前进应沿朝向爬升');
   await turn(0,112);
   await play.advance(.76);
   assert.ok((await state()).position[1]<climb[1]-1.4,'低头前进应沿朝向俯冲');
  }finally{await page.keyboard.up('KeyW');}
  await play.reload();await wait(s=>s.ready&&s.city?.roof==='roof'&&!s.city.flight);
 });
 await play.step('天台神识扫过并在场景标识入口',async()=>{
  await button('神识').click();
  await wait(s=>s.city?.senseRadius>5&&s.city.senseRadius<24);
  await play.screenshot('rooftop-spirit-wave');
  await wait(s=>s.city?.senseRadius===null&&s.cultivation.discoveredRifts.length===3);
  assert.equal(await page.getByRole('dialog',{name:'神识'}).count(),0);
 });
 return {flight:true,dash:true,roofLanding:true,...await rifts(play)};
}
