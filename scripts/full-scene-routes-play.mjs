import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {rooftopWalk} from '../shanghai/school-walk.js';
import {sites,riftScenarios,instanceEntries} from './full-scene-catalog.mjs';
import starter from './starter-qi-play.mjs';
import freight from './freight-deck-review.mjs';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';
import {walkToRooftop} from './rooftop-walk-review.mjs';

const read='shanghai.player';
const graphics='shanghai-pearl.graphics';
const phase=process.env.FULL_SCENE_PHASE??'before';
const displacement=(a,b)=>Math.hypot(a[0]-b[0],a.at(-1)-b.at(-1));
const normalStreet=site=>evolve(evolve(fresh(),{type:'leaveHome'}),{type:'cityMove',...site});

export default async function(play,{only=(process.env.FULL_SCENE_ONLY??'').split(',').filter(Boolean),
 skip=[],run=process.env.FULL_SCENE_RUN??''}={}){
 const requested=new Set(only.flatMap(id=>id.startsWith('inside-')&&id!=='inside-home'?
  ['street-'+id.slice(7),id]:[id]));
 const excluded=new Set(skip);
 const included=id=>!excluded.has(id)&&(requested.size===0||requested.has(id));
 const {page}=play;
 const reports=[];
 const dir=new URL('../artifacts/full-scene/',import.meta.url);
 await mkdir(dir,{recursive:true});
 const receipt=new URL(`${phase}-routes${run}.json`,dir);
 const state=()=>play.state(read);
 const wait=(fn,timeoutMs=100000)=>play.waitFor(fn,{read,timeoutMs});
 const button=name=>page.getByRole('button',{name,exact:true});
 const shot=async(name,photoPosition='street')=>{
  const waterfrontArrival=name==='street-westpier-arrival'||name==='street-cargo-arrival';
  await play.advance(waterfrontArrival ? .82 : .14);
  const s=await state();
  const witness=await page.evaluate(key=>{
   const canvas=document.querySelector('canvas#app');
   const size=canvas.getBoundingClientRect();
   const slot=new URL(location.href).searchParams.get('cultivation-slot');
   const save=JSON.parse(localStorage.getItem(key+'.'+slot)||'null');
   return {resolution:[size.width,size.height],output:[canvas.width,canvas.height],hours:save?.hours??8,frame:canvas.forgeaxFrameProgress?.completed?.frameId};
  },SAVE_KEY);
  await play.screenshot(name);
  return {name,position:s.position,visitPosition:s.cultivation?.active?s.cultivation.position:undefined,
   orbit:s.cultivation?.active?s.cultivation.orbit:s.yaw,
   clip:s.nativePose?.clip,camera:photoPosition,mode:s.mode,preset:'固定赛博夜景 / 标准画质',...witness};
 };
 async function record(id,label,operation){
  if(!included(id))return;
  const row={id,label,shots:[]};
  try{row.result=await operation(row.shots);row.completed=true;}
  catch(error){row.completed=false;row.reason=String(error.message??error).slice(0,380);}
  reports.push(row);
  await writeFile(receipt,JSON.stringify({phase,reports},null,2));
 }
 async function boot(save=null,mode='cultivation'){
  await page.evaluate(({mode,save,key,slot,graphics})=>{
   const url=new URL(location.href);
   url.hash='';url.searchParams.delete('view');url.searchParams.delete('walk');url.searchParams.set('play',mode);
   url.searchParams.set('cultivation-slot',slot);history.replaceState(null,'',url);
   localStorage.setItem(graphics,'standard');
   if(save)localStorage.setItem(key+'.'+slot,JSON.stringify(save));
  },{mode,save,slot:'scene-audit-'+randomUUID(),key:SAVE_KEY,graphics});
  await play.reload();
  await wait(s=>s?.ready,150000);
 }
 function visibleGeometry(s){
  const d=s.cityDetails;
  if(!d)return false;
  return d.visibleDistricts>0&&[d.architecture,d.street,d.near].filter(Boolean).every(v=>v.loaded===v.wanted&&v.failures===0);
 }
 const readyStreet=(site)=>wait(s=>s.ready&&s.mode==='street'&&!s.cultivation.active&&(!site||s.city?.target===site)&&visibleGeometry(s),120000);
 async function hold(key,seconds){
  await page.keyboard.down(key);
  try{await play.advance(seconds,{render:true});}finally{await page.keyboard.up(key);}
 }
 async function turn(delta){
  const bounds=await page.locator('canvas#app').boundingBox();
  const x=bounds.x+bounds.width*.48,y=bounds.y+bounds.height*.57;
  await page.mouse.move(x,y);await page.mouse.down();
  try{await page.mouse.move(x-delta/.006,y);}finally{await page.mouse.up();}
 }
 async function streetTo(site){
  let s=await state();
  if(s.cultivation.active||s.city?.roof||!s.city||s.mode!=='street'){
   await boot(normalStreet({id:'home',x:173.9,z:-684.8}));await readyStreet('home');
  }
  s=await state();
  if(s.city.panel==='contact')await button('结束交谈').click();
  else if(s.city.panel&&s.city.panel!=='map')await page.keyboard.press('Escape');
  if((await state()).city?.panel!=='map')await page.keyboard.press('KeyM');
  const destination=page.getByRole('combobox',{name:'目的地'});
  await destination.selectOption(site,{timeout:12000});
  await button('乘车到站').click({timeout:12000});await readyStreet(site);
 }
 async function approach(site,shots){
  await streetTo(site.id);
  if(shots)shots.push(await shot('street-'+site.id+'-arrival'));
  const start=(await state()).position;
  const cargo=site.id==='cargo';
  const stepSeconds=cargo ? .075 : .28;
  for(let i=0;i<(cargo?24:8);i++){
   const {city}=await state();
   if(city?.nearest===site.id&&city.distance<=2.35)break;
   if(site.id==='terrace'&&i===2)break;
   await hold('KeyW',stepSeconds);
  }
  const end=(await state()).position;
  assert.ok(displacement(start,end)>.15,'站点没有经过实际步行');
  if(shots)shots.push(await shot('street-'+site.id+'-approach'));
  return {start,end};
 }
 async function contact(site){
  const {city}=await state();
  if(city?.nearest!==site.id||city.distance>2.7){
   for(let i=0;i<7;i++){
    const {city}=await state();
    if(city?.nearest===site.id&&city.distance<=2.5)break;
    await hold('KeyW',.19);
   }
  }
  await page.keyboard.press('KeyE');
  await wait(s=>s.city?.panel==='contact'&&s.city.nearest===site.id,10000);
 }
 const byId=new Map(sites.map(site=>[site.id,site]));

 if(included('opening'))await record('opening','住宅卧室、客厅、楼梯、里弄出口',async()=>{
  await boot();
  return starter(play);
 });

 if(!requested.size||[...requested].some(id=>id.startsWith('street-')||id.startsWith('inside-'))){
  await boot(normalStreet({id:'home',x:174.85,z:-684.95}));await readyStreet('home');
  for(const site of sites){
   await record('street-'+site.id,site.label,shots=>approach(site,shots));
   // The apartment is entered through its physical door, not an attendant.
   // Its bedroom-to-exit proof is supplied by the opening route above.
   if(!site.area||site.id==='home')continue;
   await record('inside-'+site.id,site.label+' · 现场',async shots=>{
    if((await state()).city?.target!==site.id||!(await state()).city?.nearest)await streetTo(site.id);
    await contact(site);
    await button('进入现场 · '+site.label).click({timeout:12000});
    await wait(s=>s.ready&&s.cultivation.active&&s.cultivation.area===site.area);
    const start=(await state()).cultivation.position;
    shots.push(await shot('inside-'+site.id+'-entry','现场第三人称'));
    if(site.id==='cargo'&&phase==='after'){
     await page.keyboard.down('KeyW');
     try{
      await play.advance(.34,{render:true});
      const walking=await shot('inside-cargo-walk','现场第三人称');
      assert.equal(walking.clip,'Running','货场角色没有播放正常移动动画');
      shots.push(walking);
     }finally{await page.keyboard.up('KeyW');}
    }else{
     await hold('KeyW',.48);
     shots.push(await shot('inside-'+site.id+'-walk','现场第三人称'));
    }
    const end=(await state()).cultivation.position;
    assert.ok(displacement(start,end)>.20,'现场没有经过实际步行');
    await page.keyboard.press('Escape');
    await button('走上街道').click({timeout:12000});
    await readyStreet();
    return {start,end,theme:site.area};
   });
  }
 }

 await record('ferry','东金渡线往返',async shots=>{
  for(const [from,to,id] of [['westpier','eastpier','ferry-eastward'],['eastpier','westpier','ferry-westward']]){
   await approach(byId.get(from));await contact(byId.get(from));
   await button('搭东金渡线去对岸').click({timeout:12000});
   await readyStreet(to);shots.push(await shot(id));
  }
 });

 for(const rift of riftScenarios)await record(rift.id,rift.name,async shots=>{
  const seat=rift.walk?.seat??[rift.x,0,rift.z];
  const save=normalStreet({id:rift.near,x:seat[0],y:seat[1],z:seat[2]});
  save.discoveredRifts={[rift.id]:true};
  await boot(save);await readyStreet(rift.near);
  const enter=button('进入'+rift.name);
  if(!await enter.isVisible()){
   const s=await state();const desired=Math.atan2(s.position[0]-rift.x,s.position[2]-rift.z);
   const diff=desired-s.yaw;await turn(Math.atan2(Math.sin(diff),Math.cos(diff)));
   for(let i=0;i<12&&!(await enter.isVisible());i++)await hold('KeyW',.21);
  }
  shots.push(await shot(rift.id+'-approach'));
  await enter.click({timeout:12000});
  await wait(s=>s.cultivation.battle?.id===rift.id);
  const start=(await state()).cultivation.position;
  shots.push(await shot(rift.id+'-entry','秘境第三人称'));
  await hold('KeyW',.34);
  const end=(await state()).cultivation.position;
  assert.ok(displacement(start,end)>.15,'秘境没有经过实际步行');
  shots.push(await shot(rift.id+'-walk','秘境第三人称'));
  return {start,end,theme:rift.room};
 });

 await record('rooftop','楼梯、外梯与修行天台',async()=>{
  const [x,z]=rooftopWalk[0];await boot(normalStreet({id:'terrace',x,z}));
  return walkToRooftop(play,{guided:false,awakening:false,returnThroughDoor:false});
 });
 await record('flight','东岸机电工场的低空飞行',async shots=>{
  let save=fresh();
  for(const event of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:158,z:-671},
   {type:'descendRoof',y:0},{type:'cityMove',id:'station',x:937.9,z:1116.31}])save=evolve(save,event);
  await boot(save);await readyStreet('station');
  shots.push(await shot('east-works-street'));
  await button('身法').click({timeout:12000});await wait(s=>s.city?.flight==='flight');
  const start=(await state()).position;
  await hold('KeyW',.67);const end=(await state()).position;
  assert.ok(displacement(start,end)>.3,'低空飞行没有产生移动');
  shots.push(await shot('east-works-airborne','低空飞行'));
  await button('收起').click({timeout:12000});await wait(s=>!s.city?.flight);
  shots.push(await shot('east-works-landed'));
  return {start,end};
 });
 await record('freight','跨线货运梯及连桥',async shots=>{
  await boot(null,'free');
  return freight(play,{picture:async(name,view)=>{shots.push(await shot(name,view));}});
 });

 for(const [id,label] of instanceEntries)await record('arena-'+id,label,async shots=>{
  await boot(null,id);
  if(id==='tower')await wait(s=>s.ready&&s.mode==='sky');
  else{
   await page.locator('[data-encounter-action="commit"]').click({timeout:55000});
   await wait(s=>s.cultivation.battle?.id);
  }
  const a=await state(),start=id==='tower'?a.position:a.cultivation.position;
  shots.push(await shot('arena-'+id+'-entry','独立战斗场景'));
  if(id==='tower'){
   await hold('KeyD',.62);
   await hold('KeyR',.40);
  }else await hold('KeyW',.34);
  const b=await state(),end=id==='tower'?b.position:b.cultivation.position;
  const moved=id==='tower'?Math.hypot(...start.map((value,i)=>value-end[i])):displacement(start,end);
  assert.ok(moved>.15,'战斗场景没有经过实际移动');
  shots.push(await shot('arena-'+id+'-walk','独立战斗场景'));
  return {start,end};
 });
 return {phase,completed:reports.filter(v=>v.completed).map(v=>v.id),
  blocked:reports.filter(v=>!v.completed).map(v=>({id:v.id,reason:v.reason}))};
}
