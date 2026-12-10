import {describe,it,expect,vi} from 'vitest';
import * as T from 'three';
import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetHandle,MeshAsset} from '@forgeax/engine/types';
import {Camera,Instances,MeshFilter,Visibility,VisibilityStateValue,PointLight,Points,PointSizeUnitsValue} from '@forgeax/engine/render';
import {Transform} from '@forgeax/engine/scene';
import {createNativeBridge,type LegacyNode,type LegacyMaterial,type ShaderContext} from '../bridge.ts';
import {identity,nativeTransform,projectGeometry,type GeometryLike} from '../bridge-geometry.ts';
import {deformTransferredGeometry} from '../deformations.ts';

const ok=<V,>(value:V)=>({ok:true as const,value,unwrap:()=>value});
function fixture(){
 let serial=1,nextHandle=100;
 const records=new Map<number,Map<unknown,unknown>>(),contents=new Map<number,unknown>(),resources=new Map<string,unknown>();
 const released:number[]=[],replaced:number[]=[];
 const world={
  spawn:(...components:{component:unknown;data:unknown}[])=>{const id=serial++;records.set(id,new Map(components.map(c=>[c.component,c.data])));return ok(id);},
  get:(entity:number,component:unknown)=>records.get(entity)?.has(component)?ok(records.get(entity)!.get(component)):{ok:false},
  set:(entity:number,component:unknown,value:object)=>{const record=records.get(entity);if(!record)throw Error('Missing entity '+entity);record.set(component,{...record.get(component) as object,...value});return ok(undefined);},
  addComponent:(entity:number,value:{component:unknown;data:unknown})=>{records.get(entity)!.set(value.component,value.data);return ok(undefined);},
  despawn:(entity:number)=>{if(!records.delete(entity))throw Error('Double despawn '+entity);return ok(undefined);},
  hasResource:(key:string)=>resources.has(key),getResource:(key:string)=>resources.get(key),insertResource:(key:string,value:unknown)=>resources.set(key,value),removeResource:(key:string)=>resources.delete(key),
 };
 const assets={create:(content:unknown)=>{const id=nextHandle++;contents.set(id,content);return ok(id);},
  replace:(id:number,content:unknown)=>{contents.set(id,content);replaced.push(id);return ok(undefined);},
  release:(id:number)=>{if(!contents.delete(id))throw Error('Double release '+id);released.push(id);return ok(undefined);},
 };
 return {world:world as unknown as World,assets:assets as unknown as AssetRegistry,records,contents,resources,released,replaced};
}
const node=(value:T.Object3D)=>value as unknown as LegacyNode;
const shape=(value:T.BufferGeometry)=>value as unknown as GeometryLike;
const camera=()=>{const c=new T.PerspectiveCamera(60,1.6,.1,500);c.position.set(0,1,6);c.lookAt(0,1,0);return c;};
function batches(records:Map<number,Map<unknown,unknown>>){return [...records.values()].filter(record=>record.has(Instances));}

