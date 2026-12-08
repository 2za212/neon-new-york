import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';
const read='shanghai.player';
export default async function(play){
 const page=play.page,state=()=>play.state(read),wait=(fn)=>play.waitFor(fn,{read,timeoutMs:120000});
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
 // Start on the street after awakening and descending from the rooftop.
 let save=fresh();
 for(const e of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:158,z:-671},{type:'descendRoof',y:0},{type:'cityMove',id:'school',x:158,y:0,z:-674}])save=evolve(save,e);
 // A legacy save can already have a tracked main objective and accepted assignment.
 Object.assign(save.flags,{accepted:'research','jobwin:research':true});
 save.trackedPlace='school';
 save.bulletin=[{title:'委托结算',detail:'研究站样本',revision:save.revision,hours:save.hours,inbox:true}];
 const slot='survey-'+randomUUID();
 await page.evaluate(({key,slot,save})=>{
  const url=new URL(location.href);url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
  history.replaceState(null,'',url);localStorage.setItem(key+'.'+slot,JSON.stringify(save));
 },{key:SAVE_KEY,slot,save});
 await play.reload();await wait(s=>s.ready&&s.city?.target==='school'&&!s.cultivation.active);
 await play.step('旧任务与追踪已撤下',async()=>{
  const player=(await state()).cultivation;
  assert.equal(player.quest,null);
  assert.equal(player.accepted,undefined);
  assert.equal(await page.locator('#city-journey .street-quest').isVisible(),false);
  assert.equal(await page.locator('#city-journey .street-route').isVisible(),false);
  await button('任务').click();
  const journal=page.getByRole('dialog',{name:'任务'});
  await journal.getByText('暂无任务',{exact:true}).waitFor();
  assert.equal(await journal.getByRole('button').count(),1);
  await play.screenshot('empty-task-journal');
  await journal.getByRole('button',{name:'关闭',exact:true}).click();
  await button('修行').click();
  const guide=page.getByRole('dialog',{name:'修行手册'});
  assert.equal(await guide.getByRole('button',{name:'委托处',exact:true}).count(),0);
  await guide.getByRole('button',{name:'关闭',exact:true}).click();
 });
 await play.step('神识扫过四周并走到入口',async()=>{
  await button('神识').click();
  await wait(s=>s.city?.senseRadius>5&&s.city.senseRadius<16);
  await play.screenshot('spirit-wave');
  await wait(s=>s.city?.senseRadius>35&&s.city.senseRadius<80);
  await play.screenshot('street-spirit-contact');
  await wait(s=>s.city?.senseRadius===null&&s.cultivation.discoveredRifts.length===3);
  const discovery=(await state()).cultivation.discoveredRifts;
  assert.deepEqual([...discovery].sort(),['rift-arch','rift-stair','rift-well']);
  assert.equal(await page.getByRole('dialog',{name:'神识'}).count(),0);
  assert.equal(await page.locator('#city-journey .street-route').isVisible(),false);
  await play.screenshot('world-rift-markers');
  assert.equal(await button('进入石阶洞').isVisible(),false);
  const canvas=page.locator('canvas#app'),rect=await canvas.boundingBox();
  for(let i=0;i<6;i++){
   const yaw=(await state()).yaw,diff=Math.atan2(Math.sin(-yaw),Math.cos(-yaw));
   if(Math.abs(diff)<.01)break;
   const dx=Math.max(-rect.width*.29,Math.min(rect.width*.29,-diff/.006)),x=rect.x+rect.width*.5,y=rect.y+rect.height*.55;
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y);await page.mouse.up();
  }
  await page.keyboard.down('KeyW');
  try{for(let i=0;i<32&&!(await button('进入石阶洞').isVisible());i++)await play.advance(.23);}
  finally{await page.keyboard.up('KeyW');}
  await button('进入石阶洞').waitFor();await play.screenshot('physical-entrance');
 });
 async function defeat(){
  let firstKill=false;
  const keys=new Set();
  async function set(next){
   for(const k of [...keys])if(!next.includes(k)){await page.keyboard.up(k);keys.delete(k);}
   for(const k of next)if(!keys.has(k)){await page.keyboard.down(k);keys.add(k);}
  }
  try{
   for(let i=0;i<180;i++){
    const c=(await state()).cultivation,b=c.battle;
    if(b?.outcome){assert.equal(b.outcome,'won');assert.ok(firstKill,'修为应在第一只怪物倒下时增加');return;}
    if(c.stage===1&&(c.xp===27||c.xp===82))firstKill=true;
    const e=b.enemies.find(v=>v.hp>0);
    if(!e){await set([]);await play.advance(.22);continue;}
    const dx=e.x-b.player.x,dz=e.z-b.player.z,d=Math.hypot(dx,dz),a=c.orbit;
    const x=dx*Math.cos(a)-dz*Math.sin(a),z=dx*Math.sin(a)+dz*Math.cos(a),next=[];
    if(d>1.65){if(Math.abs(x)>.2)next.push(x>0?'KeyD':'KeyA');if(Math.abs(z)>.2)next.push(z>0?'KeyS':'KeyW');}
    if(d<1.98)next.push('KeyJ');
    await set(next);await play.advance(.14);
   }
   throw Error('未能击败秘境守怪');
  }finally{await set([]);}
 }
 async function walkOut(){
  let keys=[];
  try{
   for(let i=0;i<90;i++){
    const {cultivation:c}=await state();
    if(!c.active)return;
    const dx=-c.battle.player.x,dz=6.55-c.battle.player.z,a=c.orbit;
    const x=dx*Math.cos(a)-dz*Math.sin(a),z=dx*Math.sin(a)+dz*Math.cos(a),next=[];
    if(Math.abs(x)>.27)next.push(x>0?'KeyD':'KeyA');
    if(Math.abs(z)>.27)next.push(z>0?'KeyS':'KeyW');
    for(const k of keys)if(!next.includes(k))await page.keyboard.up(k);
    for(const k of next)if(!keys.includes(k))await page.keyboard.down(k);
    keys=next;
    await play.advance(.12);
   }
   throw Error('未能走到秘境出口');
  }finally{for(const k of keys)await page.keyboard.up(k);}
 }
 for(let run=1;run<=2;run++)await play.step('进入石阶洞并完成第 '+run+' 次清场',async()=>{
  await button('进入石阶洞').click();await wait(s=>s.cultivation.battle?.id==='rift-stair');
  assert.ok((await state()).cultivation.battle.enemies.some(e=>e.kind==='rat'&&e.hp>0));
  if(run===1)await play.screenshot('realm-monsters');
  await defeat();
  const c=(await state()).cultivation;
  assert.deepEqual([c.stage,c.xp],run===1?[1,55]:[2,10]);
  await play.screenshot(run===1?'realm-cultivation':'realm-promotion');
  assert.deepEqual([c.credits,c.items.health,c.items.scrap],[230,2,1]);
  assert.equal(await button('返回秘境入口').isVisible(),false);
  await walkOut();await wait(s=>s.city?.portal==='rift-stair'&&!s.cultivation.active);
 });
 await play.reload();await wait(s=>s.ready&&s.city?.portal==='rift-stair'&&!s.cultivation.active);
 const c=(await state()).cultivation;assert.deepEqual([c.quest,c.accepted,c.stage,c.xp],[null,undefined,2,10]);
 return {radialScan:true,physicalEntrance:true,clears:2,restoredAtEntrance:true,stage:c.stage,xp:c.xp};
}
