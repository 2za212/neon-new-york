import {expect,it} from 'vitest';
import * as T from 'three';
import {Instances,Points,PointSizeUnitsValue} from '@forgeax/engine/render';
import type {World} from '@forgeax/engine/ecs';
import type {AssetRegistry,MeshRange} from '@forgeax/engine/assets-runtime';
import type {AssetHandle,MeshAsset} from '@forgeax/engine/types';
import {createNativeBridge,type LegacyNode} from '../bridge.ts';
import {deformTransferredGeometry} from '../deformations.ts';

function fixture(deformer=deformTransferredGeometry){
 const ok=<T,>(value:T)=>({ok:true,value,unwrap:()=>value});
 let id=0,replaced=0;
 const writes:Float32Array[]=[],updates:MeshRange[][]=[];
 const pointSettings=new Map<number,{size:number;sizeUnits:number}>();
 const world={spawn:()=>ok(++id),getResource:()=>undefined,hasResource:()=>false,despawn:()=>ok(undefined),
  get:(entity:number,component:unknown)=>({ok:component===Points&&pointSettings.has(entity)}),
  addComponent:(entity:number,entry:{component:unknown;data:{size:number;sizeUnits:number}})=>{
   if(entry.component===Points)pointSettings.set(entity,entry.data);return ok(undefined);
  },
  set:(entity:number,component:unknown,data:{transforms:Float32Array;size:number;sizeUnits:number})=>{
   if(component===Points)pointSettings.set(entity,data);
   if(component===Instances)writes.push(data.transforms);return ok(undefined);
  }};
 const built:MeshAsset[]=[];
 const assets={create:(value:MeshAsset)=>{if(value.kind==='mesh')built.push(value);return ok(++id);},replace:()=>ok(++replaced),release:()=>ok(undefined),
  writeRange:(_:number,ranges:MeshRange[])=>{updates.push([...ranges]);return ok(undefined);}};
 const bridge=createNativeBridge(world as unknown as World,assets as unknown as AssetRegistry,{
  activateCamera:false,lights:false,fog:false,customDeformGeometry:deformer,
  resolveShaderMaterial:()=>({handle:500 as AssetHandle<'material'>}),
 });
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const sync=()=>bridge.sync(scene as unknown as LegacyNode,camera as unknown as LegacyNode);
 return {scene,camera,bridge,sync,writes,updates,built,pointSettings,replaced:()=>replaced};
}

it('keeps both corners of a damage number in place while bringing it ahead of translucent sleeves',()=>{
 const f=fixture(),sprite=new T.Sprite(new T.SpriteMaterial({depthTest:false,depthWrite:false}));
 sprite.position.set(5,14,-53);sprite.scale.set(7,5,1);sprite.center.set(.36,.61);
 f.camera.position.set(3,5,4);f.camera.lookAt(2,12,-56);
 f.scene.add(sprite);f.sync();
 sprite.userData.nativeOverlay=true;f.sync();
 const [world,front]=f.writes.map(values=>new T.Matrix4().fromArray(values));
 for(const sign of [-.5,.5]){
  const view=(m:T.Matrix4)=>new T.Vector3(sign,sign,0).applyMatrix4(m).project(f.camera);
  const a=view(world!),b=view(front!);
  expect(b.z).toBeLessThan(a.z);
  expect(b.x).toBeCloseTo(a.x,5);expect(b.y).toBeCloseTo(a.y,5);
 }
 expect(sprite.position.z).toBe(-53);
 f.bridge.dispose();
});

it('prepares pooled edges without a draw, reuses them between cuts, and releases on removal',()=>{
 const f=fixture(),node=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),3);
 node.userData.nativeKeepGeometry=true;
 node.visible=false;node.count=0;f.scene.add(node);f.sync();
 expect(f.bridge.getStats()).toMatchObject({geometryAssets:1,batches:0,instances:0,materialAssets:0});
 expect(f.writes).toHaveLength(0);
 for(let i=0;i<3;i++){
  node.visible=true;node.count=1;f.sync();
  expect(f.bridge.getStats()).toMatchObject({geometryAssets:1,batches:1,instances:1});
  node.count=0;f.sync();
  expect(f.bridge.getStats()).toMatchObject({geometryAssets:1,batches:0,instances:0});
 }
 expect(f.built).toHaveLength(1);
 f.scene.remove(node);f.sync();
 expect(f.bridge.getStats().geometryAssets).toBe(0);
 f.scene.add(node);f.sync();
 expect(f.built).toHaveLength(2);
 f.bridge.endScene();
 expect(f.bridge.getStats().geometryAssets).toBe(0);
 f.bridge.dispose();
});

it.each(['jade','stone'])('resolves a rigid %s mesh once per frame while preserving active slots and edits',kind=>{
 const f=fixture(),geometry=new T.BoxGeometry(),material=kind==='jade'?new T.ShaderMaterial():new T.MeshBasicMaterial();
 const mesh=new T.InstancedMesh(geometry,material,512);
 let reads=0;
 const uuid=geometry.uuid;
 Object.defineProperty(geometry,'uuid',{get(){reads++;return uuid;}});
 mesh.setMatrixAt(0,new T.Matrix4().makeScale(0,0,0));
 mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(1,0,0));
 mesh.position.set(3,4,5);f.scene.add(mesh);
 f.sync();
 reads=0;
 f.sync();
 expect(reads).toBe(1);
 expect(f.writes.length).toBe(1);
 expect(f.writes[0]).toHaveLength(511*16);
 expect(f.writes[0]!.slice(12,15)).toEqual(new Float32Array([4,4,5]));
 geometry.attributes.position!.needsUpdate=true;
 mesh.position.z=7;
 mesh.count=2;
 mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(2,0,1));
 f.sync();
 expect(f.replaced()).toBe(1);
 expect(f.writes[1]!).toHaveLength(16);
 expect(f.writes[1]!.slice(12,15)).toEqual(new Float32Array([5,4,8]));
 mesh.count=1;f.sync();
 expect(f.bridge.getStats().batches).toBe(0);
 f.bridge.dispose();
});

