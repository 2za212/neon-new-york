import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {tsImport} from 'tsx/esm/api';
import {createStore,evolve} from '../shanghai/cultivation-state.js';
import residence from './residence-review.mjs';

const {streetHeight}=await tsImport('../shanghai/city-ground.js',import.meta.url);
const read='shanghai.player';
const baseline=process.env.STREET_GROUND_BASELINE==='1';
const entry=[175.1562,-685.0809];
const curbZ=-687.08;
const streetView=0;
function earlyQi(){
 const save=createStore({getItem:()=>null},undefined,{startAtEarlyQi:true,suspendTasks:true}).data;
 save.xp=100;
 return save;
}

export default async function(play){
 const {page}=play;
 const state=()=>play.state(read);
 const button=name=>page.getByRole('button',{name,exact:true});
 const steps=[];
 const onStreet=s=>s.ready&&s.mode==='street'&&s.city?.target==='home'&&!s.cultivation.active;

 async function ready(){
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});
  await play.waitFor(s=>onStreet(s)&&s.cityDetails?.architecture.loaded>0&&
   s.cityDetails.architecture.loaded===s.cityDetails.architecture.wanted,{read,timeoutMs:120000});
 }

 async function openSlot(save){
  await page.evaluate(({save,slot})=>{
   const url=new URL(location.href);
   url.searchParams.set('play','cultivation');
   url.searchParams.set('cultivation-slot',slot);
   url.searchParams.delete('view');url.hash='';
   history.replaceState(null,'',url);
   localStorage.setItem('shanghai.cultivation.v1.'+slot,JSON.stringify(save));
   localStorage.setItem('shanghai-pearl.graphics','standard');
  },{save,slot:'residential-floor-'+randomUUID()});
  await play.reload();
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});
 }

 async function boot(x,z,y){
  const outside=evolve(earlyQi(),{type:'leaveHome',x:entry[0],z:entry[1],y:streetHeight(...entry)});
  await openSlot(evolve(outside,{type:'cityMove',id:'home',x,z,y}));
  await ready();
 }

 async function turn(angle){
  const rect=await page.locator('canvas#app').boundingBox();
  const x=rect.x+rect.width*.49,y=rect.y+rect.height*.57;
  for(let i=0;i<6;i++){
   const delta=angle-(await state()).yaw;
   const arc=Math.atan2(Math.sin(delta),Math.cos(delta));
   if(Math.abs(arc)<.006)return;
   const drag=Math.max(-rect.width*.30,Math.min(rect.width*.30,-arc/.006));
   await page.mouse.move(x,y);await page.mouse.down();
   try{await page.mouse.move(x+drag,y);}finally{await page.mouse.up();}
  }
  throw new Error('街道镜头未转到检查方向');
 }

 async function hold(key,seconds){
  await page.keyboard.down(key);
  try{await play.advance(seconds,{render:true});}
  finally{await page.keyboard.up(key);}
 }

 async function along(axis,target){
  const keys=axis===0?['KeyA','KeyD']:['KeyW','KeyS'];
  for(let i=0;i<12;i++){
   const p=(await state()).position,diff=target-p[axis];
   if(Math.abs(diff)<.08)return p;
   await hold(keys[Number(diff>0)],Math.max(.06,Math.min(.5,Math.abs(diff)/1.35)));
  }
  assert.fail('未走到住宅街面检查点 '+JSON.stringify({axis,target,position:(await state()).position}));
 }

 function pavement([x,,z]){
  const floor=streetHeight(x,z);
  assert.ok(floor!==null,'检查点跑出了测绘路面');
  return floor;
 }

 function grounded(p){
  assert.ok(Math.abs(p[1]-pavement(p))<.09,'脚底没有贴住路面 '+JSON.stringify(p));
 }

 async function take(name){
  await play.advance(.14,{render:true});
  const s=await state();
  steps.push({name,feet:s.position,floor:streetHeight(s.position[0],s.position[2]),pose:s.nativePose.clip});
  await play.screenshot(name);
  return s.position;
 }

 await boot(...entry,streetHeight(...entry));
 await turn(streetView);
 await along(2,curbZ);
 await along(0,179.85);
 grounded(await take('residence-street-approach'));
 await hold('KeyD',1.02);
 await play.advance(.45,{render:true});
 if(baseline){
  // Walk back onto the ordinary street to show that the underground state persists.
  await along(0,179.85);
  const buried=await take('residence-street-buried');
  assert.ok(buried[1]<pavement(buried)-.8,'未能复现只剩头部露在地面的故障');
  return {steps};
 }

 const edge=await take('residence-street-edge');
 grounded(edge);
 await page.keyboard.down('ShiftLeft');
 try{await hold('KeyD',.34);}finally{await page.keyboard.up('ShiftLeft');}
 const sprint=(await state()).position;
 grounded(sprint);
 assert.ok(Math.abs(sprint[0]-edge[0])<.16,'疾跑穿过了较高的临街障碍');
 await along(2,-687.96);
 await along(0,181.62);
 await take('residence-street-walk-around');
 await along(0,179.85);
 await along(2,curbZ);
 grounded(await take('residence-street-on-pavement'));

 await boot(179.85,curbZ,-1.02);
 await turn(streetView);
 grounded(await take('residence-street-recovered-save'));
 const saved=await state();
 assert.equal(saved.cultivation.stage,1);
 assert.equal(saved.cultivation.xp,100);
 assert.ok(Math.hypot(saved.position[0]-179.85,saved.position[2]-curbZ)<.15,'修复损坏高度时改变了存档的街道位置');
 await play.reload();
 await ready();
 await turn(streetView);
 grounded(await take('residence-street-after-reload'));

 await button('身法').click({timeout:80000});
 await play.waitFor(s=>s.city?.flight==='flight'&&s.position[1]>5,{read,timeoutMs:35000});
 await take('residence-street-in-flight');
 await button('收起').click();
 await play.waitFor(s=>onStreet(s)&&!s.city.flight,{read,timeoutMs:35000});
 grounded(await take('residence-street-after-landing'));

 await openSlot(earlyQi());
 await residence(play,{continueTour:true,opening:true});
 await ready();
 grounded(await take('residence-street-after-door'));
 return {steps};
}
