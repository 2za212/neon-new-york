import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {World} from '@forgeax/engine/ecs';
import {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {DirectionalLight,PointLight,SpotLight,Skylight} from '@forgeax/engine/render';
import {createNativeBridge,type LegacyNode} from '../bridge.ts';

const node=(value:T.Object3D)=>value as unknown as LegacyNode;
const suns=(world:World)=>Array.from(world.query({read:[DirectionalLight]}).unwrap(),row=>row.entity);
function fixture(){const assets=new AssetRegistry(),world=new World({assets});return {world,assets};}
function view(){const value=new T.PerspectiveCamera(60,1.6,.05,300);value.position.set(0,2,6);return value;}
function sunScene(intensity:number){const scene=new T.Scene(),sun=new T.DirectionalLight('#ffffff',intensity);sun.position.set(2,6,3);scene.add(sun);return {scene,sun};}

describe('native directional selector lifecycle',()=>{
 it('has fill during loading, reuses that slot on entry and releases it on cancellation',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),{scene}=sunScene(1),camera=view();
  const skies=()=>Array.from(world.query({read:[Skylight]}).unwrap(),row=>row.entity);
  bridge.beginHandoff();bridge.beginHandoff();expect(skies()).toHaveLength(1);
  bridge.endScene();expect(skies()).toHaveLength(0);
  bridge.beginHandoff();const id=skies()[0]!;
  scene.add(new T.AmbientLight('#ffffff',2));bridge.sync(node(scene),node(camera));
  expect(skies()).toEqual([id]);expect(world.get(id,Skylight).unwrap().intensity).toBeCloseTo(2/Math.PI);
  bridge.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
 it('keeps one shadow key, folds a second sun into fill and removes the fill when hidden',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),{scene,sun}=sunScene(1.38),camera=view();
  const key=new T.DirectionalLight('#ffcd92',2.7);key.castShadow=true;scene.add(key);
  const skies=()=>Array.from(world.query({read:[Skylight]}).unwrap(),row=>row.entity);
  bridge.sync(node(scene),node(camera));expect(suns(world)).toHaveLength(1);
  expect(world.get(suns(world)[0]!,DirectionalLight).unwrap().intensity).toBeCloseTo(2.7);
  expect(skies()).toHaveLength(1);
  expect(world.get(skies()[0]!,Skylight).unwrap().intensity).toBeCloseTo(1.38*.14/Math.PI);
  key.visible=false;bridge.sync(node(scene),node(camera));
  expect(suns(world)).toHaveLength(1);expect(skies()).toHaveLength(0);
  expect(world.get(suns(world)[0]!,DirectionalLight).unwrap().intensity).toBeCloseTo(1.38);
  sun.visible=false;bridge.sync(node(scene),node(camera));expect(suns(world)).toHaveLength(0);
  bridge.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
 it('removes a suspended directional component and re-adds it while retaining point and spot caches',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),{scene}=sunScene(2.5),camera=view();
  scene.add(new T.PointLight('#ffffff',3,10),new T.SpotLight('#ffffff',4,12));
  bridge.sync(node(scene),node(camera));const original=suns(world)[0]!;expect(suns(world)).toHaveLength(1);
  bridge.suspend();expect(suns(world)).toHaveLength(0);expect(world.get(original,DirectionalLight).ok).toBe(false);
  const points=Array.from(world.query({read:[PointLight]}).unwrap(),row=>row.entity),spots=Array.from(world.query({read:[SpotLight]}).unwrap(),row=>row.entity);
  expect(points).toHaveLength(1);expect(spots).toHaveLength(1);expect(world.get(points[0]!,PointLight).unwrap().intensity).toBe(0);expect(world.get(spots[0]!,SpotLight).unwrap().intensity).toBe(0);
  bridge.setActive(true);bridge.sync(node(scene),node(camera));expect(suns(world)).toEqual([original]);expect(world.get(original,DirectionalLight).unwrap().intensity).toBe(2.5);
  bridge.dispose();bridge.dispose();expect(suns(world)).toHaveLength(0);expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
 it('never leaves zero-intensity directional owners when independent scene bridges take turns',()=>{
  const {world,assets}=fixture(),a=createNativeBridge(world,assets),b=createNativeBridge(world,assets),one=sunScene(2),two=sunScene(3),camera=view();
  a.sync(node(one.scene),node(camera));expect(suns(world)).toHaveLength(1);a.suspend();expect(suns(world)).toHaveLength(0);
  b.sync(node(two.scene),node(camera));expect(suns(world)).toHaveLength(1);expect(world.get(suns(world)[0]!,DirectionalLight).unwrap().intensity).toBe(3);
  b.suspend();expect(suns(world)).toHaveLength(0);a.setActive(true);a.sync(node(one.scene),node(camera));expect(suns(world)).toHaveLength(1);
  a.dispose();b.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
 it('despawns unused sun entities after direct world switches and does not retain old selectors',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),one=sunScene(2),two=sunScene(4),camera=view();
  bridge.sync(node(one.scene),node(camera));const previous=suns(world)[0]!;
  bridge.sync(node(two.scene),node(camera));expect(suns(world)).toHaveLength(1);expect(world.get(previous,DirectionalLight).ok).toBe(false);
  expect(world.get(suns(world)[0]!,DirectionalLight).unwrap().intensity).toBe(4);
  bridge.sync(node(new T.Scene()),node(camera));expect(suns(world)).toHaveLength(0);bridge.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
 it('removes invisible and zero-intensity directional components until their source contributes again',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),{scene,sun}=sunScene(2),camera=view();
  bridge.sync(node(scene),node(camera));sun.visible=false;bridge.sync(node(scene),node(camera));expect(suns(world)).toHaveLength(0);
  sun.visible=true;sun.intensity=0;bridge.sync(node(scene),node(camera));expect(suns(world)).toHaveLength(0);
  sun.intensity=5;bridge.sync(node(scene),node(camera));expect(suns(world)).toHaveLength(1);expect(world.get(suns(world)[0]!,DirectionalLight).unwrap().intensity).toBe(5);
  bridge.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
 });
});
