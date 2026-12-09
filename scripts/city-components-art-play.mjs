import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read='shanghai.player';
const views=JSON.parse(readFileSync(new URL('./city-component-views.json',import.meta.url),'utf8'));
const roofViews=[
 {id:'west-gallery-roofs',name:'west-gallery-roofs',label:'外廊住区屋顶',eye:[-1351.439,28.985,-672.21],target:[-1342.679,16.059,-633.608]},
 {id:'cold-chain-roofs',name:'cold-chain-roofs',label:'冷库屋面',eye:[-1180.4,23.2,-736.7],target:[-1209.4,6.3,-763.2]},
 {id:'pearl-skyline',name:'pearl-skyline',label:'东方明珠与沿江天际线',eye:[240,78,628],target:[34,85,381]},
];

function deliveredFrame(){
 return document.querySelector('canvas#app')?.forgeaxFrameProgress?.completed?.frameId??0;
}

async function selectView(page,view){
 const start=await page.evaluate(({eye,target,label,name})=>{
  const frame=document.querySelector('canvas#app')?.forgeaxFrameProgress?.completed?.frameId??0;
  location.hash=new URLSearchParams({tour:[...eye,...target].join(','),site:`${label} ${name}`}).toString();
  return frame;
 },view);
 await page.waitForFunction(({label,start})=>{
  const frame=document.querySelector('canvas#app')?.forgeaxFrameProgress?.completed?.frameId??0;
  return document.querySelector('#native-site')?.textContent===label&&frame>=start+4;
 },{label:`${view.label} ${view.name}`,start},{timeout:45000});
}

export async function reviewCity(play,focus,{turnCheck=false,onView}={}){
 const streetViews=focus?[...focus.street.map(name=>views.shared.find(view=>view.name===name)),...(focus.extraStreet??[])]:views.shared;
 const overview=focus?roofViews.filter(view=>focus.roofs.includes(view.name)):roofViews;
 assert.ok(streetViews.length>0&&streetViews.every(Boolean));

 const {page}=play;
 await page.evaluate(view=>{
  const url=new URL(location.href);
  url.searchParams.set('play','free');
  url.searchParams.delete('cultivation-slot');
  url.hash=new URLSearchParams({tour:[...view.eye,...view.target].join(','),site:`${view.label} ${view.name}`}).toString();
  history.replaceState(null,'',url);
 },streetViews[0]);
 await play.reload();
 await play.waitFor(s=>s.ready&&s.mode==='panorama',{read,timeoutMs:150000});
 await page.locator('html[data-forgeax-input="open"]').waitFor();
 const result=[];
 async function readyState(roof){
  await page.waitForFunction(roof=>{
   const view=document.querySelector('#native-shanghai');
   return view?.dataset.streetDetail==='ready'&&(!roof||view.dataset.panoramaDetail==='ready');
  },roof,{timeout:65000,polling:'raf'});
  for(let attempts=0;;attempts++){
   try{return {state:await play.state(read),retries:attempts};}
   catch(error){
    if(attempts>=2||!String(error).includes('page evaluation exceeded'))throw error;
    const frame=await page.evaluate(deliveredFrame);
    await page.waitForFunction(frame=>(document.querySelector('canvas#app')?.forgeaxFrameProgress?.completed?.frameId??0)>frame+3,frame,{timeout:30000});
   }
  }
 }
 const collect=async(view,kind)=>{
  await selectView(page,view);
  const {state:{cityDetails},retries}=await readyState(kind==='roof');
  for(const layer of [cityDetails.architecture,cityDetails.street,cityDetails.near].filter(Boolean)){
   assert.equal(layer.loaded,layer.wanted,view.id);
   assert.equal(layer.failures,0,view.id);
  }
  assert.equal(cityDetails.districts?.failures??0,0,view.id);
  assert.ok(cityDetails.visibleDistricts>0,`No city tiles at ${view.id}`);
  await play.advance(view.settleSeconds??.12);
  await play.screenshot(view.name);
  let turned;
  if(turnCheck){
   const {yaw}=await play.state(read);
   const bounds=await page.locator('canvas#app').boundingBox();
   const x=bounds.x+bounds.width*.50,y=bounds.y+bounds.height*.58;
   await page.mouse.move(x,y);await page.mouse.down();
   try{await page.mouse.move(x-28,y);}finally{await page.mouse.up();}
   await play.advance(.10);
   turned=(await play.state(read)).yaw-yaw;
   assert.ok(Math.abs(turned)>=.12,`Camera did not turn at ${view.id}`);
   await play.screenshot(view.name+'-turn');
  }
  return {id:view.id,shot:view.name,kind:kind??view.group,active:cityDetails.active,architecture:cityDetails.architecture.loaded,districts:cityDetails.districts,retries,turned};
 };
 async function inspect(view,kind){
  let observation;
  try{observation=await collect(view,kind);}
  catch(error){
   if(!onView)throw error;
   observation={id:view.id,shot:view.name,reason:String(error.message??error).slice(0,380)};
  }
  result.push(observation);
  await onView?.(observation);
 }
 for(const view of streetViews){
  await play.step(`${view.label} · ${view.id}`,()=>inspect(view,view.roof?'roof':view.name));
 }
 if(focus||!process.env.CITY_COMPONENT_BASELINE){
  for(const view of overview)await play.step(view.label,()=>inspect(view,'roof'));
 }
 if(!focus&&!process.env.CITY_COMPONENT_BASELINE){
  for(const view of views.special)await play.step(`${view.label} · ${view.id}`,()=>inspect(view));
  assert.equal(result.length,views.shared.length+roofViews.length+58);
  await play.step('跨城区巡查后回到起点，建筑和街景重新载入',()=>inspect({...views.shared[0],name:'return-to-residence'},'return'));
  assert.ok(result.at(-1).districts.evictions>0);
  assert.ok(result.every(view=>view.districts.bytes<=316*1024*1024));
 }
 const first=await page.evaluate(deliveredFrame);
 await play.advance(.25);
 assert.ok(await page.evaluate(deliveredFrame)>first);
 if(!focus&&process.env.CITY_COMPONENT_FULL_TEST){
  assert.equal(result.at(-1).districts.signDistricts,58);
  await page.evaluate(()=>{
   const url=new URL(location.href);
   url.hash='';
   history.replaceState(null,'',url);
  });
  const {default:gameplay}=await import('./city-components-gameplay-play.mjs');
  return {views:result,gameplay:await gameplay(play)};
 }
 return {views:result};
}

export default async function(play){return await reviewCity(play,null,{turnCheck:process.env.FULL_SCENE_TURN==='1'});}
