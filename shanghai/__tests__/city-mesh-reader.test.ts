import {districtReadAhead} from '../district-read-ahead.ts';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {createPrimitiveMesh} from '@forgeax/engine/geometry';
import {completedCityMeshReads,readCityMeshInWorker,startCityMeshReader,type MeshReadMessage,type MeshReadReply} from '../city-mesh-reader.ts';
import {loadStreamedCityMesh} from '../streamed-city-mesh.ts';

class TestWorker extends EventTarget{
 static current:TestWorker|undefined;
 readonly messages:MeshReadMessage[]=[];
 readonly terminate=vi.fn();
 constructor(){super();TestWorker.current=this;}
 postMessage(message:MeshReadMessage){this.messages.push(message);}
 reply(data:MeshReadReply){this.dispatchEvent(new MessageEvent('message',{data}));}
}

const parsed=AssetGuid.parse('94d86969-8fd4-5e28-8d9c-90439b824cbc');
if(!parsed.ok)throw parsed.error;
const guid=parsed.value;
const geometry=createPrimitiveMesh('cube').unwrap();

function openReader(initiallyReady=true,merged=false,hasRuntimeBinding=false){
 TestWorker.current=undefined;
 vi.stubGlobal('Worker',TestWorker);
 vi.stubGlobal('location',new URL('https://play.example/game/'));
 vi.stubGlobal('document',{baseURI:'https://play.example/game/'});
 const publication={generation:4,digest:'pack digest',outputSetDigest:'output digest'};
 const scope={scopeId:'shanghai-pearl',generation:merged?0:2};
 let finish:((value:{ok:true})=>void)|undefined;
 const owner={
  catalogSource:{
   ...(merged?{openPackage:()=>undefined}:{url:'https://play.example/game/pack-index.json'}),
   expectedScope:initiallyReady?scope:undefined
  },
  runtimeBinding:hasRuntimeBinding?scope:undefined,
  catalogEntry:()=>({publication}),
  enumerateCatalog:vi.fn(()=>new Promise(resolve=>{finish=resolve;})),
  readMeshGeometry:vi.fn(),
  create:vi.fn()
 };
 const assets=owner as unknown as AssetRegistry;
 const dispose=startCityMeshReader(assets);
 const settleCatalog=()=>{owner.catalogSource.expectedScope=scope;finish?.({ok:true});};
 return {dispose,assets,owner,publication,settleCatalog};
}

afterEach(()=>vi.unstubAllGlobals());

