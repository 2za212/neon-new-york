import type {roofLights} from './roof-lights.ts';

type Trim=NonNullable<ReturnType<typeof roofLights>>|null;
export type TrimJob={id:number;key:string;skyline:boolean};
export type TrimReply={kind:'ready'}|{kind:'mesh';id:number;mesh:Trim}|{kind:'error';id:number};

// No catalog reads. This queue builds just the extra roof, road and street
// furniture in parallel with the ordinary district read. Undefined requests
// synchronous fallback, whereas null is a successful empty survey.
export function districtTrim(){
 let worker:Worker|undefined,online=false,serial=0,finished=0,silhouettes=0,errors=0;
 const pending=new Map<number,(value:Trim|undefined)=>void>();
 let horizon:{key:string;mesh:Trim|undefined}|undefined;
 function dispose(){
  online=false;horizon=undefined;
  worker?.terminate();worker=undefined;
  for(const resolve of pending.values())resolve(undefined);
  pending.clear();
 }
 function fail(){errors++;dispose();}
 function receive({data}:MessageEvent<TrimReply>){
  if(!worker)return;
  if(data.kind==='ready'){online=true;return;}
  const callback=pending.get(data.id);
  if(!callback)return;
  if(data.kind==='error'){fail();return;}
  pending.delete(data.id);callback(data.mesh);
 }
 try{
  if(typeof Worker!=='undefined'){
   worker=new Worker(new URL('./district-trim.worker.ts',import.meta.url),{type:'module',name:'Shanghai roof and street survey'});
   worker.addEventListener('message',receive);
   worker.addEventListener('error',fail);
   worker.addEventListener('messageerror',fail);
  }
 }catch{fail();}
 function send(key:string,skyline:boolean,resolve:(value:Trim|undefined)=>void){
  const id=++serial;
  // Never hang a doorway or a landing if a browser suspends the worker.
  const timer=setTimeout(()=>{if(pending.has(id))fail();},900);
  pending.set(id,mesh=>{clearTimeout(timer);resolve(mesh);});
  try{worker!.postMessage({id,key,skyline} satisfies TrimJob);}catch{fail();}
 }
 function detail(key:string){
  if(!online||pending.size>=3)return;
  return new Promise<Trim|undefined>(resolve=>send(key,false,mesh=>{
   if(mesh!==undefined)finished++;
   resolve(mesh);
  }));
 }
 // Speculate one silhouette, even while the upload queue is busy. A camera
 // reversal invalidates the result by key. Never enqueue a backlog on turns.
 function prepare(key:string){
  if(!online||horizon?.key===key||horizon&&horizon.mesh===undefined)return;
  horizon={key,mesh:undefined};
  send(key,true,mesh=>{if(horizon?.key===key)horizon.mesh=mesh;});
 }
 function take(key:string){
  if(!horizon||horizon.key!==key||horizon.mesh===undefined)return;
  const result=horizon.mesh;
  horizon=undefined;silhouettes++;
  return result;
 }
 return {detail,prepare,take,online:()=>online,dispose,stats:()=>({online,finished,silhouettes,errors})};
}
