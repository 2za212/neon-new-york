import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetGuid} from '@forgeax/engine/pack/guid';
import {readCityMeshInWorker} from './city-mesh-reader.ts';

export async function readStreamedCityMesh(assets:AssetRegistry,guid:AssetGuid,signal?:AbortSignal){
 const options=signal?{signal}:undefined;
 const request=readCityMeshInWorker(assets,guid,signal);
 if(request)return request.catch(async error=>{
  signal?.throwIfAborted();
  if(error instanceof DOMException&&error.name==='AbortError')throw error;
  return (await assets.readMeshGeometry(guid,options)).unwrap();
 });
 return (await assets.readMeshGeometry(guid,options)).unwrap();
}

export function createStreamedCityMesh(assets:AssetRegistry,geometry:Awaited<ReturnType<typeof readStreamedCityMesh>>){
 // Source-loaded identities are pinned for the registry's lifetime. A streamed
 // tile owns a disposable runtime mesh made from the same published geometry.
 const submeshes=geometry.submeshes.map(section=>({...section,materialSlot:0}));
 return assets.create({...geometry,kind:'mesh',submeshes,materialSlots:[{slotName:'city-surface'}]}).unwrap();
}

export async function loadStreamedCityMesh(assets:AssetRegistry,guid:AssetGuid,signal?:AbortSignal){
 const options=signal?{signal}:undefined;
 const request=readCityMeshInWorker(assets,guid,signal);
 const geometry=request?await request.catch(async error=>{
  signal?.throwIfAborted();
  if(error instanceof DOMException&&error.name==='AbortError')throw error;
  return (await assets.readMeshGeometry(guid,options)).unwrap();
 }):(await assets.readMeshGeometry(guid,options)).unwrap();
 signal?.throwIfAborted();
 return createStreamedCityMesh(assets,geometry);
}
