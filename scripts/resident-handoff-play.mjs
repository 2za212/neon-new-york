import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {SAVE_KEY,evolve,fresh} from '../shanghai/cultivation-state.js';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';

// The old shared link must play the introduction. A second, isolated save
// places the player at the teammate's flight test site without skipping input.
export default async function residentHandoff(play){
 const {page}=play,read='shanghai.player',slot='resident-handoff-'+randomUUID();
 const state=()=>play.state(read),button=name=>page.getByRole('button',{name,exact:true});
 const wait=(predicate,timeoutMs=90000)=>play.waitFor(predicate,{read,timeoutMs});
 const captures=[];
 async function photo(name){
  await play.screenshot(name);const value=await state();
  captures.push({name,opening:value.opening,body:value.nativePose,weapon:value.transferred.weapon,
   actorTemplates:value.transferred.actors.templates,streetActors:value.transferred.streetNative.nativeActors});
 }
 async function load(save){
  await page.evaluate(({key,slot,save})=>{
   const url=new URL(location.href);url.hash='';
   for(const key of ['play','view','walk','start'])url.searchParams.delete(key);
   url.searchParams.set('cultivation-slot',slot);
   if(save){url.searchParams.set('play','cultivation');localStorage.setItem(key+'.'+slot,JSON.stringify(save));}
   else url.searchParams.set('walk','1');
   history.replaceState(null,'',url);
  },{key:SAVE_KEY,slot,save});
  await play.reload();
 }
 try{
  await play.step('旧分享入口新档播放住宅序幕',async()=>{
   await load(null);
   await wait(s=>s.ready&&s.mode==='home'&&s.opening);
   await button('【占位】，继续游戏').waitFor({timeout:90000});
   const before=await state();assert.equal(before.opening,'world');
   assert.equal(before.transferred.combatAssetsReady,false);assert.equal(before.transferred.actors.templates,0);
   await photo('resident-opening-world');
   await button('【占位】，继续游戏').click();
   await wait(s=>s.opening==='leave'&&s.nativePose.bodyOwner==='shanghai'&&!s.nativePose.flightSword);
   await photo('resident-awake-unarmed');
  });
  await play.step('持剑展翼使用上海身法，落地与卸剑切换角色',async()=>{
   let save=fresh();
   for(const event of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:170,z:-671}])save=evolve(save,event);
   await load(save);await wait(s=>s.ready&&s.city?.roof==='roof'&&!s.city.flight);
   await button('街道菜单').click();await button('装备细剑').click();
   await wait(s=>s.transferred.combatAssetsReady&&s.transferred.weapon==='rapier');
   await button('继续游戏').click();await wait(s=>s.nativePose.bodyOwner==='rapier');
   await photo('resident-rapier-ground');
   await button('身法').click({timeout:90000});
   await wait(s=>s.city?.flight==='flight'&&s.nativePose.bodyOwner==='shanghai'&&s.nativePose.clip==='Glide'&&s.nativePose.flightSword);
   assert.equal((await state()).transferred.streetNative.nativeActors,0);
   await photo('resident-rapier-native-glide');
   await button('收起').click();await wait(s=>!s.city?.flight&&s.nativePose.bodyOwner==='rapier'&&!s.nativePose.flightSword);
   await button('街道菜单').click();await button('卸下细剑').click();
   await button('继续游戏').click();
   await wait(s=>s.transferred.weapon===null&&s.nativePose.bodyOwner==='shanghai'&&!s.nativePose.flightSword);
   assert.equal((await state()).transferred.streetNative.nativeActors,0);
   await photo('resident-rapier-removed');
  });
 }finally{
  await page.evaluate(({key,slot})=>localStorage.removeItem(key+'.'+slot),{key:SAVE_KEY,slot});
 }
 return captures;
}
