import {describe,it,expect,vi} from 'vitest';
import {onFreightDeck,landings,nearestLift} from '../freight-deck.js';
import {architectureLayer,streamStreetDetails} from '../street-detail-stream.ts';
import cells from '../street-detail-map.json';
import lods from '../city-geometry-lods.json';
import relief from '../facade-relief-map.json';
import voxel from '../voxel-frontage-map.json';
import components from '../building-component-map.json';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {createPrimitiveMesh} from '@forgeax/engine/geometry';

const ok=value=>({unwrap:()=>value});
const geometry=createPrimitiveMesh('cube').unwrap();
const fakeAssets=(read=async()=>ok(geometry))=>({
 readMeshGeometry:vi.fn(read),create:vi.fn(()=>ok(7)),release:vi.fn(()=>ok()),
});

describe('freight bridge',()=>{
 it('supports the whole span at capsule width and keeps the ground-level lift separate',()=>{
  const [west,east]=landings.map(s=>s.deck);
  for(let i=0;i<=100;i++){
   const f=i/100,x=west[0]+(east[0]-west[0])*f,z=west[2]+(east[2]-west[2])*f;
   expect(onFreightDeck(x,z,.31)).toBe(true);
   expect(onFreightDeck(x+3,z+.5,.31)).toBe(false);
  }
  for(const lift of landings){
   const [x,y,z]=lift.street;expect(nearestLift({x,y,z},false)).toBe(lift);
   expect(nearestLift({x,y,z},true)).toBeUndefined();
  }
 });
});
describe('streamed facade meshes',()=>{
 it('reclaims hidden trim on descent without unloading every floor in the same frame',async()=>{
  const assets=fakeAssets();
  let entity=0;
  const world={spawn:vi.fn(()=>ok(++entity)),set:vi.fn(()=>ok()),despawn:vi.fn(()=>ok())};
  const layer={entries:['component','relief','voxel'].map(key=>({key:key+'_0_0',guid:'28d92b67-385a-53e7-b54b-8719b351a5bb'})),
   size:32,halfExtent:16,enter:30,leave:40,concurrency:3,
   bounds:{component_0_0:[0,0,0,32,78,32,3000],relief_0_0:[0,0,0,32,12,32,1200],voxel_0_0:[0,0,0,32,6,32,400]}};
  const stream=streamStreetDetails(world,assets,1,layer);
  stream.update(16,16,true);await Promise.resolve();await Promise.resolve();
  expect(stream.stats().loaded).toBe(3);
  stream.update(16,16,true,false,{height:97,speed:20});
  expect(stream.stats()).toMatchObject({visibleTriangles:3000,hiddenTriangles:1600});
  stream.update(16,16,false,false,{height:128,speed:20});
  expect(assets.release).toHaveBeenCalledTimes(1);
  stream.update(16,16,true);await Promise.resolve();await Promise.resolve();
  expect(assets.readMeshGeometry).toHaveBeenCalledTimes(4);
  expect(stream.stats().visibleTriangles).toBe(4600);
  stream.dispose();
  expect(assets.release).toHaveBeenCalledTimes(4);
 });
 it('stages just the two immediate market surveys in Auto and restores the panorama data',async()=>{
  const assets=fakeAssets();
  const world={spawn:()=>ok(7),despawn:()=>ok()};
  let range=.62;
  const control={request:{streetRange:()=>range,start:()=>true,finish(){}},promote:async(_,signal,install)=>install()};
  const stream=streamStreetDetails(world,assets,1,undefined,control);
  const step=()=>stream.update(138,-186,true);
  for(let i=0;i<15;i++){step();await Promise.resolve();}
  const reads=()=>assets.readMeshGeometry.mock.calls.map(([id])=>AssetGuid.format(id));
  const original=cells.find(t=>t.key==='survey_1_-2').guid;
  expect(stream.stats()).toMatchObject({loaded:2,wanted:2});
  expect(reads()).toContain(lods.survey['survey_1_-2'].guid);
  expect(reads()).not.toContain(original);
  range=1;
  for(let i=0;i<40;i++){step();await Promise.resolve();}
  expect(stream.stats().loaded).toBeGreaterThan(2);
  expect(reads()).toContain(original);
  stream.dispose();
 });
 it('retries a deferred heavy neighbouring survey after walking stops in place',async()=>{
  vi.useFakeTimers();
  try{
   let moving=true;
   const assets=fakeAssets(),world={spawn:()=>ok(9),despawn:()=>ok()};
   const cell=cells.find(c=>c.key==='survey_0_-1');
   const control={request:{walking:()=>moving,start:()=>true,finish(){}},promote:async(_,signal,install)=>install()};
   const stream=streamStreetDetails(world,assets,1,{entries:[cell],size:128,halfExtent:64,enter:84,leave:104,concurrency:1,oversized:new Set([cell.key])},control);
   stream.update(138,-186,true);
   expect(assets.readMeshGeometry).not.toHaveBeenCalled();
   moving=false;vi.advanceTimersByTime(145);stream.update(138,-186,true);
   expect(assets.readMeshGeometry).toHaveBeenCalledTimes(1);
   stream.dispose();
  }finally{vi.useRealTimers();}
 });
 it('loads the 32 m props around the camera and retires them beyond the exit radius',async()=>{
  const ids=['28d92b67-385a-53e7-b54b-8719b351a5bb','90156544-1c76-53d4-b760-f328911fa823'];
  const assets=fakeAssets();
  const world={spawn:()=>({unwrap:()=>42}),despawn:vi.fn(()=>({unwrap(){}}))};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'detail_-4_-1',guid:ids[0]},{key:'detail_18_3',guid:ids[1]}],
   size:32,halfExtent:0,enter:105,leave:120,concurrency:1
  });
  stream.update(-112,-16,false);
  expect(assets.readMeshGeometry).not.toHaveBeenCalled();
  stream.update(-212,-16,true);
  await Promise.resolve();await Promise.resolve();
  expect(stream.stats().loaded).toBe(1);
  stream.update(-224,-16,true);
  expect(world.despawn).not.toHaveBeenCalled();
  stream.update(-240,-16,true);
  expect(world.despawn).toHaveBeenCalledTimes(1);
  stream.update(592,112,true);
  await Promise.resolve();await Promise.resolve();
  expect(assets.readMeshGeometry.mock.calls.map(([id])=>AssetGuid.format(id))).toEqual(ids);
  stream.dispose();
  expect(assets.release).toHaveBeenCalledTimes(2);
 });
 it('renders both original architecture and new fitted bays in an overlapping cell',async()=>{
  const original=new Map(cells.map(c=>[c.key.slice(7),c.guid]));
  const fitted=new Map(voxel.map(c=>[c.key.slice(6),c.guid]));
  const added=new Map(components.map(c=>[c.key.slice(10),c.guid]));
  const bay=relief.find(c=>original.has(c.key.slice(7))&&fitted.has(c.key.slice(7))&&added.has(c.key.slice(7)));
  expect(bay).toBeDefined();
  const address=bay.key.slice(7),[ix,iz]=address.split('_').map(Number);
  const loaded=new Set();
  const assets=fakeAssets(async id=>{loaded.add(AssetGuid.format(id));return ok(geometry);});
  const world={spawn:()=>({unwrap:()=>24}),despawn:()=>({unwrap(){}})};
  const street=streamStreetDetails(world,assets,1);
  const architecture=streamStreetDetails(world,assets,1,architectureLayer);
  for(let i=0;i<24;i++){
   street.update(ix*128+64,iz*128+64,true);
   architecture.update(ix*128+64,iz*128+64,true);
   await Promise.resolve();await Promise.resolve();
  }
  expect(loaded.has(bay.guid)).toBe(true);
  expect(loaded.has(original.get(address))).toBe(true);
  expect(loaded.has(fitted.get(address))).toBe(true);
  expect(loaded.has(added.get(address))).toBe(true);
  street.dispose();architecture.dispose();
 });
 it('cancels stale reads before creating a mesh when the player leaves',async()=>{
  const completions=[];
  const assets=fakeAssets(()=>new Promise(resolve=>completions.push(resolve)));
  const world={spawn:vi.fn(),despawn:vi.fn()};
  const stream=streamStreetDetails(world,assets,1);
  const [,ix,iz]=cells[0].key.split('_').map(Number);
  stream.update(ix*128+64,iz*128+64,true);stream.update(ix*128+64,iz*128+64,true);
  expect(completions.length).toBeGreaterThan(0);expect(completions.length).toBeLessThanOrEqual(3);
  stream.update(0,0,false);for(const complete of completions)complete(ok(geometry));
  await Promise.resolve();await Promise.resolve();
  expect(assets.readMeshGeometry.mock.calls.every(([,options])=>options.signal.aborted)).toBe(true);
  expect(assets.create).not.toHaveBeenCalled();
  expect(world.spawn).not.toHaveBeenCalled();expect(assets.release).not.toHaveBeenCalled();
  expect(stream.stats()).toEqual({wanted:0,loaded:0,failures:0});stream.dispose();
 });
 it('releases the shared read slot before promotion and skips a stale queued upload',async()=>{
  const assets=fakeAssets();
  const world={spawn:vi.fn(()=>ok(42)),despawn:vi.fn(()=>ok())};
  const queue=[];
  let reading=false;
  const control={
   request:{
    start(){if(reading)return false;reading=true;return true;},
    finish(){expect(reading).toBe(true);reading=false;}
   },
   promote(readyAt,signal,install){
    return new Promise(resolve=>queue.push({readyAt,signal,install,resolve}));
   }
  };
  const make=(key,guid)=>streamStreetDetails(world,assets,1,{
   entries:[{key,guid}],size:32,halfExtent:0,enter:30,leave:45,concurrency:1
  },control);
  const first=make('survey_0_0','28d92b67-385a-53e7-b54b-8719b351a5bb');
  const next=make('component_0_0','90156544-1c76-53d4-b760-f328911fa823');
  try{
   first.update(16,16,true);next.update(16,16,true);
   expect(assets.readMeshGeometry).toHaveBeenCalledTimes(1);
   await vi.waitFor(()=>expect(queue).toHaveLength(1));
   expect(reading).toBe(false);
   expect(assets.create).not.toHaveBeenCalled();
   next.update(16,16,true);
   await vi.waitFor(()=>expect(queue).toHaveLength(2));
   expect(queue[1].readyAt).toBeGreaterThanOrEqual(queue[0].readyAt);
   first.update(0,0,false);
   expect(queue[0].signal.aborted).toBe(true);
   queue[0].install();queue[0].resolve();
   expect(assets.create).not.toHaveBeenCalled();
   queue[1].install();queue[1].resolve();
   expect(assets.create).toHaveBeenCalledTimes(1);
   expect(world.spawn).toHaveBeenCalledTimes(1);
   expect(next.stats()).toMatchObject({loaded:1,failures:0});
  }finally{first.dispose();next.dispose();}
 });
 it('hides cached street details during flight and restores them after landing',async()=>{
  const assets=fakeAssets();
  const world={spawn:()=>({unwrap:()=>42}),set:vi.fn(ok),despawn:vi.fn(ok)};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'detail_0_0',guid:'28d92b67-385a-53e7-b54b-8719b351a5bb'}],
   size:32,halfExtent:0,enter:30,leave:45,concurrency:1
  });
  stream.update(16,16,true);await Promise.resolve();await Promise.resolve();
  stream.suspend(true);stream.update(500,500,true);
  expect(stream.stats().loaded).toBe(1);
  expect(world.set).toHaveBeenCalledTimes(1);
  expect(assets.release).not.toHaveBeenCalled();
  stream.suspend(false);stream.update(16,16,true);
  expect(world.set.mock.calls[0][2]).not.toEqual(world.set.mock.calls[1][2]);
  expect(assets.readMeshGeometry).toHaveBeenCalledTimes(1);
  stream.dispose();
 });
 it('hides distant aerial frontage without evicting it and restores it for landing',async()=>{
  const ids=['28d92b67-385a-53e7-b54b-8719b351a5bb','90156544-1c76-53d4-b760-f328911fa823'];
  const assets=fakeAssets();
  let entity=0;
  const world={spawn:vi.fn(()=>ok(++entity)),set:vi.fn(()=>ok()),despawn:vi.fn(()=>ok())};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'component_0_0',guid:ids[0]},{key:'relief_0_0',guid:ids[1]}],
   bounds:{component_0_0:[0,15,0,32,70,32,5000],relief_0_0:[0,0,0,32,8,32,2000]},
   size:32,halfExtent:16,enter:32,leave:40,concurrency:1
  });
  stream.update(16,16,true,true);
  await Promise.resolve();await Promise.resolve();
  stream.update(16,16,true,true);
  await Promise.resolve();await Promise.resolve();
  expect(stream.stats()).toMatchObject({loaded:2,visibleTriangles:7000});
  stream.update(16,16,true,true,{height:42,speed:15});
  expect(stream.stats()).toMatchObject({loaded:2,visibleTriangles:5000,hiddenTriangles:2000,deferred:true});
  expect(assets.release).not.toHaveBeenCalled();
  stream.update(16,16,true,true);
  expect(stream.stats()).toMatchObject({loaded:2,visibleTriangles:7000,deferred:false});
  expect(assets.readMeshGeometry).toHaveBeenCalledTimes(2);
  stream.update(16,16,true,false,{height:42,speed:15});
  expect(stream.stats()).toMatchObject({loaded:2,visibleTriangles:7000,hiddenTriangles:0,deferred:true});
  expect(assets.release).not.toHaveBeenCalled();
  stream.dispose();
 });
 it('prepares visible landing frontage while suspended and reuses it on the first grounded update',async()=>{
  const component='28d92b67-385a-53e7-b54b-8719b351a5bb',relief='90156544-1c76-53d4-b760-f328911fa823';
  const assets=fakeAssets();
  const world={spawn:vi.fn(()=>ok(42)),set:vi.fn(ok),despawn:vi.fn(ok)};
  const promotions=[];
  const control={request:{start:vi.fn(()=>true),finish:vi.fn()},
   promote(_readyAt,signal,install,focused){
    return new Promise(resolve=>promotions.push({signal,install,focused,resolve}));
   }};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'relief_3_0',guid:relief},{key:'component_3_0',guid:component}],
   size:32,halfExtent:0,enter:30,leave:45,concurrency:1
  },control);
  try{
   stream.prefetch({x:112,z:16});
   stream.suspend(true);
   stream.update(16,16,false);
   expect(control.request.start).toHaveBeenCalledExactlyOnceWith(true);
   expect(AssetGuid.format(assets.readMeshGeometry.mock.calls[0][0])).toBe(component);
   await vi.waitFor(()=>expect(promotions).toHaveLength(1));
   const queued=promotions[0];
   expect(queued.focused()).toBe(true);
   expect(queued.signal.aborted).toBe(false);
   queued.install();queued.resolve();await Promise.resolve();
   expect(stream.stats().loaded).toBe(1);
   stream.prefetch();
   stream.suspend(false);
   stream.update(112,16,true);
   expect(stream.stats().loaded).toBe(1);
   expect(queued.focused()).toBe(false);
   expect(world.set).not.toHaveBeenCalled();
   expect(world.despawn).not.toHaveBeenCalled();
   expect(assets.release).not.toHaveBeenCalled();
   expect(control.request.start).toHaveBeenLastCalledWith(false);
  }finally{
   stream.update(0,0,false);
   for(const promotion of promotions)promotion.resolve();
   stream.dispose();
  }
 });
 it('releases a focused read when a corrected landing target leaves its neighborhood',async()=>{
  let resolveRead;
  const assets=fakeAssets(()=>new Promise(resolve=>{resolveRead=resolve;}));
  const world={spawn:vi.fn(ok),despawn:vi.fn(ok)};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'detail_0_0',guid:'28d92b67-385a-53e7-b54b-8719b351a5bb'}],
   size:32,halfExtent:0,enter:30,leave:45,concurrency:1
  });
  const target={x:16,z:16};
  stream.prefetch(target);
  stream.suspend(true);
  stream.update(300,300,false);
  const signal=assets.readMeshGeometry.mock.calls[0][1].signal;
  expect(signal.aborted).toBe(false);
  target.x=300;target.z=300;
  stream.prefetch(target);
  stream.update(300,300,false);
  expect(signal.aborted).toBe(true);
  resolveRead(ok(geometry));await Promise.resolve();await Promise.resolve();
  expect(world.spawn).not.toHaveBeenCalled();
  expect(stream.stats().wanted).toBe(0);
  stream.dispose();
 });
 it('does not initiate optional architecture during fast flight and resumes at landing',async()=>{
  const assets=fakeAssets();
  const stream=streamStreetDetails({spawn:()=>ok(42),despawn:()=>ok()},assets,1,{
   entries:[{key:'component_0_0',guid:'28d92b67-385a-53e7-b54b-8719b351a5bb'}],
   bounds:{component_0_0:[0,0,0,32,50,32,1000]},
   size:32,halfExtent:16,enter:32,leave:40,concurrency:1
  });
  stream.update(16,16,true,true,{height:42,speed:15});
  expect(assets.readMeshGeometry).not.toHaveBeenCalled();
  stream.update(16,16,true,true);
  await Promise.resolve();await Promise.resolve();
  expect(assets.readMeshGeometry).toHaveBeenCalledTimes(1);
  expect(stream.stats()).toMatchObject({loaded:1,visibleTriangles:1000});
  stream.dispose();
 });
 it('keeps the existing survey mesh visible while changing graphics detail',async()=>{
  const full='28d92b67-385a-53e7-b54b-8719b351a5bb',compact='90156544-1c76-53d4-b760-f328911fa823';
  let finishCompact;
  const assets=fakeAssets(id=>AssetGuid.format(id)===compact
   ?new Promise(resolve=>{finishCompact=resolve;})
   :Promise.resolve(ok(geometry)));
  let handle=41;
  const world={spawn:vi.fn(()=>ok(++handle)),despawn:vi.fn(ok)};
  const stream=streamStreetDetails(world,assets,1,{
   entries:[{key:'survey_0_0',guid:full}],compact:{survey_0_0:{guid:compact}},
   size:32,halfExtent:0,enter:30,leave:45,concurrency:1
  });
  stream.update(16,16,true);await Promise.resolve();await Promise.resolve();
  stream.update(16,16,true,true);
  expect(stream.stats().loaded).toBe(1);expect(world.despawn).not.toHaveBeenCalled();
  finishCompact(ok(geometry));await Promise.resolve();await Promise.resolve();
  expect(world.despawn).toHaveBeenLastCalledWith(42);
  stream.update(16,16,true);await Promise.resolve();await Promise.resolve();
  expect(world.despawn).toHaveBeenLastCalledWith(43);
  expect(assets.readMeshGeometry.mock.calls.map(([id])=>AssetGuid.format(id))).toEqual([full,compact,full]);
  stream.dispose();
 });
 it('skips an oversized original survey in Flow and restores it in Standard',async()=>{
  const original=cells.find(cell=>cell.key==='survey_-1_-1');
  const assets=fakeAssets();
  const stream=streamStreetDetails({spawn:()=>ok(42),despawn:()=>ok()},assets,1);
  stream.update(-64,-64,true,true);
  expect(assets.readMeshGeometry).not.toHaveBeenCalled();
  expect(stream.stats().wanted).toBe(0);
  stream.update(-64,-64,true);
  await Promise.resolve();await Promise.resolve();
  expect(AssetGuid.format(assets.readMeshGeometry.mock.calls[0][0])).toBe(original.guid);
  expect(stream.stats().loaded).toBe(1);
  stream.dispose();
 });
 it('despawns installed entities and releases their meshes on disposal',async()=>{
  const assets=fakeAssets();
  const world={spawn:vi.fn(()=>({unwrap:()=>42})),despawn:vi.fn(()=>({unwrap(){}}))};
  const stream=streamStreetDetails(world,assets,1);const [,ix,iz]=cells[0].key.split('_').map(Number);
  stream.update(ix*128+64,iz*128+64,true);await Promise.resolve();await Promise.resolve();
  const installed=stream.stats().loaded;expect(installed).toBeGreaterThan(0);stream.dispose();
  expect(world.despawn).toHaveBeenCalledTimes(installed);expect(assets.release).toHaveBeenCalledTimes(installed);
 });
 it('releases the final runtime reference when a tile is retired',async()=>{
  const assets=new AssetRegistry();
  vi.spyOn(assets,'readMeshGeometry').mockResolvedValue(ok(geometry));
  const spawn=vi.fn(()=>ok(42));
  const stream=streamStreetDetails({spawn,despawn:()=>ok()},assets,1);
  const [,ix,iz]=cells[0].key.split('_').map(Number);
  stream.update(ix*128+64,iz*128+64,true);
  await Promise.resolve();await Promise.resolve();
  const handle=spawn.mock.calls[0]?.find(entry=>entry.data.assetHandle)?.data.assetHandle;
  expect(assets.validate(handle,'mesh').ok).toBe(true);
  stream.update(0,0,false);
  expect(assets.validate(handle,'mesh').ok).toBe(false);
  stream.dispose();assets.dispose();
 });
});

