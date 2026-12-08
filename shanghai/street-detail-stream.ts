import type {AssetHandle} from '@forgeax/engine/types';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Transform} from '@forgeax/engine/scene';
import {MeshFilter,MeshRenderer,Visibility,VisibilityStateValue} from '@forgeax/engine/render';
import {loadStreamedCityMesh} from './streamed-city-mesh.ts';
import survey from './street-detail-map.json';
import relief from './facade-relief-map.json';
import voxel from './voxel-frontage-map.json';
import components from './building-component-map.json';

type Cell = { key:string; guid:string; x:number; z:number; wanted:boolean; pending:boolean;
  entity?:EntityHandle; remove?:()=>void; retryAt:number };
type DetailLayer = { entries:readonly {key:string;guid:string}[]; size:number; halfExtent:number;
  enter:number; leave:number; concurrency:number };
const streetLayer:DetailLayer={entries:survey,size:128,halfExtent:64,enter:84,leave:104,concurrency:1};
export const architectureLayer:DetailLayer={...streetLayer,entries:[...components,...relief,...voxel]};
export function streamStreetDetails(world:World,assets:AssetRegistry,material:AssetHandle<'material'>,layer=streetLayer){
 const {size,halfExtent,enter,leave,concurrency}=layer;
 const reach=Math.ceil((leave+halfExtent)/size);
 const cells=new Map<string,Cell[]>();
 for(const entry of layer.entries){
  const [,ix,iz]=entry.key.split('_');
  const key=ix+'_'+iz,group=cells.get(key)??[];
  group.push({...entry,x:(Number(ix)+.5)*size,z:(Number(iz)+.5)*size,wanted:false,pending:false,retryAt:0});
  cells.set(key,group);
 }
 let nearby:Cell[]=[],pending=0,disposed=false,suspended=false,misses=0,lastX=Infinity,lastZ=Infinity;
 const remove=(c:Cell)=>{c.remove?.();c.remove=undefined;c.entity=undefined;};
 async function load(c:Cell){
  c.pending=true;pending++;
  try{
   const id=AssetGuid.parse(c.guid);if(!id.ok)throw id.error;
   const mesh=await loadStreamedCityMesh(assets,id.value);let entity:EntityHandle|undefined;
   try{
    if(disposed||!c.wanted)return;
    entity=world.spawn({component:Transform,data:{pos:[0,0,0]}},{component:MeshFilter,data:{assetHandle:mesh}},{component:MeshRenderer,data:{materials:[material]}},
     {component:Visibility,data:{state:suspended?VisibilityStateValue.hidden:VisibilityStateValue.visible}}).unwrap();
    const e=entity;c.entity=e;c.remove=()=>{world.despawn(e).unwrap();assets.release(mesh).unwrap();};
   }finally{if(entity===undefined)assets.release(mesh).unwrap();}
  }catch(error){if(!disposed){misses++;c.retryAt=performance.now()+5000;console.warn('Street detail load',c.key,error);}}
  finally{c.pending=false;pending--;}
 }
 function update(x:number,z:number,visible:boolean){
  if(disposed||suspended)return;
  if(!visible){for(const c of nearby){c.wanted=false;remove(c);}nearby=[];lastX=lastZ=Infinity;return;}
  if(Math.hypot(x-lastX,z-lastZ)>8){
   lastX=x;lastZ=z;const next:Cell[]=[];
   const ix=Math.floor(x/size),iz=Math.floor(z/size);
   for(let i=ix-reach;i<=ix+reach;i++)for(let j=iz-reach;j<=iz+reach;j++){
    const group=cells.get(i+'_'+j);if(!group)continue;
    for(const c of group){
    const distance=Math.hypot(Math.max(0,Math.abs(x-c.x)-halfExtent),Math.max(0,Math.abs(z-c.z)-halfExtent));
    if(distance<(c.wanted?leave:enter))next.push(c);
    }
   }
   for(const c of nearby)if(!next.includes(c)){c.wanted=false;remove(c);}
   nearby=next.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
   for(const c of nearby)c.wanted=true;
  }
  for(const c of nearby){
   if(pending>=concurrency)break;
   if(!c.pending&&!c.remove&&performance.now()>=c.retryAt)void load(c);
  }
 }
 function suspend(next:boolean){
  if(next===suspended)return;
  suspended=next;
  const state=next?VisibilityStateValue.hidden:VisibilityStateValue.visible;
  for(const cell of nearby)if(cell.entity!==undefined)world.set(cell.entity,Visibility,{state}).unwrap();
 }
 return {update,suspend,stats:()=>({wanted:nearby.length,loaded:nearby.filter(c=>c.remove).length,failures:misses}),
  dispose(){disposed=true;for(const c of nearby){c.wanted=false;remove(c);}nearby=[];}};
}
