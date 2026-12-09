import {readFile} from 'node:fs/promises';
import {reviewCity} from './city-components-art-play.mjs';
import {surveyViews} from './full-scene-catalog.mjs';
import reviewRoutes from './full-scene-routes-play.mjs';

export default async function(play){
 const offset=Number(process.env.FULL_SCENE_SURVEY_OFFSET??0);
 const size=Number(process.env.FULL_SCENE_SURVEY_SIZE??surveyViews.length);
 const views=surveyViews.slice(offset,offset+size);
 const after=process.env.FULL_SCENE_PHASE==='after';
 const exterior=await reviewCity(play,{street:[],extraStreet:views,roofs:[]},{turnCheck:after});
 if(after||offset||size!==surveyViews.length)return exterior;
 const receipt=new URL('../artifacts/full-scene/before-routes.json',import.meta.url);
 const prior=JSON.parse(await readFile(receipt,'utf8').catch(error=>{
  if(error.code==='ENOENT')return '{}';
  throw error;
 }));
 const missing=(prior.reports??[]).filter(row=>!row.completed&&row.id!=='inside-home').map(row=>row.id);
 return missing.length?{...exterior,retakes:await reviewRoutes(play,{only:missing,run:'-retake'})}:exterior;
}
