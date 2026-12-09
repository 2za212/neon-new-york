import {readFile,writeFile} from 'node:fs/promises';
import {reviewCity} from './city-components-art-play.mjs';
import {builtViews,surveyViews} from './full-scene-catalog.mjs';
import reviewRoutes from './full-scene-routes-play.mjs';

export default async function(play){
 const selected=new Set((process.env.FULL_SCENE_VIEWS??'').split(',').filter(Boolean));
 const input=new URL('../artifacts/full-scene/复验机位.json',import.meta.url);
 const overrides=process.env.FULL_SCENE_REFRAME==='1'?
  new Map(JSON.parse(await readFile(input,'utf8')).map(view=>[view.id,view])):new Map();
 const views=[...builtViews,...surveyViews].filter(v=>!selected.size||selected.has(v.name))
  .map(view=>overrides.get(view.id)??view);
 for(const view of overrides.values()){
  if(view.supplement&&(!selected.size||selected.has(view.name)))views.push(view);
 }
 const first=new Set(['market','cold','west-gallery-roofs','pearl-skyline','residence',
  'Z003','Z040','Z050','Z051','view-dye-plant','view-k01-eye','view-s08-eye','tile-2_0-reframe','tile-0_3',
  ...(process.env.FULL_SCENE_PRIORITY??'').split(',').filter(Boolean)]);
 if(overrides.size){
  for(const view of views){
   if(view.selection==='late'||view.selection==='access'||view.selection==='finish')first.add(view.name);
  }
  for(const name of ['Z006-reframe','Z009-reframe','Z015','view-c07-eye','tile-m4_m2-reframe'])first.add(name);
 }
 views.sort((a,b)=>Number(first.has(b.name))-Number(first.has(a.name))||
  Math.floor(a.eye[0]/256)-Math.floor(b.eye[0]/256)||a.eye[2]-b.eye[2]);
 const run=process.env.FULL_SCENE_RUN??'';
 const receipt=new URL(`../artifacts/full-scene/after-exterior${run}.json`,import.meta.url);
 const observations=[];
 async function onView(view){
  observations.push(view);
  await writeFile(receipt,JSON.stringify(observations,null,2));
 }
 const skipRoutes=process.env.FULL_SCENE_SKIP_ROUTES==='1';
 const openingFirst=!skipRoutes&&!selected.size&&!process.env.FULL_SCENE_ONLY;
 const opening=openingFirst?await reviewRoutes(play,{only:['opening'],run:run+'-opening'}):null;
 const exterior=await reviewCity(play,{street:[],extraStreet:views,roofs:[]},{turnCheck:true,onView});
 const routes=skipRoutes?null:await reviewRoutes(play,{skip:openingFirst?['opening']:[]});
 return {opening,exterior,routes};
}
