import {fittingRange} from './flight-stream.ts';
import type {AssetHandle} from '@forgeax/engine/types';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Transform} from '@forgeax/engine/scene';
import {MeshFilter,MeshRenderer,Visibility,VisibilityStateValue} from '@forgeax/engine/render';
import {createStreamedCityMesh,loadStreamedCityMesh,readStreamedCityMesh} from './streamed-city-mesh.ts';
import survey from './street-detail-map.json';
import relief from './facade-relief-map.json';
import voxel from './voxel-frontage-map.json';
import components from './building-component-map.json';
import geometryLods from './city-geometry-lods.json';
import architectureBounds from './architecture-cell-bounds.json';

type Cell = { key:string; guid:string; x:number; z:number; wanted:boolean; shown:boolean; pinned:boolean; visible:boolean;
  pending?:{guid:string; controller:AbortController}; loadedGuid?:string; compactFailed?:boolean;
  entity?:EntityHandle; remove?:()=>void; retryAt:number };
type DetailLayer = { entries:readonly {key:string;guid:string}[]; size:number; halfExtent:number;
  enter:number; leave:number; concurrency:number; compact?:Readonly<Record<string,{guid:string}>>;
  oversized?:ReadonlySet<string>; bounds?:Readonly<Record<string,readonly number[]>> };