it('does not reuse a draw across custom instance-indexed deformations',()=>{
 const slots:number[]=[];
 const f=fixture((material,geometry,node,camera,context)=>{
  slots.push(context!.instanceIndex!);
  return deformTransferredGeometry(material,geometry,node,camera,context);
 });
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),3);
 mesh.setMatrixAt(1,new T.Matrix4().makeScale(0,0,0));
 f.scene.add(mesh);f.sync();
 expect(slots).toEqual([0,2]);
 expect(f.writes[0]).toHaveLength(32);
 f.bridge.dispose();
});

it.each(['clouds','cinders'])('streams only moving positions of %s, identical to rebuilding the complete mesh',kind=>{
 const f=fixture(),reference=fixture();
 const geometry=new T.InstancedBufferGeometry(),base=kind==='clouds'?new T.PlaneGeometry():new T.BoxGeometry();
 // As authored by createRisingCinders, only position and normal are bound.
 if(kind==='cinders')base.deleteAttribute('uv');
 geometry.setIndex(base.index);
 for(const [key,attribute]of Object.entries(base.attributes))geometry.setAttribute(key,attribute);
 geometry.instanceCount=2;
 const seed=new T.InstancedBufferAttribute(new Float32Array([.2,.4,.3,.2,.4,.1,.4,.8]),4);
 geometry.setAttribute(kind==='clouds'?'origin':'seed',seed);
 if(kind==='clouds')geometry.setAttribute('cloud',new T.InstancedBufferAttribute(new Float32Array([1,1,0,1,2,2]),3));
 const uniforms={uTime:{value:0},uRift:{value:new T.Vector3(1,1,.5)},uAnchor:{value:new T.Vector3(0,0,-4)}};
 const material=new T.ShaderMaterial({uniforms,vertexShader:kind==='clouds'?'attribute vec4 origin;attribute vec3 cloud;':'vec3 span=vec3(42.,19.,42.);'});
 f.scene.add(new T.Mesh(geometry,material));reference.scene.add(new T.Mesh(geometry,material));
 f.sync();uniforms.uTime.value=1;uniforms.uRift.value.x=3;
 f.sync();reference.sync();
 expect(f.replaced()).toBe(0);
 expect(f.updates).toHaveLength(1);
 expect(f.updates[0]).toHaveLength(1);
 expect(f.updates[0]![0]).toEqual({attribute:'position',first:0,values:reference.built[0]!.attributes.position});
 expect(f.built[0]!.attributes.position).not.toEqual(reference.built[0]!.attributes.position);
 for(const key of ['uv','uv1','color','normal','tangent'] as const)
  expect(f.built[0]!.attributes[key]).toEqual(reference.built[0]!.attributes[key]);
 seed.needsUpdate=true;f.sync();expect(f.replaced()).toBe(1);
 geometry.instanceCount=1;f.sync();expect(f.replaced()).toBe(2);
 if(kind==='cinders'){
  geometry.setAttribute('uv',new T.BoxGeometry().getAttribute('uv'));
  f.sync();f.sync();
  expect(f.replaced()).toBe(4);
 }
 f.bridge.dispose();reference.bridge.dispose();
});

it('streams fixed world-space sparks and keeps their size, tint and clipping independent',()=>{
 const f=fixture(),geometry=new T.BufferGeometry();
 const position=new T.Float32BufferAttribute([10,5,2,4,2,8],3);
 const colors=new T.Float32BufferAttribute([1,.5,0,0,.5,1],3);
 geometry.setAttribute('position',position);geometry.setAttribute('color',colors);
 const material=new T.PointsMaterial({size:.055,vertexColors:true,transparent:true});
 const sparks=new T.Points(geometry,material);
 sparks.userData.nativeWorldSpace=true;f.scene.add(sparks);f.sync();
 expect(f.built).toHaveLength(1);
 expect([...f.pointSettings.values()][0]!.sizeUnits).toBe(PointSizeUnitsValue.world);
 sparks.position.set(3,2,1);position.setXYZ(1,6,4,3);position.needsUpdate=true;
 material.sizeAttenuation=false;material.size=4;f.sync();
 expect(f.replaced()).toBe(0);
 expect(f.updates[0]).toEqual([{attribute:'position',first:0,values:new Float32Array([7,3,1,3,2,2])}]);
 expect([...f.pointSettings.values()][0]).toMatchObject({size:4,sizeUnits:PointSizeUnitsValue.pixels});
 colors.setXYZ(0,0,1,0);colors.needsUpdate=true;f.sync();
 expect(f.updates[1]).toEqual([{attribute:'color',first:0,values:new Float32Array([0,1,0,1,0,.5,1,1])}]);
 expect(f.replaced()).toBe(0);
 material.opacity=.6;material.color.set(0x8899ff);f.sync();
 expect(f.updates).toHaveLength(2);
 expect(f.replaced()).toBe(1);
 geometry.setDrawRange(0,1);f.sync();
 expect(f.replaced()).toBe(2);
 f.bridge.dispose();
});
