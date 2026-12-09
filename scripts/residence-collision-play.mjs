import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {SAVE_KEY} from '../shanghai/cultivation-state.js';
import {reviewMotion} from './city-cel-play.mjs';

const read='shanghai.player';
const baseline=process.env.RESIDENCE_COLLISION_BASELINE==='1';

export default async function(play){
 const {page}=play;
 const state=()=>play.state(read);
 const wait=(test,timeoutMs=30000)=>play.waitFor(test,{read,timeoutMs});
 const ready=s=>s.ready&&s.mode==='home';
 const button=name=>page.getByRole('button',{name,exact:true});
 const photos=[];
 let outdoorMotion;

 async function reloadHome(){
  await play.reload();
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});
  await button('【占位】，继续游戏').waitFor({state:'visible',timeout:35000});
  await wait(ready,120000);
 }

 async function fresh(){
  await page.evaluate(({slot,key})=>{
   const url=new URL(location.href);
   url.hash='';url.searchParams.delete('view');url.searchParams.delete('walk');
   url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
   localStorage.setItem('shanghai-pearl.graphics','standard');
   localStorage.removeItem(key+'.'+slot);
   history.replaceState(null,'',url);
  },{slot:'residence-collision-'+randomUUID(),key:SAVE_KEY});
  await reloadHome();
  await button('【占位】，继续游戏').click({timeout:35000});
 }

 const coordinates=s=>s.cultivation.active?s.cultivation.position:[s.position[0],s.position[2]];
 const at=async()=>coordinates(await state());
 async function face(angle){
  const canvas=await page.locator('canvas#app').boundingBox();
  assert.ok(canvas);
  const x=canvas.x+canvas.width*.46,y=canvas.y+canvas.height*.57;
  for(let i=0;i<5;i++){
   const s=await state(),yaw=s.cultivation.active?s.cultivation.orbit:s.yaw;
   const delta=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw));
   if(Math.abs(delta)<.008)return;
   const dx=Math.max(-canvas.width*.32,Math.min(canvas.width*.32,-delta/.006));
   const mouseButton=s.cultivation.active?'right':'left';
   await page.mouse.move(x,y);await page.mouse.down({button:mouseButton});
   try{await page.mouse.move(x+dx,y);}finally{await page.mouse.up({button:mouseButton});}
  }
  throw Error('室内镜头没有转到复查方向');
 }

 async function hold(keys,seconds){
  for(const key of keys)await page.keyboard.down(key);
  try{await play.advance(seconds,{render:true});}
  finally{for(const key of keys.reverse())await page.keyboard.up(key);}
 }

 async function walk(x,z,{reachable=true}={}){
  const start=await state();
  const speed=start.cultivation.active?3.4:1.4;
  let last=coordinates(start),still=0;
  for(let i=0;i<54;i++){
   const dx=x-last[0],dz=z-last[1];
   if(Math.hypot(dx,dz)<.10)return {reached:true,position:last};
   const keys=[];
   if(Math.abs(dx)>.048)keys.push(dx>0?'KeyD':'KeyA');
   if(Math.abs(dz)>.048)keys.push(dz>0?'KeyS':'KeyW');
   const duration=Math.max(.055,Math.min(.35,Math.hypot(dx,dz)/speed));
   await hold(keys,duration);
   const next=await at();
   still=Math.hypot(next[0]-last[0],next[1]-last[1])<.012?still+1:0;
   last=next;
   if(still>=5)break;
  }
  if(reachable)throw Error('走不到室内检查点 '+JSON.stringify({target:[x,z],position:last}));
  return {reached:false,position:last};
 }

 async function photo(name){
  await play.advance(.14,{render:true});
  const sample=await state();
  await play.screenshot(name);
  photos.push({name,position:coordinates(sample),clip:sample.nativePose.clip});
 }

 await fresh();await face(0);
 await photo('resident-bedroom-idle');
 await walk(-2.73,-1.73);await walk(-2.73,-.16);await walk(-1.3,.43);
 await photo('resident-hall');
 await walk(4.92,.53);
 await walk(5.32,.84);
 await face(Math.PI);
 await photo('bathroom-approach');
 await face(0);
 const bath=await walk(5.32,2.50,{reachable:!baseline});
 if(baseline){
  assert.ok(!bath.reached,'原住宅卫生间门口未复现卡位');
  await face(Math.PI);
  await photo('bathroom-blocked');
 }else{
  await face(Math.PI);
  await photo('bathroom-after-entry');
  await face(0);
  await walk(5.04,2.53);
  const fixture=await walk(4.98,5.19,{reachable:false});
  assert.ok(!fixture.reached&&fixture.position[1]<3.88,'角色穿过卫生间内的洁具');
  await walk(5.04,2.49);await walk(5.03,.45);
  await walk(6.65,.45);await walk(6.65,-1.66);await walk(7.77,-1.66);await walk(7.77,4.88);
  await photo('stair-landing-clear');
  await page.keyboard.down('KeyS');
  try{await wait(s=>s.ready&&s.mode==='street',120000);}
  finally{await page.keyboard.up('KeyS');}
  await photo('residence-exit');
  outdoorMotion=await reviewMotion(play);
 }

 await fresh();await face(0);
 await page.keyboard.press('KeyE');
 await wait(s=>ready(s)&&s.cultivation.active);
 await face(0);
 await photo('cultivation-resident-idle');
 const original=await at();
 await hold(['KeyD'],.85);
 const bedroomWall=await at();
 await photo('cultivation-bedroom-wall');
 if(!baseline){
  assert.ok(bedroomWall[0]>original[0]+.25&&bedroomWall[0]<-2.36,'修炼状态的卧室横墙碰撞不正确');
  assert.equal((await state()).nativePose.clip,'Idle');
  await page.keyboard.down('KeyD');
  try{await page.keyboard.press('KeyK');}finally{await page.keyboard.up('KeyD');}
  assert.ok((await at())[0]<-2.36,'游身步穿过卧室墙');
  await walk(-2.73,-1.76);await walk(-2.73,-.16);await walk(-1.3,.43);
  await photo('cultivation-hall-clear');
  await walk(4.92,.53);await walk(5.34,.83);await walk(5.34,2.46);
  await face(Math.PI);
  await photo('cultivation-bathroom-clear');
  await face(0);
  await walk(5.03,2.47);await walk(5.03,.43);await walk(5.77,.43);
  await hold(['KeyD'],.92);
  const stair=await state();
  assert.equal(stair.cultivation.active,false,'走出公寓后未恢复楼梯间步行');
  assert.ok(stair.position[0]>6.50,'持续按方向键时角色停在公寓门口');
  await photo('cultivation-stair-handoff');
  await reloadHome();
  assert.equal((await state()).cultivation.stage,1);
  await button('【占位】，继续游戏').click({timeout:35000});
  await face(0);
  await walk(-2.73,-1.73);
  await photo('resident-after-reload');
 }
 return {bath,bedroomWall,photos,outdoorMotion};
}
