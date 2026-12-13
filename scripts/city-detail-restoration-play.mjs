import assert from 'node:assert/strict';
import reviewRoutes from './city-quality-performance-play.mjs';
import {reviewStreetLandingCamera} from './city-real-light-play.mjs';
import {builtViews} from './full-scene-catalog.mjs';
import {createStore,evolve,SAVE_KEY} from '../shanghai/cultivation-state.js';

export default async function(play){
 const focus=process.env.SHANGHAI_WAREHOUSE_ONLY==='1';
 const routes=focus?undefined:await reviewRoutes(play);
 let streetLanding;
 await play.step('街面落点旁镜头避让',async()=>{streetLanding=await reviewStreetLandingCamera(play);});
 let warehouse;
 await play.step('货运编组场仓库檐灯',async()=>{
  const view=builtViews.find(view=>view.name==='warehouse');
  assert.ok(view);
  const slot='warehouse-detail-review';
  let save=createStore({getItem:()=>null},SAVE_KEY,{startAtEarlyQi:true,suspendTasks:true}).data;
  for(let i=0;i<8;i++)save=evolve(save,{type:'rest'});
  assert.equal(save.hours,24);
  const {page}=play;
  await page.evaluate(({eye,target,label,slot,key,save})=>{
   const url=new URL(location.href);
   url.searchParams.set('play','free');
   url.searchParams.set('cultivation-slot',slot);
   url.hash=new URLSearchParams({tour:[...eye,...target].join(','),site:label}).toString();
   localStorage.setItem(key,JSON.stringify(save));
   localStorage.setItem('shanghai-pearl.graphics','standard');
   history.replaceState(null,'',url);
  },{eye:view.eye,target:view.target,label:view.label,slot,key:SAVE_KEY+'.'+slot,save});
  await play.reload();
  const read='shanghai.player',lampKey='facade/-3195/11/3337';
  await play.waitFor(s=>s.ready&&s.mode==='panorama'&&s.graphics.fullPresentation&&
   s.cameraPosition?.every((v,i)=>Math.abs(v-[-809.161,2.013,846.21][i])<.001)&&
   s.localLights.active.some(light=>light.key===lampKey&&light.candela>=35),{read,timeoutMs:110000});
  await page.waitForFunction(()=>document.getElementById('native-shanghai')?.dataset.streetDetail==='ready');
  const state=await play.state(read);
  const light=state.localLights.active.find(light=>light.key===lampKey);
  assert.ok(light.candela<=45&&Math.abs(light.range-9.2)<.001);
  assert.equal(state.cityDetails.districts.failures,0);
  await play.screenshot('warehouse-canopy');
  warehouse={eye:view.eye,target:view.target,hour:save.hours,light};
 });
 return {routes,streetLanding,warehouse};
}
