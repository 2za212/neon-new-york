import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewCity} from './city-components-art-play.mjs';
import starter from './starter-qi-play.mjs';

const read='shanghai.player';
const graphicsKey='shanghai-pearl.graphics';
const {shared}=JSON.parse(readFileSync(new URL('./city-component-views.json',import.meta.url),'utf8'));
const market=shared.find(view=>view.name==='market');

async function faceWest(play){
 const {page}=play;
 const bounds=await page.locator('canvas#app').boundingBox();
 assert.ok(bounds);
 const centerX=bounds.x+bounds.width*.5,centerY=bounds.y+bounds.height*.55;
 for(let attempt=0;attempt<7;attempt++){
  const yaw=(await play.state(read)).yaw;
  const delta=Math.atan2(Math.sin(Math.PI/2-yaw),Math.cos(Math.PI/2-yaw));
  if(Math.abs(delta)<.022)return;
  const dx=Math.max(-bounds.width*.27,Math.min(bounds.width*.27,-delta/.006));
  await page.mouse.move(centerX,centerY);
  await page.mouse.down();
  await page.mouse.move(centerX+dx,centerY);
  await page.mouse.up();
 }
 throw Error('The player camera could not turn toward the open lane');
}

async function locomotion(play,clip){
 const sprint=clip==='Running';
 const keyboard=play.page.keyboard;
 const from=await play.state(read);
 if(sprint)await keyboard.down('ShiftLeft');
 await keyboard.down('KeyW');
 try{
  let arm;
  // The doorstep has a shallow curb. Sample the requested clip on grounded
  // frames so the step off the curb can play its short airborne transition.
  for(let sample=0;sample<16;sample++){
   await play.advance(.10);
   const {nativePose,position}=await play.state(read);
   if(nativePose?.clip!==clip||position[0]>=from.position[0]-.12)continue;
   if(arm&&nativePose.arm.some((value,i)=>Math.abs(value-arm[i])>.0001)){
    await play.screenshot(sprint?'cel-resident-running':'cel-resident-walking');
    return {clip,armMoved:true,distance:from.position[0]-position[0]};
   }
   arm=nativePose.arm;
  }
  throw Error(clip+' did not show forward movement and a changing arm pose');
 }finally{
  await keyboard.up('KeyW');
  if(sprint)await keyboard.up('ShiftLeft');
 }
}

export async function reviewMotion(play){
 return play.step('角色三档材质下的步行与奔跑',async()=>{
  await faceWest(play);
  const walk=await locomotion(play,'Walking');
  const run=await locomotion(play,'Running');
  return [walk,run];
 });
}

export default async function(play){
 const graphics=effect=>play.page.evaluate(({key,effect})=>localStorage.setItem(key,effect),{key:graphicsKey,effect});
 await graphics('standard');
 const scene=await reviewCity(play,{street:['residence','market','cold'],roofs:['pearl-skyline']});
 const shadow=await play.step('实拍同机位标准画质和流畅画质下的投影',async()=>{
  await graphics('reduced');
  try{
   await reviewCity(play,{street:[],extraStreet:[{...market,name:'shadow-reduced'}],roofs:[]});
   return {standard:'market',reduced:'shadow-reduced'};
  }finally{
   await graphics('standard');
  }
 });
 await play.page.evaluate(()=>{
  const url=new URL(location.href);
  url.hash='';
  history.replaceState(null,'',url);
 });
 const opening=await starter(play);
 const motion=await reviewMotion(play);
 return {views:scene.views,opening,shadow,motion};
}
