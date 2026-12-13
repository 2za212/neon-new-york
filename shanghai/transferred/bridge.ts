import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry,MeshRange} from '@forgeax/engine/assets-runtime';
import type {AssetHandle,MaterialAsset,MaterialPass,MaterialValue,MeshAsset,TextureAsset} from '@forgeax/engine/types';
import {RenderQueue} from '@forgeax/engine/types';
import {Transform} from '@forgeax/engine/scene';
import {Layer,Camera,MeshFilter,MeshRenderer,Instances,Materials,Visibility,VisibilityStateValue,ShadowParticipation,
 CanvasTexture,DirectionalLight,PointLight,SpotLight,Skylight,Fog,FogModeValue,perspective,orthographic,
 setActiveCamera,getActiveCamera,TONEMAP_ACES_FILMIC,BLOOM_ENABLED,ANTIALIAS_FXAA,Points,PointShapeValue,PointSizeUnitsValue,
 Lines,LineWidthUnitsValue,LineCapValue} from '@forgeax/engine/render';
import {createPlaneGeometry} from '@forgeax/engine/geometry';
import {createColoredInstanceStream} from './instance-colors.ts';
import {classifyTransferredVertex,deformTransferredGeometry} from './deformations.ts';
import {identity,lane,floats,nativeTransform,projectGeometry,activeGeometry,mergeProjectedGeometry,geometryRevision,type GeometryLike,type AttributeLike,type MatrixLike,type V3} from './bridge-geometry.ts';

// Structural Three interfaces deliberately keep the bridge renderer-independent.
// Three is the CPU graph/animation producer, never a WebGL renderer here.
type Colour={r:number;g:number;b:number};
export interface LegacyTexture {uuid?:string;version?:number;image?:unknown;flipY?:boolean;channel?:number;
 offset?:{x:number;y:number};repeat?:{x:number;y:number};center?:{x:number;y:number};rotation?:number;
 wrapS?:number;wrapT?:number;minFilter?:number;magFilter?:number;anisotropy?:number;colorSpace?:string;userData?:Record<string,unknown>;}
export interface LegacyMaterial {
 uuid?:string;name?:string;type?:string;visible?:boolean;version?:number;color?:Colour;emissive?:Colour;opacity?:number;
 transparent?:boolean;blending?:number;side?:number;depthWrite?:boolean;depthTest?:boolean;alphaTest?:number;
 polygonOffset?:boolean;polygonOffsetFactor?:number;polygonOffsetUnits?:number;roughness?:number;metalness?:number;
 shininess?:number;emissiveIntensity?:number;rotation?:number;map?:LegacyTexture|null;normalMap?:LegacyTexture|null;
 emissiveMap?:LegacyTexture|null;alphaMap?:LegacyTexture|null;roughnessMap?:LegacyTexture|null;metalnessMap?:LegacyTexture|null;
 isShaderMaterial?:boolean;isMeshStandardMaterial?:boolean;isMeshPhysicalMaterial?:boolean;isMeshPhongMaterial?:boolean;
 size?:number;sizeAttenuation?:boolean;linewidth?:number;dashSize?:number;gapSize?:number;dashOffset?:number;
 uniforms?:Record<string,{value:unknown}>;vertexShader?:string;fragmentShader?:string;userData?:Record<string,unknown>;
}
export interface LegacyNode {
 uuid?:string;name?:string;type?:string;visible?:boolean;children?:LegacyNode[];parent?:LegacyNode|null;renderOrder?:number;
 matrixWorld:MatrixLike;updateMatrixWorld?(force?:boolean):void;updateWorldMatrix?(parents:boolean,children:boolean):void;
 geometry?:GeometryLike;material?:LegacyMaterial|LegacyMaterial[];userData?:Record<string,unknown>;
 isMesh?:boolean;isSkinnedMesh?:boolean;isInstancedMesh?:boolean;isSprite?:boolean;isLight?:boolean;isCamera?:boolean;
 isPoints?:boolean;isLine?:boolean;isLineSegments?:boolean;isLineLoop?:boolean;
 count?:number;instanceMatrix?:{array:ArrayLike<number>;version?:number};instanceColor?:{array:ArrayLike<number>;version?:number};
 center?:{x:number;y:number};castShadow?:boolean;receiveShadow?:boolean;color?:Colour;groundColor?:Colour;
 intensity?:number;distance?:number;angle?:number;penumbra?:number;target?:LegacyNode;
 isPerspectiveCamera?:boolean;isOrthographicCamera?:boolean;fov?:number;aspect?:number;near?:number;far?:number;
 zoom?:number;left?:number;right?:number;top?:number;bottom?:number;position?:V3;
 background?:unknown;fog?:{color:Colour;near?:number;far?:number;density?:number;isFogExp2?:boolean}|null;
}
export interface NativeMaterialBinding {
 handle:AssetHandle<'material'>;owned?:boolean;update?:(material:LegacyMaterial,node:LegacyNode)=>void;dispose?:()=>void;
}
export interface ShaderContext {
 geometryMode:'standard'|'telegraph'|'stroke'|'field';assets:AssetRegistry;resolveTexture:(texture:LegacyTexture)=>MaterialValue;
}
export interface NativeBridgeOptions {
 cinematic?:boolean;cameraEntity?:EntityHandle;activateCamera?:boolean;lights?:boolean;fog?:boolean;
 resolveShaderMaterial?:(material:LegacyMaterial,node:LegacyNode,context:ShaderContext)=>NativeMaterialBinding|undefined;
 customDeformGeometry?:(material:LegacyMaterial,geometry:GeometryLike,node:LegacyNode,camera:LegacyNode,context:{instanceIndex?:number})=>GeometryLike|undefined;
 actors?:{syncActor(proxy:LegacyNode):unknown;releaseActor(proxy:LegacyNode):void};
}
type MeshRecord={handle:AssetHandle<'mesh'>;revision:string;used:number;
 streams?:{layout:string;attributes:Map<AttributeLike,number>;sparkPositions?:ArrayLike<number>};
 banks?:{layout:string;positions:Float32Array};
 colors?:{stream:NonNullable<ReturnType<typeof createColoredInstanceStream>>;revision:string}};
