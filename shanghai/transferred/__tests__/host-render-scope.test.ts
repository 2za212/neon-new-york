import {describe,it,expect} from 'vitest';
import {World} from '@forgeax/engine/ecs';
import {MeshRenderer,Visibility,VisibilityStateValue,DirectionalLight,PointLight,SpotLight,Skylight,Fog,FogModeValue,SkyboxBackground} from '@forgeax/engine/render';
import {createHostRenderScope} from '../host-render-scope.ts';

describe('host city render scope using a real ECS World',()=>{
 it('restores visible/hidden/inherited meshes and removes only Visibility fields it added',()=>{
  const world=new World(),scope=createHostRenderScope(world);
  const absent=world.spawn({component:MeshRenderer,data:{materials:[]}}).unwrap();
  const shown=world.spawn({component:MeshRenderer,data:{}},{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
  const hidden=world.spawn({component:MeshRenderer,data:{}},{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
  const inherited=world.spawn({component:MeshRenderer,data:{}},{component:Visibility,data:{state:VisibilityStateValue.inherited}}).unwrap();
  scope.setActive(true);
  for(const entity of [absent,shown,hidden,inherited])expect(world.get(entity,Visibility).unwrap().state).toBe(VisibilityStateValue.hidden);
  // Encounter draws created after parking the host are not mistaken for city draws.
  const encounter=world.spawn({component:MeshRenderer,data:{}}).unwrap();scope.setActive(true);expect(world.get(encounter,Visibility).ok).toBe(false);
  scope.setActive(false);expect(world.get(absent,Visibility).ok).toBe(false);expect(world.get(encounter,Visibility).ok).toBe(false);
  expect(world.get(shown,Visibility).unwrap().state).toBe(VisibilityStateValue.visible);expect(world.get(hidden,Visibility).unwrap().state).toBe(VisibilityStateValue.hidden);
  expect(world.get(inherited,Visibility).unwrap().state).toBe(VisibilityStateValue.inherited);scope.dispose();world.despawnAll().unwrap();
 });
 it('parks and restores each native light schema with its exact original intensity',()=>{
  const world=new World(),scope=createHostRenderScope(world);
  const directional=world.spawn({component:DirectionalLight,data:{direction:[0,-1,0],intensity:2.5}}).unwrap();
  const point=world.spawn({component:PointLight,data:{range:12,intensity:27}}).unwrap();
  const spot=world.spawn({component:SpotLight,data:{direction:[0,-1,0],range:18,intensity:9.25,outerConeDeg:24}}).unwrap();
  const sky=world.spawn({component:Skylight,data:{intensity:.75,groundColor:[.1,.2,.3]}}).unwrap();
  scope.setActive(true);expect(world.get(directional,DirectionalLight).unwrap().intensity).toBe(0);expect(world.get(point,PointLight).unwrap().intensity).toBe(0);
  expect(world.get(spot,SpotLight).unwrap().intensity).toBe(0);expect(world.get(sky,Skylight).ok).toBe(false);
  scope.setActive(false);expect(world.get(directional,DirectionalLight).unwrap().intensity).toBe(2.5);expect(world.get(point,PointLight).unwrap().intensity).toBe(27);
  expect(world.get(spot,SpotLight).unwrap().intensity).toBe(9.25);expect(world.get(spot,SpotLight).unwrap().outerConeDeg).toBe(24);expect(world.get(sky,Skylight).unwrap().intensity).toBe(.75);
  scope.dispose();world.despawnAll().unwrap();
 });
 it('disables linear and exponential fog and restores sky component rotation without losing data',()=>{
  const world=new World(),scope=createHostRenderScope(world);
  const linear=world.spawn({component:Fog,data:{mode:FogModeValue.linear,near:15,far:80,density:.02,maxOpacity:.7,color:[.1,.2,.3]}}).unwrap();
  const exponential=world.spawn({component:Fog,data:{mode:FogModeValue.exp2,density:.03,maxOpacity:.6}}).unwrap();
  const sky=world.spawn({component:SkyboxBackground,data:{rotation:[0,.25,0,.9682458]}}).unwrap();
  scope.setActive(true);expect(world.get(sky,SkyboxBackground).ok).toBe(false);
  expect(world.get(linear,Fog).ok).toBe(false);expect(world.get(exponential,Fog).ok).toBe(false);
  const encounter=world.spawn({component:Fog,data:{density:.15,color:[1,0,1]}}).unwrap();
  expect(Array.from(world.query({read:[Fog]}).unwrap(),row=>row.entity)).toEqual([encounter]);
  world.despawn(encounter).unwrap();
  scope.setActive(false);expect(world.get(linear,Fog).unwrap().maxOpacity).toBeCloseTo(.7);expect(world.get(linear,Fog).unwrap().density).toBeCloseTo(.02);
  expect(world.get(linear,Fog).unwrap().near).toBe(15);expect(world.get(linear,Fog).unwrap().far).toBe(80);expect(world.get(exponential,Fog).unwrap().density).toBeCloseTo(.03);
  expect(Array.from(world.get(linear,Fog).unwrap().color)).toEqual([expect.closeTo(.1),expect.closeTo(.2),expect.closeTo(.3)]);
  const restored=world.get(sky,SkyboxBackground).unwrap();expect(restored.rotation[1]).toBeCloseTo(.25);expect(restored.rotation[3]).toBeCloseTo(.9682458);
  scope.dispose();world.despawnAll().unwrap();
 });
 it('skips host entities despawned during the encounter and supports idempotent disposal',()=>{
  const world=new World(),scope=createHostRenderScope(world);
  const sky=world.spawn({component:SkyboxBackground,data:{}}).unwrap(),mesh=world.spawn({component:MeshRenderer,data:{}}).unwrap();
  const fog=world.spawn({component:Fog,data:{}}).unwrap(),light=world.spawn({component:PointLight,data:{intensity:3}}).unwrap();
  scope.setActive(true);for(const entity of [sky,mesh,fog,light])world.despawn(entity).unwrap();
  const encounter=world.spawn({component:MeshRenderer,data:{}}).unwrap();
  expect(()=>scope.dispose()).not.toThrow();expect(()=>scope.dispose()).not.toThrow();expect(()=>scope.setActive(false)).not.toThrow();
  expect(scope.active).toBe(false);expect(world.inspect().entityCount).toBe(1);expect(world.get(encounter,SkyboxBackground).ok).toBe(false);expect(world.get(encounter,Visibility).ok).toBe(false);
  world.despawnAll().unwrap();
 });
});