describe('CPU Three to native render bridge',()=>{
 it('batches shared rigid geometry/material into native Instances and removes obsolete resources',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets),scene=new T.Scene(),geometry=new T.BoxGeometry(),material=new T.MeshStandardMaterial({color:'#456789'});
  const group=new T.Group();group.position.set(2,3,4);scene.add(group);
  const a=new T.Mesh(geometry,material),b=new T.Mesh(geometry,material);a.position.x=1;b.position.x=-1;group.add(a,b);
  bridge.sync(node(scene),node(camera()));expect(bridge.getStats().batches).toBe(1);expect(bridge.getStats().instances).toBe(2);
  const content=[...f.contents.values()].find(value=>(value as MeshAsset).kind==='mesh') as MeshAsset;
  expect(content.submeshes).toHaveLength(1);expect(content.indices).toHaveLength(36);
  const matrices=batches(f.records)[0]!.get(Instances) as {transforms:Float32Array};expect([...matrices.transforms.slice(12,15)]).toEqual([3,3,4]);expect([...matrices.transforms.slice(28,31)]).toEqual([1,3,4]);
  bridge.sync(node(scene),node(camera()));expect(f.replaced).toHaveLength(0);
  group.visible=false;bridge.sync(node(scene),node(camera()));expect(bridge.getStats().batches).toBe(0);expect(bridge.getStats().geometryAssets).toBe(0);
  bridge.dispose();expect(f.contents.size).toBe(0);expect(f.records.size).toBe(0);
 });
 it('composes dynamic instance matrices with the parent and updates mutable vertex buffers',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets),scene=new T.Scene(),geometry=new T.PlaneGeometry();
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),3);mesh.count=2;mesh.position.set(2,0,5);
  mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(3,0,1));mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(-1,2,0));scene.add(mesh);
  bridge.sync(node(scene),node(camera()));
  const transform=batches(f.records)[0]!.get(Instances) as {transforms:Float32Array};expect([...transform.transforms.slice(12,15)]).toEqual([5,0,6]);
  geometry.attributes.position!.setXYZ(0,-2,2,0);geometry.attributes.position!.needsUpdate=true;
  bridge.sync(node(scene),node(camera()));expect(f.replaced).toHaveLength(1);
  const data=[...f.contents.values()].find(c=>(c as MeshAsset).kind==='mesh') as MeshAsset;expect((data.attributes.position as Float32Array)[0]).toBe(-2);
  bridge.dispose();
 });
 it('preserves draw ranges, submesh slots and linear RGBA vertex colour',()=>{
  const geometry=new T.BoxGeometry();geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position!.count*3).fill(.4),3));
  geometry.setDrawRange(6,12);const projected=projectGeometry(shape(geometry),{mode:'standard',world:{elements:identity()},camera:{elements:identity()}})!;
  expect(projected.indices?.length).toBe(12);expect(projected.submeshes).toHaveLength(2);expect(projected.submeshes[0]!.materialSlot).toBe(1);expect(projected.submeshes[1]!.materialSlot).toBe(2);
  expect((projected.attributes.color as Float32Array)[3]).toBe(1);
 });
 it('bakes locked telegraph vertex expansion and slope, leaving material glyphs to native WGSL',()=>{
  const geometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),uniforms={dimensions:{value:new T.Vector4(8,.6,0,Math.PI/4)},shape:{value:2},slope:{value:.2}};
  const projected=projectGeometry(shape(geometry),{mode:'telegraph',uniforms,world:{elements:identity()},camera:{elements:identity()}})!;
  expect(projected.aabb![0]).toBeCloseTo(-.6);expect(projected.aabb![3]).toBeCloseTo(.6);expect(projected.aabb![2]).toBeCloseTo(0);expect(projected.aabb![5]).toBeCloseTo(8);expect(projected.aabb![4]).toBeCloseTo(1.6);
  expect((projected.attributes.uv as Float32Array)[0]).toBeCloseTo(-.6);expect((projected.attributes.uv as Float32Array)[1]).toBeCloseTo(0);
  expect(geometry.attributes.position!.getX(0)).toBe(-1);
 });
 it('expands camera-facing attack strokes in CPU space and preserves strength alpha',()=>{
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,0,0,1,0,0,1,0],3));
  geometry.setAttribute('heading',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));
  geometry.setAttribute('stroke',new T.Float32BufferAttribute([-1,.2,1,.2,-1,.2,1,.2],2));
  geometry.setAttribute('strength',new T.Float32BufferAttribute([.3,.3,.8,.8],1));geometry.setIndex([0,1,2,2,1,3]);
  const cam=new T.Matrix4().makeTranslation(0,0,6),projected=projectGeometry(shape(geometry),{mode:'stroke',world:{elements:identity()},camera:cam})!;
  expect(projected.aabb![3]!-projected.aabb![0]!).toBeCloseTo(.4);expect((projected.attributes.color as Float32Array)[3]).toBeCloseTo(.3);expect((projected.attributes.color as Float32Array)[11]).toBeCloseTo(.8);
  expect([...projected.attributes.uv as Float32Array]).toEqual([0,0,0,1,0,0,0,1]);
 });
 it('projects per-field data into native uv1 and vertexColor while keeping native Instances',()=>{
  const f=fixture(),resolver=vi.fn((_material:LegacyMaterial,_node:LegacyNode,_context:ShaderContext)=>({handle:999 as AssetHandle<'material'>})),bridge=createNativeBridge(f.world,f.assets,{resolveShaderMaterial:resolver});
  const scene=new T.Scene(),geometry=new T.CircleGeometry(1,8).rotateX(-Math.PI/2);
  geometry.setAttribute('fieldData',new T.InstancedBufferAttribute(new Float32Array([0,4,.2,1.4,1,8,.6,5.2]),4));
  const material=new T.ShaderMaterial({vertexShader:'attribute vec4 fieldData;'}),mesh=new T.InstancedMesh(geometry,material,2);mesh.setMatrixAt(0,new T.Matrix4());mesh.setMatrixAt(1,new T.Matrix4().makeScale(5.2,1,5.2));scene.add(mesh);
  bridge.sync(node(scene),node(camera()));expect(resolver.mock.calls[0]![2].geometryMode).toBe('field');expect(bridge.getStats().instances).toBe(2);
  const data=[...f.contents.values()].filter(v=>(v as MeshAsset).kind==='mesh') as MeshAsset[];expect(data).toHaveLength(2);
  expect([...data[0]!.attributes.uv1 as Float32Array].slice(0,2)).toEqual([0,4]);expect((data[1]!.attributes.color as Float32Array)[1]).toBeCloseTo(5.2);bridge.dispose();
 });
 it('routes shader materials explicitly and provides the custom CPU geometry callback',()=>{
  const f=fixture(),scene=new T.Scene(),mesh=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial());scene.add(mesh);
  const bridge=createNativeBridge(f.world,f.assets);expect(()=>bridge.sync(node(scene),node(camera()))).toThrow('native-shader-material-unresolved');bridge.dispose();
  const g=fixture(),custom=vi.fn((_m:LegacyMaterial,geometry:GeometryLike)=>{const copy=mesh.geometry.clone();copy.scale(2,1,1);return shape(copy);});
  const bridged=createNativeBridge(g.world,g.assets,{resolveShaderMaterial:()=>({handle:999 as AssetHandle<'material'>}),customDeformGeometry:custom});
  bridged.sync(node(scene),node(camera()));expect(custom).toHaveBeenCalled();const content=[...g.contents.values()].find(v=>(v as MeshAsset).kind==='mesh') as MeshAsset;expect(content.aabb![3]!-content.aabb![0]!).toBeCloseTo(2);bridged.dispose();
 });
 it('converts Points to native point-list with world or pixel size units',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets),scene=new T.Scene();
  const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,1,0],3));
  const material=new T.PointsMaterial({size:5,sizeAttenuation:false});scene.add(new T.Points(geometry,material));bridge.sync(node(scene),node(camera()));
  const record=batches(f.records)[0]!,points=record.get(Points) as {size:number;sizeUnits:number};expect(points.size).toBe(5);expect(points.sizeUnits).toBe(PointSizeUnitsValue.pixels);
  const data=f.contents.get((record.get(MeshFilter) as {assetHandle:number}).assetHandle) as MeshAsset;expect(data.submeshes[0]!.topology).toBe('point-list');bridge.dispose();
 });
 it('suspends native actors, meshes and lights and restores the original active camera',()=>{
  const f=fixture(),syncActor=vi.fn(),releaseActor=vi.fn();f.resources.set('ActiveCamera',{entity:77});
  const bridge=createNativeBridge(f.world,f.assets,{actors:{syncActor,releaseActor}}),scene=new T.Scene(),actor=new T.Group();actor.userData.nativeActor={key:'test'};
  const original=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());original.userData.nativeActorNode='';actor.add(original);
  // A runtime attachment is not part of the imported native hierarchy.
  actor.add(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()));scene.add(actor,new T.PointLight(0xffffff,3,10));
  bridge.sync(node(scene),node(camera()));expect(syncActor).toHaveBeenCalledTimes(1);expect(bridge.getStats().instances).toBe(1);
  expect(f.resources.get('ActiveCamera')).toEqual({entity:bridge.cameraEntity});bridge.suspend();expect(releaseActor).toHaveBeenCalledTimes(1);expect(f.resources.get('ActiveCamera')).toEqual({entity:77});
  expect(batches(f.records).every(r=>(r.get(Visibility) as {state:number}).state===VisibilityStateValue.hidden)).toBe(true);
  expect([...f.records.values()].filter(r=>r.has(PointLight)).every(r=>(r.get(PointLight) as {intensity:number}).intensity===0)).toBe(true);
  bridge.sync(node(scene),node(camera()));expect(syncActor).toHaveBeenCalledTimes(1);
  bridge.setActive(true);bridge.sync(node(scene),node(camera()));expect(syncActor).toHaveBeenCalledTimes(2);bridge.dispose();expect(f.resources.get('ActiveCamera')).toEqual({entity:77});expect(f.contents.size).toBe(0);
 });
 it('maps preloaded native texture handles and never fetches static images itself',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets),fetch=vi.spyOn(globalThis,'fetch');
  expect(bridge.resolveTexture({userData:{nativeTextureHandle:901},offset:{x:.2,y:.3},repeat:{x:2,y:3}})).toEqual({texture:901,coordinates:{set:0,transform:{offset:[.2,.3],scale:[2,3],rotation:0}}});
  expect(()=>bridge.resolveTexture({userData:{nativeTextureGuid:'missing'}})).toThrow('native-texture-not-preloaded');expect(fetch).not.toHaveBeenCalled();fetch.mockRestore();bridge.dispose();
 });
 it('creates and updates procedural DataTextures through owned native texture and sampler handles',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets),scene=new T.Scene(),bytes=new Uint8Array([10,0,0,255,20,0,0,255,30,0,0,255,40,0,0,255]);
  const texture=new T.DataTexture(bytes,2,2);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=T.RepeatWrapping;texture.flipY=true;texture.needsUpdate=true;
  const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:texture}));scene.add(mesh);bridge.sync(node(scene),node(camera()));
  const entry=[...f.contents.entries()].find(([,value])=>(value as {kind:string}).kind==='texture')!,data=entry[1] as {data:Uint8Array;colorSpace:string;mips:{kind:string}};
  expect(data.data[0]).toBe(30);expect(data.colorSpace).toBe('srgb');expect(data.mips.kind).toBe('generate');expect(bridge.getStats().dataTextures).toBe(1);expect(bridge.getStats().samplers).toBe(1);
  bytes[8]=99;expect(data.data[0]).toBe(30);texture.needsUpdate=true;bridge.sync(node(scene),node(camera()));
  expect((f.contents.get(entry[0]) as {data:Uint8Array}).data[0]).toBe(99);expect(f.replaced).toContain(entry[0]);
  scene.remove(mesh);bridge.sync(node(scene),node(camera()));expect(f.contents.size).toBe(0);bridge.dispose();expect(new Set(f.released).size).toBe(f.released.length);
 });
 it('flattens shader-authored InstancedBufferGeometry into one native mesh draw with distinct instance channels',()=>{
  const f=fixture(),bridge=createNativeBridge(f.world,f.assets,{resolveShaderMaterial:()=>({handle:999 as AssetHandle<'material'>}),customDeformGeometry:deformTransferredGeometry}),scene=new T.Scene();
  const geometry=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry();geometry.setIndex(plane.index);
  for(const [name,attribute]of Object.entries(plane.attributes))geometry.setAttribute(name,attribute);geometry.instanceCount=2;
  geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array([0,1,-5,0,4,1,-5,0]),4));
  geometry.setAttribute('cloud',new T.InstancedBufferAttribute(new Float32Array([1,1,0,1,1,2]),3));
  const material=new T.ShaderMaterial({vertexShader:'attribute vec4 origin;attribute vec3 cloud;',uniforms:{uTime:{value:0},uAnchor:{value:new T.Vector3()}}});scene.add(new T.Mesh(geometry,material));
  bridge.sync(node(scene),node(camera()));expect(bridge.getStats().batches).toBe(1);expect(bridge.getStats().instances).toBe(1);
  const data=[...f.contents.values()].find(value=>(value as MeshAsset).kind==='mesh') as MeshAsset;
  expect((data.attributes.position as Float32Array).length).toBe(24);expect(data.indices?.length).toBe(12);expect(data.submeshes).toHaveLength(1);
  expect((data.attributes.uv1 as Float32Array)[0]).toBe(0);expect((data.attributes.uv1 as Float32Array)[8]).toBe(2);bridge.dispose();expect(f.contents.size).toBe(0);
 });
 it('decomposes mirrored world transforms without losing authored shear',()=>{
  const matrix=new T.Matrix4().compose(new T.Vector3(3,4,5),new T.Quaternion().setFromEuler(new T.Euler(.2,.4,.1)),new T.Vector3(-2,3,4));
  const data=nativeTransform(matrix),rotation=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(...data.quat));
  expect(data.pos).toEqual([3,4,5]);expect(data.scale[0]).toBeCloseTo(-2);expect(data.scale[1]).toBeCloseTo(3);expect(data.scale[2]).toBeCloseTo(4);
  const reconstructed=new T.Matrix4().compose(new T.Vector3(...data.pos),new T.Quaternion().setFromRotationMatrix(rotation),new T.Vector3(...data.scale));
  matrix.elements.forEach((value,index)=>expect(reconstructed.elements[index]).toBeCloseTo(value));
 });
});
