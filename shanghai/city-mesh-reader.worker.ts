import {AssetRegistry,createCatalogSource} from '@forgeax/engine/assets-runtime';
import {meshAssetDecoder,meshAssetKind} from '@forgeax/engine/geometry';
import type {MeshReadMessage,MeshReadReply} from './city-mesh-reader.ts';

// This worker only reads independently owned CPU geometry. The game's
// existing registry still creates, retains and releases every render mesh.
const port=self as unknown as {
 addEventListener(type:'message',listener:(event:MessageEvent<MeshReadMessage>)=>void):void;
 postMessage(reply:MeshReadReply,transfer?:Transferable[]):void;
};
let registry:AssetRegistry|undefined;
let catalogReady:Promise<unknown>|undefined;
const reads=new Map<number,AbortController>();

port.addEventListener('message',({data})=>{
 if(data.kind==='init'){
  const {scopeId,generation}=data.scope;
  const fence=generation===undefined?undefined:{scopeId,generation};
  const catalog=createCatalogSource({url:data.url,expectedScope:fence});
  // Leave both Registry scope options unset in the merged case. The SDK then
  // adopts the real published generation from this verified URL catalog.
  registry=new AssetRegistry({
   ...fence,maxConcurrentReads:2,catalog
  });
  registry.installDecoder(meshAssetKind,meshAssetDecoder);
  catalogReady=registry.enumerateCatalog().then(result=>{
   result.unwrap();
   if(catalog.expectedScope?.scopeId!==scopeId)
    throw new Error('City mesh catalog belongs to a different realm');
  });
  // Report setup errors in the first request, which owns the main-thread fallback.
  void catalogReady.catch(()=>{});
 }else if(data.kind==='cancel'){
  reads.get(data.id)?.abort();
 }else{
  void read(data);
 }
});

async function read(request:Extract<MeshReadMessage,{kind:'read'}>){
 const {id,guid,publication}=request;
 const controller=new AbortController();
 reads.set(id,controller);
 try{
  if(!registry||!catalogReady)throw new Error('City mesh reader has no catalog');
  await catalogReady;
  controller.signal.throwIfAborted();
  const accepted=registry.catalogEntry(guid)?.publication;
  if(accepted?.generation!==publication.generation||accepted.digest!==publication.digest||
     accepted.outputSetDigest!==publication.outputSetDigest)
   throw new Error('City mesh publication changed');
  const geometry=(await registry.readMeshGeometry(guid,{signal:controller.signal})).unwrap();
  controller.signal.throwIfAborted();
  const buffers=new Set<ArrayBuffer>();
  for(const stream of [geometry.vertices,geometry.indices,geometry.aabb,...Object.values(geometry.attributes)]){
   if(ArrayBuffer.isView(stream)&&stream.buffer instanceof ArrayBuffer)buffers.add(stream.buffer);
  }
  port.postMessage({kind:'geometry',id,geometry},[...buffers]);
 }catch(error){
  if(!controller.signal.aborted)
   port.postMessage({kind:'error',id,message:error instanceof Error?error.message:String(error)});
 }finally{reads.delete(id);}
}
