import {readFile,writeFile} from 'node:fs/promises';
import {reviewCity} from './city-components-art-play.mjs';
import reviewRoutes from './full-scene-routes-play.mjs';

export default async function(play){
 const phase=process.env.FULL_SCENE_PHASE??'before';
 const run=process.env.FULL_SCENE_RUN??'-reframe';
 const folder=new URL('../artifacts/full-scene/',import.meta.url);
 const planned=JSON.parse(await readFile(new URL('复验机位.json',folder),'utf8'));
 const requested=new Set((process.env.FULL_SCENE_VIEWS??'').split(',').filter(Boolean));
 const selection=process.env.FULL_SCENE_SELECTION;
 const views=planned.filter(view=>(!requested.size||requested.has(view.name))&&
  (!selection||view.selection===selection)&&(phase==='after'||!view.afterOnly));
 const receipt=new URL(phase+'-exterior'+run+'.json',folder);
 const completed=[];
 const onView=async view=>{
  completed.push(view);
  await writeFile(receipt,JSON.stringify(completed,null,2));
 };
 const exterior=await reviewCity(play,{street:[],extraStreet:views,roofs:[]},{turnCheck:phase==='after',onView});
 const routeIds=(process.env.FULL_SCENE_RECHECK_ROUTES??'').split(',').filter(Boolean);
 if(!routeIds.length)return exterior;
 const routes=await reviewRoutes(play,{only:routeIds,run});
 return {exterior,routes};
}