type MaterialRecord=NativeMaterialBinding&{signature?:string;used:number;synced?:number;material:LegacyMaterial;node:LegacyNode};
type Batch={id:EntityHandle;mesh:AssetHandle<'mesh'>;materials:AssetHandle<'material'>[];transforms:number[];used:number;previous?:Float32Array;visible:boolean};
type TextureRecord={texture:CanvasTexture;version:number;used:number};
const colour=(value:Colour|undefined,fallback=1):[number,number,number]=>value?[value.r,value.g,value.b]:[fallback,fallback,fallback];
const finite=(value:number|undefined,fallback:number)=>Number.isFinite(value)?value!:fallback;
const isCanvas=(value:unknown):value is HTMLCanvasElement|OffscreenCanvas=>!!value&&typeof (value as HTMLCanvasElement).getContext==='function';
function mode(material:LegacyMaterial):ShaderContext['geometryMode']{
 if(material.isShaderMaterial&&material.vertexShader?.includes('attribute vec4 fieldData'))return 'field';
 if(material.isShaderMaterial&&material.uniforms?.dimensions&&material.uniforms.shape&&material.vertexShader?.includes('floorPoint'))return 'telegraph';
 if(material.isShaderMaterial&&material.vertexShader?.includes('attribute vec3 heading')&&material.vertexShader.includes('attribute vec2 stroke'))return 'stroke';
 return 'standard';
}
function visible(state:boolean){return {state:state?VisibilityStateValue.visible:VisibilityStateValue.hidden};}
function matrixKey(matrix:ArrayLike<number>){let text='';for(let i=0;i<16;i++)text+=matrix[i]+',';return text;}

