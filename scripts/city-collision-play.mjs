import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tsImport} from 'tsx/esm/api';
import {createStore,evolve,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {roofSite} from '../shanghai/rooftop-site.js';
import {rooftopWalk} from '../shanghai/school-walk.js';
import {rifts} from '../shanghai/secret-realms.js';
import {landings} from '../shanghai/freight-deck.js';
import {streetShelters,ticketMachine} from '../shanghai/street-structures.js';
import {entranceCheck,nearestSite,roadChecks,roadFoot} from './city-collision-paths.mjs';
import {walkToRooftop} from './rooftop-walk-review.mjs';
import freight from './freight-deck-review.mjs';
import residence from './residence-collision-play.mjs';

const {streetHeight}=await tsImport('../shanghai/city-ground.js',import.meta.url);
const {cityColumn,citySupport,isRiverWater,waterLevel,resolveCityStops}=await tsImport('../shanghai/city-surfaces.js',import.meta.url);
const {riverBanks,waterRest}=await tsImport('../shanghai/river-channel.ts',import.meta.url);
const sites=resolveCityStops();
const read='shanghai.player';
const baseline=process.env.CITY_COLLISION_PHASE==='before';
const requested=new Set((process.env.CITY_COLLISION_ONLY||'').split(',').filter(Boolean));
const selection=new Set((process.env.CITY_COLLISION_CASES||'').split(',').filter(Boolean));
const enabled=id=>requested.size===0||requested.has(id);
const output=new URL('../artifacts/city-collision/',import.meta.url);

const distance=(a,b)=>Math.hypot(a[0]-b[0],a.at(-1)-b.at(-1));
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

function travelSave(id,position){
 const save=createStore({getItem:()=>null},SAVE_KEY,{startAtEarlyQi:true,suspendTasks:true}).data;
 const [x,y,z]=position;
 return evolve(evolve(save,{type:'leaveHome'}),{type:'cityMove',id,x,y,z});
}

export default async function(play){
 const {page}=play,canvas=page.locator('canvas#app');
 const state=()=>play.state(read);
 const button=name=>page.getByRole('button',{name,exact:true});
 const wait=(test,timeoutMs=60000)=>play.waitFor(test,{read,timeoutMs});
 const rows=[];
 await mkdir(output,{recursive:true});
 const receipt=new URL((baseline?'before':'after')+(requested.size?'-'+[...requested].join('-'):'')+(process.env.CITY_COLLISION_RUN||'')+'.json',output);
 const record=()=>writeFile(receipt,JSON.stringify(rows,null,2));

 async function boot(saved,mode='cultivation'){
  await page.evaluate(({key,slot,saved,mode})=>{
   const url=new URL(location.href);
   url.hash='';url.searchParams.delete('view');url.searchParams.delete('walk');
   url.searchParams.set('play',mode);url.searchParams.set('cultivation-slot',slot);
   history.replaceState(null,'',url);
   if(saved)localStorage.setItem(key+'.'+slot,JSON.stringify(saved));
   localStorage.setItem('shanghai-pearl.graphics','standard');
  },{key:SAVE_KEY,slot:'city-collision-'+randomUUID(),saved,mode});
  await play.reload();
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});
 }
 async function street(id){
  return wait(s=>s.ready&&s.mode==='street'&&s.city?.target===id&&!s.cultivation.active,120000);
 }
 async function hold(keys,seconds,render=true){
  for(const key of keys)await page.keyboard.down(key);
  try{await play.advance(seconds,{render});}
  finally{for(const key of [...keys].reverse())await page.keyboard.up(key);}
 }
 async function turn(angle){
  const rect=await canvas.boundingBox();
  const x=rect.x+rect.width*.49,y=rect.y+rect.height*.55;
  for(let i=0;i<7;i++){
   const s=await state(),arc=wrap(angle-(s.cultivation.active?s.cultivation.orbit:s.yaw));
   if(Math.abs(arc)<.01)return;
   const drag=Math.max(-rect.width*.27,Math.min(rect.width*.27,-arc/.006));
   const button=s.cultivation.active?'right':'left';
   await page.mouse.move(x,y);await page.mouse.down({button});
   try{await page.mouse.move(x+drag,y);}finally{await page.mouse.up({button});}
  }
  throw Error('镜头未回到复查方向');
 }
 async function approach(point,tolerance=.34,speed=1.35){
  let stalled=0;
  for(let i=0;i<22;i++){
   const p=(await state()).position,d=distance(p,point);
   if(d<tolerance)return p;
   await turn(Math.atan2(p[0]-point[0],p[2]-point.at(-1)));
   await hold(['KeyW'],Math.max(.075,Math.min(.65,(d-.12)/speed)),false);
   const q=(await state()).position;
   stalled=distance(p,q)<.035?stalled+1:0;
   if(stalled>=4)break;
  }
  throw Error('未能走到检查点 '+JSON.stringify({point,at:(await state()).position}));
 }
 async function shot(row,name){
  await play.advance(.11,{render:true});
  await play.screenshot(name);
  row.images.push(name);
  return (await state()).position;
 }
 async function check(id,label,work,section=id){
  if(!enabled(section)||(selection.size&&!selection.has(id)))return;
  const row={id,label,images:[]};
  try{row.result=await work(row);row.passed=true;}
  catch(error){row.passed=false;row.reason=String(error.message??error).slice(0,540);}
  rows.push(row);await record();
 }
 function floorCheck(p,tolerance=.16){
  const support=citySupport(p[0],p[2],p[1]+.05);
  assert.ok(support!==null&&Math.abs(support-p[1])<=tolerance,'街面高度与脚底不合 '+JSON.stringify({at:p,support}));
 }
 async function closeVenue(){
  await page.keyboard.press('Escape');
  await button('走上街道').click({timeout:14000});
  await wait(s=>s.ready&&s.mode==='street'&&s.city&&!s.cultivation.active,55000);
 }
 async function ride(id){
  const start=await state();
  if(start.cultivation.active)await closeVenue();
  if((await state()).city?.panel)await page.keyboard.press('Escape');
  await page.keyboard.press('KeyM');
  await page.getByLabel('目的地').selectOption(id,{timeout:20000});
  await button('乘车到站').click({timeout:20000});
  await street(id);
 }
 async function contact(site){
  await approach([site.x+Math.sin(site.yaw)*1.65,site.z+Math.cos(site.yaw)*1.65]);
  await page.keyboard.press('KeyE');
  await wait(s=>s.city?.panel==='contact'&&s.city.nearest===site.id,14000);
 }
 async function flight(row,name){
  const start=(await state()).position;
  await button('身法').click({timeout:45000});
  await play.advance(1.35,{render:true});
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>start[1]+5,16000);
  await button('收起').click({timeout:16000});
  await play.advance(2.0,{render:true});
  await wait(s=>s.city&&!s.city.flight,20000);
  const landed=await shot(row,name);
  floorCheck(landed);
  assert.ok(distance(start,landed)<1.2,'原地收翼的落点明显漂移');
  return {start,landed};
 }

 await check('dry-flight','住宅街边无测绘落点的收翼检查',async row=>{
  const x=170.16,z=-689.39;
  assert.equal(streetHeight(x,z),null);
  assert.equal(isRiverWater(x,z),false);
  assert.ok(cityColumn(x,z)<2.75);
  await boot(travelSave('home',[x,waterLevel,z]));
  await street('home');
  const before=await shot(row,'dry-flight-loaded');
  await button('身法').click({timeout:80000});
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>5,35000);
  if(!baseline){
   for(let i=0;i<10;i++){
    const p=(await state()).position;
    if(citySupport(p[0],p[2],p[1])===null)break;
    await turn(Math.atan2(p[0]-x,p[2]-z));
    await hold(['KeyW'],Math.max(.041,Math.min(.13,distance(p,[x,z])*.22)),false);
    await play.advance(.23,{render:false});
   }
   const hover=(await state()).position;
   assert.equal(citySupport(hover[0],hover[2],hover[1]),null,'需要在测绘缺口正上方试收翼');
  }
  await shot(row,'dry-flight-hover');
  await button('收起').click();
  await wait(s=>s.city?.flight==null&&s.mode==='street',35000);
  const end=await shot(row,'dry-flight-touchdown');
  if(baseline)assert.ok(end[1]<-.8&&!isRiverWater(end[0],end[2]),'旧版未复现干地按水面高度落脚');
  else{
   assert.ok(streetHeight(end[0],end[2])!==null&&Math.abs(end[1]-streetHeight(end[0],end[2]))<.12);
   assert.ok(distance(end,[x,z])<3.5);
   await hold(['KeyW'],.35);
   assert.ok(distance(end,(await state()).position)>.16);
  }
  return {before,end};
 });

 await check('tide-field','北岸观潮台从街面进入并走查',async row=>{
  const site=sites.tide;
  await boot(travelSave('tide',site.arrival));
  await street('tide');
  await approach([site.x+Math.sin(site.yaw)*1.7,site.z+Math.cos(site.yaw)*1.7]);
  await page.keyboard.press('KeyE');
  await button('进入现场 · '+site.label).click({timeout:15000});
  await wait(s=>s.cultivation.active&&s.cultivation.area==='island',30000);
  const c=(await state()).cultivation;
  await shot(row,'tide-field-entry');
  await hold(['KeyW'],.55);
  const next=(await state()).cultivation;
  await shot(row,'tide-field-walk');
  assert.ok(distance(c.position,next.position)>.4);
  if(!baseline){
   for(const visit of [c,next]){
    const foot=visit.feet;
    assert.ok(Array.isArray(foot)&&!isRiverWater(foot[0],foot[2]),'现场角色应在干地');
    const floor=streetHeight(foot[0],foot[2]);
    assert.ok(floor!==null&&Math.abs(foot[1]-floor)<.15,'现场角色应贴住真实路面');
   }
  }
  return {before:c.feet??c.position,end:next.feet??next.position};
 });

 if(enabled('stations')&&!baseline){
  await boot(travelSave('home',[175.15,-.08333333333333326,-685.10]));await street('home');
  for(const site of Object.values(sites))await check('street-'+site.id,site.label+' · 站点进出',async row=>{
   await ride(site.id);
   const initial=(await state()).position;
   floorCheck(initial);
   const ux=Math.sin(site.yaw),uz=Math.cos(site.yaw);
   const door=await approach([site.x+ux*1.72,site.z+uz*1.72]);
   floorCheck(door);
   assert.ok(distance(initial,door)>1.5);
   await shot(row,'street-'+site.id+'-approach');
   let visit=null;
   if(site.area&&site.id!=='home'){
    await page.keyboard.press('KeyE');
    await button('进入现场 · '+site.label).click({timeout:15000});
    await wait(s=>s.cultivation.active&&s.cultivation.area===site.area&&Array.isArray(s.cultivation.feet),20000);
    const first=(await state()).cultivation;
    await shot(row,'venue-'+site.id+'-entry');
    await hold(['KeyW'],.50);
    let last=(await state()).cultivation;
    if(distance(first.position,last.position)<.35){
     await hold(['KeyS'],.48);
     last=(await state()).cultivation;
    }
    assert.ok(distance(first.position,last.position)>.30,'入口多方向走动仍卡住');
    if(site.area!=='home'&&last.feet[0]<10000&&site.id!=='island'){
     floorCheck(first.feet);floorCheck(last.feet);
    }
    await shot(row,'venue-'+site.id+'-walking');
    await closeVenue();
    floorCheck((await state()).position);
    visit={start:first.feet,end:last.feet};
   }else{
    await approach(initial);
    floorCheck((await state()).position);
   }
   let landing=null;
   if(site.id!=='terrace'&&site.id!=='home'){
    const p=(await state()).position;
    if(cityColumn(p[0],p[2])<=p[1]+2.8)landing=await flight(row,'land-'+site.id);
   }
   return {initial,door,visit,landing};
  },'stations');
 }

 await check('school-benches','体育馆长凳、立柱和绕行',async row=>{
  const site=sites.school;
  await boot(travelSave('school',site.arrival));await street('school');
  await contact(site);
  await button('进入现场 · '+site.label).click();
  await wait(s=>s.cultivation.active&&s.cultivation.area==='school',24000);
  await turn(0);
  await hold(['KeyD'],1.43,false);
  await hold(['KeyW'],.71,false);
  const leg=(await state()).cultivation.position;
  await hold(['KeyD'],.80);
  const block=(await state()).cultivation;
  assert.ok(leg[0]>4&&leg[0]<5.4&&block.position[0]>4.7&&block.position[0]<5.48&&Math.abs(block.position[1]-2.6)<.5,
   '未被实际长凳拦住 '+JSON.stringify({leg,block:block.position}));
  await shot(row,'school-bench-contact');
  await hold(['KeyS'],.93,false);
  await hold(['KeyD'],.66);
  const around=(await state()).cultivation;
  assert.ok(around.position[0]>block.position[0]+1.05,'体育馆道具旁无法绕行');
  await shot(row,'school-bench-walk-around');
  await closeVenue();
  return {contact:block.feet,around:around.feet};
 },'connections');

 await check('residence-stairs','住宅房门、卫生间、楼梯、单元门往返',async row=>{
  const proof=await residence(play);
  row.images.push(...proof.photos.map(photo=>photo.name));
  return {bath:proof.bath,bedroomWall:proof.bedroomWall};
 },'connections');

 await check('tower-lift','住宅返门、大厦外梯与天台往返',async row=>{
  const [x,z]=rooftopWalk[0];
  await boot(travelSave('terrace',[x,streetHeight(x,z-.44),z-.44]));
  const roof=await walkToRooftop(play,{guided:false,awakening:false,returnThroughDoor:true});
  row.images.push('apartment-street','tower-entrance','tower-lift','rooftop-deck');
  const [lx,lz]=roofSite.lift;
  await approach([lx+5.5,lz],.45,1.7);
  const top=await shot(row,'tower-roof-walked');
  assert.ok(Math.abs(top[1]-roofSite.deckY)<.11);
  await turn(Math.PI/2);await hold(['KeyW'],3.45);
  await wait(s=>s.city&&!s.city.roof&&s.position[1]<2,35000);
  floorCheck(await shot(row,'tower-lift-ground-return'));
  return {roof,top,down:(await state()).position};
 },'connections');

 await check('freight-bridge','两端货运梯与 32 米连桥',async row=>{
  await boot(null,'free');
  return freight(play,{picture:async name=>{row.images.push(name);await play.screenshot(name);}});
 },'connections');

 await check('viaduct-stairs','高架边坡的实体台阶上行和下行',async row=>{
  const x=140.06,z=198,y=citySupport(x,z);
  assert.ok(y>1&&y<2);
  await boot(travelSave('viaduct',[x,y,z]));await street('viaduct');
  await turn(-Math.PI/2);
  const start=await shot(row,'viaduct-stairs-low');
  for(let i=0;i<16&&(await state()).position[0]<151.65;i++){
   await hold(['KeyW'],.64,false);floorCheck((await state()).position,.22);
  }
  const upper=await shot(row,'viaduct-stairs-upper');
  assert.ok(upper[0]>151.4&&upper[1]>7.8,'台阶上行没有到达连廊 '+JSON.stringify(upper));
  await turn(Math.PI/2);
  for(let i=0;i<17&&(await state()).position[0]>141.45;i++)await hold(['KeyW'],.58,false);
  const lower=await shot(row,'viaduct-stairs-down');
  assert.ok(lower[0]<141.6&&lower[1]>1&&lower[1]<2.6,'台阶下行没有回到低处 '+JSON.stringify(lower));
  floorCheck(lower);
  return {start,upper,lower};
 },'connections');

 await check('ferry','两岸渡口上下船与接驳',async row=>{
  await boot(travelSave('westpier',sites.westpier.arrival));
  await street('westpier');
  const positions=[];
  for(const [from,to] of [['westpier','eastpier'],['eastpier','westpier']]){
   await contact(sites[from]);
   await button('搭东金渡线去对岸').click({timeout:15000});
   await street(to);
   const p=await shot(row,'ferry-arrives-'+to);floorCheck(p);positions.push(p);
  }
  return {positions};
 },'connections');

 for(const road of roadChecks)await check(road.id,road.label+' · 路沿双向',async row=>{
  const site=nearestSite(road.start[0],road.start[2]);
  await boot(travelSave(site.id,road.start));await street(site.id);
  const before=await shot(row,road.id+'-start');
  assert.ok(distance(before,road.start)<.19);
  const witnessed=[before];
  for(const target of [road.end,road.start]){
   for(let i=0;i<19;i++){
    const p=(await state()).position,d=distance(p,target);
    if(d<.17&&Math.abs(p[1]-target[1])<.05)break;
    await turn(Math.atan2(p[0]-target[0],p[2]-target[2]));
    await hold(['KeyW'],Math.max(.055,Math.min(.20,(d-.08)/1.35)),false);
    const q=(await state()).position,support=citySupport(q[0],q[2],q[1]+.05);
    assert.ok(support!==null&&q[1]>support-.12,'步行时陷进路沿 '+JSON.stringify(q));
    witnessed.push(q);
   }
   const p=(await state()).position;
   assert.ok(distance(p,target)<.20&&Math.abs(p[1]-target[1])<.07,'路沿处无法到达 '+JSON.stringify({p,target}));
   floorCheck(p);
   const settled=await shot(row,road.id+(target===road.end?'-across':'-returned'));
   floorCheck(settled,.10);
   witnessed.push(settled);
  }
  const heightRange=Math.max(...witnessed.map(p=>p[1]))-Math.min(...witnessed.map(p=>p[1]));
  assert.ok(heightRange>=road.rise-.045,'没有走过计划中的高度过渡');
  return {source:road.source,start:before,end:road.end,samples:witnessed.length,heightRange};
 },'roads');

 for(const rift of rifts)await check(rift.id,rift.name+' · 入口内外',async row=>{
  const reach=entranceCheck(rift.x,rift.z);
  assert.ok(reach,'没有可用的实际入口接近线路');
  const save=travelSave(reach.site.id,reach.start);save.discoveredRifts={[rift.id]:true};
  await boot(save);await street(reach.site.id);
  if(distance((await state()).position,reach.end)>.40)await approach(reach.end);
  floorCheck(await shot(row,rift.id+'-doorway'));
  await button('进入'+rift.name).click({timeout:14000});
  await wait(s=>s.cultivation.battle?.id===rift.id&&Array.isArray(s.cultivation.feet),22000);
  const start=(await state()).cultivation.feet;
  await hold(['KeyD'],.42);await hold(['KeyW'],.32);
  const inside=(await state()).cultivation.feet;
  assert.ok(distance(start,inside)>.28&&Math.abs(inside[1]-start[1])<.12,'秘境地面移动没有完成');
  await shot(row,rift.id+'-inside');
  await page.keyboard.press('Escape');await button('退出到上海漫游').click({timeout:16000});
  await wait(s=>s.ready&&s.city&&!s.cultivation.active,25000);
  floorCheck(await shot(row,rift.id+'-return'));
  return {start,inside,outside:(await state()).position};
 },'rifts');

 await check('street-roof-landing','普通屋顶起降与步行',async row=>{
  let roof;
  for(let x=161;x<188&&!roof;x+=.5)for(let z=-682;z< -660&&!roof;z+=.5){
   const y=cityColumn(x,z);
   if(y>6&&y<28&&[[-.45,0],[.45,0],[0,-.45],[0,.45],[1.2,0]].every(([dx,dz])=>cityColumn(x+dx,z+dz)===y))
    roof=[x,y,z];
  }
  assert.ok(roof,'附近没有足够宽的普通屋面');
  await boot(travelSave('home',roof));await street('home');
  await turn(-Math.PI/2);
  const arrived=await flight(row,'ordinary-roof-after-flight');
  await turn(-Math.PI/2);await hold(['KeyW'],.75);
  const end=await shot(row,'ordinary-roof-walking');
  assert.ok(distance(arrived.landed,end)>.55&&Math.abs(end[1]-roof[1])<.13);
  return {...arrived,end};
 },'landings');

 await check('terrace-flight','修行天台的护栏与收翼',async row=>{
  const [x,z]=roofSite.cushion;
  await boot(travelSave('terrace',[x,roofSite.deckY,z-1.4]));await street('terrace');
  const landed=await flight(row,'terrace-flight-landed');
  assert.equal((await state()).city.roof,'roof');
  assert.ok(Math.abs(landed.landed[1]-roofSite.deckY)<.12);
  await turn(0);await hold(['KeyW'],3.0);
  const edge=await shot(row,'terrace-railing-stop');
  assert.ok(edge[2]>=roofSite.south+.30&&Math.abs(edge[1]-roofSite.deckY)<.12);
  return {...landed,edge};
 },'landings');

 await check('freight-flight','32 米连桥栏杆、顶棚和收翼',async row=>{
  const a=landings[0].deck,b=landings[1].deck;
  const center=a.map((v,i)=>(v+b[i])/2);
  const cover=cityColumn(center[0],center[2]);
  assert.ok(cover>center[1]+2.8,'连桥的实物顶棚应保留');
  await boot(travelSave('school',center));await street('school');
  await button('身法').click({timeout:45000});
  await page.getByText('上方有遮挡',{exact:true}).waitFor({timeout:12000});
  const blocked=await shot(row,'freight-canopy-under');
  assert.ok(!(await state()).city.flight&&Math.abs(blocked[1]-32)<.12);
  const [dx,,dz]=b.map((v,i)=>v-a[i]);
  await turn(Math.atan2(-dz,dx));await hold(['KeyW'],2.9);
  const edge=await shot(row,'freight-railing-stop');
  assert.ok(distance(center,edge)<1.8&&Math.abs(edge[1]-32)<.12,'连桥侧边越过了防护边缘');
  await boot(travelSave('school',[center[0],cover,center[2]]));await street('school');
  const {landed}=await flight(row,'freight-canopy-touchdown');
  assert.ok(Math.abs(landed[1]-cover)<.12,'应落在顶棚上，避免穿入连桥');
  return {center,blocked,edge,landed};
 },'landings');

 await check('river-flight','滨江收翼入水与游动',async row=>{
  const x=92,[bankA,bankB]=riverBanks(x);
  let water;
  for(let z=bankA+5;z<bankB-5;z+=3)if(isRiverWater(x,z)&&cityColumn(x,z)===0){water=[x,waterRest,z];break;}
  assert.ok(water,'没有开阔水面可复查');
  await boot(travelSave('westpier',water));await street('westpier');
  await button('身法').click({timeout:45000});
  await wait(s=>s.city?.flight==='flight'&&s.position[1]>5,35000);
  await button('收起').click();
  await wait(s=>s.city&&!s.city.flight,25000);
  const end=await shot(row,'river-flight-water-contact');
  assert.ok(isRiverWater(end[0],end[2])&&end[1]>=waterRest-.19&&end[1]<=waterLevel+.1);
  await hold(['KeyW'],.75);
  const swim=await shot(row,'river-flight-swimming');
  assert.ok(isRiverWater(swim[0],swim[2])&&distance(end,swim)>.35);
  return {end,swim};
 },'landings');

 await check('tide-railing','观潮台护栏拦截与沿栏移动',async row=>{
  await boot(travelSave('tide',[-614.39,.25,1349.79]));await street('tide');await turn(0);
  await hold(['KeyW'],1.45);
  const stopped=await shot(row,'tide-railing-stopped');
  assert.ok(stopped[2]>1348.59&&stopped[2]<1349.3,'角色应停在实体栏杆外 '+JSON.stringify(stopped));
  await hold(['KeyA'],.64);
  const side=await shot(row,'tide-railing-side-step');
  assert.ok(side[0]<stopped[0]-.50,'角色走到栏杆边后应能侧移');
  floorCheck(side);
  return {stopped,side,openApproach:sites.tide.arrival};
 },'props');

 await check('public-shelters','夜市与渡口售票机前的拦截和绕行',async row=>{
  const found=[];
  for(const [kind,[x,,z]] of Object.entries(streetShelters)){
   const id=kind==='market'?'school':'westpier',tx=x+ticketMachine.x,tz=z+ticketMachine.z;
   const start=roadFoot(tx,tz+1.25);
   assert.ok(start,'售票机前方应有站立空间 '+kind);
   await boot(travelSave(id,start));await street(id);await turn(0);await hold(['KeyW'],1.1);
   const stopped=await shot(row,kind+'-terminal-blocks');
   assert.ok(stopped[2]>=tz+.55&&stopped[2]<=tz+.98,'售票机应挡住正面移动 '+JSON.stringify(stopped));
   await hold(['KeyD'],.95);await hold(['KeyW'],.70);
   const around=await shot(row,kind+'-terminal-walk-around');
   assert.ok(around[0]>stopped[0]+.85&&around[2]<stopped[2]-.5,'售票机侧面绕行不通 '+JSON.stringify(around));
   floorCheck(around);
   found.push({kind,stopped,around});
  }
  return {found};
 },'props');

 await check('tide-furniture','观潮台长凳和提示牌的拦截与绕行',async row=>{
  const found=[];
  for(const [kind,x,z,yaw,sideTime] of [
   ['bench',-615.9,1344.55,Math.PI/2,1.23],
   ['sign',-616.1,1342.15,0,1.10],
  ]){
   const start=roadFoot(x,z);
   assert.ok(start,'观潮台道具前应有可站立路面');
   await boot(travelSave('tide',start));await street('tide');await turn(yaw);
   await hold(['KeyW'],1.35);
   const stopped=await shot(row,'tide-'+kind+'-contact');
   const walked=distance(start,stopped);
   assert.ok(walked>.35&&walked<1.0,'正面没有在可见道具前停住 '+JSON.stringify({kind,stopped,walked}));
   await hold(['KeyS'],.29,false);await play.advance(.10,{render:false});
   await hold(['KeyD'],sideTime,false);await play.advance(.10,{render:false});
   await hold(['KeyW'],1.05);
   const around=await shot(row,'tide-'+kind+'-around');
   const progress=(stopped[0]-around[0])*Math.sin(yaw)+(stopped[2]-around[2])*Math.cos(yaw);
   assert.ok(progress>.62,'后退半步后应能绕过道具 '+JSON.stringify({kind,around,progress}));
   floorCheck(around);
   found.push({kind,stopped,around});
  }
  return {found};
 },'props');

 await check('field-handoff','货运街从现场步行回到城市街道',async row=>{
  const site=sites.westfreight;
  await boot(travelSave(site.id,site.arrival));await street(site.id);
  await contact(site);
  await button('进入现场 · '+site.label).click();
  await wait(s=>s.cultivation.active&&Array.isArray(s.cultivation.feet),25000);
  const start=(await state()).cultivation.feet;
  let direction;
  for(let i=0;i<16&&!direction;i++){
   const x=Math.sin(i*Math.PI/8),z=Math.cos(i*Math.PI/8);
   if(Array.from({length:30},(_,j)=>roadFoot(start[0]+x*j*.5,start[2]+z*j*.5)).every(Boolean))direction=[x,z];
  }
  assert.ok(direction,'货运街没有可走出现场的连续地面');
  await turn(Math.atan2(-direction[0],-direction[1]));
  await hold(['KeyW'],4.4,false);
  await wait(s=>s.city&&!s.cultivation.active&&s.mode==='street',12000);
  const end=await shot(row,'freight-venue-to-street');
  assert.ok(distance(start,end)>13.05,'切回街道后继续按方向键应能向前走');
  floorCheck(end);
  return {start,end};
 },'props');

 const failed=rows.filter(row=>!row.passed);
 if(failed.length)throw Error(failed.map(row=>row.id+' '+row.reason).join(' / '));
 return {rows:rows.length,reported:rows.map(row=>row.id)};
}
