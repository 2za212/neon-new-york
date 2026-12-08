import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import residence from './residence-review.mjs';

const read='shanghai.player';

export default async function(play){
 const {page}=play;
 const state=()=>play.state(read);
 const wait=(fn,timeoutMs=35000)=>play.waitFor(fn,{read,timeoutMs});
 const button=name=>page.getByRole('button',{name,exact:true});
 async function openSlot(save){
  await page.evaluate(({key,slot,save})=>{
   const url=new URL(location.href);
   url.searchParams.set('play','cultivation');
   url.searchParams.set('cultivation-slot',slot);
   history.replaceState(null,'',url);
   if(save)localStorage.setItem(key+'.'+slot,JSON.stringify(save));
  },{key:SAVE_KEY,slot:'starter-review-'+randomUUID(),save});
  await play.reload();
 }
 function checkRealm(actor){
  assert.equal(actor.stage,1);
  assert.equal(actor.hp,100);
  assert.equal(actor.mp,30);
  assert.equal(actor.xp,0);
  assert.equal(actor.realmCap,100);
  assert.equal(actor.flags.spiritRoot,true);
 }
 async function readyStreet(){
  await wait(s=>s?.ready&&s.mode==='street'&&!s.cultivation.active,120000);
  await wait(s=>s.cityDetails?.architecture.loaded>0&&s.cityDetails.architecture.loaded===s.cityDetails.architecture.wanted);
 }
 async function turn(angle,vertical=0){
  const rect=await page.locator('canvas#app').boundingBox();
  const cx=rect.x+rect.width*.50,cy=rect.y+rect.height*.56;
  for(let i=0;i<7;i++){
   const delta=angle-(await state()).yaw;
   const arc=Math.atan2(Math.sin(delta),Math.cos(delta));
   if(Math.abs(arc)<.014&&!vertical)break;
   const dx=Math.max(-rect.width*.27,Math.min(rect.width*.27,-arc/.006));
   await page.mouse.move(cx,cy);
   await page.mouse.down();
   await page.mouse.move(cx+dx,cy+vertical);
   await page.mouse.up();
   vertical=0;
  }
 }
 async function walk(x,z){
  for(let i=0;i<32;i++){
   const p=(await state()).position;
   if(Math.hypot(p[0]-x,p[2]-z)<.36)return p;
   await turn(Math.atan2(p[0]-x,p[2]-z));
   await page.keyboard.down('KeyW');
   try{await play.advance(.25);}finally{await page.keyboard.up('KeyW');}
  }
  throw Error('入场街区未走到检查点 '+JSON.stringify((await state()).position));
 }

 await openSlot(null);
 await wait(s=>s?.ready&&s.mode==='home',120000);
 const atLoad=(await state()).cultivation;
 checkRealm(atLoad);
 assert.equal(atLoad.flags.leftHome,undefined);
 await residence(play,{continueTour:true,opening:true,checkIntro:true});
 await readyStreet();
 await play.step('出门即显示炼气前期并可施展神识',async()=>{
  checkRealm((await state()).cultivation);
  await play.screenshot('starter-street-at-exit');
  await page.keyboard.press('KeyI');
  const sheet=page.getByRole('dialog',{name:'人物属性',exact:true});
  assert.equal(await sheet.locator('.profile-realm strong').innerText(),'炼气前期');
  assert.match(await sheet.locator('.profile-equipment').innerText(),/基础剑诀/);
  assert.match(await sheet.locator('.profile-attributes').innerText(),/攻击\s*18/);
  await play.screenshot('starter-qi-profile');
  await sheet.getByRole('button',{name:'关闭',exact:true}).click();
  await button('神识').click({timeout:65000});
  await wait(s=>s.cultivation.discoveredRifts.includes('rift-stair')&&s.city?.senseRadius===null);
 });
 const walked=await play.step('在开场街区沿街走一段，检查正常视角和抬头视角',async()=>{
  const p=await walk(168.70,-684.72);
  await turn(Math.atan2(p[0]-166,p[2]+680.26));
  await play.advance(.40);
  await play.screenshot('starter-architecture-walking');
  await turn((await state()).yaw,-102);
  await play.advance(.40);
  await play.screenshot('starter-architecture-looking-up');
  return p;
 });
 await play.reload();
 await readyStreet();
 const after=(await state()).cultivation;
 checkRealm(after);
 assert.equal(after.credits,200);
 assert.ok(after.discoveredRifts.includes('rift-stair'));

 const original=evolve(evolve(fresh(),{type:'leaveHome'}),{type:'cityMove',id:'home',x:174.85,z:-684.95});
 original.credits=25;
 await openSlot(original);
 await readyStreet();
 const old=await state();
 checkRealm(old.cultivation);
 assert.ok(Math.hypot(old.position[0]-174.85,old.position[2]+684.95)<.1);
 assert.equal(old.cultivation.credits,225);
 await page.keyboard.press('KeyI');
 assert.equal(await page.getByRole('dialog',{name:'人物属性',exact:true}).locator('.profile-realm strong').innerText(),'炼气前期');
 await button('关闭').click();
 return {stageAtLoad:atLoad.stage,walked,oldSavePromoted:true,retainedAfterReload:true};
}
