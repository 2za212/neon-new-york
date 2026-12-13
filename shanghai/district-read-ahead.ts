import {AssetGuid} from '@forgeax/engine/pack/guid';
import type {AssetRegistry,MeshGeometry} from '@forgeax/engine/assets-runtime';
import {completedCityMeshReads,readCityMeshInWorker} from './city-mesh-reader.ts';

// Distances use the square footprint of a 256 m district. On a diagonal
// approach, a turn can put the next block under the player well before its
// centre becomes the nearest one. Predict from travel, not the camera yaw.
export function flightCoverage<T extends {x:number;z:number}>(
 tiles:T[],x:number,z:number,dx:number,dz:number,speed:number,bytes:(tile:T)=>number
){
 const lead=Math.min(144,Math.max(0,speed)*3.75)/Math.max(1,Math.hypot(dx,dz));
 const aheadX=x+dx*lead,aheadZ=z+dz*lead;
 const ranked:{tile:T;score:number}[]=[];
 for(const tile of tiles){
  const centre=Math.hypot(tile.x-x,tile.z-z);
  const edge=Math.max(0,Math.abs(tile.x-x)-128,Math.abs(tile.z-z)-128);
  const next=Math.max(0,Math.abs(tile.x-aheadX)-128,Math.abs(tile.z-aheadZ)-128);
  // Heavy downtown blocks can be >20 MiB at low altitude. Only admit these
  // close to their actual footprint. Their skyline cover remains in place.
  if(centre>=320&&next>32||edge>42&&bytes(tile)>12*1024*1024)continue;
  const tier=edge===0?0:next===0?1:edge<=42?2:next<=32?3:4;
  ranked.push({tile,score:tier*1024+edge+next*.65+centre*.1});
 }
 return ranked.sort((a,b)=>a.score-b.score).map(r=>r.tile);
}

// One upload per time window, never a backlog of catch-up uploads after a
// slow frame. A slow device still gets to advance when it has missed a slot.
export function cruiseBudget(full:boolean,elapsed:number,quiet:number,cost:number,bytes:number,urgent:boolean){
 const busy=bytes>4*1024*1024;
 const floor=(full?185:345)+(busy?125:0);
 const interval=Math.min(full?680:980,Math.max(floor,cost*3.5));
 return elapsed>=interval&&(quiet>=(urgent?76:145)||elapsed>=interval+(urgent?320:680));
}

// Single speculative decode for the district beneath a long flight. A
// prediction must never cause a fallback decode on the render thread.
// Publication identity is rechecked at consumption, even after a cache hit.
export function districtReadAhead(assets:AssetRegistry){
 type Slot={id:string;controller:AbortController;valid:()=>boolean;
  job:Promise<MeshGeometry|undefined>};
 let slot:Slot|undefined;
 let hits=0,requests=0;
 function clear(){
  slot?.controller.abort();
  slot=undefined;
 }
 function prepare(id:string,bytes:number){
  if(slot?.id===id&&slot.valid())return;
  clear();
  if(bytes<=0||bytes>12*1024*1024||!completedCityMeshReads(assets))return;
  const guid=AssetGuid.parse(id);
  if(!guid.ok)return;
  const source=assets.catalogSource;
  const pub=assets.catalogEntry(id)?.publication;
  if(!pub)return;
  const {generation,digest,outputSetDigest}=pub;
  const controller=new AbortController();
  const job=readCityMeshInWorker(assets,guid.value,controller.signal);
  if(!job)return;
  requests++;
  function valid(){
   const current=assets.catalogEntry(id)?.publication;
   return source===assets.catalogSource&&!!current&&current.generation===generation&&
    current.digest===digest&&current.outputSetDigest===outputSetDigest;
  }
  slot={id,controller,valid,job:job.catch(()=>undefined)};
 }
 async function consume(id:string){
  const item=slot;
  if(!item||item.id!==id)return;
  slot=undefined;
  const geometry=await item.job;
  if(!geometry||!item.valid())return;
  hits++;
  return geometry;
 }
 return {clear,prepare,consume,stats:()=>({requests,hits})};
}
