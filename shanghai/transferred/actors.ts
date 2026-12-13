import * as T from 'three';
import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AnimationClip as NativeClip,MeshAsset,SkeletonAsset,TextureAsset,AudioClipAsset,AssetHandle,VertexAttributeMap,MaterialAsset} from '@forgeax/engine/types';
import {Transform,Children,Name,worldDespawnScene} from '@forgeax/engine/scene';
import {AnimationTargetId} from '@forgeax/engine/animation';
import {Layer,MeshFilter,MeshRenderer,Visibility,VisibilityStateValue} from '@forgeax/engine/render';
import {Skin} from '@forgeax/engine/skinning';
import {createMeshBuilder} from '@forgeax/engine/geometry';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {actorAssets,actorGLTFPaths,actorTexturePaths,actorAudioPaths} from './assets-ids.ts';
import enemyManifest from './actors/enemy-manifest.json';
import rapierBlendspace from './actors/rapier-blendspace.json';
import rapierEvents from './actors/rapier-events.json';

type ClipSpec={guid:string;name:string;key:string};
type ActorSpec={scene:string;clips:readonly ClipSpec[]};
type GLTFView={scene:T.Group;animations:T.AnimationClip[]};
type Template=GLTFView&{handle:number;spec:ActorSpec};
type NodePose={position:T.Vector3;rotation:T.Quaternion;scale:T.Vector3;visible?:boolean};
type Binding={root:EntityHandle;nodes:Map<string,EntityHandle>;previous:Map<string,NodePose>;materials:Map<string,number[]>;originalMaterials:Map<string,AssetHandle<'material'>[]>;meshes:Map<string,number>;shapes:Map<string,T.BufferGeometry>;visible?:boolean};
type GeometrySource={handle:number;asset:MeshAsset;baseline:string|null;users:number;revision?:string;runtime?:AssetHandle<'mesh'>};
export type NativeActorMaterialResolver=(material:T.Material,node:T.Object3D)=>AssetHandle<'material'>|undefined;
type PathEntry={actor:string;clip?:string};
const definitions:Readonly<Record<string,ActorSpec>>=actorAssets;
const paths:Readonly<Record<string,PathEntry>>=actorGLTFPaths;
const textures:Readonly<Record<string,string>>=actorTexturePaths;
const audio:Readonly<Record<string,string>>=actorAudioPaths;

