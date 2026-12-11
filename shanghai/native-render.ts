import overlayAssets from './overlay-assets.json';
import {architectureLayer,streamStreetDetails} from './street-detail-stream.ts';
import {loadStreamedCityMesh} from './streamed-city-mesh.ts';
import cityDistrictBytes from './city-district-bytes.json';
import walkableMeshes from './walkable.json';
import groundSurvey from './walk-grid.json';
import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {ChildOf,Children,Name,GlobalTransform,Transform,worldDespawnScene} from '@forgeax/engine/scene';
import {MeshFilter,MeshRenderer,Visibility,VisibilityStateValue,Materials,SkyboxBackground,Fog,FogModeValue,CanvasTexture,PointLight,ShadowParticipation} from '@forgeax/engine/render';
import {AnimationPlayer,bindAnimationTargets} from '@forgeax/engine/animation';
import {createPrimitiveMesh,createPlaneGeometry,createTorusGeometry,meshFromInterleaved} from '@forgeax/engine/geometry';
import {surfaceId,names,packageId} from './surfaces.ts';
import {actor,cityMeshes} from './asset-ids.ts';
import {riverBanks} from './river-channel.ts';
import {riverMesh,riverRippleMesh} from './river-mesh.ts';
import {traffic} from './traffic.js';
import type {AnimationClip} from '@forgeax/engine/types';
import {glidePose} from './glide-pose.ts';
import {onRoof,roofSite} from './rooftop-site.js';
import {flightWindMesh,type FlightWindShape} from './flight-wind-mesh.ts';
import {groupedBoxMesh,type Piece} from './static-props.ts';
import {createApartmentView} from './apartment-view.ts';
import {cloudCeiling} from './sky-weather.ts';
import {cityFog} from './cel-fog.ts';
import {bladeCelId,residentCelId} from './cel-actors.ts';
import {arenaFinishes} from './entrance-finishes.ts';
import {createHostRenderScope} from './transferred/host-render-scope.ts';
import rapierBlendspace from './transferred/actors/rapier-blendspace.json';
import type {AssetHandle} from '@forgeax/engine/types';
function guid(id:string){const r=AssetGuid.parse(id);if(!r.ok)throw r.error;return r.value;}
import durationsByRole from './durations.json';
type V=[number,number,number];type Q=[number,number,number,number];
export async function nativeRender(world:World,assets:AssetRegistry){
 const view=createApartmentView(world,assets),owned:EntityHandle[]=[],resources:{release:()=>void}[]=[];
 const transferredScope=createHostRenderScope(world);let residentReplaced=false,flightSword:EntityHandle|undefined,flightSwordVisible=false;
 function keep<T>(v:T,release:(v:T)=>void){resources.push({release:()=>release(v)});return v;}
 const mesh=(type:'cube'|'sphere')=>keep(assets.create(createPrimitiveMesh(type).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 const cube=mesh('cube'),sphere=mesh('sphere'),ring=keep(assets.create(createTorusGeometry(1,.045,8,48).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 const mat=(m:ReturnType<typeof Materials.standard>)=>keep(assets.create(m).unwrap(),h=>assets.release(h).unwrap());
 const [facade,river,reflection,cloudMaterial]=await Promise.all(names.map(async n=>keep((await assets.load(surfaceId(n),'material')).unwrap(),h=>assets.release(h).unwrap())));
 const fogSurfaces=[facade,reflection,river];
 let fogPlane:Q=[0,0,0,0];
 function updateFogPlane(p:V,q:Q,indoors:boolean){
  const [x,y,z,w]=q;
  const nx=-2*(x*z+w*y),ny=2*(w*x-y*z),nz=2*(x*x+y*y)-1;
  const next:Q=indoors?[0,0,0,0]:[nx,ny,nz,-(nx*p[0]+ny*p[1]+nz*p[2])];
  if(next.every((value,i)=>Math.abs(value-fogPlane[i]!)<.00001))return;
  fogPlane=next;
  for(const material of fogSurfaces)assets.update(material,{values:{celFogPlane:fogPlane}}).unwrap();
 }
 const waterMesh=keep(assets.create(riverMesh()).unwrap(),h=>assets.release(h).unwrap());
 let waterRipple:typeof waterMesh|undefined;
 const palette=new Map<string,typeof facade>();
 let cameraPosition:V|undefined;
 function surface(color:string,lit:boolean){const k=color+lit;if(!palette.has(k))palette.set(k,mat(lit?Materials.unlit(color):Materials.standard({baseColor:color,roughness:.77,specular:.12})));return palette.get(k)!;}
 function spawnDrawable(geom:typeof cube,m:typeof facade,pos:V,scale:V){
  const id=world.spawn({component:Transform,data:{pos,scale}},{component:MeshFilter,data:{assetHandle:geom}},{component:MeshRenderer,data:{materials:[m]}}).unwrap();
  if(m===reflection||m===river||m===cloudMaterial){
   world.addComponent(id,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
  }
  return id;
 }
 function drawable(geom:typeof cube,m:typeof facade,pos:V,scale:V=[1,1,1]){
  const id=spawnDrawable(geom,m,pos,scale);owned.push(id);return id;
 }
 const [spellMaterial,flightMaterial,scanMaterial]=await Promise.all(['realm-spell','flight-flow','spirit-scan'].map(async key=>
  keep((await assets.load(AssetGuid.derive(packageId,'material/'+key),'material')).unwrap(),h=>assets.release(h).unwrap())));
 const flightWarmupTile=23,scanWarmupTile=28;
 const isFlightTile=(tile:number)=>tile===15||tile===16||tile>=19&&tile<=flightWarmupTile;
 const isScanTile=(tile:number)=>tile===14||tile===17||(tile>=27&&tile<=30);
 const spellQuads=new Map<number,typeof cube>();
 type WingFilm={parent:EntityHandle;pos:V;quat:Q;scale:V};
 function spellShape(tile:number,block=false,film?:WingFilm){
  const key=block?-tile:tile;
  let geom=spellQuads.get(key);
  if(!geom){
   const meshData=block?createPrimitiveMesh('cube').unwrap():createPlaneGeometry(1,1).unwrap();
   // Both the canonical attribute and the packed vertex stream identify the atlas cell.
   const uv=meshData.attributes?.uv;
   if(!(uv instanceof Float32Array))throw Error('Spell plane requires float UV coordinates');
   for(let i=0;i<uv.length/2;i++){uv[i*2]=Math.min(.9999,uv[i*2]!)+tile;meshData.vertices[i*12+6]=uv[i*2]!;}
   geom=keep(assets.create(meshData).unwrap(),h=>assets.release(h).unwrap());spellQuads.set(key,geom);
   if(block)flightWarmMeshes.push({mesh:geom,material:scanMaterial,scale:.0004});
  }
  const material=isFlightTile(tile)?flightMaterial:isScanTile(tile)?scanMaterial:spellMaterial;
  if(film){
   const {parent,pos,quat,scale}=film;
   return world.spawn({component:Transform,data:{pos,quat,scale}},
    {component:ChildOf,data:{parent}},
    {component:Visibility,data:{state:VisibilityStateValue.hidden}},
    {component:MeshFilter,data:{assetHandle:geom}},
    {component:MeshRenderer,data:{materials:[material]}}).unwrap();
  }
  return drawable(geom,material,[0,-900,0]);
 }
 const spellPlane=(tile:number)=>spellShape(tile);
 const spellBlock=(tile:number)=>spellShape(tile,true);
 const wingFilm=(film:WingFilm)=>spellShape(20,false,film);
 const flightWarmMeshes:{mesh:typeof cube;material:typeof facade;scale:number}[]=[];
 const windMeshes=new Map<FlightWindShape,typeof cube>();
 function windRibbon(kind:FlightWindShape){
  let shape=windMeshes.get(kind);
  if(!shape){
   shape=keep(assets.create(flightWindMesh(kind)).unwrap(),h=>assets.release(h).unwrap());
   windMeshes.set(kind,shape);
   flightWarmMeshes.push({mesh:shape,material:flightMaterial,scale:.0004});
  }
  return drawable(shape,flightMaterial,[0,-900,0]);
 }
 const labelQuad=keep(assets.create(createPlaneGeometry(1,1).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 function worldLabel(text:string){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=72;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#12302e';ctx.fillRect(12,6,232,58);
  ctx.strokeStyle='#8edec5';ctx.lineWidth=2;ctx.strokeRect(12,6,232,58);
  ctx.font='bold 31px Microsoft YaHei, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#e5f8df';ctx.fillText(text,128,36,208);
  const texture=keep(new CanvasTexture(canvas,{flipY:false}),t=>t.dispose());
  const material=mat(Materials.unlit('#ffffff',{baseColorTexture:{source:texture.source},renderState:{cullMode:'none'}}));
  return drawable(labelQuad,material,[0,-900,0]);
 }
 function wingMesh(parent:EntityHandle,pieces:Piece[],color:string,lit=false){
  const shape=keep(assets.create(groupedBoxMesh(pieces,[0,0,0])).unwrap(),h=>assets.release(h).unwrap());
  const material=surface(color,lit);
  flightWarmMeshes.push({mesh:shape,material,scale:.002});
  world.spawn({component:Transform,data:{pos:[0,0,0]}},
   {component:ChildOf,data:{parent}},
   {component:MeshFilter,data:{assetHandle:shape}},
   {component:MeshRenderer,data:{materials:[material]}}).unwrap();
 }
 function wingJoint(parent:EntityHandle,pos:V){
  return world.spawn({component:Transform,data:{pos}},{component:ChildOf,data:{parent}}).unwrap();
 }
 function wingMount(){
  const spine=jointsByName.get('spine_04');
  if(spine===undefined)throw Error('ResidentRig is missing its upper spine');
  // Align with the fitted resident's shoulder blades in the Jump clip.
  const unit=1/1.09718;
  return world.spawn({component:Transform,data:{
   pos:[-.14544,-.00906,-.11781],quat:[.499034,-.468818,.499019,-.531182],scale:[unit,unit,unit]
  }},{component:ChildOf,data:{parent:spine}},
    {component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
 }
 function showWings(mount:EntityHandle,visible:boolean){
  world.set(mount,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
 }
 function wingPoint(joint:EntityHandle){
  const transform=world.get(joint,GlobalTransform);
  if(transform.ok)return Array.from(transform.value.world.slice(12,15));
 }
 const projectionMaterial=keep((await assets.load(guid(overlayAssets.material),'material')).unwrap(),h=>assets.release(h).unwrap());
 const projections=new Map<string,typeof cube>();
 await Promise.all(Object.entries(overlayAssets.meshes).map(async ([name,id])=>{
   const handle=(await assets.load(guid(id),'mesh')).unwrap();
   projections.set(name,keep(handle,h=>assets.release(h).unwrap()));
 }));
 function projection(name:string,pos:V,parent?:EntityHandle){
   const shape=projections.get(name);
   if(!shape)throw Error('Missing street projection '+name);
   const id=drawable(shape,projectionMaterial,pos);
   if(parent)world.addComponent(id,{component:ChildOf,data:{parent}}).unwrap();
   return id;
 }
 const actorContact=projection('foot-shadow',[0,-800,0]);
 world.addComponent(actorContact,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
 world.addComponent(actorContact,{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
 let contactVisible=false;
 const streetOverlay=projection('street-projections',[0,0,0]);
 world.addComponent(streetOverlay,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
 let overlayVisible=true;
 const roomMesh=keep((await assets.load(guid('01a23f75-b244-7207-9fc4-1d350f0ab252'),'mesh')).unwrap(),h=>assets.release(h).unwrap());
 const roomMat=keep((await assets.load(AssetGuid.derive(packageId,'material/residence'),'material')).unwrap(),h=>assets.release(h).unwrap());
 drawable(roomMesh,roomMat,[12000,0,0]);
 const routeMat=keep((await assets.load(AssetGuid.derive(packageId,'material/walkable'),'material')).unwrap(),h=>assets.release(h).unwrap());
 const arenaMeshes=new Map<string,{side:string;mesh:typeof cube}[]>();
 await Promise.all(walkableMeshes.map(async entry=>{
   const geom=keep((await assets.load(guid(entry.guid),'mesh')).unwrap(),h=>assets.release(h).unwrap());
   if(!entry.name.startsWith('arena_')){drawable(geom,routeMat,entry.origin as V);return;}
   const [,theme,side]=entry.name.split('_') as [string,string,string];
   const sections=arenaMeshes.get(theme)??[];sections.push({side,mesh:geom});arenaMeshes.set(theme,sections);
 }));

 const sky=keep((await assets.load(AssetGuid.derive(packageId,'environment/night'),'equirect')).unwrap(),h=>assets.release(h).unwrap());
 owned.push(world.spawn({component:SkyboxBackground,data:{equirect:sky}}).unwrap());
 const cloudDeck=keep(assets.create(meshFromInterleaved(new Float32Array([
  -3850,0,-3050,0,-1,0,0,0, 3850,0,-3050,0,-1,0,1,0,
  -3850,0,3050,0,-1,0,0,1, 3850,0,3050,0,-1,0,1,1,
 ]),new Uint32Array([0,1,2,2,1,3])).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 const cloudLayer=drawable(cloudDeck,cloudMaterial,[0,cloudCeiling,245]);
 world.addComponent(cloudLayer,{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
 drawable(waterMesh,river,[0,0,0]);
 const fog=world.spawn({component:Fog,data:{mode:FogModeValue.exp2,...cityFog}}).unwrap();owned.push(fog);
 const anchor=world.spawn({component:Transform,data:{pos:[12000,0,0]}}).unwrap();owned.push(anchor);
 const fit=world.spawn({component:Transform,data:{pos:[-.0034,-.00275,-.168],scale:[1.09718,1.09718,1.09718],quat:[0,-.70710678,0,.70710678]}},{component:ChildOf,data:{parent:anchor}}).unwrap();owned.push(fit);
 const scene=keep((await assets.load(guid(actor.scene),'scene')).unwrap(),h=>assets.release(h).unwrap());
 const skin=keep((await assets.load(guid(actor.skin),'skin')).unwrap(),h=>assets.release(h).unwrap());
 const residentCel=keep((await assets.load(residentCelId,'material')).unwrap(),h=>assets.release(h).unwrap());
 const instance=assets.instantiate(scene,world,fit).unwrap();const joints:EntityHandle[]=[];
 function collect(parent:EntityHandle){
  const children=world.get(parent,Children);
  if(!children.ok)return;
  for(const entity of children.value.entities){
   const child=entity as EntityHandle;
   if(world.get(child,Name).ok)joints.push(child);
   if(world.get(child,MeshRenderer).ok)world.set(child,MeshRenderer,{materials:[residentCel]}).unwrap();
   collect(child);
  }
 }
 collect(instance);const root=joints.find(e=>world.get(e,Name).unwrap().value==='ResidentRig');if(!root)throw Error('ResidentRig is missing');
 const residentClips=Object.keys(actor.clips) as (keyof typeof actor.clips)[];
 const clips=await Promise.all(residentClips.map(async k=>keep((await assets.load(guid(actor.clips[k]),'animation-clip')).unwrap(),h=>assets.release(h).unwrap())));
 const clipNames:string[]=[...residentClips];
 const durations=residentClips.map(k=>durationsByRole[k]);
 let active=0,previous=-1,fade=1;const weights:number[]=clips.map((_,i)=>i===0?1:0);
 world.addComponent(root,{component:AnimationPlayer,data:{clips,times:clips.map(()=>0),weights,speeds:clips.map(()=>1)}}).unwrap();
 bindAnimationTargets(world,root,joints).unwrap();
 const jointsByName=new Map(joints.map(e=>[world.get(e,Name).unwrap().value,e]));
 const jump=assets.read<'animation-clip',AnimationClip>(clips[residentClips.indexOf('Jump')]!).unwrap();
 const glide=keep(assets.create(glidePose(world,jump,jointsByName)).unwrap(),h=>assets.release(h).unwrap());
 const glideIndex=clips.length;
 clipNames.push('Glide');clips.push(glide);durations.push(1);weights.push(0);
 world.set(root,AnimationPlayer,{clips,times:clips.map(()=>0),weights,speeds:clips.map(()=>1)}).unwrap();
 let lastGlide=-1;
 const bladeMesh=keep((await assets.load(guid('01a23725-30e7-788a-aed8-6661d176667e'),'mesh')).unwrap(),h=>assets.release(h).unwrap());
 const bladeMat=keep((await assets.load(bladeCelId,'material')).unwrap(),h=>assets.release(h).unwrap());
 let signage:EntityHandle|undefined;
 const districtSigns=new Map<string,{id:EntityHandle;visible:boolean}>();
 const fleet=new Map<string,typeof cube>();
 let showMirrors=false,reducedEffects=false;
 function reflectionVisible(p:V,flight:boolean){
  if(flight||reducedEffects||shift||mode==='home')return false;
  if(mode==='panorama')return true;
  const [near,far]=riverBanks(p[0]);
  return p[2]>near-130&&p[2]<far+130;
 }
 const streetDetails=streamStreetDetails(world,assets,facade);
 const architecture=streamStreetDetails(world,assets,facade,architectureLayer);
 const detailEntries=cityMeshes.filter(t=>t.key.startsWith('detail_'));
 const nearDetails=streamStreetDetails(world,assets,facade,{
   entries:detailEntries,size:32,halfExtent:0,enter:105,leave:120,concurrency:1
 });
 const districtSizes:Readonly<Record<string,number>>=cityDistrictBytes;
 const coreTiles=cityMeshes.filter(t=>!t.key.startsWith('detail_')).map(tile=>{
   const [ix,iz]=tile.key.split('_').map(Number);
   const bytes=districtSizes[tile.key]??0;
   if(!tile.key.startsWith('moving-')&&bytes<=0)throw Error(`No packed mesh size for ${tile.key}`);
   return {...tile,x:(ix!+.5)*256,z:(iz!+.5)*256,bytes};
 });
 type Tile=typeof coreTiles[number];
 type District={tile:Tile;mesh:typeof cube;id:EntityHandle;visible:boolean;mirror?:EntityHandle;skyline?:EntityHandle};
 const districts=new Map<string,District>();
 // Packed vertex/index bytes are smaller than the renderer's resident assets.
 // Keep room for decoded meshes, street details and effects during a district swap.
 const districtBudget=316*1024*1024;
 const streetDistrictBudget=240*1024*1024;
 let districtBytes=0,districtFailures=0,districtEvictions=0;
 let focusX=Infinity,focusZ=Infinity,focusYaw=Infinity,inCourtyard=false,cityView='',wideDistricts=false,openPanorama=false,baseReady=false,streaming=false;
 let wanted:Tile[]=[];
 let expired:string[]=[];
 let selected=new Set<string>(),nearRequired:Tile[]=[];
 let stopped=false;
 const hasTile=(key:string)=>districts.has(key)||fleet.has(key);
 function setDistrictSigns(key:string,visible:boolean){
   const signs=districtSigns.get(key);
   if(!signs||signs.visible===visible)return;
   world.set(signs.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
   signs.visible=visible;
 }
 function registerDistrictSigns(id:EntityHandle){
   const name=world.get(id,Name);
   if(name.ok&&name.value.value.startsWith('city-signs_')){
    const key=name.value.value.slice('city-signs_'.length);
    const visible=!!districts.get(key)?.visible;
    const data={state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden};
    if(world.get(id,Visibility).ok)world.set(id,Visibility,data).unwrap();
    else world.addComponent(id,{component:Visibility,data}).unwrap();
    districtSigns.set(key,{id,visible});
   }
   const children=world.get(id,Children);
   if(children.ok)for(const child of children.value.entities)registerDistrictSigns(child as EntityHandle);
 }
 function unloadDistrict(key:string,district:District){
   setDistrictSigns(key,false);
   if(district.skyline!==undefined)world.despawn(district.skyline).unwrap();
   if(district.mirror!==undefined)world.despawn(district.mirror).unwrap();
   world.despawn(district.id).unwrap();
   assets.release(district.mesh).unwrap();
   districts.delete(key);
   districtBytes-=district.tile.bytes;
 }
 async function loadTile(tile:Tile,preload=false){
   const mobile=tile.key.startsWith('moving-');
   const source=guid(tile.guid);
   const h=mobile?(await assets.load(source,'mesh')).unwrap():await loadStreamedCityMesh(assets,source);
   if(stopped||!preload&&!selected.has(tile.key)){assets.release(h).unwrap();return;}
   if(mobile)fleet.set(tile.key,keep(h,a=>assets.release(a).unwrap()));
   else{
     const id=spawnDrawable(h,facade,[0,0,0],[1,1,1]);
     const visible=!transferredScope.active&&!skyVisit&&cityView!=='inside';
     const district:District={tile,mesh:h,id,visible};
     districts.set(tile.key,district);
     districtBytes+=tile.bytes;
     world.addComponent(id,{component:Visibility,data:{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}}).unwrap();
     setDistrictSigns(tile.key,visible);
     if(skyVisit)addSkyline(district);
     if(Math.abs(tile.x-128)<5*256&&tile.z>=-384&&tile.z<=896){
       const mirror=spawnDrawable(h,reflection,[0,-2.04,0],[1,-1,1]);
       world.addComponent(mirror,{component:Visibility,data:{state:showMirrors&&!transferredScope.active?VisibilityStateValue.visible:VisibilityStateValue.hidden}}).unwrap();
       district.mirror=mirror;
     }
   }
 }
 let releaseFrame:(()=>void)|undefined;
 let lastFrame=0,lastSlowFrame=0;
 let flightPrepared=false,flightWarmup:{planes:EntityHandle[];meshes:EntityHandle[];frames:number}|undefined;
 function warmFlightSurface(p:V,q:Q){
   if(flightPrepared||flightWarmup)return;
   const [x,y,z,w]=q;
   const forward:V=[-2*(x*z+w*y),2*(w*x-y*z),2*(x*x+y*y)-1];
   // A transparent atlas cell submits the flight pipeline without leaving an effect on screen.
   const point=p.map((value,axis)=>value+.42*forward[axis]!) as V;
   const planes=[spellPlane(flightWarmupTile),spellPlane(scanWarmupTile)];
   for(const plane of planes)world.set(plane,Transform,{pos:point,quat:q,scale:[.02,.02,1]}).unwrap();
   // Submit the effect meshes before the player can cast.
   const meshes=flightWarmMeshes.splice(0).map(({mesh,material,scale})=>spawnDrawable(mesh,material,point,[scale,scale,scale]));
   flightWarmup={planes,meshes,frames:0};
 }
 function clearFlightWarmup(){
   if(!flightWarmup)return;
   for(const plane of flightWarmup.planes)world.set(plane,Transform,{pos:[0,-900,0]}).unwrap();
   for(const mesh of flightWarmup.meshes)world.despawn(mesh).unwrap();
   flightWarmup=undefined;
 }
 function presented(event:Event){
   if((event as CustomEvent).detail?.presentation!=='ready')return;
   const now=performance.now();
   if(lastFrame&&now-lastFrame>40)lastSlowFrame=now;
   lastFrame=now;releaseFrame?.();
   if(flightWarmup&&++flightWarmup.frames>=3){
     clearFlightWarmup();
     flightPrepared=true;lastBackgroundLoad=now;
   }
 }
 window.addEventListener('forgeax:frame-completed',presented,true);
 function nextCityFrame(){
   return new Promise<void>(resolve=>{releaseFrame=()=>{releaseFrame=undefined;resolve();};});
 }
 function orderedDistrict(x:number,z:number){
   return coreTiles.map(tile=>{
     const distance=tile.key.startsWith('moving-')?Infinity:Math.hypot(tile.x-x,tile.z-z);
     return {tile,distance};
   }).sort((a,b)=>a.distance-b.distance);
 }
 async function loadDistrict(entries:ReturnType<typeof orderedDistrict>){
   for(const {tile} of entries){
     if(stopped)return;
     if(hasTile(tile.key))continue;
     await nextCityFrame();
     if(stopped)return;
     await loadTile(tile,true);
   }
 }
 let doorstep:Promise<void>|undefined;
 let entranceApproach:V|null=null;
 function prepareDoorstep(x:number,z:number){
   // Only the neighbouring blocks are needed from the apartment entrance.
   if(mode==='home')entranceApproach=[x,0,z];
   return doorstep??=loadDistrict(orderedDistrict(x,z).filter(t=>t.distance<310))
     .catch(error=>{doorstep=undefined;throw error;});
 }
 async function loadCity(x:number,z:number){
   await doorstep?.catch(()=>{}); // A failed prefetch gets a fresh attempt on entry.
   // Admit the nearby street first. More distant blocks follow the active camera.
   await loadDistrict(orderedDistrict(x,z).filter(t=>t.distance<310||t.tile.key.startsWith('moving-')));
   if(stopped)return;
   const signScene=(await assets.load(guid('01a23710-ae55-7fd8-9410-dd167c95b0fe'),'scene')).unwrap();
   if(stopped){assets.release(signScene).unwrap();return;}
   keep(signScene,h=>assets.release(h).unwrap());signage=assets.instantiate(signScene,world).unwrap();
   registerDistrictSigns(signage);
   baseReady=true;cityView='';
 }
 const snapshot:{id:EntityHandle;pos:V;rotation:{y:number};size:number}[]=[];
 let lastTraffic=-Infinity;
 let advanceTraffic:((time:number,actor?:{x:number,y:number,z:number})=>void)|undefined;
 let lastBackgroundLoad=0,flightCamera=false,holdDistricts=false,flightSpeed=0,groundDetailHidden=false;
 async function loadSurroundings(){
   if(streaming)return;
   streaming=true;
   try{
    while((wanted.length||expired.length)&&!stopped){
     await nextCityFrame();
     if(stopped)break;
     // The renderer releases asset buffers after submitting a frame. Spread
     // retirement across frames after long jumps between camera locations.
     for(let i=0;i<2&&expired.length;i++){
      const key=expired.shift()!;
      const district=districts.get(key);
      if(district&&!selected.has(key)){
       unloadDistrict(key,district);
       districtEvictions++;
      }
     }
     // Leave headroom for nearby detail, movement and camera turns between
     // background uploads. Even a slow device gets a slot within half a second.
     const now=performance.now(),sinceLoad=now-lastBackgroundLoad;
     if(holdDistricts||flightWarmup)continue;
     const gap=flightCamera?290:120;
     if(sinceLoad<gap||(sinceLoad<(flightCamera?1100:500)&&now-lastSlowFrame<120))continue;
     const tile=wanted[0];
     if(tile&&districtBytes+tile.bytes>districtBudget)continue;
     if(tile&&flightSpeed>12){
      if(Math.hypot(tile.x-focusX,tile.z-focusZ)>490)continue;
     }
     wanted.shift();
     if(!tile||stopped||hasTile(tile.key))continue;
     await loadTile(tile);lastBackgroundLoad=performance.now();
    }
   }catch(error){if(!stopped){districtFailures++;lastBackgroundLoad=performance.now();console.warn('District streaming',error);cityView='';}}
   finally{streaming=false;}
 }
 function updateDistricts(p:V,q:Q){
   if(!baseReady)return;
   const view=skyVisit||(!shift&&mode==='panorama')?'vista':
     shift||mode==='home'?'inside':flightCamera||mode==='street'&&p[1]>18?'elevated':'street';
   const dx=-2*(q[0]*q[2]+q[3]*q[1]),dz=2*(q[0]*q[0]+q[1]*q[1])-1;
   const yaw=Math.atan2(dx,dz),directed=view!=='inside';
   const wide=skyVisit||p[1]>=22,panorama=skyVisit||p[1]>=12;
   const [doorX,,doorZ]=groundSurvey.door;
   const courtyard=view==='street'&&p[1]<8&&Math.hypot(p[0]-doorX!,p[2]-doorZ!)<48;
   if(view===cityView&&wide===wideDistricts&&panorama===openPanorama&&courtyard===inCourtyard&&Math.hypot(p[0]-focusX,p[2]-focusZ)<64&&
      (!directed||Math.cos(yaw-focusYaw)>.97))return;
   focusX=p[0];focusZ=p[2];focusYaw=yaw;inCourtyard=courtyard;cityView=view;
   wideDistricts=wide;openPanorama=panorama;
   const forwardX=Math.sin(yaw),forwardZ=Math.cos(yaw);
   function inView(x:number,z:number,distance:number,resident=false){
    if(view==='inside')return false;
    const ahead=(x-focusX)*forwardX+(z-focusZ)*forwardZ;
    if(view==='vista'){
     if(!panorama)return distance<360||distance<(resident?1080:1010)&&ahead+175>distance*.31;
     return distance<680||distance<(resident?2420:2240)&&ahead+290>distance*.16;
    }
    if(view==='elevated'){
     // Keep the near skyline across quick turns and stream distant blocks in front.
     return distance<(resident?535:455)||
       distance<(resident?1470:1340)&&ahead+182>distance*(resident?.20:.35);
    }
    if(resident)return distance<1060;
    if(courtyard)return distance<310;
    return distance<400||distance<960&&ahead+182>distance*.38;
   }
   wanted=[];expired=[];nearRequired=[];selected=new Set();
   if(view!=='inside'){
    let bytes=0;
    const budget=wide?districtBudget:streetDistrictBudget;
    for(const {tile,distance} of orderedDistrict(focusX,focusZ)){
     if(!Number.isFinite(distance)||!inView(tile.x,tile.z,distance,districts.has(tile.key)))continue;
     if(bytes+tile.bytes>budget)continue;
     bytes+=tile.bytes;selected.add(tile.key);
     if(distance<320)nearRequired.push(tile);
     if(!districts.has(tile.key))wanted.push(tile);
    }
   }
   for(const [key,district] of districts){
    const retained=selected.has(key);
    if(view!=='inside'&&!retained)expired.push(key);
    const visible=retained&&!skyVisit;
    if(visible!==district.visible){world.set(district.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();district.visible=visible;}
    setDistrictSigns(key,visible);
   }
   if(wanted.length||expired.length)void loadSurroundings();
 }
 let loadingCity:Promise<void>|undefined,cityLoadSettled=false;
 function ensureCity(x:number,z:number){
  return loadingCity??=loadCity(x,z).then(()=>{if(stopped)return;advanceTraffic=traffic((kind:string,size=1,trail?:string)=>{const model=fleet.get('moving-'+kind);if(!model)throw Error('Missing transit mesh '+kind);const id=drawable(model,facade,[0,-800,0]),pos:V=[0,0,0],rotation={y:0};const effect=trail??kind+'-lights';if(projections.has(effect))projection(effect,[0,0,0],id);snapshot.push({id,pos,rotation,size});return {position:{set(x:number,y:number,z:number){pos[0]=x;pos[1]=y;pos[2]=z;}},rotation};});}).finally(()=>{cityLoadSettled=true;lastBackgroundLoad=performance.now();});
 }
let mode='';
 let shift:V|null=null,skyVisit=false,retainStreetUntil=0;
 const visit:EntityHandle[]=[];
 const cutaway:{id:EntityHandle;x:number;z:number;visible:boolean}[]=[];
 function project(p:V):V{return shift?[p[0]+shift[0],p[1]+shift[1],p[2]+shift[2]]:p;}
 function closeInstance(){
   for(const id of visit.splice(0))world.despawn(id).unwrap();
   for(const district of districts.values())if(district.skyline!==undefined){world.despawn(district.skyline).unwrap();district.skyline=undefined;}
   cutaway.length=0;shift=null;skyVisit=false;
 }
 function addSkyline(district:District){
   if(!shift)return;
   district.skyline=spawnDrawable(district.mesh,facade,shift,[1,1,1]);
 }
 function openInstance(theme:string,origin:V){
   closeInstance();
   shift=[24000-origin[0],-origin[1],-origin[2]];
   retainStreetUntil=performance.now()+45000;
   if(theme==='sky'){
     skyVisit=true;
     for(const district of districts.values())addSkyline(district);
     const id=world.spawn({component:Transform,data:{pos:project([0,0,0])}},{component:MeshFilter,data:{assetHandle:waterMesh}},{component:MeshRenderer,data:{materials:[river]}}).unwrap();
     visit.push(id);
   }
   for(const item of arenaFinishes(theme)){
    visit.push(spawnDrawable(cube,surface(item.color,false),[24000+item.x,.018,item.z],[item.w,.016,item.d]));
   }
   for(const {side,mesh:geom} of arenaMeshes.get(theme)??[]){
     const id=world.spawn({component:Transform,data:{pos:[24000,0,0]}},{component:MeshFilter,data:{assetHandle:geom}},{component:MeshRenderer,data:{materials:[routeMat]}}).unwrap();
     visit.push(id);
     if(side==='floor')continue;
     world.addComponent(id,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
     cutaway.push({id,x:side==='east'?12:side==='west'?-12:0,z:side==='south'?12:side==='north'?-12:0,visible:true});
   }
 }

 const spiritSurfaces=[facade,river,roomMat,routeMat];
 let spiritLit=false;
 let spiritLamps:EntityHandle[]|undefined;
 function lightSpiritSurfaces(origin:V,radius:number,strength:number,age:number){
  if(!spiritLit&&strength===0)return;
  const center=project(origin);
  const spiritPulse:[number,number,number,number]=[...center,age];
  for(const material of spiritSurfaces)assets.update(material,{values:{spiritPulse,spiritStrength:strength}}).unwrap();
  // The roof decking, rails and other local props use physically lit materials.
  spiritLamps??=Array.from({length:4},()=>{
   const id=world.spawn({component:Transform,data:{pos:center}},
    {component:PointLight,data:{color:[.31,1,.73],intensity:0,range:7}}).unwrap();
   owned.push(id);
   return id;
  });
  const nearStrength=strength*(1-Math.min(1,radius/24));
  for(const [i,lamp] of spiritLamps.entries()){
   const angle=(i+.5)*Math.PI/2;
   if(nearStrength>0){
    const x=origin[0]+Math.sin(angle)*radius,z=origin[2]+Math.cos(angle)*radius;
    const y=mode==='street'&&!shift&&onRoof(x,z)?roofSite.deckY:origin[1];
    world.set(lamp,Transform,{pos:project([x,y+1.4,z])}).unwrap();
   }
   world.set(lamp,PointLight,{intensity:31*nearStrength}).unwrap();
  }
  spiritLit=strength>0;
 }
 return {view,get cameraPosition(){return cameraPosition;},get flightPrepared(){return cityLoadSettled&&flightPrepared;},get reducedEffects(){return reducedEffects;},lightSpiritSurfaces,spellPlane,spellBlock,worldLabel,windRibbon,wingMesh,wingFilm,wingJoint,wingMount,showWings,wingPoint,openInstance,closeInstance,ensureCity,prepareDoorstep,clipNames,durations,
 projectPosition(p:V){return project(p);},
 setTransferredActive(active:boolean){
  transferredScope.setActive(active);
  streetDetails.suspend(active||groundDetailHidden);architecture.suspend(active);nearDetails.suspend(active||groundDetailHidden);
  if(!active){cityView='';for(const district of districts.values())district.visible=false;}
 },
 setResidentReplaced(value:boolean,sword?:AssetHandle<'scene'>){
  // The native glide animates the hand and wing mounts on the same skeleton.
  // Keep the equipped rapier on that hand during the change of body owner.
  if(sword!==undefined&&flightSword===undefined){
   const socket=rapierBlendspace.sword,hand=jointsByName.get(socket.bone);
   if(hand===undefined)throw Error('Missing Shanghai rapier attachment bone '+socket.bone);
   flightSword=assets.instantiate(sword,world,hand).unwrap();
   world.set(flightSword,Transform,{pos:socket.position,quat:socket.quaternion,scale:socket.scale}).unwrap();
   world.addComponent(flightSword,{component:Visibility,data:{state:VisibilityStateValue.inherited}}).unwrap();
   flightSwordVisible=true;
  }
  const showSword=sword!==undefined;
  if(flightSword!==undefined&&flightSwordVisible!==showSword){
   world.set(flightSword,Visibility,{state:showSword?VisibilityStateValue.inherited:VisibilityStateValue.hidden}).unwrap();flightSwordVisible=showSword;
  }
  if(residentReplaced===value)return;residentReplaced=value;
  for(const joint of joints)if(world.get(joint,MeshRenderer).ok){
   const data={state:value?VisibilityStateValue.hidden:VisibilityStateValue.inherited};
   if(world.get(joint,Visibility).ok)world.set(joint,Visibility,data).unwrap();else world.addComponent(joint,{component:Visibility,data}).unwrap();
  }
 },
 get tileCount(){return fleet.size+districts.size+nearDetails.stats().loaded;},
 get jointCount(){return joints.length;},
 get detailStats(){
  const near=nearDetails.stats();
  return {street:streetDetails.stats(),architecture:architecture.stats(),near,total:detailEntries.length,active:near.loaded,
   visibleDistricts:[...districts.values()].filter(t=>t.visible||t.skyline!==undefined).length,
   districts:{resident:districts.size,bytes:districtBytes,signDistricts:districtSigns.size,nearReady:nearRequired.length>0&&nearRequired.every(t=>districts.has(t.key)),
    settled:!wanted.length&&!expired.length&&!streaming,failures:districtFailures,evictions:districtEvictions},
   groundDetailHidden,reflections:showMirrors};
 },
 setReducedEffects(enabled:boolean){reducedEffects=enabled;view.setReducedEffects(enabled);},
 transit(time:number,actor?:{x:number,y:number,z:number}){if(!advanceTraffic||time>=lastTraffic&&time-lastTraffic<1/30)return;lastTraffic=time;advanceTraffic(time,actor);for(const t of snapshot){world.set(t.id,Transform,{pos:t.pos,scale:[t.size,t.size,t.size],quat:[0,Math.sin(t.rotation.y/2),0,Math.cos(t.rotation.y/2)]}).unwrap();}},
 poseSample(){const joint=jointsByName.get('upperarm_r')!;const pose=world.get(joint,Transform).unwrap(),p=world.get(root,AnimationPlayer).unwrap();return {clip:clipNames[active],time:p.times[active],arm:Array.from(pose.quat),bodyOwner:residentReplaced?'rapier':'shanghai',flightSword:flightSwordVisible};},
 hand(name:string){const e=jointsByName.get(name);if(!e)return;const t=world.get(e,GlobalTransform);if(!t.ok)return;return Array.from(t.value.world.slice(12,15),(v,i)=>v-(shift?.[i]??0));},
 region(next:string){
  if(mode===next)return;
  if(next==='home'&&mode==='street')retainStreetUntil=performance.now()+45000;
  mode=next;
  view.lighting(next==='home',next==='sky');
  const outdoors=next==='street'||next==='panorama';
  world.set(cloudLayer,Visibility,{state:outdoors?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  world.set(fog,Fog,{density:next==='home'?0:cityFog.density}).unwrap();
 },
 camera(p:V,q:Q,a:number,fov?:number,flightPhase?:string,speed=0,settling=false){
  cameraPosition=p;
  p=project(p);
  updateFogPlane(p,q,mode==='home');
  if(mode==='street'&&!shift&&cityLoadSettled)warmFlightSurface(p,q);
  flightCamera=!!flightPhase;flightSpeed=speed;
  holdDistricts=settling||flightPhase==='charge'||flightPhase==='dash';
  updateDistricts(shift&&skyVisit?cameraPosition:p,q);
  groundDetailHidden=flightCamera||(mode==='street'&&p[1]>28);
  const showGroundOverlay=!groundDetailHidden;
  if(showGroundOverlay!==overlayVisible){
   overlayVisible=showGroundOverlay;
   world.set(streetOverlay,Visibility,{state:overlayVisible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  }
  streetDetails.suspend(groundDetailHidden);
  nearDetails.suspend(groundDetailHidden&&(p[1]>22||flightPhase==='dash'));
  if(shift&&cutaway.length){
    const dx=p[0]-24000,dz=p[2],distance=Math.hypot(dx,dz);
    for(const part of cutaway){
      const visible=distance<7||(part.x*dx+part.z*dz)/distance<7.8;
      if(visible!==part.visible){
        part.visible=visible;
        world.set(part.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
      }
    }
  }
  if(mode==='home'&&entranceApproach&&!shift){
    streetDetails.update(entranceApproach[0],entranceApproach[2],true);
    architecture.update(entranceApproach[0],entranceApproach[2],true);
    nearDetails.update(entranceApproach[0],entranceApproach[2],true);
  }else if((!shift&&mode!=='home')||performance.now()>=retainStreetUntil){
    // The home and instances sit outside the street camera range. Keep the last
    // neighbourhood through a short visit so returning reuses its meshes.
    entranceApproach=null;
    streetDetails.update(p[0],p[2],!shift&&mode!=="home"&&p[1]<135);
    // Building mass stays visible through low and medium flight. Ground overlays have a separate budget.
    architecture.update(p[0],p[2],!shift&&mode!=="home"&&p[1]<110);
    nearDetails.update(p[0],p[2],!shift&&mode!=="home"&&p[1]<100);
  }
  const visible=reflectionVisible(p,flightCamera);if(visible!==showMirrors){showMirrors=visible;for(const district of districts.values())if(district.mirror!==undefined)world.set(district.mirror,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();}
  const outdoors=mode==='street'||mode==='panorama';
  // Panorama cameras do not approach surfaces as closely as the walking camera.
  const near=mode==='home'?.055:mode==='panorama'&&p[1]>=8?.55:.13;
  view.camera(p,q,a,outdoors?1.06:1.03,fov??(mode==="panorama"?53*Math.PI/180:Math.PI/3),near);},
 actor(p:V,yaw:number,visible:boolean,pitch=0,roll=0,grounded=false){
  const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2);
  let quat:Q=[0,sy,0,cy];
  if(pitch||roll){
   const sx=Math.sin(pitch/2),cx=Math.cos(pitch/2),sz=Math.sin(roll/2),cz=Math.cos(roll/2);
   quat=[sx*cy*cz+cx*sy*sz,cx*sy*cz-sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz];
  }
  const onFloor=grounded&&visible;
  if(contactVisible!==onFloor){
   contactVisible=onFloor;
   world.set(actorContact,Visibility,{state:onFloor?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  }
  if(onFloor){
   world.set(actorContact,Transform,{pos:project([p[0],p[1]+.021,p[2]]),quat:[0,sy,0,cy],scale:[1.10,1,.82]}).unwrap();
  }
  world.set(anchor,Transform,{pos:project(p),quat,scale:visible?[1,1,1]:[.00001,.00001,.00001]}).unwrap();
 },
 flightMotion(amount:number){
  const time=Math.min(.999,Math.round(amount*100)/100);
  if(active!==glideIndex){this.motion('Glide',false,0,time);lastGlide=time;return;}
  if(time===lastGlide)return;
  lastGlide=time;
  const player=world.get(root,AnimationPlayer).unwrap(),times=Array.from(player.times);
  times[glideIndex]=time;
  world.set(root,AnimationPlayer,{times}).unwrap();
 },
 motion(name:string,restart=false,speed=1,clipTime=0){const i=clipNames.indexOf(name);if(i<0||i===active&&!restart)return;
 const p=world.get(root,AnimationPlayer).unwrap();const times=Array.from(p.times),speeds=Array.from(p.speeds);previous=active;active=i;fade=0;times[i]=clipTime;speeds[i]=speed;
 world.set(root,AnimationPlayer,{times,speeds}).unwrap();},
 blend(dt:number){if(fade>=1)return;fade=Math.min(1,fade+dt*10);weights.fill(0);if(previous!==active)weights[previous]=1-fade;weights[active]=previous===active?1:fade;world.set(root,AnimationPlayer,{weights}).unwrap();},
 model(shape:string,color:string,lit=false){
  if(shape==='water-ripple'){
   waterRipple??=keep(assets.create(riverRippleMesh()).unwrap(),h=>assets.release(h).unwrap());
   return drawable(waterRipple,surface(color,true),[0,-800,0]);
  }
  if(shape==='foot-shadow')return projection('foot-shadow',[0,-800,0]);if(shape==='blade')return drawable(bladeMesh,bladeMat,[0,-800,0]);return drawable(shape==='ring'?ring:shape==='sphere'?sphere:cube,surface(color,lit),[0,-800,0]);},
 turnWing(joint:EntityHandle,quat:Q){world.set(joint,Transform,{quat}).unwrap();},
 pose(e:EntityHandle,pos:V,quat:Q,scale:V){world.set(e,Transform,{pos:project(pos),quat,scale}).unwrap();},
 dispose(){stopped=true;transferredScope.dispose();window.removeEventListener('forgeax:frame-completed',presented,true);releaseFrame?.();clearFlightWarmup();nearDetails.dispose();streetDetails.dispose();architecture.dispose();closeInstance();for(const [key,district] of districts)unloadDistrict(key,district);if(signage)worldDespawnScene(world,signage).unwrap();worldDespawnScene(world,instance).unwrap();for(const id of owned.reverse())world.despawn(id).unwrap();view.dispose();for(const r of resources.reverse())r.release();}
 };
}
