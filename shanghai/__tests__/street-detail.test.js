import {describe,it,expect,vi} from 'vitest';
import {onFreightDeck,landings,nearestLift} from '../freight-deck.js';
import {architectureLayer,streamStreetDetails} from '../street-detail-stream.ts';
import cells from '../street-detail-map.json';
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
 it('limits concurrent loads and releases arrivals after the player leaves',async()=>{
  const completions=[];
  const assets=fakeAssets(()=>new Promise(resolve=>completions.push(resolve)));
  const world={spawn:vi.fn(),despawn:vi.fn()};
  const stream=streamStreetDetails(world,assets,1);
  const [,ix,iz]=cells[0].key.split('_').map(Number);
  stream.update(ix*128+64,iz*128+64,true);stream.update(ix*128+64,iz*128+64,true);
  expect(completions.length).toBeGreaterThan(0);expect(completions.length).toBeLessThanOrEqual(3);
  stream.update(0,0,false);for(const complete of completions)complete(ok(geometry));
  await Promise.resolve();await Promise.resolve();
  expect(world.spawn).not.toHaveBeenCalled();expect(assets.release.mock.calls.length).toBe(completions.length);
  expect(stream.stats()).toEqual({wanted:0,loaded:0,failures:0});stream.dispose();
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