export function createNativeBridge(world:World,assets:AssetRegistry,options:NativeBridgeOptions={}){
 let disposed=false,frame=0,scene:LegacyNode|undefined,camera:LegacyNode|undefined,active=true,hasActivated=false;
 let previousCamera=getActiveCamera(world);const cameraOwned=options.cameraEntity===undefined;
 const cameraEntity=options.cameraEntity??world.spawn({component:Transform,data:{}},{component:Camera,data:perspective({fov:Math.PI/3,aspect:1.6,near:.05,far:4000})}).unwrap();
 const geometries=new Map<string,MeshRecord>(),materials=new Map<number,MaterialRecord>(),batches=new Map<string,Batch>();
 const textures=new Map<LegacyTexture,TextureRecord>(),lights=new Map<LegacyNode,{id:EntityHandle;used:number}>();
 const dataTextures=new Map<LegacyTexture,{handle:AssetHandle<'texture'>;version:number;used:number}>();
 const samplers=new Map<string,{handle:AssetHandle<'sampler'>;used:number}>();
 const actorProxies=new Map<LegacyNode,number>(),attached=new Map<LegacyNode,{entity:EntityHandle;owned:boolean;used:number}>();
 const ids=new WeakMap<object,number>(),instanceTransform=new Float32Array(16);let sequence=0,fogEntity:EntityHandle|undefined,skylightEntity:EntityHandle|undefined;
 let ambientIntensity=0,ambientSources=0;
 const ambientColour:[number,number,number]=[0,0,0],ambientGround:[number,number,number]=[0,0,0];
 const warnings=new Set<string>();let visited=0,meshCount=0,instanceCount=0,skippedSkins=0;
 const objectId=(object:object)=>{let id=ids.get(object);if(id===undefined){id=++sequence;ids.set(object,id);}return id;};
 const geometryId=(geometry:GeometryLike)=>geometry.uuid??String(objectId(geometry));

 function resolveTexture(texture:LegacyTexture):MaterialValue {
  const data=texture.userData??{},handle=data.nativeTextureHandle as AssetHandle<'texture'>|undefined;
  const coordinates={set:texture.channel??0,transform:{offset:[texture.offset?.x??0,texture.offset?.y??0] as [number,number],
   scale:[texture.repeat?.x??1,texture.repeat?.y??1] as [number,number],rotation:texture.rotation??0}};
  let sampler=data.nativeSamplerHandle as AssetHandle<'sampler'>|undefined;
  if(sampler===undefined&&(texture.wrapS!==undefined||texture.minFilter!==undefined)){
   const wrap=(value:number|undefined)=>value===1000?'repeat' as const:value===1002?'mirror-repeat' as const:'clamp-to-edge' as const;
   const nearest=(value:number|undefined)=>[1003,1004,1005].includes(value??1006),key=[texture.wrapS,texture.wrapT,texture.minFilter,texture.magFilter,texture.anisotropy].join('/');
   let record=samplers.get(key);if(!record){record={handle:assets.create({kind:'sampler',addressModeU:wrap(texture.wrapS),addressModeV:wrap(texture.wrapT),
    minFilter:nearest(texture.minFilter)?'nearest':'linear',magFilter:nearest(texture.magFilter)?'nearest':'linear',
    mipmapFilter:[1004,1007].includes(texture.minFilter??1008)?'nearest':'linear',maxAnisotropy:Math.min(16,Math.max(1,texture.anisotropy??1))}).unwrap(),used:frame};samplers.set(key,record);}
   record.used=frame;sampler=record.handle;
  }
  const reference={...(sampler!==undefined?{sampler}:{}),coordinates};
  if(handle!==undefined)return {texture:handle,...reference};
  if(data.nativeTextureGuid)throw Error('native-texture-not-preloaded: '+data.nativeTextureGuid+'; loadTexture must retain its native handle before bridge.sync');
  const image=texture.image as {data?:unknown;width?:number;height?:number}|undefined;
  if(image?.data){
   const pixels=image.data,width=image.width??0,height=image.height??0;
   if(!(pixels instanceof Uint8Array||pixels instanceof Uint8ClampedArray)||pixels.length!==width*height*4)throw Error('native-data-texture-format: expected runtime RGBA8 pixels');
   let record=dataTextures.get(texture);
   if(!record||record.version!==(texture.version??0)){
    const bytes=new Uint8Array(pixels),content:TextureAsset={kind:'texture',shape:{viewDimension:'2d',extent:{width,height}},
     format:'rgba8unorm',colorSpace:texture.colorSpace==='srgb'?'srgb':'linear',mips:{kind:'generate'},data:bytes};
    if(texture.flipY)for(let y=0;y<height;y++)bytes.set(pixels.subarray((height-1-y)*width*4,(height-y)*width*4),y*width*4);
    if(record){assets.replace(record.handle,content).unwrap();record.version=texture.version??0;}
    else{record={handle:assets.create(content).unwrap(),version:texture.version??0,used:frame};dataTextures.set(texture,record);}
   }
   record.used=frame;return {texture:record.handle,...reference};
  }
  let record=textures.get(texture);
  if(!record){
   if(!isCanvas(texture.image))throw Error('native-texture-source-unregistered: '+(texture.uuid??'unnamed')+'; import static images through the native asset loader');
   record={texture:new CanvasTexture(texture.image,{flipY:texture.flipY??true}),version:texture.version??0,used:frame};textures.set(texture,record);
  }
  if(record.version!==(texture.version??0)){record.texture.update();record.version=texture.version??0;}
  record.used=frame;return {source:record.texture.source,...reference};
 }
 function materialAsset(material:LegacyMaterial,skinned:boolean):MaterialAsset {
  const transparent=!!material.transparent,additive=material.blending===2;
  const renderState={cullMode:material.side===2?'none' as const:material.side===1?'front' as const:'back' as const,
   depthWriteEnabled:material.depthWrite??!transparent,depthCompare:material.depthTest===false?'always' as const:'less-equal' as const,
   ...(transparent||additive?{blend:{color:{srcFactor:'src-alpha' as const,dstFactor:additive?'one' as const:'one-minus-src-alpha' as const,operation:'add' as const},
    alpha:{srcFactor:'one' as const,dstFactor:'one-minus-src-alpha' as const,operation:'add' as const}}}:{}),
   ...(material.polygonOffset?{depthBias:Math.trunc(material.polygonOffsetUnits??0),depthBiasSlopeScale:material.polygonOffsetFactor??0}:{})};
  const common={renderState,queue:transparent||additive?RenderQueue.Transparent:RenderQueue.Geometry,
   ...(material.map?{baseColorTexture:resolveTexture(material.map)}:{}),...(material.alphaMap?{alphaTexture:resolveTexture(material.alphaMap)}:{}),alphaCutoff:material.alphaTest??0};
  const rgba:[number,number,number,number]=[...colour(material.color),finite(material.opacity,1)];
  const lit=!!(material.isMeshStandardMaterial||material.isMeshPhysicalMaterial||material.isMeshPhongMaterial);
  if(!lit&&!skinned)return Materials.unlit(rgba,common);
  const standard=Materials.standard({...common,baseColor:rgba,metallic:finite(material.metalness,0),
   roughness:finite(material.roughness,material.shininess===undefined?.8:Math.sqrt(2/(material.shininess+2))),
   emissive:!lit&&skinned?colour(material.color):colour(material.emissive,0),emissiveIntensity:finite(material.emissiveIntensity,1),
   ...(material.normalMap?{normalTexture:resolveTexture(material.normalMap)}:{}),
   ...(material.emissiveMap?{emissiveTexture:resolveTexture(material.emissiveMap)}:{})});
  if(!skinned||!standard.passes)return standard;
  // Use the same built-in skin modules as the imported glTF body. Runtime
  // recolouring and the two-slot foundry shell need no custom Surface compile.
  const skinPass=(pass:MaterialPass):MaterialPass=>({...pass,program:{
   module:pass.name==='shadow-caster'?'forgeax::default-shadow-caster':'forgeax::pbr-skin',
   fragmentEntry:pass.program.fragmentEntry}});
  const [first,...others]=standard.passes;return {...standard,passes:[skinPass(first),...others.map(skinPass)]};
 }
 function materialSignature(material:LegacyMaterial){
  return JSON.stringify([colour(material.color),colour(material.emissive,0),material.opacity,material.transparent,material.blending,material.side,
   material.depthWrite,material.depthTest,material.alphaTest,material.roughness,material.metalness,material.emissiveIntensity,
   ...[material.map,material.alphaMap,material.normalMap,material.emissiveMap].map(t=>t?[objectId(t),t.version,t.offset?.x,t.offset?.y,t.repeat?.x,t.repeat?.y,t.rotation]:null)]);
 }
 function nativeMaterial(material:LegacyMaterial,node:LegacyNode):MaterialRecord {
  const skinned=!!node.isSkinnedMesh,key=objectId(material)*2+Number(skinned);
  let record=materials.get(key);
  if(!record){
   if(material.isShaderMaterial){
    const resolved=options.resolveShaderMaterial?.(material,node,{geometryMode:mode(material),assets,resolveTexture});
    if(!resolved)throw Error('native-shader-material-unresolved: '+(material.name||material.uuid||node.name||material.type||'ShaderMaterial'));
    record={...resolved,used:frame,material,node};
   }else record={handle:assets.create(materialAsset(material,skinned)).unwrap(),owned:true,used:frame,material,node,signature:materialSignature(material)};
   materials.set(key,record);
  }else if(!material.isShaderMaterial&&record.synced!==frame){
   for(const texture of [material.map,material.alphaMap,material.normalMap,material.emissiveMap])if(texture)resolveTexture(texture);
   const signature=materialSignature(material);
   if(signature!==record.signature){assets.replace(record.handle,materialAsset(material,skinned)).unwrap();record.signature=signature;}
  }
  record.used=frame;if(record.synced!==frame){record.update?.(material,node);record.synced=frame;}return record;
 }
 function nativeGeometry(node:LegacyNode,material:LegacyMaterial,tint?:[number,number,number],instanceIndex?:number):MeshRecord|undefined {
  const original=node.geometry,geometryMode=mode(material);if(!original&&!node.isSprite)return;
  if(original?.drawRange?.count===0)return;
  const activeSource=original&&activeGeometry(original);
  const custom=activeSource&&options.customDeformGeometry?.(material,activeSource,node,camera!,{instanceIndex}),source=custom??activeSource;
  const unique=geometryMode!=='standard'||!!custom;
  const key=node.isSprite?'sprite-quad':geometryId(original!)+(unique?'/'+objectId(node):'')+
   '/topology/'+(node.isPoints?'points':node.isLineSegments?'line-list':node.isLineLoop?'line-loop':node.isLine?'line-strip':'triangles')+
   '/slots/'+(Array.isArray(node.material)?node.material.length:'single')+
   (geometryMode==='field'?'/field/'+(instanceIndex??0):'')+(tint?'/tint/'+tint.join(','):'');
  const revision=node.isSprite?'quad':geometryRevision(source!)+(geometryMode==='telegraph'?'/'+JSON.stringify(Object.fromEntries(['dimensions','shape','slope'].map(key=>[key,material.uniforms?.[key]?.value]))):
   geometryMode==='stroke'||custom?'/'+frame:'');
  let record=geometries.get(key);
  if(!record||record.revision!==revision){
   // Transferred surfaces read deformed positions and varyings directly.
   // A stable topology needs only those changed vertex lanes, not a new asset,
   // regenerated indices and tangents, or a GPU allocation every frame.
   // An attached world-space spark emitter converts authored points back
   // to local space every tick. Its point size and tint are synced separately.
   const worldPoints=node.isPoints&&node.userData?.nativeWorldSpace===true;
   // The built-in deformer owns a new local array each tick, including
   // paused frames. Retain the last array for a cheap equality check.
   const sparkPositions=worldPoints&&options.customDeformGeometry===deformTransferredGeometry?custom?.attributes.position?.array:undefined;
   const streaming=!!custom&&(material.isShaderMaterial||worldPoints)&&geometryMode==='standard'&&!original!.isInstancedBufferGeometry&&!node.isInstancedMesh;
   const channels=streaming?(['position','normal','color','uv','uv1','tangent'] as const).filter(k=>source!.attributes[k]?.count===source!.attributes.position!.count):[];
   const layout=streaming?[source!.attributes.position!.count,original!.index?objectId(original!.index):0,original!.index?.version??0,
    original!.drawRange?.start,original!.drawRange?.count,JSON.stringify(original!.groups??[]),channels.join('/')].join('|'):'';
   const version=(a:AttributeLike)=>a.version??a.data?.version??0;
   if(record?.streams&&layout===record.streams.layout){
    const next=new Map<AttributeLike,number>(),ranges:MeshRange[]=[];
    for(const channel of channels){
     const a=source!.attributes[channel]!,v=version(a);next.set(a,v);
     if(record.streams.attributes.get(a)===v)continue;
     const size=channel==='color'||channel==='tangent'?4:channel==='position'||channel==='normal'?3:2;
     const values=a.array instanceof Float32Array&&!a.data&&a.itemSize===size?a.array.subarray(0,a.count*size):floats(a,size);
     const previous=record.streams.sparkPositions;
     if(channel==='position'&&sparkPositions&&previous&&values.every((v,i)=>v===previous[i]))continue;
     ranges.push({attribute:channel,first:0,values});
    }
    if(ranges.length)assets.writeRange(record.handle,ranges).unwrap();
    record.streams.attributes=next;record.streams.sparkPositions=sparkPositions;
    record.revision=revision;record.used=frame;return record;
   }
   const projection={mode:geometryMode,uniforms:material.uniforms,world:node.matrixWorld,camera:camera!.matrixWorld,instanceIndex,tint,materialCount:Array.isArray(node.material)?node.material.length:1,grouped:Array.isArray(node.material),
    topology:node.isPoints?'point-list' as const:node.isLineSegments?'line-list' as const:node.isLine?'line-strip' as const:'triangle-list' as const,loop:node.isLineLoop};
   let content:MeshAsset|undefined,bankLayout:string|undefined;
   if(node.isSprite)content=createPlaneGeometry(1,1).unwrap();
   else if(original?.isInstancedBufferGeometry&&!node.isInstancedMesh){
    const inferred=Math.min(...Object.values(original.attributes).filter(attribute=>attribute.isInstancedBufferAttribute).map(attribute=>attribute.count));
    const count=Number.isFinite(original.instanceCount)?original.instanceCount!:inferred;
    if(!Number.isFinite(count)||count<0||count>4096)throw Error('native-instanced-buffer-count-invalid: '+count);
    if(count>1&&!custom)throw Error('native-instanced-vertex-deformer-missing: '+(node.name??material.uuid));
    // Cloud seeds (uv1) and cinder tints depend only on source attributes.
    // The camera, clock and palm anchors move vertices, not indices or UVs.
    // Rebuild on a new source layout, otherwise stream one position lane.
    const family=custom&&options.customDeformGeometry===deformTransferredGeometry&&!node.userData?.nativeWorldSpace
     ?classifyTransferredVertex(material):undefined;
    // A textured cinder would also need its UV-derived tangents rebuilt.
    if((family==='avatar-mist-banks'||family==='rift-cinders'&&!original.attributes.uv)&&activeSource===original&&Number.isInteger(count)){
     bankLayout=[family,count,geometryRevision(original),original.index&&objectId(original.index),
      ...Object.values(original.attributes).map(objectId)].join('/');
    }
    if(bankLayout&&record?.banks?.layout===bankLayout){
     const positions=record.banks.positions;
     for(let index=0;index<count;index++){
      const part=index===0?source!:options.customDeformGeometry!(material,original,node,camera!,{instanceIndex:index})!;
      const values=part.attributes.position!.array!;
      positions.set(values,index*values.length);
     }
     assets.writeRange(record.handle,[{attribute:'position',first:0,values:positions}]).unwrap();
     record.revision=revision;record.used=frame;return record;
    }
    const parts:MeshAsset[]=[];
    for(let index=0;index<count;index++){
     const transformed=index===0?source!:options.customDeformGeometry!(material,original,node,camera!,{instanceIndex:index})!;
     const projected=projectGeometry(transformed,{...projection,instanceIndex:index});if(projected)parts.push(projected);
    }
    content=mergeProjectedGeometry(parts);
   }else content=projectGeometry(source!,projection);
   if(!content)return;
   if(record){assets.replace(record.handle,content).unwrap();record.revision=revision;}
   else{record={handle:assets.create(content).unwrap(),revision,used:frame};geometries.set(key,record);}
   record.banks=bankLayout?{layout:bankLayout,positions:new Float32Array((content.attributes.position as Float32Array).length)}:undefined;
   if(streaming)record.streams={layout,sparkPositions,attributes:new Map(channels.map(k=>{const a=source!.attributes[k]!;return [a,version(a)];}))};
  }
  record.used=frame;return record;
 }
 function spriteMatrix(node:LegacyNode,material:LegacyMaterial){
  const source=node.matrixWorld.elements,cm=camera!.matrixWorld.elements,transform=nativeTransform(node.matrixWorld),rotation=material.rotation??0;
  const cos=Math.cos(rotation),sin=Math.sin(rotation),matrix=identity(),right=[cm[0]!,cm[1]!,cm[2]!],up=[cm[4]!,cm[5]!,cm[6]!];
  for(let k=0;k<3;k++){
   const r=(right[k]!*cos+up[k]!*sin)*transform.scale[0],u=(-right[k]!*sin+up[k]!*cos)*transform.scale[1];
   matrix[k]=r;matrix[4+k]=u;matrix[8+k]=cm[8+k]!;
   matrix[12+k]=source[12+k]!+r*(.5-(node.center?.x??.5))+u*(.5-(node.center?.y??.5));
  }
  // Transparent sleeves don't write depth. Move only tagged readouts
  // along the view ray for sorting, preserving their projected outline.
  if(node.userData?.nativeOverlay&&material.depthTest===false&&camera!.isPerspectiveCamera){
   let depth=0;
   for(let k=0;k<3;k++)depth+=(cm[12+k]!-matrix[12+k]!)*cm[8+k]!;
   const front=Math.max(.5,2*(camera!.near??.1));
   if(depth>front){
    const ratio=front/depth;
    for(let k=0;k<3;k++){
     matrix[k]=matrix[k]!*ratio;matrix[4+k]=matrix[4+k]!*ratio;
     matrix[12+k]=cm[12+k]!+(matrix[12+k]!-cm[12+k]!)*ratio;
    }
   }
  }
  return matrix;
 }
 function coloredGeometry(node:LegacyNode,count:number){
  const original=node.geometry!,revision=geometryRevision(original)+'/'+count;
  const key=geometryId(original)+'/colored-instances/'+objectId(node);
  let record=geometries.get(key);
  const colorsRevision=(node.instanceMatrix!.version??0)+'/'+(node.instanceColor!.version??0);
  if(!record||record.revision!==revision){
   const stream=createColoredInstanceStream(original,count);if(!stream)return;
   stream.update(node.instanceMatrix!.array,node.instanceColor!.array);
   const mesh=stream.mesh();
   if(record){assets.replace(record.handle,mesh).unwrap();record.revision=revision;}
   else{record={handle:assets.create(mesh).unwrap(),used:frame,revision};geometries.set(key,record);}
   record.colors={stream,revision:colorsRevision};
  }else if(record.colors!.revision!==colorsRevision){
   const {stream}=record.colors!;stream.update(node.instanceMatrix!.array,node.instanceColor!.array);
   assets.writeRange(record.handle,stream.ranges).unwrap();record.colors!.revision=colorsRevision;
  }
  record.used=frame;return record;
 }
 function prepareDraw(node:LegacyNode,tint?:[number,number,number],instanceIndex?:number,baked?:MeshRecord){
  const list=Array.isArray(node.material)?node.material:node.material?[node.material]:[];if(!list.length||list.some(m=>m.visible===false))return;
  const shape=baked??nativeGeometry(node,list[0]!,tint,instanceIndex);if(!shape)return;
  const refs=list.map(material=>nativeMaterial(material,node).handle);
  const layer=node.renderOrder??0;
  const key=shape.handle+'/'+refs.join('/')+'/'+layer;let batch=batches.get(key);
  if(!batch){
   const entity=world.spawn({component:Transform,data:{}},{component:MeshFilter,data:{assetHandle:shape.handle}},
    {component:MeshRenderer,data:{materials:refs}},{component:Instances,data:{transforms:new Float32Array(0)}},
    {component:Visibility,data:visible(false)},{component:ShadowParticipation,data:{cast:!!node.castShadow,receive:node.receiveShadow!==false}}).unwrap();
   if(layer)world.addComponent(entity,{component:Layer,data:{value:layer}}).unwrap();
   batch={id:entity,mesh:shape.handle,materials:refs,transforms:[],used:frame,visible:false};batches.set(key,batch);
  }
  if(node.isPoints){
   const material=list[0]!,worldSize=node.userData?.nativePointSizeUnits?node.userData.nativePointSizeUnits==='world':material.sizeAttenuation!==false;
   const data={size:Number(node.userData?.nativePointSize??((material.size??1)*(worldSize?Math.tan((camera!.fov??60)*Math.PI/360):1))),
    sizeUnits:worldSize?PointSizeUnitsValue.world:PointSizeUnitsValue.pixels,shape:PointShapeValue.soft};
   if(world.get(batch.id,Points).ok)world.set(batch.id,Points,data).unwrap();else world.addComponent(batch.id,{component:Points,data}).unwrap();
  }else if(node.isLine){
   const material=list[0]!,data={width:material.linewidth??1,widthUnits:LineWidthUnitsValue.pixels,cap:LineCapValue.butt,
    dashSize:material.dashSize??0,gapSize:material.gapSize??0,dashOffset:material.dashOffset??0};
   if(world.get(batch.id,Lines).ok)world.set(batch.id,Lines,data).unwrap();else world.addComponent(batch.id,{component:Lines,data}).unwrap();
  }
  return batch;
 }
 function appendDraw(batch:Batch|undefined,matrix:ArrayLike<number>){
  if(!batch)return;
  for(let i=0;i<16;i++)batch.transforms.push(Math.fround(matrix[i]!));batch.used=frame;instanceCount++;
 }
 function sharesInstanceGeometry(node:LegacyNode){
  // Custom deformers can read instanceIndex. Only the built-in rigid path
  // can reuse a draw unconditionally across the live slots of one emitter.
  if(node.instanceColor||node.userData?.nativeWorldSpace)return false;
  const material=Array.isArray(node.material)?node.material[0]:node.material;
  if(!material||mode(material)!=='standard')return false;
  return !options.customDeformGeometry||(
   options.customDeformGeometry===deformTransferredGeometry&&classifyTransferredVertex(material)==='identity'
  );
 }
 function syncLight(node:LegacyNode,shown:boolean){
  let record=lights.get(node);const type=node.type??'';
  if(!['DirectionalLight','PointLight','SpotLight','HemisphereLight','AmbientLight'].includes(type)){warnings.add('unsupported-light:'+type);return;}
  if(type==='HemisphereLight'||type==='AmbientLight'){
   const intensity=shown?Math.max(0,finite(node.intensity,1)):0;if(intensity<=0)return;
   const sky=colour(node.color),ground=colour(type==='HemisphereLight'?node.groundColor??node.color:node.color);
   for(let i=0;i<3;i++){ambientColour[i]!+=sky[i]!*intensity;ambientGround[i]!+=ground[i]!*intensity;}
   ambientIntensity+=intensity;ambientSources++;return;
  }
  if(!record){record={id:world.spawn({component:Transform,data:{}},{component:Visibility,data:visible(shown)}).unwrap(),used:frame};lights.set(node,record);}
  record.used=frame;world.set(record.id,Transform,nativeTransform(node.matrixWorld)).unwrap();world.set(record.id,Visibility,visible(shown)).unwrap();
  node.target?.updateWorldMatrix?.(true,false);
  const rgb=colour(node.color),intensity=shown?finite(node.intensity,1):0,m=node.matrixWorld.elements,target=node.target?.matrixWorld.elements;
  const dx=(target?.[12]??0)-m[12]!,dy=(target?.[13]??0)-m[13]!,dz=(target?.[14]??0)-m[14]!,length=Math.hypot(dx,dy,dz)||1;
  const direction:[number,number,number]=[dx/length,dy/length,dz/length];
  if(type==='DirectionalLight'){
   if(intensity<=0){if(world.get(record.id,DirectionalLight).ok)world.removeComponent(record.id,DirectionalLight).unwrap();return;}
   const data={color:rgb,intensity,direction,castShadow:!!node.castShadow};
   if(world.get(record.id,DirectionalLight).ok)world.set(record.id,DirectionalLight,data).unwrap();else world.addComponent(record.id,{component:DirectionalLight,data}).unwrap();
  }else if(type==='PointLight'){
   const data={color:rgb,intensity,range:node.distance&&node.distance>0?node.distance:0};
   if(world.get(record.id,PointLight).ok)world.set(record.id,PointLight,data).unwrap();else world.addComponent(record.id,{component:PointLight,data}).unwrap();
  }else if(type==='SpotLight'){
   const outer=(node.angle??Math.PI/3)*180/Math.PI,data={color:rgb,intensity,direction,range:node.distance&&node.distance>0?node.distance:0,outerConeDeg:outer,innerConeDeg:outer*(1-(node.penumbra??0)),castShadow:!!node.castShadow};
   if(world.get(record.id,SpotLight).ok)world.set(record.id,SpotLight,data).unwrap();else world.addComponent(record.id,{component:SpotLight,data}).unwrap();
  }
 }
 function removeSkylight(){if(skylightEntity!==undefined){world.despawn(skylightEntity).unwrap();skylightEntity=undefined;}}
 function beginHandoff(){
  // The city releases its lights before asynchronous actor preparation.
  // The first scene sync replaces this skylight in place or removes it.
  if(disposed||options.lights===false)return;
  setActive(true);
  if(skylightEntity===undefined)skylightEntity=world.spawn({component:Skylight,data:{
   color:[.52,.68,.96],groundColor:[.32,.27,.36],intensity:.55,
  }}).unwrap();
 }
 function syncSkylight(){
  // Native extraction selects one Skylight. Preserve all legacy ambient and
  // hemisphere contributions in that one entity, with no zero-light selector.
  if(ambientIntensity<=0){removeSkylight();return;}
  const data={color:ambientColour.map(value=>value/ambientIntensity) as [number,number,number],
   groundColor:ambientGround.map(value=>value/ambientIntensity) as [number,number,number],intensity:ambientIntensity/Math.PI};
  if(skylightEntity===undefined)skylightEntity=world.spawn({component:Skylight,data}).unwrap();
  else world.set(skylightEntity,Skylight,data).unwrap();
 }
 function syncCamera(next:LegacyNode){
  if(!hasActivated){previousCamera=getActiveCamera(world);hasActivated=true;}
  world.set(cameraEntity,Transform,nativeTransform(next.matrixWorld)).unwrap();
  const projection=next.isOrthographicCamera?orthographic({left:next.left??-1,right:next.right??1,top:next.top??1,bottom:next.bottom??-1,near:next.near??.05,far:next.far??4000}):
   perspective({fov:2*Math.atan(Math.tan((next.fov??60)*Math.PI/360)/(next.zoom??1)),aspect:next.aspect??1.6,near:next.near??.05,far:next.far??4000});
  const background=scene?.background as Colour|undefined;
  world.set(cameraEntity,Camera,{...projection,tonemap:TONEMAP_ACES_FILMIC,
   ...(options.cinematic||scene?.userData?.islandFeedback||scene?.userData?.court?{bloom:BLOOM_ENABLED,bloomThreshold:scene?.userData?.court?.72:1.02,bloomIntensity:scene?.userData?.court?.36:.22,bloomSmoothWidth:.26,bloomRadius:.46,antialias:ANTIALIAS_FXAA}:{}),
   ...(background&&typeof background.r==='number'?{clearColor:[background.r,background.g,background.b,1] as [number,number,number,number]}:{})}).unwrap();
  if(options.activateCamera!==false)setActiveCamera(world,cameraEntity);
 }
 function syncFog(){
  if(options.fog===false)return;const fog=scene?.fog;
  if(!fog){if(fogEntity!==undefined){world.despawn(fogEntity).unwrap();fogEntity=undefined;}return;}
  const data={color:colour(fog.color),mode:fog.isFogExp2?FogModeValue.exp2:FogModeValue.linear,near:fog.near??0,far:fog.far??100,density:fog.density??.02};
  if(fogEntity===undefined)fogEntity=world.spawn({component:Fog,data}).unwrap();else world.set(fogEntity,Fog,data).unwrap();
 }
 function prune(){
  for(const [key,batch]of batches)if(batch.used!==frame){world.despawn(batch.id).unwrap();batches.delete(key);}
  for(const [key,record]of geometries)if(record.used!==frame){assets.release(record.handle).unwrap();geometries.delete(key);}
  for(const [key,record]of materials)if(record.used!==frame){record.dispose?.();if(record.owned)assets.release(record.handle).unwrap();materials.delete(key);}
  for(const [key,record]of textures)if(record.used!==frame){record.texture.dispose();textures.delete(key);}
  for(const [key,record]of dataTextures)if(record.used!==frame){assets.release(record.handle).unwrap();dataTextures.delete(key);}
  for(const [key,record]of samplers)if(record.used!==frame){assets.release(record.handle).unwrap();samplers.delete(key);}
  for(const [key,record]of lights)if(record.used!==frame){world.despawn(record.id).unwrap();lights.delete(key);}
  for(const [proxy,last]of actorProxies)if(last!==frame){options.actors?.releaseActor(proxy);actorProxies.delete(proxy);}
  for(const [proxy,record]of attached)if(record.used!==frame)world.set(record.entity,Visibility,visible(false)).unwrap();
 }
 // Static pools have long gaps between strikes. Prepare the immutable
 // vertex data on scene entry, without a renderer or a dummy instance.
 // A skipped frame (including endScene) invalidates the old lease.
 const poolMeshes=new WeakMap<LegacyNode,{geometry:LegacyNode['geometry'];record:MeshRecord}>();
 function keepPoolMesh(node:LegacyNode){
  const material=node.material;
  if(!node.geometry||node.instanceColor||!material||Array.isArray(material)||material.isShaderMaterial)return;
  const held=poolMeshes.get(node);
  if(held&&held.geometry===node.geometry&&held.record.used>=frame-1){
   held.record.used=frame;
   return;
  }
  const record=nativeGeometry(node,material);
  if(record)poolMeshes.set(node,{geometry:node.geometry,record});
 }
 function sync(nextScene:LegacyNode,nextCamera:LegacyNode){
  if(disposed)throw Error('native-bridge-disposed');if(!active)return;scene=nextScene;camera=nextCamera;frame++;visited=meshCount=instanceCount=skippedSkins=0;
  ambientIntensity=ambientSources=0;ambientColour.fill(0);ambientGround.fill(0);
  for(const batch of batches.values())batch.transforms.length=0;
  scene.updateMatrixWorld?.(true);camera.updateWorldMatrix?.(true,false);camera.updateMatrixWorld?.(true);
  syncCamera(camera);syncFog();
  // The forward pass has one directional slot. Keep the authored key
  // (prefer the shadow caster) and retain a little diffuse fill from rims.
  let keyLight:LegacyNode|undefined;
  function collectSun(node:LegacyNode,shown:boolean){
   if(!shown||finite(node.intensity,1)<=0)return;
   if(!keyLight){keyLight=node;return;}
   if(node.castShadow&&!keyLight.castShadow){const fill=keyLight;keyLight=node;node=fill;}
   const rgb=colour(node.color),fill=finite(node.intensity,1)*.14;
   for(let i=0;i<3;i++){ambientColour[i]!+=rgb[i]!*fill;ambientGround[i]!+=rgb[i]!*fill;}
   ambientIntensity+=fill;ambientSources++;
  }
  function visit(node:LegacyNode,parentVisible:boolean){
   visited++;const shown=parentVisible&&node.visible!==false,attachment=attached.get(node);
   if(attachment){world.set(attachment.entity,Transform,nativeTransform(node.matrixWorld)).unwrap();world.set(attachment.entity,Visibility,visible(shown)).unwrap();attachment.used=frame;}
   if(node.userData?.nativeActor!==undefined){options.actors?.syncActor(node);actorProxies.set(node,frame);if(!options.actors)warnings.add('native-actor-loader-missing:'+node.name);}
   if(node.isLight&&options.lights!==false){
    if(node.type==='DirectionalLight')collectSun(node,shown);
    else syncLight(node,shown);
   }
   if(node.isInstancedMesh&&node.userData?.nativeKeepGeometry&&(!shown||!node.count))keepPoolMesh(node);
   if(node.isSkinnedMesh){if(node.userData?.nativeActorNode===undefined)skippedSkins++;}
   else if(shown&&node.userData?.nativeActorNode===undefined&&!attachment&&(node.isMesh||node.isSprite||node.isPoints||node.isLine)){
    meshCount++;
    if(node.isInstancedMesh){
     const matrices=node.instanceMatrix?.array,count=Math.min(node.count??0,Math.floor((matrices?.length??0)/16));
     if(count>0&&node.instanceColor&&node.material&&!Array.isArray(node.material)&&!node.material.isShaderMaterial&&node.geometry){
      const baked=coloredGeometry(node,count);if(baked)appendDraw(prepareDraw(node,undefined,undefined,baked),node.matrixWorld.elements);
     }else if(matrices&&count>0){
      let batch:Batch|undefined,shared:boolean|undefined;
      const a=node.matrixWorld.elements,b=matrices,out=instanceTransform;
      for(let i=0;i<count;i++){
       const offset=i*16;
       // A zero-sized instance is the source emitter's inactive particle slot.
       if(!(b[offset]||b[offset+1]||b[offset+2]||b[offset+4]||b[offset+5]||b[offset+6]||b[offset+8]||b[offset+9]||b[offset+10]))continue;
       if(!batch||!shared){
        const c=node.instanceColor?.array,tint=c?[Number(c[i*3]),Number(c[i*3+1]),Number(c[i*3+2])] as [number,number,number]:undefined;
        batch=prepareDraw(node,tint,i);
        if(!batch)continue;
        shared??=sharesInstanceGeometry(node);
       }
       for(let col=0;col<4;col++){
        const k=offset+col*4;
        for(let row=0;row<4;row++)out[col*4+row]=a[row]!*b[k]!+a[4+row]!*b[k+1]!+a[8+row]!*b[k+2]!+a[12+row]!*b[k+3]!;
       }
       appendDraw(batch,out);
      }
     }
    }else appendDraw(prepareDraw(node),node.isSprite?spriteMatrix(node,Array.isArray(node.material)?node.material[0]!:node.material!):node.matrixWorld.elements);
   }
   for(const child of node.children??[])visit(child,shown);
  }
  visit(scene,true);
  if(keyLight)syncLight(keyLight,true);
  syncSkylight();
  for(const batch of batches.values())if(batch.used===frame){
   if(batch.previous?.length!==batch.transforms.length||!batch.previous.every((v,i)=>v===batch.transforms[i])){
    const transforms=new Float32Array(batch.transforms);world.set(batch.id,Instances,{transforms}).unwrap();batch.previous=transforms;
   }
   if(!batch.visible){world.set(batch.id,Visibility,visible(true)).unwrap();batch.visible=true;}
  }
  prune();
 }
 function attachNativeActor(proxy:LegacyNode,entity:EntityHandle,settings:{owned?:boolean}={}){
  if(!world.get(entity,Transform).ok)world.addComponent(entity,{component:Transform,data:{}}).unwrap();
  if(!world.get(entity,Visibility).ok)world.addComponent(entity,{component:Visibility,data:visible(false)}).unwrap();
  attached.set(proxy,{entity,owned:!!settings.owned,used:0});
  return ()=>{const record=attached.get(proxy);if(record?.owned)world.despawn(record.entity).unwrap();attached.delete(proxy);};
 }
 function dispose(){
  if(disposed)return;setActive(false);disposed=true;
  for(const batch of batches.values())world.despawn(batch.id).unwrap();batches.clear();
  for(const record of geometries.values())assets.release(record.handle).unwrap();geometries.clear();
  for(const record of materials.values()){record.dispose?.();if(record.owned)assets.release(record.handle).unwrap();}materials.clear();
  for(const record of textures.values())record.texture.dispose();textures.clear();
  for(const record of dataTextures.values())assets.release(record.handle).unwrap();dataTextures.clear();
  for(const record of samplers.values())assets.release(record.handle).unwrap();samplers.clear();
  for(const record of lights.values())world.despawn(record.id).unwrap();lights.clear();
  for(const proxy of actorProxies.keys())options.actors?.releaseActor(proxy);actorProxies.clear();
  for(const record of attached.values())if(record.owned)world.despawn(record.entity).unwrap();attached.clear();
  if(fogEntity!==undefined)world.despawn(fogEntity).unwrap();if(cameraOwned)world.despawn(cameraEntity).unwrap();
 }
 function setActive(value:boolean){
  if(disposed||active===value)return;active=value;
  if(!active){
   removeSkylight();ambientIntensity=ambientSources=0;ambientColour.fill(0);ambientGround.fill(0);
   for(const batch of batches.values()){world.set(batch.id,Visibility,visible(false)).unwrap();batch.visible=false;}
   for(const {id}of lights.values()){
    world.set(id,Visibility,visible(false)).unwrap();
    if(world.get(id,PointLight).ok)world.set(id,PointLight,{intensity:0}).unwrap();
    if(world.get(id,SpotLight).ok)world.set(id,SpotLight,{intensity:0}).unwrap();
    if(world.get(id,DirectionalLight).ok)world.removeComponent(id,DirectionalLight).unwrap();
   }
   for(const {entity}of attached.values())world.set(entity,Visibility,visible(false)).unwrap();
   for(const proxy of actorProxies.keys())options.actors?.releaseActor(proxy);actorProxies.clear();
   if(fogEntity!==undefined){world.despawn(fogEntity).unwrap();fogEntity=undefined;}
   if(hasActivated&&options.activateCamera!==false){if(previousCamera)setActiveCamera(world,previousCamera.entity);else world.removeResource('ActiveCamera');}
   hasActivated=false;
  }
 }
 function diagnostics(){return {frame,visited,meshes:meshCount,instances:instanceCount,batches:batches.size,
  geometryAssets:geometries.size,materialAssets:materials.size,canvasTextures:textures.size,dataTextures:dataTextures.size,samplers:samplers.size,lights:lights.size+(skylightEntity!==undefined?1:0),ambientSources,
  nativeActors:actorProxies.size+attached.size,skippedSkins,warnings:[...warnings],disposed,active};}
 function endScene(){
  if(disposed)return;setActive(false);
  // A suspended bridge may resume the same frame, but a completed encounter
  // should release its meshes, material leases and world-owned draw entities.
  frame++;prune();scene=camera=undefined;visited=meshCount=instanceCount=skippedSkins=0;
 }
 return {sync,dispose,attachNativeActor,resolveTexture,resolveMaterial:(material:LegacyMaterial,node:LegacyNode)=>nativeMaterial(material,node).handle,
  setActive,beginHandoff,suspend:()=>setActive(false),endScene,diagnostics,getStats:diagnostics,cameraEntity};
}