/** Old URL spellings are lookup keys only; this module never fetches a URL. */
export function normaliseActorPath(value:string){
 return value.replace(/\\/g,'/').replace(/[?#].*$/,'').replace(/^\.?\//,'').replace(/^character-motion\//,'');
}

/** Exact glTF Hermite interpolation, including the quaternion normalization. */
export class NativeCubicInterpolant extends T.Interpolant{
 quaternion:boolean;
 constructor(times:Float32Array,values:Float32Array,size:number,quaternion=false,result?:Float32Array){
  super(times,values,size,result);this.quaternion=quaternion;
 }
 copySampleValue_(index:number){
  const result=this.resultBuffer,values=this.sampleValues,size=this.valueSize,offset=index*size*3+size;
  for(let lane=0;lane<size;lane++)result[lane]=values[offset+lane]!;
  return result;
 }
 interpolate_(index:number,t0:number,t:number,t1:number){
  const result=this.resultBuffer,values=this.sampleValues,size=this.valueSize,span=t1-t0,p=(t-t0)/span,p2=p*p,p3=p2*p;
  const a=(index-1)*size*3,b=index*size*3,s0=2*p3-3*p2+1,s1=p3-2*p2+p,s2=-2*p3+3*p2,s3=p3-p2;
  for(let lane=0;lane<size;lane++)result[lane]=s0*values[a+size+lane]!+s1*span*values[a+2*size+lane]!+
   s2*values[b+size+lane]!+s3*span*values[b+lane]!;
  if(this.quaternion){const length=Math.hypot(result[0]!,result[1]!,result[2]!,result[3]!);if(length)for(let lane=0;lane<4;lane++)result[lane]/=length;}
  return result;
 }
}

/** Convert admitted native clip channels to CPU-only Three tracks. */
export function nativeClipToThree(clip:NativeClip,name:string,targets:ReadonlyMap<string,string>){
 const tracks:T.KeyframeTrack[]=[];
 for(const channel of clip.channels){
  if(channel.property==='property'||channel.property==='weights')throw Error('Unsupported actor channel '+channel.property);
  const node=targets.get(channel.targetId);if(!node)throw Error('Actor clip target is absent: '+channel.targetId);
  const {input,output,interpolation}=channel.sampler,quaternion=channel.property==='rotation';
  const track=quaternion?new T.QuaternionKeyframeTrack(node+'.quaternion',input.slice(),output.slice()):
   new T.VectorKeyframeTrack(node+'.'+(channel.property==='translation'?'position':'scale'),input.slice(),output.slice());
  if(interpolation==='CUBICSPLINE'){
   const factory=function(this:T.KeyframeTrack,result?:Float32Array){return new NativeCubicInterpolant(this.times,this.values,quaternion?4:3,quaternion,result);};
   Object.assign(factory,{isInterpolantFactoryMethodGLTFCubicSpline:true});
   // Three exposes this hook at runtime; its public DefinitelyTyped surface
   // omits it, so extend the track without altering library declarations.
   Object.assign(track,{createInterpolant:factory});
  }else track.setInterpolation(interpolation==='STEP'?T.InterpolateDiscrete:T.InterpolateLinear);
  tracks.push(track);
 }
 return new T.AnimationClip(name,clip.duration,tracks);
}

/**
 * Native scenes own all actual skin/material rendering. These proxies provide
 * the legacy mixers, sockets, blade sweeps and sampled silhouettes with their
 * original Object3D/Bone/SkinnedMesh calculation interface, without a renderer.
 */
export function createNativeActorLoader(world:World,assets:AssetRegistry,options:{resolveMaterial?:NativeActorMaterialResolver}={}){
 const templates=new Map<string,Promise<Template>>(),ready=new Map<string,Template>(),handles:number[]=[];
 const bindings=new Map<T.Object3D,Binding>(),textureCache=new Map<string,T.Texture>(),textureRequests=new Map<string,Promise<T.Texture>>();
 const cpuGeometry=new Set<T.BufferGeometry>(),cpuMaterials=new Set<T.Material>();
 const nativeCpuTextures=new Map<number,T.Texture>(),materialCpuTextures=new Set<T.Texture>(),nativeCpuMaterials=new Map<number,T.Material>();
 const geometrySources=new Map<T.BufferGeometry,GeometrySource>(),objectIds=new WeakMap<object,number>();let objectSerial=0;
 let disposed=false,created=0,released=0,writes=0,resolveMaterial=options.resolveMaterial;
 const keep=<K extends 'scene'|'animation-clip'|'texture'|'audio'>(guid:string,kind:K)=>assets.load(guid,kind).then(result=>{
  const handle=result.unwrap();if(disposed){assets.release(handle).unwrap();throw Error('Native actor loader is disposed');}
  handles.push(handle);return handle;
 });
 const children=(entity:EntityHandle)=>{const result=world.get(entity,Children);return result.ok?Array.from(result.value.entities) as EntityHandle[]:[];};
 function textureFromHandle(handle:number){
  if(nativeCpuTextures.has(handle))return nativeCpuTextures.get(handle)!;
  const native=assets.read<'texture',TextureAsset>(handle as never).unwrap();
  if(!native||native.kind!=='texture')throw Error('Native actor material references an unreadable texture '+handle);
  const texture=new T.Texture();texture.image={data:native.data,...native.shape.extent};
  texture.userData.nativeTextureHandle=handle;texture.userData.nativeTextureFormat=native.format;
  texture.colorSpace=native.colorSpace==='srgb'?T.SRGBColorSpace:T.LinearSRGBColorSpace;texture.flipY=false;
  nativeCpuTextures.set(handle,texture);return texture;
 }
 function materialFromHandle(handle:number){
  if(nativeCpuMaterials.has(handle))return nativeCpuMaterials.get(handle)!;
  const asset=handle===-1?undefined:assets.read<'material',MaterialAsset>(handle as never).unwrap(),values=asset?.values??{};
  const material=new T.MeshStandardMaterial(),base=values.baseColor as number[]|undefined;
  if(base&&typeof base[0]==='number'){material.color.setRGB(base[0],base[1]!,base[2]!);material.opacity=base[3]??1;}
  if(typeof values.roughness==='number')material.roughness=values.roughness;
  if(typeof values.metallic==='number')material.metalness=values.metallic;
  for(const [source,property]of [['baseColorTexture','map'],['normalTexture','normalMap'],['emissiveTexture','emissiveMap']] as const){
   const reference=values[source] as {texture?:number;coordinates?:{set?:number;transform?:{offset?:number[];scale?:number[];rotation?:number}}}|undefined;
   if(reference){
    if(typeof reference.texture!=='number')throw Error('Native actor texture reference is not an admitted handle: '+source);
    const texture=textureFromHandle(reference.texture).clone(),transform=reference.coordinates?.transform;materialCpuTextures.add(texture);
    if(reference.coordinates?.set!==undefined)texture.channel=reference.coordinates.set;
    if(transform?.offset)texture.offset.fromArray(transform.offset);if(transform?.scale)texture.repeat.fromArray(transform.scale);if(transform?.rotation!==undefined)texture.rotation=transform.rotation;
    material[property]=texture;
   }
  }
  cpuMaterials.add(material);nativeCpuMaterials.set(handle,material);return material;
 }
 function objectId(value:object){let id=objectIds.get(value);if(id===undefined){id=++objectSerial;objectIds.set(value,id);}return id;}
 function geometryRevision(shape:T.BufferGeometry){
  return Object.entries(shape.attributes).map(([key,attribute])=>key+':'+objectId(attribute)+':'+
   ('version'in attribute?attribute.version:attribute.data.version)+':'+attribute.count+':'+attribute.itemSize).join('|')+
   '/'+(shape.index?objectId(shape.index)+':'+shape.index.version:'none')+'/'+shape.groups.map(group=>[group.start,group.count,group.materialIndex].join(',')).join(';');
 }
 function collect(root:EntityHandle){
  const nodes=new Map<string,EntityHandle>();
  function visit(entity:EntityHandle,path:string){nodes.set(path,entity);children(entity).forEach((child,index)=>visit(child,path+'/'+index));}
  visit(root,'');return nodes;
 }
 function geometry(handle:number){
  const mesh=assets.read<'mesh',MeshAsset>(handle as never).unwrap(),shape=new T.BufferGeometry();
  for(const [name,values]of Object.entries(mesh.attributes)){
   if(!(values instanceof Float32Array||values instanceof Uint16Array))continue;
   const size=name==='tangent'||name==='skinIndex'||name==='skinWeight'||name==='color'?4:name==='position'||name==='normal'?3:2;
   shape.setAttribute(name,new T.BufferAttribute(values,size));
  }
  if(mesh.indices)shape.setIndex(new T.BufferAttribute(mesh.indices,1));
  for(const section of mesh.submeshes)shape.addGroup(section.indexOffset,section.indexCount||section.vertexCount,section.materialSlot);
  shape.computeBoundingBox();cpuGeometry.add(shape);geometrySources.set(shape,{handle,asset:mesh,baseline:geometryRevision(shape),users:0});return shape;
 }
 function runtimeGeometry(node:T.Mesh){
  const shape=node.geometry;let source=geometrySources.get(shape);
  if(!source){
   const handle=node.userData.nativeMeshHandle as number;source={handle,asset:assets.read<'mesh',MeshAsset>(handle as never).unwrap(),baseline:null,users:0};
   geometrySources.set(shape,source);
  }
  const revision=geometryRevision(shape);if(revision===source.baseline)return source.handle;
  if(source.runtime!==undefined&&revision===source.revision)return source.runtime;
  const attributes:VertexAttributeMap={};
  for(const key of ['position','normal','uv','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent','color','skinIndex','skinWeight'] as const){
   const attribute=shape.getAttribute(key);if(!attribute)continue;
   const size=key==='position'||key==='normal'?3:key==='tangent'||key==='color'||key==='skinIndex'||key==='skinWeight'?4:2;
   const values=key==='skinIndex'?new Uint16Array(attribute.count*size):new Float32Array(attribute.count*size);
   const getters=[attribute.getX,attribute.getY,attribute.getZ,attribute.getW];
   for(let i=0;i<attribute.count;i++)for(let lane=0;lane<size;lane++)values[i*size+lane]=lane<attribute.itemSize?getters[lane]!.call(attribute,i):lane===3?1:0;
   if(key==='skinIndex')attributes.skinIndex=values as Uint16Array;else attributes[key]=values as Float32Array;
  }
  // A procedurally re-skinned chassis can have a different number of
  // surfaces from its donor. Its groups index the replacement materials.
  const groups=shape.groups.length?shape.groups:[{start:0,count:shape.index?.count??shape.getAttribute('position').count,materialIndex:0}];
  const slotCount=Math.max(1,...groups.map(group=>(group.materialIndex??0)+1));
  const materialSlots=Array.from({length:slotCount},(_,i)=>source.asset.materialSlots?.[i]??{slotName:'surface-'+i});
  const indices=shape.index?.array??Uint32Array.from({length:shape.getAttribute('position').count},(_,i)=>i);
  const mesh=createMeshBuilder({attributes,indices,
   submeshes:groups.map(group=>({indexOffset:group.start,indexCount:group.count,materialSlot:group.materialIndex??0,topology:'triangle-list'})),
   materialSlots}).build().unwrap();
  if(source.runtime!==undefined)assets.replace(source.runtime,mesh).unwrap();
  else source.runtime=assets.create(mesh).unwrap() as AssetHandle<'mesh'>;
  source.revision=revision;return source.runtime;
 }
 function releaseShape(shape:T.BufferGeometry){
  const source=geometrySources.get(shape);
  if(!source||--source.users>0)return;
  if(source.runtime!==undefined){assets.release(source.runtime).unwrap();source.runtime=undefined;source.revision=undefined;}
  if(source.baseline===null)geometrySources.delete(shape);
 }
 async function loadTemplate(key:string):Promise<Template>{
  if(templates.has(key))return templates.get(key)!;
  const spec=definitions[key];if(!spec)throw Error('Unknown native actor '+key);
  const request=(async()=>{
   const handle=await keep(spec.scene,'scene');
   const clipHandles=await Promise.all(spec.clips.map(clip=>keep(clip.guid,'animation-clip')));
   const root=assets.instantiate(handle,world).unwrap();
   try{
    const nodes=collect(root),boneEntities=new Set<EntityHandle>();
    for(const entity of nodes.values()){const skin=world.get(entity,Skin);if(skin.ok)for(const joint of skin.value.joints)boneEntities.add(joint as EntityHandle);}
    const byEntity=new Map<EntityHandle,T.Object3D>(),targets=new Map<string,string>();
    for(const [path,entity]of nodes){
     const filter=world.get(entity,MeshFilter),skin=world.get(entity,Skin),renderer=world.get(entity,MeshRenderer);
     const shape=filter.ok?geometry(filter.value.assetHandle):undefined;
     // glTF scene instances normally inherit materials from the native mesh.
     // MeshRenderer.materials is an override list; it can legitimately be empty.
     const slots=shape?geometrySources.get(shape)!.asset.materialSlots:undefined;
     const overrides=renderer.ok?renderer.value.materials:[];
     const materials=shape?Array.from({length:Math.max(1,slots?.length??0,overrides.length)},(_,i)=>{
      const handle=overrides[i]||slots?.[i]?.defaultMaterial;
      return materialFromHandle(typeof handle==='number'&&handle>0?handle:-1);
     }):[];
     const material=materials.length===1?materials[0]!:materials;
     const node=path===''?new T.Group():shape?(skin.ok?new T.SkinnedMesh(shape,material):new T.Mesh(shape,material)):
      boneEntities.has(entity)?new T.Bone():new T.Group();
     const transform=world.get(entity,Transform),name=world.get(entity,Name),target=world.get(entity,AnimationTargetId);
     node.name=name.ok?name.value.value:'';
     node.userData.nativeActorNode=path;
     if(node instanceof T.Mesh){node.userData.nativeDefaultMaterialUuid=materials[0]?.uuid;node.userData.nativeDefaultMaterialUuids=materials.map(item=>item.uuid);node.userData.nativeMeshHandle=filter.ok?filter.value.assetHandle:undefined;}
     if(transform.ok){node.position.fromArray(transform.value.pos);node.quaternion.fromArray(transform.value.quat);node.scale.fromArray(transform.value.scale);}
     byEntity.set(entity,node);
     if(target.ok)targets.set(target.value.value,node.name);
    }
    for(const [path,entity]of nodes){if(path==='')continue;const parent=nodes.get(path.slice(0,path.lastIndexOf('/')))!;byEntity.get(parent)!.add(byEntity.get(entity)!);}
    const scene=byEntity.get(root) as T.Group;scene.userData.nativeActor={key};scene.updateMatrixWorld(true);
    for(const entity of nodes.values()){
     const node=byEntity.get(entity);if(!(node instanceof T.SkinnedMesh))continue;
     const skin=world.get(entity,Skin).unwrap(),skeleton=assets.read<'skeleton',SkeletonAsset>(skin.skeleton as never).unwrap();
     const joints=Array.from(skin.joints,joint=>byEntity.get(joint as EntityHandle) as T.Bone);
     if(joints.some(joint=>!joint?.isBone)||joints.length!==skeleton.jointCount)throw Error('Native skin joint mapping is incomplete: '+key);
     const inverses=joints.map((_,index)=>new T.Matrix4().fromArray(skeleton.inverseBindMatrices,index*16));
     node.bind(new T.Skeleton(joints,inverses),new T.Matrix4());node.frustumCulled=false;
    }
    const animations=spec.clips.map((clip,index)=>nativeClipToThree(assets.read<'animation-clip',NativeClip>(clipHandles[index]!).unwrap(),clip.name,targets));
    const value={scene,animations,handle,spec};ready.set(key,value);return value;
   }finally{worldDespawnScene(world,root).unwrap();}
  })().catch(error=>{templates.delete(key);throw error;});
  templates.set(key,request);return request;
 }
 async function loadGLTF(path:string):Promise<GLTFView>{
  const normal=normaliseActorPath(path),entry=paths[normal];if(!entry)throw Error('No native actor GUID for '+path);
  const value=await loadTemplate(entry.actor);
  const selected=entry.clip?value.animations.filter((_,index)=>value.spec.clips[index]!.key===entry.clip):value.animations;
  if(entry.clip&&selected.length!==1)throw Error('Native clip index is incomplete: '+path);
  // Isolate the bind pose and mutable root-motion edits for each legacy load.
  return {scene:clone(value.scene) as T.Group,animations:selected.map(clip=>clip.clone())};
 }
 async function loadJSON(path:string){
  const key=normaliseActorPath(path),value=key==='ue-rapier/blendspace.json'?rapierBlendspace:
   key==='ue-rapier/attack-events.json'?rapierEvents:key==='enemy-system/assets/manifest.json'?enemyManifest:undefined;
  if(!value)throw Error('No native actor data for '+path);return structuredClone(value);
 }
 async function loadTextureAsync(path:string){
  const key=normaliseActorPath(path);if(textureRequests.has(key))return textureRequests.get(key)!;
  const guid=textures[key];if(!guid)throw Error('No native texture GUID for '+path);
  let texture=textureCache.get(key);if(!texture){texture=new T.Texture();textureCache.set(key,texture);}
  texture.userData.nativeTextureGuid=guid;
  const value=texture;
  const request=keep(guid,'texture').then(handle=>{
   const native=assets.read<'texture',TextureAsset>(handle).unwrap(),{width,height}=native.shape.extent;
   // CPU image is available to legacy canvas sampling, while native rendering
   // consumes the admitted handle directly. No remote image URL is created.
   if(typeof document!=='undefined'&&native.format.startsWith('rgba8')&&native.data.length===width*height*4){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(native.data),width,height),0,0);value.image=canvas;
   }else value.image={data:native.data,width,height};
   value.userData.nativeTextureHandle=handle;
   value.userData.nativeTextureFormat=native.format;value.colorSpace=native.colorSpace==='srgb'?T.SRGBColorSpace:T.LinearSRGBColorSpace;
   value.needsUpdate=true;return value;
  }).catch(error=>{textureRequests.delete(key);throw error;});
  textureRequests.set(key,request);return request;
 }
 function loadTexture(path:string,onLoad?:(texture:T.Texture)=>void){
  const key=normaliseActorPath(path);if(!textures[key])throw Error('No native texture GUID for '+path);
  if(!textureCache.has(key))textureCache.set(key,new T.Texture());
  const texture=textureCache.get(key)!;texture.userData.nativeTextureGuid=textures[key];
  if(texture.userData.nativeTextureHandle!==undefined){if(onLoad)queueMicrotask(()=>onLoad(texture));}
  else void loadTextureAsync(key).then(value=>onLoad?.(value));
  return texture;
 }
 async function loadAudio(path:string){
  const key=normaliseActorPath(path),guid=audio[key];if(!guid)throw Error('No native audio GUID for '+path);
  const handle=await keep(guid,'audio'),clip=assets.read<'audio',AudioClipAsset>(handle).unwrap();
  if(!clip.bytes)throw Error('Actor audio must be imported with buffer playback: '+path);
  return clip.bytes.slice().buffer;
 }
 function setVisibility(entity:EntityHandle,visible:boolean){
  // A visible child must inherit its parent's visibility. An explicit visible
  // mesh overrides a hidden root in ForgeAX (unequipped sword, hidden actor).
  const data={state:visible?VisibilityStateValue.inherited:VisibilityStateValue.hidden};
  if(world.get(entity,Visibility).ok)world.set(entity,Visibility,data).unwrap();else world.addComponent(entity,{component:Visibility,data}).unwrap();
 }
 const position=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
 function syncTransform(binding:Binding,path:string,entity:EntityHandle,p:T.Vector3,q:T.Quaternion,s:T.Vector3){
  let previous=binding.previous.get(path);
  if(previous&&previous.position.equals(p)&&previous.rotation.equals(q)&&previous.scale.equals(s))return previous;
  world.set(entity,Transform,{pos:p.toArray(),quat:q.toArray(),scale:s.toArray()}).unwrap();writes++;
  if(previous){previous.position.copy(p);previous.rotation.copy(q);previous.scale.copy(s);}
  else{previous={position:p.clone(),rotation:q.clone(),scale:s.clone()};binding.previous.set(path,previous);}
  return previous;
 }
 function syncActor(proxy:T.Object3D){
  if(disposed)return;
  const descriptor=proxy.userData.nativeActor,key=descriptor?.key as string;
  if(!key||!ready.has(key))throw Error('Native actor was not loaded before synchronization: '+key);
  let binding=bindings.get(proxy);
  if(!binding){
   const root=assets.instantiate(ready.get(key)!.handle as never,world).unwrap(),nodes=collect(root),originalMaterials=new Map<string,AssetHandle<'material'>[]>();
   for(const [path,entity]of nodes){
    const renderer=world.get(entity,MeshRenderer);
    if(!renderer.ok)continue;
    originalMaterials.set(path,Array.from(renderer.value.materials));
    // Opt in only for the hidden island guards. Their rigs are loaded
    // before the duel, but the default hidden draw skips pipeline creation.
    if(proxy.userData.prepareIslandRetinue){
     world.set(entity,MeshRenderer,{...renderer.value,preparePipelines:true}).unwrap();
    }
   }
   binding={root,nodes,previous:new Map(),materials:new Map(),originalMaterials,meshes:new Map(),shapes:new Map()};bindings.set(proxy,binding);created++;
  }
  let visible=true;for(let ancestor:T.Object3D|null=proxy;ancestor;ancestor=ancestor.parent)visible&&=ancestor.visible;
  if(binding.visible!==visible){setVisibility(binding.root,visible);binding.visible=visible;}
  if(!visible&&binding.previous.size)return;
  proxy.updateWorldMatrix(true,false);proxy.matrixWorld.decompose(position,rotation,scale);
  syncTransform(binding,'',binding.root,position,rotation,scale);
  function syncNode(node:T.Object3D){
   // A separately admitted sword/prop can be parented to this actor's hand.
   // Its local path namespace belongs to its own native scene instance.
   if(node!==proxy&&node.userData.nativeActor)return;
   const path=node.userData.nativeActorNode;if(typeof path!=='string'||path==='')return;
   const entity=binding!.nodes.get(path);if(entity===undefined)throw Error('Native actor node disappeared: '+key+path);
   if(node instanceof T.Mesh){
    const handle=runtimeGeometry(node);
    if(binding!.meshes.get(path)!==handle){world.set(entity,MeshFilter,{assetHandle:handle as AssetHandle<'mesh'>}).unwrap();binding!.meshes.set(path,handle);}
    const previousShape=binding!.shapes.get(path);
    if(previousShape!==node.geometry){
     geometrySources.get(node.geometry)!.users++;binding!.shapes.set(path,node.geometry);
     if(previousShape)releaseShape(previousShape);
    }
   }
   if(node instanceof T.Mesh&&resolveMaterial){
    const list=Array.isArray(node.material)?node.material:[node.material];
    let materials:AssetHandle<'material'>[]|undefined;
    const defaults=node.userData.nativeDefaultMaterialUuids as string[];
    if(list.some((material,index)=>material.uuid!==(defaults[index]??defaults[0]))){
     // Resolve each visible frame: shader uniforms can change while the CPU
     // material object stays the same, and bridge caches retain active users.
     const resolved=list.map(material=>resolveMaterial!(material,node));
     if(resolved.every((material):material is AssetHandle<'material'>=>material!==undefined))materials=resolved;
    }else if(binding!.materials.has(path))materials=binding!.originalMaterials.get(path);
    if(materials){
      const renderer=world.get(entity,MeshRenderer),count=defaults.length;
      if(materials.length===1&&count>1)materials=Array.from({length:count},()=>materials![0]!);
      const previousMaterials=binding!.materials.get(path);
      if(!previousMaterials||materials.length!==previousMaterials.length||materials.some((handle,index)=>handle!==previousMaterials[index])){
      const data={materials,...(proxy.userData.prepareIslandRetinue?{preparePipelines:true}:{})};
      if(renderer.ok)world.set(entity,MeshRenderer,data).unwrap();else world.addComponent(entity,{component:MeshRenderer,data}).unwrap();
      const layer=list[0]?.userData.transferredLayer;
      if(layer!==undefined){
       if(world.get(entity,Layer).ok)world.set(entity,Layer,{value:layer}).unwrap();
       else world.addComponent(entity,{component:Layer,data:{value:layer}}).unwrap();
      }else if(world.get(entity,Layer).ok)world.removeComponent(entity,Layer).unwrap();
      binding!.materials.set(path,materials);
     }
    }
   }
   const previous=syncTransform(binding!,path,entity,node.position,node.quaternion,node.scale);
   if(previous.visible!==node.visible){
    setVisibility(entity,node.visible);previous.visible=node.visible;
   }
   node.children.forEach(syncNode);
  }
  // The synthetic native instance root is synchronized in world space above.
  proxy.children.forEach(syncNode);
 }
 function releaseActor(proxy:T.Object3D){
  const binding=bindings.get(proxy);if(!binding)return;
  worldDespawnScene(world,binding.root).unwrap();for(const shape of binding.shapes.values())releaseShape(shape);
  bindings.delete(proxy);released++;
 }
 function dispose(){
  if(disposed)return;disposed=true;for(const proxy of [...bindings.keys()])releaseActor(proxy);
  for(const value of ready.values())value.scene.traverse(node=>{if(node instanceof T.SkinnedMesh)node.skeleton.dispose();});
  for(const texture of textureCache.values())texture.dispose();for(const texture of nativeCpuTextures.values())texture.dispose();for(const texture of materialCpuTextures)texture.dispose();for(const shape of cpuGeometry)shape.dispose();for(const material of cpuMaterials)material.dispose();
  for(const source of geometrySources.values())if(source.runtime!==undefined)assets.release(source.runtime).unwrap();
  for(const handle of handles.reverse())assets.release(handle).unwrap();handles.length=0;templates.clear();ready.clear();textureCache.clear();textureRequests.clear();geometrySources.clear();nativeCpuTextures.clear();materialCpuTextures.clear();nativeCpuMaterials.clear();
 }
 return {loadGLTF,loadJSON,loadTexture,loadTextureAsync,loadAudio,syncActor,releaseActor,dispose,
  sceneHandle:(key:string)=>ready.get(key)?.handle as AssetHandle<'scene'>|undefined,
  setMaterialResolver(resolver:NativeActorMaterialResolver){resolveMaterial=resolver;for(const binding of bindings.values())binding.materials.clear();},
  preload:()=>Promise.all(Object.keys(textures).map(loadTextureAsync)),
  diagnostics:()=>({templates:ready.size,instances:bindings.size,created,released,transformWrites:writes,textures:textureCache.size,runtimeMeshes:[...geometrySources.values()].filter(source=>source.runtime!==undefined).length,disposed})};
}
