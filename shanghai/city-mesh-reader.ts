import {createDefaultAssetCatalogSource} from '@forgeax/engine/app';
import type {AssetRegistry,MeshGeometry} from '@forgeax/engine/assets-runtime';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import type {AssetPublicationEnvelope,RuntimeAssetBinding} from '@forgeax/engine/types';

type Scope=Pick<RuntimeAssetBinding,'scopeId'|'generation'>;
type WorkerScope=Scope|{scopeId:string;generation?:undefined};
type Publication=Pick<AssetPublicationEnvelope,'generation'|'digest'|'outputSetDigest'>;
export type MeshReadMessage=
 |{kind:'init';url:string;scope:WorkerScope}
 |{kind:'read';id:number;guid:string;publication:Publication}
 |{kind:'cancel';id:number};
export type MeshReadReply=
 |{kind:'geometry';id:number;geometry:MeshGeometry}
 |{kind:'error';id:number;message:string};
type Request={resolve:(geometry:MeshGeometry)=>void;reject:(error:unknown)=>void};
type Reader={read:(guid:AssetGuid,signal?:AbortSignal)=>Promise<MeshGeometry>|undefined;dispose:()=>void;completed:number};
const readers=new WeakMap<AssetRegistry,Reader>();

export function startCityMeshReader(assets:AssetRegistry){
 const source=assets.catalogSource;
 // Keep dev imports and custom source transports on their existing SDK path.
 if(typeof Worker==='undefined'||!source||source.get||assets.importTransport)return ()=>{};
 // The shipped runtime-pack catalog merges the base and generated rows. Only
 // the base HTTP catalog is worker-readable, using the SDK's own default URL.
 const merged=!source.url&&!!source.openPackage&&!!source.expectedScope&&!assets.runtimeBinding;
 const sourceUrl=merged?createDefaultAssetCatalogSource().url:source.openPackage?undefined:source.url;
 if(!sourceUrl)return ()=>{};
 const url=new URL(sourceUrl,location.href);
 if(url.origin!==location.origin)return ()=>{};
 let worker:Worker|undefined;
 let closed=false,sequence=0;
 const scope=()=>source.expectedScope??assets.runtimeBinding;
 const pending=new Map<number,Request>();
 function close(error:Error){
  if(closed)return;
  closed=true;
  worker?.terminate();
  for(const {reject} of pending.values())reject(error);
  pending.clear();
  if(readers.get(assets)===reader)readers.delete(assets);
 }
 const dispose=()=>close(new DOMException('City mesh reader disposed','AbortError'));
 const fail=()=>close(new Error('City mesh worker unavailable'));
 function receive({data}:MessageEvent<MeshReadReply>){
  const request=pending.get(data.id);if(!request)return;
  pending.delete(data.id);
  if(data.kind==='geometry')request.resolve(data.geometry);
  else request.reject(new Error(data.message));
 }
 function connect(accepted:Scope){
  if(worker)return worker;
  try{
   worker=new Worker(new URL('./city-mesh-reader.worker.ts',import.meta.url),{type:'module',name:'Shanghai city meshes'});
   worker.addEventListener('message',receive);
   worker.addEventListener('error',fail);
   worker.addEventListener('messageerror',fail);
   // The merged catalog's generation can be synthetic. Its realm identity
   // and the accepted output publication remain mandatory in both routes.
   const fence=merged?{scopeId:accepted.scopeId}:{scopeId:accepted.scopeId,generation:accepted.generation};
   worker.postMessage({kind:'init',url:url.href,scope:fence} satisfies MeshReadMessage);
   return worker;
  }catch{fail();}
 }
 function readAdmitted(key:string,binding:Scope,signal?:AbortSignal){
   const accepted=assets.catalogEntry(key)?.publication;
   if(!accepted)return;
   signal?.throwIfAborted();
   const connection=connect(binding);
   if(!connection)return;
   const publication={generation:accepted.generation,digest:accepted.digest,outputSetDigest:accepted.outputSetDigest};
   const id=++sequence;
   return new Promise<MeshGeometry>((resolve,reject)=>{
    const cleanup=()=>signal?.removeEventListener('abort',cancel);
    const cancel=()=>{
     pending.delete(id);
     cleanup();reject(signal?.reason);
     try{connection.postMessage({kind:'cancel',id} satisfies MeshReadMessage);}
     catch{fail();}
    };
    pending.set(id,{
     resolve(geometry){
      cleanup();
      const current=assets.catalogEntry(key)?.publication;
      if(assets.catalogSource===source&&current?.generation===publication.generation&&
         current.digest===publication.digest&&current.outputSetDigest===publication.outputSetDigest){
       reader.completed++;resolve(geometry);
      }else reject(new Error('City mesh source changed'));
     },
     reject(error){cleanup();reject(error);}
    });
    signal?.addEventListener('abort',cancel,{once:true});
    try{connection.postMessage({kind:'read',id,guid:key,publication} satisfies MeshReadMessage);}
    catch{fail();}
   });
 }
 const reader:Reader={
  completed:0,
  read(guid,signal){
   if(closed||assets.catalogSource!==source)return;
   const key=AssetGuid.format(guid),binding=scope();
   if(binding)return readAdmitted(key,binding,signal);
   // A shipped URL catalog only exposes its authoritative scope after its
   // first enumeration. Join that SDK read on first use, before starting a worker.
   return assets.enumerateCatalog().then(result=>{
    signal?.throwIfAborted();
    if(closed)throw new DOMException('City mesh reader disposed','AbortError');
    const admitted=scope();
    const request=result.ok&&assets.catalogSource===source&&admitted&&readAdmitted(key,admitted,signal);
    if(!request)throw new Error('City mesh catalog has no accepted worker publication');
    return request;
   });
  },
  dispose
 };
 readers.get(assets)?.dispose();
 readers.set(assets,reader);
 return dispose;
}

export function readCityMeshInWorker(assets:AssetRegistry,guid:AssetGuid,signal?:AbortSignal){
 return readers.get(assets)?.read(guid,signal);
}

export function completedCityMeshReads(assets:AssetRegistry){
 return readers.get(assets)?.completed??0;
}
