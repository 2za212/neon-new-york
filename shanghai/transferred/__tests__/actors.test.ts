import {describe,it,expect,vi} from 'vitest';
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {Transform,Children,Name} from '@forgeax/engine/scene';
import {AnimationTargetId} from '@forgeax/engine/animation';
import {MeshFilter,MeshRenderer,Visibility,VisibilityStateValue} from '@forgeax/engine/render';
import type {AnimationTargetIdValue,AssetHandle} from '@forgeax/engine/types';
import {Skin} from '@forgeax/engine/skinning';
import type {World} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {createNativeActorLoader,nativeClipToThree,normaliseActorPath} from '../actors.ts';

vi.mock('@forgeax/engine/scene',async original=>{
 const actual=await original<typeof import('@forgeax/engine/scene')>();
 return {...actual,worldDespawnScene:(world:{removeTree:(root:number)=>void},root:number)=>{world.removeTree(root);return {unwrap(){}};}};
});
const ok=<T,>(value:T)=>({ok:true,value,unwrap:()=>value});

function fixture(){
 let serial=1,handle=100;
 const records=new Map<number,Map<unknown,unknown>>(),resources=new Map<number,{kind:string;payload?:unknown}>();
 const make=(data:[unknown,unknown][])=>{const id=serial++;records.set(id,new Map(data));return id;};
 const world={
  get:(entity:number,component:unknown)=>records.get(entity)?.has(component)?ok(records.get(entity)!.get(component)):{ok:false},
  set:(entity:number,component:unknown,data:Record<string,unknown>)=>{const record=records.get(entity)!;record.set(component,{...record.get(component) as object,...data});return ok(undefined);},
  addComponent:(entity:number,{component,data}:{component:unknown;data:unknown})=>{records.get(entity)!.set(component,data);return ok(undefined);},
  removeTree:(root:number)=>{const visit=(entity:number)=>{for(const child of (records.get(entity)?.get(Children) as {entities:number[]}|undefined)?.entities??[])visit(child);records.delete(entity);};visit(root);},
 };
 const nativeClip={kind:'animation-clip',duration:1,channels:[{targetId:'joint',property:'rotation',sampler:{input:new Float32Array([0,1]),output:new Float32Array([0,0,0,1,0,Math.SQRT1_2,0,Math.SQRT1_2]),interpolation:'LINEAR'}}]};
 const assets={
  load:async(_guid:string,kind:string)=>{const id=handle++;resources.set(id,{kind});return ok(id);},
  release:vi.fn(()=>ok(undefined)),
  create:vi.fn((payload:{kind:string})=>{const id=handle++;resources.set(id,{kind:payload.kind,payload});return ok(id);}),
  replace:vi.fn((id:number,payload:{kind:string})=>{resources.set(id,{kind:payload.kind,payload});return ok(undefined);}),
  read:(id:number)=>{
   if(resources.get(id)?.payload)return ok(resources.get(id)!.payload);
   const kind=resources.get(id)?.kind;
   if(id===900)return ok({kind:'mesh',attributes:{position:new Float32Array([0,0,0,1,0,0,0,1,0]),skinIndex:new Uint16Array(12),skinWeight:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0])},indices:new Uint16Array([0,1,2]),submeshes:[{indexOffset:0,indexCount:3,materialSlot:0}]});
   if(id===901)return ok({kind:'skeleton',jointCount:1,inverseBindMatrices:new Float32Array(new T.Matrix4().elements)});
   if(id===902)return ok({kind:'material',values:{baseColor:[.5,.5,.5,1],baseColorTexture:{texture:903}}});
   if(id===903)return ok({kind:'texture',data:new Uint8Array(16).fill(255),shape:{viewDimension:'2d',extent:{width:2,height:2}},format:'rgba8unorm',colorSpace:'srgb'});
   if(kind==='animation-clip')return ok(nativeClip);
   throw Error('Unexpected fake asset read '+id);
  },
  instantiate:()=>{
   const transform=()=>({pos:[0,0,0],quat:[0,0,0,1],scale:[1,1,1]});
   const root=make([[Transform,transform()]]),mesh=make([[Transform,transform()],[Name,{value:'ActorMesh'}],[MeshFilter,{assetHandle:900}],[MeshRenderer,{materials:[902]}]]);
   const bone=make([[Transform,transform()],[Name,{value:'root'}],[AnimationTargetId,{value:'joint'}]]);
   records.get(root)!.set(Children,{entities:[mesh]});records.get(mesh)!.set(Children,{entities:[bone]});records.get(mesh)!.set(Skin,{skeleton:901,joints:[bone]});return ok(root);
  },
 };
 return {world:world as unknown as World,assets:assets as unknown as AssetRegistry,records,resources};
}