type DetailFlight = {height:number; speed:number};
type LandingTarget = {x:number; z:number};
type LoadControl = {
 request:{start(focused:boolean):boolean;finish():void;walking?():boolean;streetRange?():number};
 promote(readyAt:number,signal:AbortSignal,install:()=>void,focused:()=>boolean):Promise<void>
};
const streetCells={size:128,halfExtent:64,enter:84,leave:104,concurrency:1};
// Mesh-binary body byteLength in the published dist-city-smoother catalog.
// Survey overlays above 20,000,000 decoded bytes need a compact asset in Flow.
const oversizedSurvey=new Set([
 'survey_-1_-1','survey_-1_-2','survey_-1_-3','survey_-1_0',
 'survey_-2_-1','survey_-2_0','survey_0_-1','survey_0_-2','survey_0_-3',
 'survey_0_0','survey_1_-1','survey_1_-2','survey_1_0'
]);
const streetLayer:DetailLayer={...streetCells,entries:survey,compact:geometryLods.survey,oversized:oversizedSurvey};
export const architectureLayer:DetailLayer={
 ...streetCells,entries:[...components,...relief,...voxel],bounds:architectureBounds
};
export function streamStreetDetails(world:World,assets:AssetRegistry,material:AssetHandle<'material'>,layer=streetLayer,loadControl?:LoadControl){
 const {size,halfExtent,enter,leave,concurrency,compact,oversized,bounds}=layer;
 const cells=new Map<string,Cell[]>();
 for(const entry of layer.entries){
  const [,ix,iz]=entry.key.split('_');
  const key=ix+'_'+iz,group=cells.get(key)??[];
  group.push({...entry,x:(Number(ix)+.5)*size,z:(Number(iz)+.5)*size,
   wanted:false,shown:true,pinned:false,visible:false,retryAt:0});
  cells.set(key,group);
 }
 let nearby:Cell[]=[],pending=0,disposed=false,suspended=false,misses=0,lastX=Infinity,lastZ=Infinity,lastReduced=false;
 let lastHeight=Infinity,lastFast=false,quietAt=0,deferred=false;
 let landing:LandingTarget|undefined,focused:Cell[]=[],leavingFocus:Cell[]=[];
 let nextRequestAt=0,lastRange=1;
 const retiring=new Set<Cell>();
 let stagger=false;

 const inUse=(c:Cell)=>c.pinned||!suspended&&c.wanted&&c.shown;
 function reconcile(c:Cell){
  if(!c.wanted&&!c.pinned){
   // Crossing the altitude threshold can release an entire layer of
   // facades at once. Hide it immediately, retire one buffer each tick,
   // and let an immediate descent reclaim the exact same entity.
   if(!stagger||!c.remove){retiring.delete(c);retire(c);return;}
   retiring.add(c);
  }else retiring.delete(c);
  const visible=inUse(c);
  if(c.visible!==visible){
   c.visible=visible;
   if(c.entity!==undefined)
    world.set(c.entity,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  }
  if(c.pending&&(!visible||c.pending.guid!==targetGuid(c)))c.pending.controller.abort();
 }
 function inFlightRange(c:Cell,x:number,y:number,z:number,fast:boolean){
  const box=bounds?.[c.key];
  if(!box||y<13&&!fast)return true;
  const dx=Math.max(0,box[0]!-x,x-box[3]!);
  const dy=Math.max(0,box[1]!-y,y-box[4]!);
  // Respect the real surveyed facade envelope, including overhanging bays.
  const dz=Math.max(0,box[2]!-z,z-box[5]!);
  if(!lastReduced)return fittingRange(c.key.startsWith('component_'),c.shown,dx,dy,dz);
  // Large core masses and roofs stay in the district meshes. Keep the nearest
  // fitted panes farther out than street trim, especially while hovering.
  const range=c.key.startsWith('component_')?43:20;
  const threshold=range*(fast?.73:1)+(c.shown?8:0);
  return dx*dx+dy*dy+dz*dz<threshold*threshold;
 }
 function targetGuid(c:Cell){
  if(!lastReduced){
   if(lastRange<1&&c.loadedGuid!==c.guid&&!c.compactFailed&&compact?.[c.key])return compact[c.key]!.guid;
   return c.guid;
  }
  if(!c.compactFailed&&compact?.[c.key])return compact[c.key]!.guid;
  if(!oversized?.has(c.key))return c.guid;
 }
 function retire(c:Cell){
  c.shown=true;c.visible=false;c.pending?.controller.abort();
  c.remove?.();c.remove=undefined;c.entity=undefined;c.loadedGuid=undefined;
 }
 async function load(c:Cell,requested:string){
  const controller=new AbortController();
  const {signal}=controller;
  c.pending={guid:requested,controller};pending++;
  const wanted=()=>!disposed&&!signal.aborted&&inUse(c)&&targetGuid(c)===requested;
  function install(mesh:Awaited<ReturnType<typeof loadStreamedCityMesh>>){
   let entity:EntityHandle|undefined;
   try{
    if(!wanted())return;
    entity=world.spawn({component:Transform,data:{pos:[0,0,0]}},{component:MeshFilter,data:{assetHandle:mesh}},{component:MeshRenderer,data:{materials:[material]}},
     {component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
    const previous=c.remove,e=entity;
    c.entity=e;c.loadedGuid=requested;c.remove=()=>{world.despawn(e).unwrap();assets.release(mesh).unwrap();};
    previous?.();
   }finally{if(entity===undefined)assets.release(mesh).unwrap();}
  }
  try{
   const id=AssetGuid.parse(requested);
   if(loadControl){
    let geometry:Awaited<ReturnType<typeof readStreamedCityMesh>>;
    try{
     if(!id.ok)throw id.error;
     geometry=await readStreamedCityMesh(assets,id.value,signal);
    }finally{loadControl.request.finish();}
    if(!wanted())return;
    const readyAt=performance.now();
    await loadControl.promote(readyAt,signal,()=>{
     if(wanted())install(createStreamedCityMesh(assets,geometry));
    },()=>c.pinned);
   }else{
    if(!id.ok)throw id.error;
    install(await loadStreamedCityMesh(assets,id.value,signal));
   }
  }catch(error){
   if(!disposed&&!signal.aborted){
    misses++;
    if(requested!==c.guid)c.compactFailed=true;
    else c.retryAt=performance.now()+5000;
    console.warn('Street detail load',c.key,error);
   }
  }
  finally{c.pending=undefined;pending--;nextRequestAt=0;}
 }
 function cellsAround(x:number,z:number,radius:number){
  const ix=Math.floor(x/size),iz=Math.floor(z/size),ring=Math.ceil((radius+halfExtent)/size),found:Cell[]=[];
  for(let i=ix-ring;i<=ix+ring;i++)for(let j=iz-ring;j<=iz+ring;j++){
   const group=cells.get(i+'_'+j);
   if(group)found.push(...group);
  }
  return found;
 }
 function distanceToCellSquared(c:Cell,x:number,z:number){
  const dx=Math.max(0,Math.abs(x-c.x)-halfExtent),dz=Math.max(0,Math.abs(z-c.z)-halfExtent);
  return dx*dx+dz*dz;
 }
 function prefetch(target?:LandingTarget){
  if(disposed||(!target&&!landing)||target&&landing&&Math.hypot(target.x-landing.x,target.z-landing.z)<4)return;
  landing=target&&{x:target.x,z:target.z};
  const priority=(c:Cell)=>c.key.startsWith('component_')?0:c.key.startsWith('relief_')?1:2;
  const radius=halfExtent>0?32:40;
  const next=target?cellsAround(target.x,target.z,radius)
   .filter(c=>distanceToCellSquared(c,target.x,target.z)<=radius*radius)
   .sort((a,b)=>priority(a)-priority(b)||distanceToCellSquared(a,target.x,target.z)-distanceToCellSquared(b,target.x,target.z)):[];
  for(const c of focused){if(!next.includes(c))leavingFocus.push(c);}
  focused=next;
  for(const c of focused){c.pinned=true;reconcile(c);}
  if(focused.some(c=>c.loadedGuid!==targetGuid(c)))
   for(const c of nearby)if(!c.pinned)c.pending?.controller.abort();
  nextRequestAt=0;
 }
 function update(x:number,z:number,visible:boolean,reduced=false,flight?:DetailFlight){
  if(disposed)return;
  stagger=suspended||!!flight;
  if(reduced)prefetch();
  const now=performance.now();
  if(!visible){
   for(const c of nearby){c.wanted=false;reconcile(c);}
   nearby=[];lastX=lastZ=lastHeight=Infinity;lastFast=deferred=false;quietAt=0;
  }else if(!suspended){
   updateNearby(x,z,reduced,flight,now);
  }
  // The first grounded update adopts the same resident meshes before dropping
  // the landing pins, including those requested while this layer was suspended.
  for(const c of leavingFocus)if(!focused.includes(c)){c.pinned=false;reconcile(c);}
  leavingFocus=[];
  const oldest=retiring.values().next().value;
  if(oldest){retiring.delete(oldest);retire(oldest);}
  pump(now);
 }
 function updateNearby(x:number,z:number,reduced:boolean,flight:DetailFlight|undefined,now:number){
  const height=bounds?flight?.height??Infinity:Infinity;
  const fast=!!bounds&&!!flight&&flight.speed>=(lastFast?9:13);
  if(fast)quietAt=now+360;
  else if(!flight)quietAt=0;
  const hold=!!bounds&&!!flight&&now<quietAt;
  if(hold!==deferred){
   nextRequestAt=0;
   if(hold)for(const c of nearby)if(!c.pinned)c.pending?.controller.abort();
  }
  deferred=hold;
  const heightChanged=Number.isFinite(height)!==Number.isFinite(lastHeight)||Math.abs(height-lastHeight)>4;
  // Only the large survey layer changes radius. Keep fitted windows, shop
  // fronts, small local details and the panorama on their own distance rules.
  const multiplier=reduced?.60:layer===streetLayer?(loadControl?.request.streetRange?.()??1):1;
  if(multiplier!==lastRange||reduced!==lastReduced||heightChanged||fast!==lastFast||(x-lastX)**2+(z-lastZ)**2>64){
   nextRequestAt=0;
   lastRange=multiplier;
   lastX=x;lastZ=z;lastReduced=reduced;lastHeight=height;lastFast=fast;const next:Cell[]=[];
   for(const c of cellsAround(x,z,leave*multiplier)){
    if(targetGuid(c)===undefined&&!(c.compactFailed&&c.remove))continue;
    const threshold=(c.wanted?leave:enter)*multiplier;
    if(distanceToCellSquared(c,x,z)<threshold*threshold)next.push(c);
   }
   for(const c of nearby)if(!next.includes(c)){c.wanted=false;reconcile(c);}
   nearby=next.sort((a,b)=>(a.x-x)**2+(a.z-z)**2-((b.x-x)**2+(b.z-z)**2));
   for(const c of nearby){
    c.wanted=true;c.shown=!Number.isFinite(height)||inFlightRange(c,x,height,z,fast);
    reconcile(c);
   }
  }
 }
 function pump(now:number){
  if(pending>=concurrency||now<nextRequestAt||!focused.length&&(deferred||suspended))return;
  // A settled neighbourhood only needs a new scan when its selection or a
  // request changes. Retry timers still wake the layer with a stationary camera.
  let retry=Infinity;
  const candidates=focused.length?[...focused,...nearby.filter(c=>!c.pinned)]:nearby;
  for(const c of candidates){
   if(pending>=concurrency)break;
   const requested=targetGuid(c);
   if(!inUse(c)||deferred&&!c.pinned||requested===undefined||c.pending||c.loadedGuid===requested)continue;
   if(now<c.retryAt){retry=Math.min(retry,c.retryAt);continue;}
   // Do not spend a walking frame decoding 20+ MB of neighbouring trim.
   // A player who keeps walking still gets the next frontage before crossing
   // the cell boundary. A stationary camera wakes up even without a rescan.
   if(!c.pinned&&oversized?.has(c.key)&&distanceToCellSquared(c,lastX,lastZ)>24*24&&loadControl?.request.walking?.()){
    retry=Math.min(retry,now+140);continue;
   }
   if(loadControl&&!loadControl.request.start(c.pinned))return;
   retry=0;
   void load(c,requested);
  }
  nextRequestAt=retry;
 }
 function suspend(next:boolean){
  if(next===suspended)return;
  suspended=next;
  nextRequestAt=0;
  for(const cell of nearby)reconcile(cell);
 }
 function stats(){
  let wanted=0,loaded=0,visible=0,visibleTriangles=0,hiddenTriangles=0;
  for(const cell of new Set([...nearby,...focused,...leavingFocus])){
   if(cell.remove||(cell.shown||cell.pinned)&&targetGuid(cell)!==undefined)wanted++;
   if(!cell.remove)continue;
   loaded++;
   const triangles=bounds?.[cell.key]?.[6]??0;
   if(cell.visible){visible++;visibleTriangles+=triangles;}
   else hiddenTriangles+=triangles;
  }
  const counts={wanted,loaded,failures:misses};
  return bounds?{...counts,visible,visibleTriangles,hiddenTriangles,deferred}:counts;
 }
 return {prefetch,update,suspend,stats,
  dispose(){disposed=true;for(const c of new Set([...nearby,...focused,...leavingFocus,...retiring]))retire(c);retiring.clear();nearby=[];focused=[];leavingFocus=[];}};
}