describe('streamed city mesh worker',()=>{
 it('accepts matching publication buffers and rejects stale completions',async()=>{
  const {dispose,assets,publication}=openReader();
  try{
   const first=readCityMeshInWorker(assets,guid);
   const worker=TestWorker.current!;
   expect(worker.messages).toEqual([
    {kind:'init',url:'https://play.example/game/pack-index.json',scope:{scopeId:'shanghai-pearl',generation:2}},
    {kind:'read',id:1,guid:AssetGuid.format(guid),publication}
   ]);
   worker.reply({kind:'geometry',id:1,geometry});
   await expect(first).resolves.toBe(geometry);
   const stale=readCityMeshInWorker(assets,guid);
   publication.digest='new pack digest';
   worker.reply({kind:'geometry',id:2,geometry});
   await expect(stale).rejects.toThrow('source changed');
   expect(completedCityMeshReads(assets)).toBe(1);
  }finally{dispose();}
 });

 it('cancels an unwanted mesh before it can fall back or reach the renderer',async()=>{
  const {dispose,assets,owner}=openReader();
  let worker:TestWorker;
  try{
   const controller=new AbortController();
   const result=loadStreamedCityMesh(assets,guid,controller.signal);
   worker=TestWorker.current!;
   controller.abort();
   worker.reply({kind:'geometry',id:1,geometry});
   await expect(result).rejects.toHaveProperty('name','AbortError');
   expect(worker.messages.at(-1)).toEqual({kind:'cancel',id:1});
   expect(owner.readMeshGeometry).not.toHaveBeenCalled();
   expect(owner.create).not.toHaveBeenCalled();
  }finally{dispose();}
  expect(worker.terminate).toHaveBeenCalledOnce();
 });

 it('starts only after a cold published catalog accepts its authoritative scope',async()=>{
  const {dispose,assets,owner,publication,settleCatalog}=openReader(false);
  try{
   expect(TestWorker.current).toBeUndefined();
   expect(owner.enumerateCatalog).not.toHaveBeenCalled();
   const first=readCityMeshInWorker(assets,guid);
   expect(owner.enumerateCatalog).toHaveBeenCalledOnce();
   expect(TestWorker.current).toBeUndefined();
   settleCatalog();
   await Promise.resolve();
   const worker=TestWorker.current!;
   expect(worker.messages).toEqual([
    {kind:'init',url:'https://play.example/game/pack-index.json',scope:{scopeId:'shanghai-pearl',generation:2}},
    {kind:'read',id:1,guid:AssetGuid.format(guid),publication}
   ]);
   worker.reply({kind:'geometry',id:1,geometry});
   await expect(first).resolves.toBe(geometry);
   expect(completedCityMeshReads(assets)).toBe(1);
   expect(owner.readMeshGeometry).not.toHaveBeenCalled();
  }finally{dispose();}
 });

 it('does not create a worker when the reader is disposed during catalog settlement',async()=>{
  const {dispose,assets,settleCatalog}=openReader(false);
  const request=readCityMeshInWorker(assets,guid);
  dispose();
  settleCatalog();
  await expect(request).rejects.toHaveProperty('name','AbortError');
  expect(TestWorker.current).toBeUndefined();
 });

 it('uses the SDK published URL for merged production catalogs without their synthetic generation',async()=>{
  const {dispose,assets,owner,publication}=openReader(true,true);
  try{
   const request=readCityMeshInWorker(assets,guid);
   const worker=TestWorker.current!;
   expect(worker.messages).toEqual([
    {kind:'init',url:'https://play.example/game/pack-index.json',scope:{scopeId:'shanghai-pearl'}},
    {kind:'read',id:1,guid:AssetGuid.format(guid),publication}
   ]);
   worker.reply({kind:'geometry',id:1,geometry});
   await expect(request).resolves.toBe(geometry);
   expect(owner.enumerateCatalog).not.toHaveBeenCalled();
  }finally{dispose();}
 });

 it('keeps merged catalogs with an explicit runtime binding on the main SDK',()=>{
  const {dispose,assets}=openReader(true,true,true);
  try{
   expect(readCityMeshInWorker(assets,guid)).toBeUndefined();
   expect(TestWorker.current).toBeUndefined();
  }finally{dispose();}
 });
});

it('retains one bounded speculative read and revalidates a completed buffer on promotion',async()=>{
 const {dispose,assets,publication,owner}=openReader();
 const staging=districtReadAhead(assets),key=AssetGuid.format(guid);
 try{
  staging.prepare(key,123);
  expect(TestWorker.current).toBeUndefined();
  const first=readCityMeshInWorker(assets,guid);
  const worker=TestWorker.current!;
  worker.reply({kind:'geometry',id:1,geometry});await first;
  staging.prepare(key,14*1024*1024);
  expect(staging.stats().requests).toBe(0);
  staging.prepare(key,2048);staging.prepare(key,2048);
  expect(staging.stats().requests).toBe(1);
  worker.reply({kind:'geometry',id:2,geometry});
  expect(await staging.consume(key)).toBe(geometry);
  expect(await staging.consume(key)).toBeUndefined();
  staging.prepare(key,2048);
  worker.reply({kind:'geometry',id:3,geometry});
  publication.generation++;
  expect(await staging.consume(key)).toBeUndefined();
  staging.prepare(key,2048);staging.clear();
  expect(worker.messages.at(-1)).toEqual({kind:'cancel',id:4});
  expect(staging.stats()).toEqual({requests:3,hits:1});
  expect(owner.readMeshGeometry).not.toHaveBeenCalled();
  expect(owner.create).not.toHaveBeenCalled();
 }finally{staging.clear();dispose();}
});