describe('native actor migration',()=>{
 it('converts rotation/translation clips without sharing mutable sampler arrays',()=>{
  const input=new Float32Array([0,1]),output=new Float32Array([0,0,0,0,2,0]);
  const clip=nativeClipToThree({kind:'animation-clip',duration:1,channels:[{targetId:'arm' as AnimationTargetIdValue,property:'translation',sampler:{input,output,interpolation:'LINEAR'}}]},'UE_Cast',new Map([['arm','hand_r']]));
  const root=new T.Group(),hand=new T.Bone();hand.name='hand_r';root.add(hand);
  const mixer=new T.AnimationMixer(root);mixer.clipAction(clip).play();mixer.update(.5);
  expect(hand.position.y).toBeCloseTo(1);clip.tracks[0]!.values[0]=20;expect(output[0]).toBe(0);
 });
 it('preserves glTF cubic tangents and quaternion normalization',()=>{
  const clip=nativeClipToThree({kind:'animation-clip',duration:1,channels:[{targetId:'joint' as AnimationTargetIdValue,property:'translation',sampler:{input:new Float32Array([0,1]),output:new Float32Array([0,0,0,0,0,0,4,0,0,0,0,0,1,0,0,0,0,0]),interpolation:'CUBICSPLINE'}}]},'Cubic',new Map([['joint','root']]));
  const interpolate=(track:T.KeyframeTrack)=>(track as T.KeyframeTrack&{createInterpolant:()=>T.Interpolant}).createInterpolant().evaluate(.5)[0];
  expect(interpolate(clip.tracks[0]!)).toBeCloseTo(1);
  expect(interpolate(clip.clone().tracks[0]!)).toBeCloseTo(1);
 });
 it('creates a distinct native skin per cloned actor and writes the computed bone pose',async()=>{
  const {world,assets,records}=fixture(),loader=createNativeActorLoader(world,assets);
  const view=await loader.loadGLTF('./ue-voxel/idle.glb'),a=clone(view.scene),b=clone(view.scene);
  expect(view.scene.getObjectByName('root')).toBeInstanceOf(T.Bone);
  const mesh=a.getObjectByName('ActorMesh') as T.SkinnedMesh;
  expect((mesh.material as T.MeshStandardMaterial).map!.userData.nativeTextureHandle).toBe(903);
  expect(mesh.skeleton.bones[0]).toBe(a.getObjectByName('root'));
  a.position.set(12,2,4);a.scale.setScalar(47/1.8);b.position.set(-2,0,3);
  const mixer=new T.AnimationMixer(a);mixer.clipAction(view.animations[0]!).play();mixer.update(.5);
  loader.syncActor(a);loader.syncActor(b);
  expect(loader.diagnostics().instances).toBe(2);
  const writes=loader.diagnostics().transformWrites;
  loader.syncActor(a);loader.syncActor(b);expect(loader.diagnostics().transformWrites).toBe(writes);
  const transforms=[...records.values()].map(record=>record.get(Transform) as {pos:number[];quat:number[];scale:number[]});
  expect(transforms.some(t=>t.pos[0]===12&&Math.abs(t.scale[0]!-47/1.8)<.000001)).toBe(true);
  expect(transforms.some(t=>Math.abs(t.quat[1]!-Math.sin(Math.PI/8))<.000001)).toBe(true);
  const resolver=vi.fn(()=>777 as AssetHandle<'material'>);loader.setMaterialResolver(resolver);
  mesh.material=new T.ShaderMaterial();loader.syncActor(a);loader.syncActor(a);
  expect(resolver).toHaveBeenCalledTimes(2);
  expect([...records.values()].some(record=>(record.get(MeshRenderer) as {materials:number[]}|undefined)?.materials[0]===777)).toBe(true);
  // Nested native assets use independent path namespaces, even on a hand bone.
  const sword=clone(view.scene);sword.position.set(0,30,0);a.getObjectByName('root')!.add(sword);
  expect(()=>loader.syncActor(a)).not.toThrow();loader.syncActor(sword);
  loader.releaseActor(a);expect(loader.diagnostics().instances).toBe(2);
  loader.dispose();expect(records.size).toBe(0);expect(loader.diagnostics().instances).toBe(0);
 });
 it('rejects unknown URLs instead of falling back to fetch',async()=>{
  const {world,assets}=fixture(),loader=createNativeActorLoader(world,assets),fetch=vi.spyOn(globalThis,'fetch');
  await expect(loader.loadGLTF('https://other.invalid/unknown.glb')).rejects.toThrow('No native actor GUID');
  expect(fetch).not.toHaveBeenCalled();fetch.mockRestore();loader.dispose();
  expect(normaliseActorPath('./character-motion/ue-rapier/idle.glb?v=2')).toBe('ue-rapier/idle.glb');
 });
 it('projects runtime vertex colours to one native mesh while preserving skin weights and releasing it',async()=>{
  const {world,assets,resources}=fixture(),loader=createNativeActorLoader(world,assets),view=await loader.loadGLTF('ue-voxel/idle.glb');
  const a=clone(view.scene),b=clone(view.scene),mesh=a.getObjectByName('ActorMesh') as T.SkinnedMesh;
  const colours=new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1],3);mesh.geometry.setAttribute('color',colours);
  loader.syncActor(a);loader.syncActor(b);expect(loader.diagnostics().runtimeMeshes).toBe(1);
  const runtime=[...resources.entries()].find(([,resource])=>resource.kind==='mesh')!;
  const attributes=(runtime[1].payload as {attributes:{color:Float32Array;skinWeight:Float32Array}}).attributes;
  expect(Array.from(attributes.color)).toEqual([1,0,0,1,0,1,0,1,0,0,1,1]);
  expect(Array.from(attributes.skinWeight)).toEqual([1,0,0,0,1,0,0,0,1,0,0,0]);
  colours.setX(0,.4);colours.needsUpdate=true;loader.syncActor(a);
  expect((assets.replace as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  loader.releaseActor(a);expect(loader.diagnostics().runtimeMeshes).toBe(1);
  loader.releaseActor(b);expect(loader.diagnostics().runtimeMeshes).toBe(0);loader.dispose();
  expect((assets.release as ReturnType<typeof vi.fn>).mock.calls.some(([id])=>id===runtime[0])).toBe(true);
 });
 it('keeps an unequipped hand attachment hidden through its descendant mesh and restores it on equip',async()=>{
  const {world,assets,records}=fixture(),loader=createNativeActorLoader(world,assets);
  const mount=new T.Group(),sword=(await loader.loadGLTF('ue-rapier/sword.glb')).scene;mount.add(sword);mount.visible=false;
  loader.syncActor(sword);
  const root=[...records.values()].find(row=>!row.has(Name))!,mesh=[...records.values()].find(row=>row.has(MeshRenderer))!;
  const intent=(row:Map<unknown,unknown>)=>(row.get(Visibility) as {state:number}).state;
  expect(intent(root)).toBe(VisibilityStateValue.hidden);expect(intent(mesh)).toBe(VisibilityStateValue.inherited);
  mount.visible=true;loader.syncActor(sword);expect(intent(root)).toBe(VisibilityStateValue.inherited);
  mount.visible=false;loader.syncActor(sword);expect(intent(root)).toBe(VisibilityStateValue.hidden);loader.dispose();
 });
});
