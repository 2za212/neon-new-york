import {highCruise,clearOfRoofs,deferClimbingRead} from './air-detail.ts';
import cityAirLods from './city-air-lods.json';
import {cruiseBudget,districtReadAhead,flightCoverage} from './district-read-ahead.ts';
import {flightHandoff,flightDetailBudget,keepApproach,flightTraffic,highDetailRange,splitFlightTrim} from './flight-stream.ts';
import {hasStreetFloor,immediateCells} from './street-coverage.ts';
import {marketStop,entryBlock,streetKey,splitWalkable,preloadStreet,visibleSite} from './first-access.ts';
import {streetWalkerMesh} from './street-walker-mesh.ts';
import letteringOnly from './lettering-only.json';
import {roofLights} from './roof-lights.ts';
import {districtTrim} from './district-trim.ts';
import overlayAssets from './overlay-assets.json';
import {architectureLayer,streamStreetDetails} from './street-detail-stream.ts';
import {createStreamedCityMesh,readStreamedCityMesh} from './streamed-city-mesh.ts';
import signAssets from './city/signs.glb.meta.json';
import cityDistrictBytes from './city-district-bytes.json';
import cityGeometryLods from './city-geometry-lods.json';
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
import {citySkyId} from './city-sky-asset.ts';
import {actor,cityMeshes} from './asset-ids.ts';
import {riverBanks} from './river-channel.ts';
import {riverMesh,riverRippleMesh} from './river-mesh.ts';
import {roadTraffic,skyTraffic} from './traffic.js';
import {roadMesh} from './fleet-surface.ts';
import {festivalPlaces,sevenStreet,fishShoal,localShuttle} from './arcade.ts';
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
import {createCityLocalLights} from './city-local-lights.ts';
function guid(id:string){const r=AssetGuid.parse(id);if(!r.ok)throw r.error;return r.value;}
import durationsByRole from './durations.json';
type V=[number,number,number];type Q=[number,number,number,number];
export async function nativeRender(world:World,assets:AssetRegistry,flowAtBoot=false,marketAtBoot=false,pacedAtBoot=true){
 const stamp=()=>Math.round(performance.now());
 const {first:firstRoutes,reserve:reserveRoutes}=splitWalkable(walkableMeshes,marketAtBoot);
 const startup={begin:stamp(),routes:firstRoutes.length,reserve:reserveRoutes.length,assets:0,scene:0,firstStreet:0,
  firstBlock:0,skyline:0,festival:0,transport:0,ready:0,reserveDone:0,prefetchHit:false,
  blockers:{} as Record<string,{frames:number;first:number;last:number;ms:number}>};
 let previousPending=0;
 const entrySnapshots:{ms:number;kind:string;count:number;bytes:number;draws:number}[]=[];
 function entrySnapshot(kind:string){
  if(entrySnapshots.length>=32)return;
  entrySnapshots.push({ms:stamp(),kind,count:districts.size,bytes:districtBytes,draws:streamFrame});
 }
 let takeStreet:ReturnType<typeof preloadStreet<Awaited<ReturnType<typeof readStreamedCityMesh>>>>|undefined;
 if(marketAtBoot){
  const key=streetKey(marketStop.x,marketStop.z);
  const tile=cityMeshes.find(t=>t.key===key);
  const lod=(cityGeometryLods.districts as Record<string,{guid:string;triangles:number;sourceTriangles:number}>)[key];
  const source=lod&&(flowAtBoot||pacedAtBoot&&lod.triangles<lod.sourceTriangles*.8)?lod:tile;
  if(source)takeStreet=preloadStreet(source.guid,()=>readStreamedCityMesh(assets,guid(source.guid)));
 }
 const view=createApartmentView(world,assets),owned:EntityHandle[]=[],resources:{release:()=>void}[]=[];
 const transferredScope=createHostRenderScope(world);let residentReplaced=false,flightSword:EntityHandle|undefined,flightSwordVisible=false;
 const localLights=createCityLocalLights(world);
 function keep<T>(v:T,release:(v:T)=>void){resources.push({release:()=>release(v)});return v;}
 const mesh=(type:'cube'|'sphere')=>keep(assets.create(createPrimitiveMesh(type).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 const cube=mesh('cube'),sphere=mesh('sphere'),ring=keep(assets.create(createTorusGeometry(1,.045,8,48).unwrap()).unwrap(),h=>assets.release(h).unwrap());
 const streetWalkerModels=new Map<string,typeof cube>();
 const mat=(m:ReturnType<typeof Materials.standard>)=>keep(assets.create(m).unwrap(),h=>assets.release(h).unwrap());
 const loadMaterial=async(id:AssetGuid)=>keep((await assets.load(id,'material')).unwrap(),h=>assets.release(h).unwrap());
 const loadMesh=async(id:string)=>keep((await assets.load(guid(id),'mesh')).unwrap(),h=>assets.release(h).unwrap());
 const materialId=(name:string)=>AssetGuid.derive(packageId,'material/'+name);
 const apartmentId='01a23f75-b244-7207-9fc4-1d350f0ab252';
 const residentClips=Object.keys(actor.clips) as (keyof typeof actor.clips)[];
 // Each group is independent. Let the asset owner overlap its reads before
 // installing entities in the usual order, including the playable interiors.
 const [
  [facade,river,reflection,cloudMaterial,streetCast,trimMaterial],[spellMaterial,flightMaterial,scanMaterial],
  projectionMaterial,projectionMeshes,roomMesh,roomMat,routeMat,routeMeshes,skyAtBoot,
  scene,residentCel,clips,bladeMesh,bladeMat
 ]=await Promise.all([
  Promise.all(names.map(n=>loadMaterial(surfaceId(n)))),
  Promise.all(['realm-spell','flight-flow','spirit-scan'].map(name=>loadMaterial(materialId(name)))),
  loadMaterial(guid(overlayAssets.material)),
  Promise.all(Object.entries(overlayAssets.meshes)
   .filter(([name])=>!flowAtBoot||name!=='street-projections')
   .map(async ([name,id])=>[name,await loadMesh(id)] as const)),
  marketAtBoot?undefined:loadMesh(apartmentId),loadMaterial(materialId('residence')),
  loadMaterial(materialId('walkable')),Promise.all(firstRoutes.map(entry=>loadMesh(entry.guid))),
  flowAtBoot?undefined:assets.load(citySkyId,'equirect').then(result=>keep(result.unwrap(),h=>assets.release(h).unwrap())),
  assets.load(guid(actor.scene),'scene').then(r=>keep(r.unwrap(),h=>assets.release(h).unwrap())),
  loadMaterial(residentCelId),
  Promise.all(residentClips.map(k=>assets.load(guid(actor.clips[k]),'animation-clip').then(r=>keep(r.unwrap(),h=>assets.release(h).unwrap())))),
  loadMesh('01a23725-30e7-788a-aed8-6661d176667e'),loadMaterial(bladeCelId),
  // Desktop already loads the full lettering and the night sky at startup.
  // Warm the shared sign glass / poster / letter materials in this same
  // non-interactive phase. Keep district buffers lazy and leave Flow lean.
  flowAtBoot?undefined:Promise.all(signAssets.subAssets
   .filter(entry=>entry.kind==='material')
   .map(entry=>loadMaterial(guid(entry.guid)))),
  assets.load(guid(actor.skin),'skin').then(r=>keep(r.unwrap(),h=>assets.release(h).unwrap()))
 ]);
 startup.assets=stamp();
 let fogPlane:Q=[0,0,0,0],reflectedFog=fogPlane,lastFogUpdate=-Infinity,fogWasInside=true;
 function updateFogPlane(p:V,q:Q,indoors:boolean){
  const now=performance.now();
  if(indoors!==fogWasInside||!indoors&&now-lastFogUpdate>=(fullPresentation?(streamingPaced?32:0):66)){
   fogWasInside=indoors;
   lastFogUpdate=now;
   const [x,y,z,w]=q;
   const nx=-2*(x*z+w*y),ny=2*(w*x-y*z),nz=2*(x*x+y*y)-1;
   const next:Q=indoors?[0,0,0,0]:[nx,ny,nz,-(nx*p[0]+ny*p[1]+nz*p[2])];
   if(next.some((value,i)=>Math.abs(value-fogPlane[i]!)>.00001)){
    fogPlane=next;
    assets.update(facade,{values:{celFogPlane:fogPlane}}).unwrap();
    assets.update(streetCast,{values:{celFogPlane:fogPlane}}).unwrap();
    assets.update(trimMaterial,{values:{celFogPlane:fogPlane}}).unwrap();
    assets.update(river,{values:{celFogPlane:fogPlane}}).unwrap();
   }
  }
  // Keep the inactive mirror material off the per-camera upload path.
  if(showMirrors&&reflectedFog!==fogPlane){
   assets.update(reflection,{values:{celFogPlane:fogPlane}}).unwrap();reflectedFog=fogPlane;
  }
 }
 const waterMesh=keep(assets.create(riverMesh()).unwrap(),h=>assets.release(h).unwrap());
 let waterRipple:typeof waterMesh|undefined;
 const palette=new Map<string,typeof facade>();
 let cameraPosition:V|undefined;
 let actorLightPosition:V|undefined;
 let actorPosition:V|undefined,actorShift:V|null=null;
 let actorYaw=0,actorPitch=0,actorRoll=0,actorVisible=false,actorGrounded=false;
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
 const pooled=new Map<EntityHandle,{parked:boolean;enabled:boolean}>();
 function parkNewDrawable(id:EntityHandle){
  world.addComponent(id,{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
  pooled.set(id,{parked:true,enabled:true});
  return id;
 }
 function setDrawableParked(id:EntityHandle,parked:boolean){
  const state=pooled.get(id);
  if(!state||state.parked===parked)return;
  state.parked=parked;
  if(state.enabled)world.set(id,Visibility,{state:parked?VisibilityStateValue.hidden:VisibilityStateValue.visible}).unwrap();
 }
 function installSky(sky:NonNullable<typeof skyAtBoot>){
  owned.push(world.spawn({component:SkyboxBackground,data:{equirect:sky}}).unwrap());
 }
 if(skyAtBoot!==undefined)installSky(skyAtBoot);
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
   if(block)rememberFlightMesh('scan-block',geom,scanMaterial,.0004);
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
  return parkNewDrawable(drawable(geom,material,[0,-900,0]));
 }
 const spellPlane=(tile:number)=>spellShape(tile);
 const spellBlock=(tile:number)=>spellShape(tile,true);
 const wingFilm=(film:WingFilm)=>spellShape(20,false,film);
 const flightWarmMeshes=new Map<string,{mesh:typeof cube;material:typeof facade;scale:number}>();
 function rememberFlightMesh(role:string,mesh:typeof cube,material:typeof facade,scale:number){
  if(!flightWarmMeshes.has(role))flightWarmMeshes.set(role,{mesh,material,scale});
 }
 const windMeshes=new Map<FlightWindShape,typeof cube>();
 function windRibbon(kind:FlightWindShape){
  let shape=windMeshes.get(kind);
  if(!shape){
   shape=keep(assets.create(flightWindMesh(kind)).unwrap(),h=>assets.release(h).unwrap());
   windMeshes.set(kind,shape);
   rememberFlightMesh('flight-ribbon',shape,flightMaterial,.0004);
  }
  return parkNewDrawable(drawable(shape,flightMaterial,[0,-900,0]));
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
  return parkNewDrawable(drawable(labelQuad,material,[0,-900,0]));
 }
 function wingMesh(parent:EntityHandle,pieces:Piece[],color:string,lit=false){
  const shape=keep(assets.create(groupedBoxMesh(pieces,[0,0,0])).unwrap(),h=>assets.release(h).unwrap());
  const material=surface(color,lit);
  rememberFlightMesh(lit?'wing-unlit':'wing-opaque',shape,material,.002);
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
 const projections=new Map<string,typeof cube>(projectionMeshes);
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
 let streetOverlay:EntityHandle|undefined;
 let overlayVisible=false,overlayPending=false,overlayRetryAt=0;
 function createStreetOverlay(){
  streetOverlay=projection('street-projections',[0,0,0]);
  world.addComponent(streetOverlay,{component:Visibility,data:{
   state:overlayVisible?VisibilityStateValue.visible:VisibilityStateValue.hidden
  }}).unwrap();
 }
 if(projections.has('street-projections'))createStreetOverlay();
 function setStreetOverlay(visible:boolean){
  if(streetOverlay!==undefined){
   if(visible!==overlayVisible)world.set(streetOverlay,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
   overlayVisible=visible;
   return;
  }
  overlayVisible=visible;
  if(!visible||overlayPending||performance.now()<overlayRetryAt)return;
  overlayPending=true;
  void assets.load(guid(overlayAssets.meshes['street-projections']),'mesh').then(result=>{
   const mesh=result.unwrap();
   if(stopped){assets.release(mesh).unwrap();return;}
   projections.set('street-projections',keep(mesh,h=>assets.release(h).unwrap()));
   createStreetOverlay();
  }).catch(error=>{
   if(!stopped){overlayRetryAt=performance.now()+5000;console.warn('Street projection streaming',error);}
  }).finally(()=>{overlayPending=false;});
 }
 // The flat, school, pier and warehouses are separate real locations.
 // Exclude distant rooms from depth and lighting passes even when their
 // meshes are resident. Visibility is updated before camera submission.
 const sites:{id:EntityHandle;x:number;z:number;visible:boolean}[]=[];
 let lastSiteX=Infinity,lastSiteZ=Infinity;
 function registerSite(id:EntityHandle,x:number,z:number){
   world.addComponent(id,{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();
   if(x===12000)world.addComponent(id,{component:ShadowParticipation,data:{cast:false,receive:true}}).unwrap();
   sites.push({id,x,z,visible:false});
   lastSiteX=Infinity;
 }
 function showSites(x:number,z:number){
   if(transferredScope.active||(x-lastSiteX)**2+(z-lastSiteZ)**2<64)return;
   lastSiteX=x;lastSiteZ=z;
   for(const site of sites){
    const next=visibleSite(site.x,site.z,x,z,site.visible);
    if(site.visible===next)continue;
    world.set(site.id,Visibility,{state:next?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
    site.visible=next;
   }
 }
 if(roomMesh)registerSite(drawable(roomMesh,roomMat,[12000,0,0]),12000,0);
 const arenaMeshes=new Map<string,{side:string;mesh:typeof cube}[]>();
 function addRoute(entry:typeof walkableMeshes[number],geom:typeof cube){
   if(!entry.name.startsWith('arena_')){
    registerSite(drawable(geom,routeMat,entry.origin as V),entry.origin[0]!,entry.origin[2]!);return;
   }
   const [,theme,side]=entry.name.split('_') as [string,string,string];
   const sections=arenaMeshes.get(theme)??[];sections.push({side,mesh:geom});arenaMeshes.set(theme,sections);
 }
 for(const [index,entry] of firstRoutes.entries())addRoute(entry,routeMeshes[index]!);
 const reserved=new Set<string>();
 let reserving=false,reserveFailed=false,homeReady=!!roomMesh;
 const reserveReady=()=>homeReady&&reserved.size===reserveRoutes.length;
 async function loadReserve(){
  if(reserving||reserveReady())return;
  reserving=true;reserveFailed=false;
  try{
   // Only the direct street entrance has a reserve. Read grouped venue
   // meshes during the first GPU submissions. Other entries keep synchronous
   // access to training spaces, including saves that start inside one.
   if(!homeReady){
    const h=(await assets.load(guid(apartmentId),'mesh')).unwrap();
    if(stopped){assets.release(h).unwrap();return;}
    registerSite(drawable(keep(h,m=>assets.release(m).unwrap()),roomMat,[12000,0,0]),12000,0);
    homeReady=true;
   }
   for(let i=0;i<reserveRoutes.length&&!stopped;i+=8){
    const group=reserveRoutes.slice(i,i+8).filter(m=>!reserved.has(m.guid));
    const results=await Promise.allSettled(group.map(async entry=>{
     const h=(await assets.load(guid(entry.guid),'mesh')).unwrap();
     if(stopped){assets.release(h).unwrap();return;}
     addRoute(entry,keep(h,m=>assets.release(m).unwrap()));
     reserved.add(entry.guid);
    }));
    for(const result of results)if(result.status==='rejected')throw result.reason;
   }
   startup.reserveDone=stamp();
  }catch(error){
   if(!stopped){reserveFailed=true;console.warn('Venue mesh load',error);}
  }finally{reserving=false;}
 }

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
 const districtSigns=new Map<string,{id:EntityHandle;visible:boolean}>();
 const fleet=new Map<string,typeof cube>();
 let showMirrors=false,streamingPaced=false,fullPresentation=true;
 function reflectionVisible(p:V,flight:boolean){
  if(flight||!fullPresentation||shift||mode==='home')return false;
  if(mode==='panorama')return true;
  const [near,far]=riverBanks(p[0]);
  return p[2]>near-130&&p[2]<far+130;
 }
 // Keep GPU installation behind the presentation budget even when mesh reads
 // finish out of order. Optional decoding has its own bounded lease.
 type StreamWork='fleet'|'road'|'coverage'|'sky'|'district'|'detail'|'landing'|'dressing';
 let meshLoads=0,streamFrame=0,nextStreamFrame=0,nextStreamAt=0;
 let districtWait=0,dressingWait=0,signWait=0,cityReadyAt=0,cityEntering=false;
 let motionDetailAt=-Infinity;
 let arrivalCovered=false,lastEntrySlot=-Infinity,controlAt=-Infinity;
 function firstSteps(){
  return streamingPaced&&mode==='street'&&!flightCamera&&!shift&&!arrivalCovered&&performance.now()-controlAt<950;
 }
 function loadingStreet(){
  return arrivalCovered&&mode==='street'&&!shift&&!flightCamera&&!transferredScope.active;
 }
 const flightDetails=flightDetailBudget(),handoff=flightHandoff();
 function paceFlightDetails(){
  return streamingPaced&&mode==='street'&&flightCamera&&!landingDistrict&&!shift;
 }
 function beginStreamWork(work:StreamWork,requested=0){
  if(stopped)return false;
  // During movement admit a single, paced road/coverage job. Keep cosmetic
  // district swaps, props and signs out of the same frame on every profile.
  if(inTransit()&&((work!=='road'&&work!=='coverage')||meshLoads||flightWarmup||holdDistricts||effectRequested))return false;
  // Entering the apartment must not also install vehicles or far districts.
  if(work!=='road'&&mode==='home'&&baseReady)return false;
  // Give the first input frame priority over nonessential mesh swaps.
  if((work==='district'||work==='dressing'||work==='detail')&&firstSteps())return false;
  // Keep road continuity and nearby shops while walking. Large optional
  // district replacements can wait until the player pauses to look around.
  if((onFoot()||trackingTurn())&&(work==='district'||work==='dressing'))return false;
  if(work!=='road'&&mode==='street'&&effectRequested)return false;
  // Never delay an uncovered district, the landing corridor or a ground
  // request behind airborne decoration, even during a sudden descent.
  if((work==='detail'||work==='district'||work==='dressing')&&paceFlightDetails()&&
     (!flightDetails.canUpload(streamFrame,detailReads)||!handoff.eligible(streamFrame)))return false;
  if(streamingPaced){
   const now=performance.now();
   if(meshLoads||now<nextStreamAt)return false;
   // In the entry transition a completed presentation is not a prerequisite
   // for preparing the next asset. Keep one lease and prioritise the street
   // ensemble over swapping distant proxies and hanging individual posters.
   if(loadingStreet()&&!holdDistricts&&!flightWarmup&&!effectRequested){
    if(work!=='road'&&!baseReady)return false;
    if(!advanceFestival&&!cityDressingSettled&&(work==='dressing'||work==='district'))return false;
    meshLoads++;
    return true;
   }
   if(streamFrame<nextStreamFrame)return false;
   if(work!=='road'){
    if(holdDistricts||flightWarmup)return false;
    if(work==='landing'&&landingRoadPending())return false;
    if(work!=='coverage'&&work!=='sky'&&work!=='landing'){
     if(nearRequired.some(tile=>!districts.has(tile.key)))return false;
     const dressingDue=!onFoot()&&((dressingWait>0&&now-dressingWait>=2400)||(signWait>0&&now-signWait>=2400));
     if(work==='detail'&&!onFoot()&&(districtWait>0&&now-districtWait>=900||dressingDue))return false;
     if(work==='district'&&dressingDue)return false;
    }
    const settle=fullPresentation?240:work==='sky'?1750:work==='dressing'?1250:850;
    if(!cityReadyAt||now-cityReadyAt<settle)return false;
    const deadline=work==='dressing'||work==='sky'?2400:work==='detail'||work==='landing'?420:900;
    if(now-lastSlowFrame<145&&now-(requested||nextStreamAt)<deadline)return false;
    // Optional decoration shares fewer uploads while the player is moving.
    // Road and nearby building coverage keep their existing admission budget.
    const travelling=flightCamera?flightSpeed>10:streetSpeed>.4;
    if(travelling&&(work==='detail'||work==='dressing'||work==='district')){
     if(now-motionDetailAt<(fullPresentation?(flightCamera?345:187):flightCamera?640:340))return false;
     motionDetailAt=now;
    }
   }
  }
  meshLoads++;
  return true;
 }
 function finishStreamWork(){
  meshLoads--;
  if(paceFlightDetails())handoff.note(streamFrame);
  if(!streamingPaced)return;
  const entering=cityEntering&&!baseReady;
  nextStreamFrame=streamFrame+(entering?1:2);
  nextStreamAt=performance.now()+(loadingStreet()?24:entering?0:fullPresentation?(flightCamera?118:68):flightCamera?210:135);
 }
 let detailReads=0,lastDetailPromotion=-1;
 const detailUploads={
  request:{
   start(focused:boolean){
    if(stopped)return false;
    if(mode==='home'&&baseReady||!focused&&firstSteps())return false;
    const cruising=inTransit();
    if(!focused&&paceFlightDetails()){
     if(!handoff.eligible(streamFrame))return false;
     if(!flightDetails.start(streamFrame,performance.now(),nextStreamFrame,nextStreamAt,meshLoads,
       cruising,flightSpeed,cruising&&cruiseQueue.some(t=>wanted.includes(t))))return false;
    }else if(cruising)return false;
    const waitingAtHome=!!entranceApproach&&mode==='home'&&!shift;
    if(streamingPaced&&(detailReads>0||(!baseReady&&!waitingAtHome)||effectRequested||holdDistricts||
       (focused?landingRoadPending():!loadingStreet()&&nearRequired.some(tile=>!districts.has(tile.key)))))return false;
    detailReads++;
    return true;
   },
   finish(){detailReads--;if(paceFlightDetails())flightDetails.decoded(streamFrame);},
   walking(){return streamingPaced&&!loadingStreet()&&(onFoot()||trackingTurn());},
   streetRange(){return streamingPaced&&mode==='street' ? .62 : 1;}
  },
  async promote(readyAt:number,signal:AbortSignal,install:()=>void,focused:()=>boolean){
   while(!stopped&&!signal.aborted){
    if(!streamingPaced&&!inTransit()&&mode!=='home'){install();return;}
    await new Promise<void>(resolve=>{
     function done(){signal.removeEventListener('abort',done);resolve();}
     signal.addEventListener('abort',done,{once:true});
     void nextCityFrame().then(done);
    });
    if(stopped||signal.aborted)return;
    if((!loadingStreet()&&lastDetailPromotion===streamFrame)||!beginStreamWork(focused()?'landing':'detail',readyAt))continue;
    lastDetailPromotion=streamFrame;
    try{install();}
    finally{finishStreamWork();}
    return;
   }
  }
 };
 const streetDetails=streamStreetDetails(world,assets,facade,undefined,detailUploads);
 const architecture=streamStreetDetails(world,assets,facade,architectureLayer,detailUploads);
 const detailEntries=cityMeshes.filter(t=>t.key.startsWith('detail_'));
 const nearDetails=streamStreetDetails(world,assets,facade,{
   entries:detailEntries,size:32,halfExtent:0,enter:105,leave:120,concurrency:1
 },detailUploads);
 type DistrictSource={guid:string;bytes:number};
 type DistrictLod=DistrictSource&{triangles:number;sourceTriangles:number};
 const districtSizes:Readonly<Record<string,number>>=cityDistrictBytes;
 const districtLods:Readonly<Record<string,DistrictLod>>=cityGeometryLods.districts;
 const airLods:Readonly<Record<string,DistrictLod>>=cityAirLods.districts;
 let airView=false,focusHeight=0;
 const failedDistrictLods=new Set<string>();
 const coreTiles=cityMeshes.filter(t=>!t.key.startsWith('detail_')).map(tile=>{
   const [ix,iz]=tile.key.split('_').map(Number);
   const bytes=districtSizes[tile.key]??0;
   if(!tile.key.startsWith('moving-')&&bytes<=0)throw Error(`No packed mesh size for ${tile.key}`);
   return {...tile,x:(ix!+.5)*256,z:(iz!+.5)*256,bytes};
 });
 type Tile=typeof coreTiles[number];
 const landCells=new Map<string,Tile>(coreTiles.filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.z)).map(t=>[t.key,t] as const));
 type District={tile:Tile;source:DistrictSource;triangles:number;mesh:typeof cube;id:EntityHandle;visible:boolean;mirror?:EntityHandle;skyline?:EntityHandle;skylineTrim?:EntityHandle;trim?:{id:EntityHandle;mesh:typeof cube}};
 function districtSource(tile:Tile):DistrictSource{
   if(airView&&mode==='street'&&!landingDistrict){
    const air=airLods[tile.key],resident=districts.get(tile.key);
    if(air&&(!resident||resident.source.guid===air.guid)&&!failedDistrictLods.has(tile.key)&&
       clearOfRoofs(tile.key,focusX,focusHeight,focusZ))return air;
   }
   const compact=districtLods[tile.key];
   const auto=streamingPaced&&mode!=='panorama'&&!!compact&&compact.triangles<compact.sourceTriangles*.8;
   return (!fullPresentation||auto)&&!failedDistrictLods.has(tile.key)?compact??tile:tile;
 }
 const readAhead=districtReadAhead(assets);
 const trims=districtTrim();
 let cruiseQueue:Tile[]=[],activeDistrict:Tile|undefined;
 let climbTime=0,climbBase=0,verticalRate=0,flightY=0,heldReads=0;
 let waitingForAir:Tile|undefined;
 function protectClimb(tile:Tile){
  if(airView||!deferPosters||!paceFlightDetails()||districts.has(tile.key)||failedDistrictLods.has(tile.key))return false;
  const gap=Math.max(Math.abs(tile.x-focusX),Math.abs(tile.z-focusZ))-128;
  return deferClimbingRead(verticalRate,flightY,gap,districtSource(tile).bytes,
    airLods[tile.key]?.bytes??0,!!distant.get(tile.key)?.visible);
 }
 let courseX=0,courseZ=0,lastCruiseCost=0;
 function prepareNextDistrict(){
   // Only a confirmed package worker speculates. The regular admission
   // queue below also runs on installations that use the main SDK reader.
   const next=cruiseQueue.find(tile=>tile!==activeDistrict&&wanted.includes(tile));
   if(!next||!fullPresentation||!inTransit()||protectClimb(next)){readAhead.clear();return;}
   const source=districtSource(next);
   readAhead.prepare(source.guid,source.bytes);
 }
 const districts=new Map<string,District>();
 // Packed vertex/index bytes are smaller than the renderer's resident assets.
 // Keep room for decoded meshes, street details and effects during a district swap.
 const districtBudget=316*1024*1024;
 const streetDistrictBudget=240*1024*1024;
 const reducedDistrictBudget=144*1024*1024;
 const reducedStreetBudget=96*1024*1024;
 function districtByteBudget(wide:boolean){
  if(fullPresentation)return wide?districtBudget:streetDistrictBudget;
  return wide?reducedDistrictBudget:reducedStreetBudget;
 }
 let districtBytes=0,districtFailures=0,districtEvictions=0;
 let focusX=Infinity,focusZ=Infinity,focusYaw=Infinity,inCourtyard=false,cityView='',wideDistricts=false,openPanorama=false,baseReady=false,streaming=false;
 let wanted:Tile[]=[];
 let expired:string[]=[];
 let selected=new Set<string>(),nearRequired:Tile[]=[];
 let stopped=false;
 const hasTile=(key:string)=>districts.has(key)||fleet.has(key);
 const signPrefix='city-signs_';
 const signMeshes=new Map(signAssets.subAssets.flatMap(({kind,name,guid})=>
   kind==='mesh'&&name?.startsWith(signPrefix)?[[name.slice(signPrefix.length),guid] as const]:[]));
 const failedSigns=new Set<string>();
 function landingRoadPending(){
   if(!landingDistrict||!selected.has(landingDistrict))return false;
   const local=districts.get(landingDistrict);
   return !local||local.source.guid===airLods[landingDistrict]?.guid;
 }
 function nextDistrictSign(){
   if(!cityLoadSettled||skyVisit||mode==='home')return undefined;
   // Roof trim carries all lettering. Only ground-level props use the secondary
   // glass and poster meshes, which need not upload on a high-altitude stop.
   if(deferPosters)return undefined;
   // The district trim already owns the complete text layer. Skip redundant
   // unlit GLB loads unless this tile also carries window hardware or posters.
   const wantedSign=(key:string)=>!(mode==='street'&&streamingPaced&&letteringOnly.includes(key))&&districts.get(key)?.visible&&signMeshes.has(key)&&!districtSigns.has(key)&&!failedSigns.has(key);
   if(landingDistrict&&wantedSign(landingDistrict))return landingDistrict;
   for(const key of selected){
    if(wantedSign(key))return key;
   }
 }
 async function loadDistrictSign(key:string){
   try{
    const mesh=(await assets.load(guid(signMeshes.get(key)!),'mesh')).unwrap();
    if(stopped){assets.release(mesh).unwrap();return;}
    keep(mesh,h=>assets.release(h).unwrap());
    const visible=!!districts.get(key)?.visible;
    const id=world.spawn(
     {component:Transform,data:{pos:[0,0,0]}},
     {component:MeshFilter,data:{assetHandle:mesh}},
     {component:MeshRenderer,data:{materials:[]}},
     {component:Visibility,data:{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}}
    ).unwrap();
    owned.push(id);districtSigns.set(key,{id,visible});
   }catch(error){
    if(!stopped){failedSigns.add(key);districtFailures++;console.warn('City sign',key,error);}
   }
 }
 function setDistrictSigns(key:string,visible:boolean){
   const signs=districtSigns.get(key);
   if(!signs||signs.visible===visible)return;
   world.set(signs.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
   signs.visible=visible;
 }
 function unloadDistrict(key:string,district:District){
   setDistrictSigns(key,false);
   if(district.skylineTrim!==undefined)world.despawn(district.skylineTrim).unwrap();
   if(district.trim){world.despawn(district.trim.id).unwrap();assets.release(district.trim.mesh).unwrap();}
   if(district.skyline!==undefined)world.despawn(district.skyline).unwrap();
   if(district.mirror!==undefined)world.despawn(district.mirror).unwrap();
   world.despawn(district.id).unwrap();
   assets.release(district.mesh).unwrap();
   districts.delete(key);
   districtBytes-=district.source.bytes;
 }
 function installDistrictMirror(district:District){
   const {tile,mesh}=district;
   if(transferredScope.active||!showMirrors||!district.visible||district.mirror!==undefined||Math.abs(tile.x-128)>=5*256||tile.z< -384||tile.z>896)return;
   const mirror=spawnDrawable(mesh,reflection,[0,-2.04,0],[1,-1,1]);
   world.addComponent(mirror,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
   district.mirror=mirror;
 }
 type PreparedCrown=ReturnType<typeof roofLights>|null;
 function installTile(tile:Tile,source:DistrictSource,h:typeof cube,triangles:number,prepared?:PreparedCrown){
     const resident=districts.get(tile.key);
     if(resident){
      world.set(resident.id,MeshFilter,{assetHandle:h}).unwrap();
      if(resident.mirror!==undefined)world.set(resident.mirror,MeshFilter,{assetHandle:h}).unwrap();
      if(resident.skyline!==undefined)world.set(resident.skyline,MeshFilter,{assetHandle:h}).unwrap();
      districtBytes+=source.bytes-resident.source.bytes;
      assets.release(resident.mesh).unwrap();
      resident.mesh=h;resident.source=source;resident.triangles=triangles;
      return;
     }
     const id=spawnDrawable(h,facade,[0,0,0],[1,1,1]);
     const visible=!transferredScope.active&&!skyVisit&&cityView!=='inside';
     const district:District={tile,source,triangles,mesh:h,id,visible};
     const crown=prepared===undefined?roofLights(tile.key):prepared;
     if(crown){
      const mesh=assets.create(crown).unwrap(),trim=spawnDrawable(mesh,trimMaterial,[0,0,0],[1,1,1]);
      world.addComponent(trim,{component:Visibility,data:{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}}).unwrap();
      world.addComponent(trim,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
      district.trim={id:trim,mesh};
     }
     showDistant(tile.key,false);
     districts.set(tile.key,district);
     districtBytes+=source.bytes;
     world.addComponent(id,{component:Visibility,data:{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}}).unwrap();
     setDistrictSigns(tile.key,visible);
     if(skyVisit)addSkyline(district);
     installDistrictMirror(district);
 }
 async function readDistrict(tile:Tile){
   const source=districtSource(tile);
   try{
    if(takeStreet){
     const early=takeStreet(source.guid);takeStreet=undefined;
     const geometry=await early;
     if(geometry){startup.prefetchHit=true;return {source,geometry};}
    }
    const prepared=await readAhead.consume(source.guid);
    return {source,geometry:prepared??await readStreamedCityMesh(assets,guid(source.guid))};
   }
   catch(error){
    if(source.guid===tile.guid)throw error;
    failedDistrictLods.add(tile.key);
    console.warn('Compact district unavailable',tile.key,error);
    return {source:tile,geometry:await readStreamedCityMesh(assets,guid(tile.guid))};
   }
 }
 function installDistrictGeometry(tile:Tile,result:Awaited<ReturnType<typeof readDistrict>>,prepared?:PreparedCrown){
   const {source,geometry}=result;
   const triangles=geometry.submeshes.reduce((count,section)=>count+section.indexCount/3,0);
   installTile(tile,source,createStreamedCityMesh(assets,geometry),triangles,prepared);
 }
 async function loadTile(tile:Tile,road:boolean){
   if(stopped||districts.get(tile.key)?.source.guid===districtSource(tile).guid||!selected.has(tile.key))return;
   const crown=!districts.has(tile.key)?trims.detail(tile.key):undefined;
   const result=await readDistrict(tile);
   let prepared:PreparedCrown|undefined=await crown;
   // Parsing and uploading a multi-megabyte district on the same display
   // frame competes with camera input. Keep its existing proxy visible until
   // the GPU handoff. Recheck ownership after both suspension points.
   if(!stopped&&(streamingPaced||inTransit())&&mode==='street'&&!landingDistrict&&
      (result.source.bytes>1048576||paceFlightDetails()&&!!prepared&&!road)){
    await nextCityFrame();
   }
   const current=()=>{
    if(stopped||!selected.has(tile.key))return false;
    if(inTransit()&&(!cruiseQueue.includes(tile)||holdDistricts)||
       onFoot()&&!nearRequired.includes(tile)||
       landingDistrict&&landingDistrict!==tile.key&&landingRoadPending()||
       result.source.guid!==districtSource(tile).guid){cityView='';return false;}
    return true;
   };
   if(!current())return;
   // Prevent delayed worker completions from colliding with a skyline upload.
   // Do not hold an urgent road, an uncovered tile or a landing.
   for(let n=0;n<4&&!road&&paceFlightDetails()&&distant.get(tile.key)?.visible&&
       (!handoff.eligible(streamFrame)||flightDetails.recovering(streamFrame));n++){
    await nextCityFrame();
    if(!current())return;
   }
   if(prepared===undefined&&paceFlightDetails()&&!districts.has(tile.key)&&
      splitFlightTrim(result.source.bytes,road,!!distant.get(tile.key)?.visible)){
    // Keep the silhouette until both the roof and street are ready. Generation
    // of the trim is CPU-only and need not share a frame with GPU submission.
    const start=performance.now();
    prepared=roofLights(tile.key)??null;
    const expensive=performance.now()-start>5;
    await nextCityFrame();
    if(!current())return;
    if(expensive&&!road&&paceFlightDetails()){
     await nextCityFrame();
     if(!current())return;
    }
   }
   // A prefetch can become urgent during a fast turn. If the skyline
   // still covers it, keep mesh copies and trim submission on separate
   // presentations, even for an imminent approach. Landings bypass this.
   if(prepared&&paceFlightDetails()&&distant.get(tile.key)?.visible&&
       (!road||result.source.bytes>1024*1024&&!nearRequired.includes(tile))){
    // A ready worker reply can still mean two expensive asset creations.
    // Split the CPU copies but commit visibility atomically at the end.
    const {geometry,source}=result;
    const mesh=createStreamedCityMesh(assets,geometry);
    let handedOff=false;
    try{
     await nextCityFrame();
     if(!current())return;
     for(let n=0;n<3&&!road&&paceFlightDetails()&&flightDetails.recovering(streamFrame)&&
         !nearRequired.includes(tile)&&distant.get(tile.key)?.visible;n++){
      await nextCityFrame();
      if(!current())return;
     }
     const triangles=geometry.submeshes.reduce((n,s)=>n+s.indexCount/3,0);
     installTile(tile,source,mesh,triangles,prepared);
     handedOff=true;
    }finally{if(!handedOff)assets.release(mesh).unwrap();}
   }else installDistrictGeometry(tile,result,prepared);
   // The camera may have reselected this block while its read was pending.
   // Do not spend the next upload window requesting the same mesh twice.
   const duplicate=wanted.indexOf(tile);
   if(duplicate>=0)wanted.splice(duplicate,1);
 }
 let releaseFrame:(()=>void)|undefined,upcomingFrame:Promise<void>|undefined;
 let lastFrame=0,lastSlowFrame=0;
 type AerialEffect='flight'|'scan';
 const preparedEffects=new Set<AerialEffect>(),preparedAtlas=new Set<AerialEffect>();
 // A returning cultivator already has all of these meshes. Submit their
 // actual material variants while the street is still behind its arrival
 // screen. Never add them to a new game, the market tour or a visible frame.
 let primeOnArrival=false;
 let flightEntry:{planes:EntityHandle[];meshes:EntityHandle[];frames:number}|undefined;
 function primeStreetFlight(p:V,q:Q){
  if(!primeOnArrival||!loadingStreet()||flightEntry||flightWarmup||effectRequested||
     preparedEffects.has('flight')||!flightWarmMeshes.size)return;
  const [x,y,z,w]=q;
  const point:V=[p[0]-.84*(x*z+w*y),p[1]+.84*(w*x-y*z),p[2]+.42*(2*(x*x+y*y)-1)];
  const plane=spellPlane(flightWarmupTile);
  setDrawableParked(plane,false);
  world.set(plane,Transform,{pos:point,quat:q,scale:[.02,.02,1]}).unwrap();
  const meshes:EntityHandle[]=[];
  for(const [role,{mesh,material,scale}] of flightWarmMeshes){
   if(role!=='scan-block')meshes.push(spawnDrawable(mesh,material,point,[scale,scale,scale]));
  }
  flightEntry={planes:[plane],meshes,frames:0};
 }
 function finishStreetFlight(presented:boolean){
  if(!flightEntry)return;
  for(const plane of flightEntry.planes)setDrawableParked(plane,true);
  for(const mesh of flightEntry.meshes)world.despawn(mesh).unwrap();
  flightEntry=undefined;
  if(presented){
   preparedAtlas.add('flight');
   preparedEffects.add('flight');
   for(const role of flightWarmMeshes.keys())if(role!=='scan-block')flightWarmMeshes.delete(role);
  }
 }
 let effectRequested:AerialEffect|null=null;
 let flightWarmup:{planes:EntityHandle[];meshes:EntityHandle[];frames:number}|undefined;
 function warmFlightSurface(p:V,q:Q){
   const effect=effectRequested;
   if(!effect||flightWarmup||meshLoads)return;
   const [x,y,z,w]=q;
   const forward:V=[-2*(x*z+w*y),2*(w*x-y*z),2*(x*x+y*y)-1];
   const point:V=[p[0]+.42*forward[0],p[1]+.42*forward[1],p[2]+.42*forward[2]];
   // Each stage submits one pipeline and waits for completed presentations
   // before the next rather than compiling all flight effects on street entry.
   if(!preparedAtlas.has(effect)){
    preparedAtlas.add(effect);
    const tile=effect==='flight'?flightWarmupTile:scanWarmupTile;
    const plane=spellPlane(tile);
    setDrawableParked(plane,false);
    world.set(plane,Transform,{pos:point,quat:q,scale:[.02,.02,1]}).unwrap();
    flightWarmup={planes:[plane],meshes:[],frames:0};
    return;
   }
   const next=Array.from(flightWarmMeshes).find(([role])=>(role==='scan-block')===(effect==='scan'));
   if(next){
    const [role,{mesh,material,scale}]=next;
    flightWarmMeshes.delete(role);
    const entity=spawnDrawable(mesh,material,point,[scale,scale,scale]);
    flightWarmup={planes:[],meshes:[entity],frames:0};
    return;
   }
   preparedEffects.add(effect);
   effectRequested=null;
   lastBackgroundLoad=performance.now();
 }
 function clearFlightWarmup(){
   if(!flightWarmup)return;
   for(const plane of flightWarmup.planes)setDrawableParked(plane,true);
   for(const mesh of flightWarmup.meshes)world.despawn(mesh).unwrap();
   flightWarmup=undefined;
 }
 // Only count submitted presentations in the active city, not home scenes,
 // offscreen combat stages or the loader. Presence here measures geometry
 // residency/visibility. Independent captures verify the rendered content.
 const coverage={samples:0,footMissing:0,footProxy:0,flightFrames:0,proxyFrames:0,proxyMs:0,incompleteFrames:0,incompleteMs:0};
 let previousCityPresentation=0;
 function observeCoverage(now:number){
   if(mode!=='street'||!baseReady||shift||transferredScope.active||!actorPosition||document.hidden){
    previousCityPresentation=0;return;
   }
   const elapsed=previousCityPresentation?now-previousCityPresentation:0;
   previousCityPresentation=now;
   const key=Math.floor(actorPosition[0]/256)+'_'+Math.floor(actorPosition[2]/256);
   coverage.samples++;
   if(landCells.has(key)&&!districts.get(key)?.visible){
    if(distant.get(key)?.visible)coverage.footProxy++;
    else coverage.footMissing++;
   }
   if(!flightCamera)return;
   coverage.flightFrames++;
   let absent=false,proxy=false;
   for(const t of nearRequired){
    if(districts.get(t.key)?.visible)continue;
    if(distant.get(t.key)?.visible)proxy=true;
    else absent=true;
   }
   if(proxy){coverage.proxyFrames++;coverage.proxyMs+=elapsed;}
   if(absent){coverage.incompleteFrames++;coverage.incompleteMs+=elapsed;}
 }
 function presented(event:Event){
   const now=performance.now();
   if((event as CustomEvent).detail?.presentation!=='ready'){
    if(!startup.ready){
     const why=(event as CustomEvent).detail?.presentationPendingReason;
     const key=[why?.code??'other',why?.pass,why?.preparationStage,why?.featureIdentity,why?.shader?.slice?.(0,64)].filter(Boolean).join('/');
     const at=Math.round(now);
     const bucket=startup.blockers[key]??={frames:0,first:at,last:at,ms:0};
     bucket.frames++;bucket.last=at;
     if(previousPending)bucket.ms+=at-previousPending;
     previousPending=at;
    }
    // The renderer can spend hundreds of ticks compiling the first pipeline.
    // Wake only the stream queue. These ticks never count towards coverage,
    // camera readiness, warmup or the admission budget once controls unlock.
    if(loadingStreet()&&now-lastEntrySlot>=32){
     lastEntrySlot=now;
     releaseFrame?.();
    }
    return;
   }
   if(!startup.ready){startup.ready=stamp();entrySnapshot('first');}
   if(lastFrame&&paceFlightDetails())flightDetails.presented(streamFrame+1,now-lastFrame);
   if(lastFrame&&now-lastFrame>(streamingPaced?72:40))lastSlowFrame=now;
   observeCoverage(now);
   streamFrame++;
   lastEntrySlot=lastFrame=now;releaseFrame?.();
   if(flightEntry&&++flightEntry.frames>=2)finishStreetFlight(loadingStreet());
   if(flightWarmup&&++flightWarmup.frames>=2)clearFlightWarmup();
 }
 window.addEventListener('forgeax:frame-completed',presented,true);
 function nextCityFrame(){
   return upcomingFrame??=new Promise<void>(resolve=>{
    releaseFrame=()=>{releaseFrame=undefined;upcomingFrame=undefined;resolve();};
   });
 }
 function orderedDistrict(x:number,z:number){
   return coreTiles.map(tile=>{
     const distance=tile.key.startsWith('moving-')?Infinity:Math.hypot(tile.x-x,tile.z-z);
     return {tile,distance};
   }).sort((a,b)=>a.distance-b.distance);
 }
 async function waitForStreamWork(work:StreamWork,requested=0){
   while(!stopped){
    await nextCityFrame();
    if(beginStreamWork(work,requested))return true;
   }
   return false;
 }
 async function loadInitialDistricts(entries:ReturnType<typeof orderedDistrict>){
   const missing=entries.filter(({tile})=>!hasTile(tile.key)).map(({tile})=>tile);
   // Road reads can overlap the initial renderer and each other even on the
   // standard profile. Installation waits for an available stream slot.
   const read=(tile:Tile)=>Promise.all([readDistrict(tile),trims.detail(tile.key)])
    .then(([result,crown])=>({result,crown}),error=>({error}));
   let next=missing[0]?read(missing[0]):undefined;
   for(let i=0;i<missing.length&&!stopped;i++){
    const current=next!;
    next=missing[i+1]?read(missing[i+1]!):undefined;
    const result=await current;
    if('error' in result)throw result.error;
    if(!(loadingStreet()&&beginStreamWork('road'))&&!await waitForStreamWork('road'))return;
    try{
     const tile=missing[i]!;
     if(!stopped&&!hasTile(tile.key))installDistrictGeometry(tile,result.result,result.crown);
    }finally{finishStreamWork();}
   }
 }
 let doorstep:Promise<void>|undefined;
 let entranceApproach:V|null=null;
 function prepareDoorstep(x:number,z:number){
   // Only the neighbouring blocks are needed from the apartment entrance.
   if(mode==='home')entranceApproach=[x,0,z];
   return doorstep??=loadInitialDistricts(immediateCells(orderedDistrict(x,z),x,z))
     .catch(error=>{doorstep=undefined;throw error;});
 }
 async function loadCity(x:number,z:number){
   startup.firstStreet=stamp();
   cityEntering=true;
   await doorstep?.catch(()=>{}); // A failed prefetch gets a fresh attempt on entry.
   // Do not hold the first street frame for blocks several streets away.
   // Their silhouettes queue immediately; real meshes take over in place.
   const order=orderedDistrict(x,z);
   const first=immediateCells(order,x,z);
   if(mode==='street'&&!shift){
    skylineQueue=order.filter(o=>o.distance<520&&!hasTile(o.tile.key)&&!first.includes(o)).map(o=>o.tile.key);
    nextSkyline=streamFrame;
   }
   await loadInitialDistricts(first);
   if(stopped)return;
   baseReady=true;cityView='';startup.firstBlock=stamp();
   if(!reserveReady())void loadReserve();
 }
 // Simulation owns every route. Drawables follow only the local traffic,
 // and return to a mesh-specific pool when the vehicle leaves this block.
 type TransitSlot={id:EntityHandle;projection?:EntityHandle;projected:boolean};
 type TransitModel={mesh:typeof cube;effect?:string;road:boolean;free:TransitSlot[]};
 type Trip={model:TransitModel;pos:V;rotation:{y:number};size:number;slot?:TransitSlot;uploaded:Q};
 const transitTypes=new Map<typeof cube,Map<string,TransitModel>>();
 const snapshot:Trip[]=[];
 const highRoads=flightTraffic();
 let transitDrawables=0;
 function transitModel(mesh:typeof cube,effect?:string){
  let models=transitTypes.get(mesh);
  if(!models)transitTypes.set(mesh,models=new Map());
  const key=effect??'';
  let model=models.get(key);
  if(!model){
   model={mesh,effect,road:!!effect&&/^(bus|taxi|van|coach)-lights$/.test(effect),free:[]};
   models.set(key,model);
  }
  return model;
 }
 function acquireTrip(t:Trip){
  const {model}=t;
  let slot=model.free.pop();
  if(!slot){
   const id=drawable(model.mesh,model.road||!model.effect?streetCast:facade,[0,-800,0]);
   world.addComponent(id,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
   // Contact shading is already baked into the wheels, chassis and pavement.
   if(model.road)world.addComponent(id,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
   slot={id,projected:false};transitDrawables++;
  }else world.set(slot.id,Visibility,{state:VisibilityStateValue.visible}).unwrap();
  t.uploaded[0]=NaN;
  return t.slot=slot;
 }
 function parkTrip(t:Trip){
  const slot=t.slot;if(!slot)return;
  if(slot.projected){
   world.set(slot.projection!,Visibility,{state:VisibilityStateValue.hidden}).unwrap();
   slot.projected=false;
  }
  world.set(slot.id,Visibility,{state:VisibilityStateValue.hidden}).unwrap();
  t.model.free.push(slot);
  t.slot=undefined;
 }
 function updateTripProjection(slot:TransitSlot,model:TransitModel,show:boolean){
  const effect=model.effect;
  if(!effect||slot.projected===show||!projections.has(effect))return;
  if(slot.projection===undefined){
   const id=projection(effect,[0,0,0],slot.id);
   world.addComponent(id,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
   world.addComponent(id,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
   slot.projection=id;
  }else world.set(slot.projection,Visibility,{state:show?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  slot.projected=show;
 }
 let lastTraffic=-Infinity;
 let advanceAir:((time:number,actor?:{x:number,y:number,z:number})=>void)|undefined;
 let trainOffset=0,festivalIndex=-1,lanternsVisible=0,roadVisible=0;
 let advanceFestival:((time:number)=>void)|undefined;
 let advanceTraffic:((time:number,actor?:{x:number,y:number,z:number})=>void)|undefined;
 let lastBackgroundLoad=0,flightCamera=false,holdDistricts=false,flightSpeed=0,streetSpeed=0,groundDetailHidden=false;
 let landingDistrict:string|undefined,lastSkylineAdmission=-Infinity;
 // Keep the existing GPU meshes through a dash. While travelling, draw
 // surveyed massing and streets in any block still waiting for its full mesh.
 let cruiseUntil=0,walkUntil=0,deferPosters=false;
 let lastOrbitUpload=-Infinity,orbitCooldown=0,yawHoldUntil=0;
 let streetDirX=0,streetDirZ=0;
 function trackingTurn(){
  return streamingPaced&&mode==='street'&&performance.now()<yawHoldUntil;
 }
 function onFoot(){
  return mode==='street'&&!flightCamera&&performance.now()<walkUntil;
 }
 function inTransit(){
  return baseReady&&mode==='street'&&flightCamera&&!landingDistrict&&performance.now()<cruiseUntil;
 }
 async function loadSurroundings(){
   if(streaming)return;
   streaming=true;
   try{
    while(!stopped&&(wanted.length||expired.length||nextDistrictSign()!==undefined)){
     await nextCityFrame();
     if(stopped)break;
     const cruising=inTransit();
     // The renderer releases asset buffers after submitting a frame. Spread
     // retirement across frames after long jumps between camera locations.
     let retired=false;
     for(let i=0;i<(streamingPaced||cruising?1:2)&&expired.length;i++){
      const key=expired.shift()!;
      const district=districts.get(key);
      if(district&&!selected.has(key)){
       unloadDistrict(key,district);
       retired=true;
       districtEvictions++;
      }
     }
     // Near roadway coverage takes precedence over dressing and quiet frames.
     const now=performance.now(),sinceLoad=now-lastBackgroundLoad;
     const flightTile=cruising?cruiseQueue.find(t=>wanted.includes(t)):undefined;
     if(cruising&&!flightTile)continue;
     if(flightTile&&protectClimb(flightTile)){
      if(waitingForAir!==flightTile){heldReads++;waitingForAir=flightTile;}
      continue;
     }
     waitingForAir=undefined;
     // A pending quality swap can be nearer than an uncovered road. Give the
     // missing district the slot so the optional swap cannot block the road.
     const [px,,pz]=mode==='street'&&actorLightPosition?actorLightPosition:[focusX,0,focusZ];
     const needsCoverage=(item:Tile)=>!districts.has(item.key)&&nearRequired.includes(item);
     const landingIndex=landingDistrict?wanted.findIndex(item=>item.key===landingDistrict):-1;
     const roadIndex=landingIndex>=0?landingIndex:streamingPaced?wanted.findIndex(item=>needsCoverage(item)&&
      Math.max(Math.abs(item.x-px)-128,Math.abs(item.z-pz)-128)<42):-1;
     const coverageIndex=streamingPaced&&roadIndex<0?wanted.findIndex(needsCoverage):-1;
     const index=flightTile?wanted.indexOf(flightTile):roadIndex>=0?roadIndex:Math.max(0,coverageIndex);
     const tile=wanted[index];
     const resident=tile?districts.get(tile.key):undefined;
     const road=flightTile?Math.max(Math.abs(flightTile.x-px),Math.abs(flightTile.z-pz))<170:roadIndex>=0;
     if(paceFlightDetails()&&!road&&(retired||flightDetails.recovering(streamFrame)||
        (!!tile&&distant.get(tile.key)?.visible&&!handoff.eligible(streamFrame))))continue;
     if(flightTile&&!cruiseBudget(fullPresentation,sinceLoad,now-lastSlowFrame,lastCruiseCost,districtSource(flightTile).bytes,road))continue;
     const sign=nextDistrictSign();
     if(sign===undefined)signWait=0;
     else{
      signWait||=now;
      if(!road&&(!tile||now-signWait>=700)&&beginStreamWork('dressing',signWait)){
       try{await loadDistrictSign(sign);}
       finally{signWait=0;finishStreamWork();}
       continue;
      }
     }
     if(!tile)continue;
     if(!road&&(holdDistricts||flightWarmup))continue;
     // The district under the player and the landing corridor take precedence.
     // While hovering above the roof line, pace optional high-resolution swaps
     // by the measured read + submit cost. Always drain the same set of tiles.
     const orbit=!cruising&&streamingPaced&&deferPosters&&mode==='street'&&!landingDistrict;
     if(orbit&&!road&&(trackingTurn()||now-lastOrbitUpload<orbitCooldown))continue;
     if(!streamingPaced&&!cruising&&landingIndex<0&&(sinceLoad<(flightCamera?290:120)||
        sinceLoad<(flightCamera?1100:500)&&now-lastSlowFrame<120))continue;
     if(districtBytes-(resident?.source.bytes??0)+districtSource(tile).bytes>districtByteBudget(true))continue;
     const distantInFlight=!road&&flightSpeed>12&&Math.hypot(tile.x-focusX,tile.z-focusZ)>490;
     if(distantInFlight&&(!fullPresentation||now-lastSkylineAdmission<1100)){districtWait=0;continue;}
     districtWait||=now;
     const work=road?'road':(flightTile||coverageIndex>=0)?'coverage':'district';
     if(!beginStreamWork(work,districtWait))continue;
     if(distantInFlight)lastSkylineAdmission=now;
     districtWait=now;
     wanted.splice(index,1);
     activeDistrict=tile;
     try{await loadTile(tile,road);}
     finally{
      activeDistrict=undefined;
      lastBackgroundLoad=performance.now();
      if(cruising){
       lastCruiseCost=lastBackgroundLoad-now;
       if(!stopped)prepareNextDistrict();
      }
      if(orbit){
       lastOrbitUpload=lastBackgroundLoad;
       orbitCooldown=Math.min(1350,Math.max(325,(lastBackgroundLoad-now)*4.5));
      }
      finishStreamWork();
     }
    }
   }catch(error){if(!stopped){districtFailures++;lastBackgroundLoad=performance.now();console.warn('District streaming',error);cityView='';}}
   finally{streaming=false;districtWait=signWait=0;}
 }
 // Coarse blocks fill the horizon during flight. Retain their immutable meshes
 // across turns. A real district always wins, including during a landing.
 const distant=new Map<string,{entity:EntityHandle;visible:boolean}>();
 const emptyCaps=new Set<string>();
 let skylineQueue:string[]=[];
 const rearHorizon=new Set<string>();
 let nextSkyline=0;
 function showDistant(key:string,visible:boolean){
  const o=distant.get(key);
  if(!o||o.visible===visible)return;
  world.set(o.entity,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  o.visible=visible;
 }
 function promoteSkyline(){
  if(!skylineQueue.length||transferredScope.active||mode!=='street'||shift)return;
  const priority=skylineQueue[0]!;
  trims.prepare(priority);
  if(streamFrame<nextSkyline)return;
  // The nearest empty cells cannot wait behind the detailed upload queue.
  // Only run one cheap silhouette on a presentation, never during a GPU handoff.
  const nearby=!baseReady||nearRequired.some(t=>t.key===priority);
  if(!nearby&&loadingStreet()&&rearHorizon.has(priority))return;
  if(!nearby&&paceFlightDetails()&&(flightDetails.recovering(streamFrame)||!handoff.eligible(streamFrame)||detailReads))return;
  if(!nearby&&(meshLoads||streamingPaced&&streamFrame<nextStreamFrame))return;
  const retiring=districts.get(priority);
  if(retiring?.visible&&selected.has(priority)||distant.has(priority)){skylineQueue.shift();return;}
  const ready=trims.take(priority);
  if(ready===undefined&&trims.online()&&(!nearby||!!retiring?.visible))return;
  const key=skylineQueue.shift()!;
  const data=ready===undefined?roofLights(key,true):ready;
  if(skylineQueue.length)trims.prepare(skylineQueue[0]!);
  if(!data){emptyCaps.add(key);if(retiring)cityView='';return;}
  const mesh=keep(assets.create(data).unwrap(),h=>assets.release(h).unwrap());
  const entity=drawable(mesh,trimMaterial,[0,0,0]);
  world.addComponent(entity,{component:Visibility,data:{state:VisibilityStateValue.visible}}).unwrap();
  world.addComponent(entity,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
  // The full district has stayed visible until now. Swap both renderers in
  // the same world update. Let the next view pass retire the old resources.
  if(retiring?.visible){
   displayDistrict(retiring,false);
   cityView='';
  }
  if(paceFlightDetails())handoff.note(streamFrame);
  if(!startup.skyline)startup.skyline=stamp();
  distant.set(key,{entity,visible:true});nextSkyline=streamFrame+(nearby?1:3);
 }
 function displayDistrict(district:District,visible:boolean){
    const key=district.tile.key;
    if(visible!==district.visible){if(district.trim)world.set(district.trim.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();world.set(district.id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();district.visible=visible;}
    setDistrictSigns(key,visible);
    if(district.mirror!==undefined)world.set(district.mirror,Visibility,{state:visible&&showMirrors?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
    else if(visible&&showMirrors)installDistrictMirror(district);
   }
 let routingFlight=false,routingLanding:string|undefined;
 function updateDistricts(p:V,q:Q){
   if(!baseReady)return;
   const view=skyVisit||(!shift&&mode==='panorama')?'vista':
     shift||mode==='home'?'inside':flightCamera||mode==='street'&&p[1]>18?'elevated':'street';
   const dx=-2*(q[0]*q[2]+q[3]*q[1]),dz=2*(q[0]*q[0]+q[1]*q[1])-1;
   const yaw=Math.atan2(dx,dz),directed=view!=='inside';
   const wide=skyVisit||p[1]>=22,panorama=skyVisit||p[1]>=12;
   const [doorX,,doorZ]=groundSurvey.door;
   const courtyard=view==='street'&&p[1]<8&&Math.hypot(p[0]-doorX!,p[2]-doorZ!)<48;
   const cruising=inTransit(),travel=Math.hypot(p[0]-focusX,p[2]-focusZ);
   if(cruising===routingFlight&&routingLanding===landingDistrict&&view===cityView&&wide===wideDistricts&&
      panorama===openPanorama&&courtyard===inCourtyard&&travel<(airView?19:cruising?28:64)&&
      (!airView||Math.abs(p[1]-focusHeight)<7)&&
      (!directed||Math.cos(yaw-focusYaw)>.97))return;
   // A turn in place and the camera's small shoulder offsets should not
   // reverse the prefetch order. Forget the course after a teleport.
   if(!cruising||!routingFlight||travel>110){courseX=courseZ=0;}
   else if(travel>8){courseX=p[0]-focusX;courseZ=p[2]-focusZ;}
   if(routingFlight&&!cruising&&paceFlightDetails())handoff.brake(streamFrame);
   if(!flightCamera||landingDistrict)handoff.reset();
   routingFlight=cruising;routingLanding=landingDistrict;
   focusX=p[0];focusZ=p[2];focusHeight=p[1];focusYaw=yaw;inCourtyard=courtyard;cityView=view;
   wideDistricts=wide;openPanorama=panorama;
   const forwardX=Math.sin(yaw),forwardZ=Math.cos(yaw);
   function inView(x:number,z:number,distance:number,resident=false){
    if(view==='inside')return false;
    const ahead=(x-focusX)*forwardX+(z-focusZ)*forwardZ;
    if(streamingPaced&&fullPresentation&&view!=='vista'){
     // Street sight lines terminate in the first few blocks. Use the same
     // compact horizon as flight beyond them, with hysteresis on the way out.
     if(view==='street')return distance<(resident?387:310);
     return distance<(resident?475:376)||distance<(resident?875:740)&&ahead+182>distance*.35;
    }
    if(!fullPresentation){
     if(view==='vista'){
      if(!panorama)return distance<340||distance<(resident?790:710)&&ahead+175>distance*.31;
      return distance<(resident?575:510)||distance<(resident?1810:1620)&&ahead+240>distance*.20;
     }
     if(view==='elevated')return distance<(resident?450:365)||distance<(resident?1080:930)&&ahead+180>distance*.31;
     if(courtyard)return distance<310;
     return distance<(resident?390:340)||distance<(resident?665:565)&&ahead+175>distance*.35;
    }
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
   let reservedBytes=0;
   const ordered=view==='inside'?[]:orderedDistrict(focusX,focusZ);
   if(view!=='inside'){
    let bytes=0;
    const budget=districtByteBudget(wide);
    // Reserve the landing surface before spending the budget in view order.
    if(landingDistrict){
     const index=ordered.findIndex(item=>item.tile.key===landingDistrict);
     if(index>0)ordered.unshift(ordered.splice(index,1)[0]!);
    }
    for(const {tile,distance} of ordered){
     const landing=tile.key===landingDistrict;
     if(loadingStreet()&&streamingPaced&&view!=='vista'&&!districts.has(tile.key)&&
        !entryBlock(landing,distance,(tile.x-focusX)*forwardX+(tile.z-focusZ)*forwardZ,view==='elevated'))continue;
     if(!Number.isFinite(distance)||!landing&&!inView(tile.x,tile.z,distance,districts.has(tile.key)))continue;
     const source=districtSource(tile);
     // Only change the far selection in high cruise. Preserve the street
     // prewarm, the landing approach and all surfaces under the player.
     if(airView&&view==='elevated'&&streamingPaced&&fullPresentation&&!landingDistrict&&distance>320&&distant.has(tile.key)){
      const ahead=(tile.x-focusX)*forwardX+(tile.z-focusZ)*forwardZ;
      if(!highDetailRange(distance,ahead,!!districts.get(tile.key)?.visible,source.bytes>10*1024*1024))continue;
     }
     if(bytes+source.bytes>budget)continue;
     bytes+=source.bytes;selected.add(tile.key);
     reservedBytes+=Math.max(source.bytes,districts.get(tile.key)?.source.bytes??0);
     if(landing||distance<320)nearRequired.push(tile);
     if(districts.get(tile.key)?.source.guid!==source.guid)wanted.push(tile);
    }
   }
   cruiseQueue=cruising?flightCoverage(wanted,focusX,focusZ,courseX,courseZ,flightSpeed,t=>districtSource(t).bytes):[];
   prepareNextDistrict();
   const horizon=new Set<string>();
   skylineQueue=[];rearHorizon.clear();
   if(view==='elevated'||view==='street'){
    for(const {tile,distance} of ordered){
     const ahead=(tile.x-focusX)*forwardX+(tile.z-focusZ)*forwardZ;
     if(distance>1550||(distance>835&&ahead+246<distance*.18)||districts.has(tile.key)&&selected.has(tile.key)||emptyCaps.has(tile.key))continue;
     horizon.add(tile.key);
     if(distant.has(tile.key))continue;
     // While the first pipelines compile keep off-camera blocks behind
     // the viewer out of the draw list. A turn reselects them immediately.
     if(loadingStreet()&&distance>615&&ahead< -215)rearHorizon.add(tile.key);
     else skylineQueue.push(tile.key);
    }
    skylineQueue.push(...rearHorizon);
   }
   const returning:District[]=[];
   const allowReturn=fullPresentation&&paceFlightDetails()&&deferPosters;
   for(const [key,district] of districts){
    const retain=selected.has(key);
    const bridging=!retain&&horizon.has(key)&&!distant.has(key);
    if(bridging)reservedBytes+=district.source.bytes;
    if(view!=='inside'&&!retain&&!bridging){
     if(allowReturn)returning.push(district);
     else expired.push(key);
    }
    displayDistrict(district,(retain||bridging)&&!skyVisit);
   }
   if(returning.length){
    const keep=keepApproach(returning,focusX,focusZ,districtByteBudget(wide)-reservedBytes);
    for(const {tile} of returning)if(!keep.has(tile.key))expired.push(tile.key);
   }
   for(const key of distant.keys())showDistant(key,horizon.has(key));
   if(wanted.length&&!districtWait)districtWait=performance.now();
   if(wanted.length||expired.length||nextDistrictSign()!==undefined)void loadSurroundings();
 }
 let loadingCity:Promise<void>|undefined,cityLoadSettled=false,cityDressingSettled=false;
 async function loadCityDressing(){
   if(skyAtBoot===undefined){
    // The split sky owns a deadline independent of district and sign queues.
    if(!await waitForStreamWork('sky',performance.now()))return;
    try{
     const sky=(await assets.load(citySkyId,'equirect')).unwrap();
     if(stopped){assets.release(sky).unwrap();return;}
     installSky(keep(sky,h=>assets.release(h).unwrap()));
    }catch(error){
     if(!stopped){districtFailures++;console.warn('City sky',error);}
    }finally{finishStreamWork();}
   }
   function animated(model:typeof cube,size:number,effect?:string){
    const pos:V=[0,0,0],rotation={y:0};
    snapshot.push({model:transitModel(model,effect),pos,rotation,size,uploaded:[NaN,NaN,NaN,NaN]});
    return {position:{set(x:number,y:number,z:number){pos[0]=x;pos[1]=y;pos[2]=z;}},rotation};
   }
   function make(kind:string,size=1,trail?:string){
    const model=fleet.get('moving-'+kind);if(!model)throw Error('Missing transit mesh '+kind);
    return animated(model,size,trail??kind+'-lights');
   }
   const streetVehicles=new Set(['moving-taxi','moving-bus','moving-coach','moving-van']);
   // Overlap the four small vehicle reads with the initial graphics work.
   // Publication stays one mesh per slot, including under slow storage.
   const pendingFleet=new Map<string,ReturnType<typeof preloadStreet<Awaited<ReturnType<typeof readStreamedCityMesh>>>>>();
   if(loadingStreet()){
    for(const t of coreTiles)if(streetVehicles.has(t.key)&&!fleet.has(t.key))
     pendingFleet.set(t.key,preloadStreet(t.guid,()=>readStreamedCityMesh(assets,guid(t.guid))));
   }
   // Load the vehicles that are visible at walking height first. Each gets
   // its own budget slot, even if the player never lets go of the walk key.
   for(const street of [true,false]){
    for(const tile of coreTiles){
     if(!tile.key.startsWith('moving-')||fleet.has(tile.key)||streetVehicles.has(tile.key)!==street)continue;
     dressingWait=performance.now();
     if(!await waitForStreamWork(street?'fleet':'dressing',dressingWait))return;
     try{
      const mesh=street?createStreamedCityMesh(assets,roadMesh((await pendingFleet.get(tile.key)?.(tile.guid))??
       await readStreamedCityMesh(assets,guid(tile.guid)),tile.key)):
       (await assets.load(guid(tile.guid),'mesh')).unwrap();
      if(stopped){assets.release(mesh).unwrap();return;}
      fleet.set(tile.key,keep(mesh,h=>assets.release(h).unwrap()));
     }finally{dressingWait=0;finishStreamWork();}
    }
    if(stopped)return;
    if(!street){advanceAir=skyTraffic(make);continue;}
    advanceTraffic=roadTraffic(make);
    if(!await waitForStreamWork('fleet',performance.now()))return;
    try{
     const fish=keep(assets.create(fishShoal()).unwrap(),m=>assets.release(m).unwrap());
     festivalIndex=snapshot.length;startup.festival=stamp();
     const lanterns=festivalPlaces.map(([x,y,z,yaw,scale])=>({x,y,z,yaw,model:animated(fish,scale)}));
     const train=animated(keep(assets.create(localShuttle()).unwrap(),m=>assets.release(m).unwrap()),1);
     advanceFestival=(clock:number)=>{
      const t=reduceMotion.matches?0:clock;
      for(let i=0;i<lanterns.length;i++){
       const {x,y,z,yaw,model}=lanterns[i]!,phase=t*.57+i*3.87;
       model.position.set(x+.44*Math.cos(phase*.91),y+.37*Math.sin(phase*1.135),z+.94*Math.sin(phase));
       model.rotation.y=yaw+.115*Math.sin(phase+.41);
      }
      trainOffset=9.42*Math.sin(t*.58);
      const [x,z]=sevenStreet(-35.62,trainOffset);
      train.position.set(x,6.93,z);
     };
    }finally{finishStreamWork();}
   }
 }
 function ensureCity(x:number,z:number){
  return loadingCity??=loadCity(x,z).then(()=>{
   if(stopped)return;
   cityLoadSettled=true;
   cityReadyAt=lastBackgroundLoad=performance.now();
   void loadCityDressing().catch(error=>{
    if(!stopped){districtFailures++;console.warn('City signage and traffic',error);}
   }).finally(()=>{cityDressingSettled=true;startup.transport=stamp();});
  }).catch(error=>{loadingCity=undefined;cityEntering=false;throw error;});
 }
 function streetReadyAt(x:number,z:number){
  if(!baseReady||shift||mode!=='street'||transferredScope.active)return false;
  return hasStreetFloor(landCells,x,z,key=>{
   const block=districts.get(key);
   return !!block?.visible&&block.source.guid!==airLods[key]?.guid;
  });
 }
 async function retryCityAt(x:number,z:number){
  if(reserveFailed)void loadReserve();
  cityView='';
  if(!baseReady)return ensureCity(x,z);
  if(!streaming)void loadSurroundings();
 }
let mode='';
 let shift:V|null=null,skyVisit=false,retainStreetUntil=0;
 const visit:EntityHandle[]=[];
 const cutaway:{id:EntityHandle;x:number;z:number;visible:boolean}[]=[];
 function project(p:V):V{return shift?[p[0]+shift[0],p[1]+shift[1],p[2]+shift[2]]:p;}
 function closeInstance(){
   for(const id of visit.splice(0))world.despawn(id).unwrap();
   for(const district of districts.values()){
    if(district.skylineTrim!==undefined){world.despawn(district.skylineTrim).unwrap();district.skylineTrim=undefined;}
    if(district.skyline!==undefined){world.despawn(district.skyline).unwrap();district.skyline=undefined;}
   }
   cutaway.length=0;shift=null;skyVisit=false;
 }
 function addSkyline(district:District){
   if(!shift)return;
   district.skyline=spawnDrawable(district.mesh,facade,shift,[1,1,1]);
   if(district.trim){
    district.skylineTrim=spawnDrawable(district.trim.mesh,trimMaterial,shift,[1,1,1]);
    world.addComponent(district.skylineTrim,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
   }
 }
 function openInstance(theme:string,origin:V){
   closeInstance();
   localLights.park();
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
 const lightSurfaces=[facade,river,reflection,routeMat,cloudMaterial,streetCast,trimMaterial];
 const reduceMotion=globalThis.matchMedia('(prefers-reduced-motion: reduce)');
 let cityLightMotion=1;
 function syncLightMotion(){
  const motion=reduceMotion.matches?0:fullPresentation?1:.42;
  if(motion===cityLightMotion)return;
  cityLightMotion=motion;
  for(const mat of lightSurfaces)assets.update(mat,{values:{cityLightMotion}}).unwrap();
 }
 syncLightMotion();
 reduceMotion.addEventListener('change',syncLightMotion);
 let spiritLit=false;
 let spiritLamps:EntityHandle[]|undefined;
 let activeSpiritLamps=0;
 function lightSpiritSurfaces(origin:V,radius:number,strength:number,age:number){
  if(!spiritLit&&strength===0)return;
  const center=project(origin);
  const spiritPulse:[number,number,number,number]=[...center,age];
  for(const material of spiritSurfaces)assets.update(material,{values:{spiritPulse,spiritStrength:strength}}).unwrap();
  const nearStrength=strength*(1-Math.min(1,radius/24));
  const lights=nearStrength>.001?(fullPresentation?4:2):0;
  if(lights||activeSpiritLamps){
   spiritLamps??=[];
   for(let i=0;i<lights;i++){
    if(i===spiritLamps.length){
     const id=world.spawn({component:Transform,data:{}}).unwrap();
     spiritLamps.push(id);owned.push(id);
    }
    const lamp=spiritLamps[i]!;
    const angle=(i+.5)*2*Math.PI/lights;
    const x=origin[0]+Math.sin(angle)*radius,z=origin[2]+Math.cos(angle)*radius;
    const y=mode==='street'&&!shift&&onRoof(x,z)?roofSite.deckY:origin[1];
    const intensity=31*nearStrength;
    world.set(lamp,Transform,{pos:project([x,y+1.4,z])}).unwrap();
    if(i>=activeSpiritLamps)world.addComponent(lamp,{component:PointLight,data:{color:[.31,1,.73],intensity,range:7}}).unwrap();
    else world.set(lamp,PointLight,{intensity}).unwrap();
   }
   for(let i=lights;i<activeSpiritLamps;i++)world.removeComponent(spiritLamps[i]!,PointLight).unwrap();
   activeSpiritLamps=lights;
  }
  spiritLit=strength>0;
 }
 startup.scene=stamp();
 return {view,get cameraPosition(){return cameraPosition;},get flightAvailable(){return cityLoadSettled&&mode==='street'&&!shift;},
 aerialEffectReady(effect:AerialEffect){return cityLoadSettled&&preparedEffects.has(effect);},
 primeFlightOnEntry(){if(loadingStreet()&&!preparedEffects.has('flight'))primeOnArrival=true;},
 requestFlightPreparation(effect:AerialEffect){
  if(!cityLoadSettled||mode!=='street'||shift)return false;
  if(!preparedEffects.has(effect))effectRequested=effect;
  return true;
 },
 cancelFlightPreparation(){effectRequested=null;},
 get reducedEffects(){return !fullPresentation;},lightSpiritSurfaces,spellPlane,spellBlock,worldLabel,windRibbon,wingMesh,wingFilm,wingJoint,wingMount,showWings,wingPoint,openInstance,closeInstance,ensureCity,prepareDoorstep,streetReadyAt,retryCityAt,clipNames,durations,
 projectPosition(p:V){return project(p);},
 get startup(){return {...startup,entrySnapshots};},
 get reserveFailed(){return reserveFailed;},
 get reserveReady(){return reserveReady();},
 setArrivalCovered(active:boolean){
  if(!active&&arrivalCovered){controlAt=performance.now();entrySnapshot('control');cityView='';}
  else if(active&&!arrivalCovered)entrySnapshot('enter');
  if(!active){primeOnArrival=false;finishStreetFlight(false);}
  arrivalCovered=active;
 },
 setTransferredActive(active:boolean){
  transferredScope.setActive(active);
  streetDetails.suspend(active||groundDetailHidden);architecture.suspend(active);nearDetails.suspend(active||groundDetailHidden);
  if(!active){for(const [key,o] of distant){world.set(o.entity,Visibility,{state:o.visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();}cityView='';for(const district of districts.values())district.visible=false;}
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
 get localLightStats(){return localLights.stats();},
 get detailStats(){
  const near=nearDetails.stats();
  let visibleTriangles=0,airResidents=0,lodResidents=0,lodSavedBytes=0,lodSavedTriangles=0;
  for(const district of districts.values()){
   if(district.visible||district.skyline!==undefined)visibleTriangles+=district.triangles;
   const air=airLods[district.tile.key];
   const lod=air&&district.source.guid===air.guid?air:districtLods[district.tile.key];
   if(air&&air===lod)airResidents++;
   if(!lod||district.source.guid!==lod.guid)continue;
   lodResidents++;
   lodSavedBytes+=district.tile.bytes-lod.bytes;
   lodSavedTriangles+=lod.sourceTriangles-lod.triangles;
  }
   const festival={active:!!advanceFestival,transportReady:cityDressingSettled,trainOffset,lanterns:lanternsVisible,road:roadVisible,drawables:transitDrawables};
   const missing=nearRequired.filter(t=>!districts.get(t.key)?.visible&&!distant.get(t.key)?.visible).map(t=>t.key);
   const proxies=nearRequired.filter(t=>!districts.get(t.key)?.visible&&distant.get(t.key)?.visible).length;
  return {festival,street:streetDetails.stats(),architecture:architecture.stats(),near,total:detailEntries.length,active:near.loaded,
   visibleDistricts:[...districts.values()].filter(t=>t.visible||t.skyline!==undefined).length,
   districts:{coverage:{...coverage},missing,proxies,nearCount:nearRequired.length,readAhead:readAhead.stats(),trim:trims.stats(),heldReads,resident:districts.size,bytes:districtBytes,visibleTriangles,airResidents,lodResidents,lodSavedBytes,lodSavedTriangles,
    signDistricts:districtSigns.size,nearReady:nearRequired.length>0&&nearRequired.every(t=>districts.get(t.key)?.source.guid===districtSource(t).guid),
    settled:!wanted.length&&!expired.length&&!streaming&&(!loadingCity||cityDressingSettled),failures:districtFailures,evictions:districtEvictions},
   groundDetailHidden,reflections:showMirrors};
 },
 setGraphicsProfile(paced:boolean,presentation:boolean){
  if(paced===streamingPaced&&presentation===fullPresentation)return;
  const presentationChanged=presentation!==fullPresentation;
  streamingPaced=paced;fullPresentation=presentation;
  cityView='';
  if(!presentationChanged)return;
  view.setReducedEffects(!presentation);syncLightMotion();
  localLights.setReducedEffects(!presentation);
  assets.update(river,{values:{reducedWater:presentation?0:1}}).unwrap();
  if(!presentation){
   showMirrors=false;
   for(const district of districts.values())if(district.mirror!==undefined){
    world.despawn(district.mirror).unwrap();district.mirror=undefined;
   }
  }
 },
 transit(time:number,actor?:{x:number,y:number,z:number}){
  const hz=fullPresentation?30:20;
  if(!advanceTraffic||time>=lastTraffic&&time-lastTraffic<1/hz)return;
  lastTraffic=time;advanceTraffic(time,actor);advanceAir?.(time,actor);advanceFestival?.(time);
  const x=actor?.x??cameraPosition?.[0]??0,z=actor?.z??cameraPosition?.[2]??0;
  lanternsVisible=roadVisible=0;
  if(deferPosters&&fullPresentation)highRoads.select(snapshot,x,z,streetDirX,streetDirZ);
  let vehicleIndex=-1;
  for(const t of snapshot){
   vehicleIndex++;
   const road=t.model.road;
   const radius=(road?(flightCamera?326:185):(flightCamera?480:260))+(t.slot?36:0);
   const dx=t.pos[0]-x,dz=t.pos[2]-z;
   // High flight keeps a bounded selection of the real moving vehicles.
   // Their projections and nearby market decorations stay at street level.
   const local=road||!t.model.effect;
   const show=!local||!deferPosters||road&&fullPresentation&&highRoads.contains(vehicleIndex);
   const visible=show&&t.pos[1]>-500&&dx*dx+dz*dz<radius*radius;
   if(visible&&festivalIndex>=0){
    if(vehicleIndex<festivalIndex)roadVisible++;
    else if(vehicleIndex<festivalIndex+festivalPlaces.length)lanternsVisible++;
   }
   if(!visible){parkTrip(t);continue;}
   const slot=t.slot??acquireTrip(t);
   const reach=(road?92:flightCamera?180:260)+(slot.projected?15:0);
   updateTripProjection(slot,t.model,fullPresentation&&!deferPosters&&dx*dx+dz*dz<reach*reach);
   const [px,py,pz]=t.pos,angle=t.rotation.y;
   const pose=t.uploaded;
   if(pose[0]!==px||pose[1]!==py||pose[2]!==pz||pose[3]!==angle){
    world.set(slot.id,Transform,{pos:t.pos,scale:[t.size,t.size,t.size],quat:[0,Math.sin(angle/2),0,Math.cos(angle/2)]}).unwrap();
    pose[0]=px;pose[1]=py;pose[2]=pz;pose[3]=angle;
   }
  }
 },
 poseSample(){const joint=jointsByName.get('upperarm_r')!;const pose=world.get(joint,Transform).unwrap(),p=world.get(root,AnimationPlayer).unwrap();return {clip:clipNames[active],time:p.times[active],arm:Array.from(pose.quat),bodyOwner:residentReplaced?'rapier':'shanghai',flightSword:flightSwordVisible};},
 hand(name:string){const e=jointsByName.get(name);if(!e)return;const t=world.get(e,GlobalTransform);if(!t.ok)return;return Array.from(t.value.world.slice(12,15),(v,i)=>v-(shift?.[i]??0));},
 region(next:string){
  if(mode===next)return;
  if(next==='home'&&mode==='street')retainStreetUntil=performance.now()+45000;
  mode=next;
  actorLightPosition=undefined;
  view.lighting(next==='home',next==='sky');
  const outdoors=next==='street'||next==='panorama';
  if(!outdoors){
   localLights.park();
   lastTraffic=-Infinity;
   for(const t of snapshot)parkTrip(t);
  }
  world.set(cloudLayer,Visibility,{state:outdoors?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
  world.set(fog,Fog,{density:next==='home'?0:cityFog.density}).unwrap();
 },
 camera(p:V,q:Q,a:number,fov?:number,flightPhase?:string,speed=0,settling=false,landing?:{x:number;z:number}){
  cameraPosition=p;
  p=project(p);
  showSites(p[0],p[2]);
  if(primeOnArrival)primeStreetFlight(p,q);
  if(mode==='street'&&!shift&&cityLoadSettled)warmFlightSurface(p,q);
  flightCamera=!!flightPhase;flightSpeed=flightCamera?speed:0;streetSpeed=!flightCamera&&mode==='street'?speed:0;
  flightY=p[1];
  if(!flightCamera){climbTime=verticalRate=0;}
  else{
   const now=performance.now(),dt=now-climbTime;
   if(!climbTime||dt>=128){
    verticalRate=climbTime&&dt<500?(flightY-climbBase)*1000/dt:0;
    climbTime=now;climbBase=flightY;
   }
  }
  const landingFocus=fullPresentation&&!shift&&mode==='street'?landing:undefined;
  landingDistrict=landingFocus?`${Math.floor(landingFocus.x/256)}_${Math.floor(landingFocus.z/256)}`:undefined;
  if(streamingPaced&&mode==='street'){
   const sx=-2*(q[0]*q[2]+q[3]*q[1]),sz=2*(q[0]*q[0]+q[1]*q[1])-1;
   if(Math.abs(streetDirX*sz-streetDirZ*sx)>.028){
    yawHoldUntil=performance.now()+204;
   }
   streetDirX=sx;streetDirZ=sz;
  }
  const highFlight=mode==='street'&&streamingPaced&&flightCamera&&!landingDistrict&&p[1]>(deferPosters?50:58);
  const airborne=highCruise(highFlight&&!shift&&!landing,p[1],airView);
  if(airborne!==airView){airView=airborne;cityView='';}
  if(highFlight!==deferPosters){deferPosters=highFlight;lastOrbitUpload=-Infinity;cityView='';}
  if(streetSpeed>.2)walkUntil=performance.now()+390;
  if(landingFocus||!flightCamera)cruiseUntil=0;
  else if(speed>5||settling||flightPhase==='charge'||flightPhase==='dash')cruiseUntil=performance.now()+540;
  holdDistricts=settling&&!landingFocus||flightPhase==='charge'||flightPhase==='dash';
  updateDistricts(shift&&skyVisit?cameraPosition:p,q);
  promoteSkyline();
  // Retain nearby frontage during low flights instead of dropping the entire
  // street as soon as wings open. Use hysteresis to avoid a swap every bob.
  const high=p[1]>(groundDetailHidden?35:46);
  groundDetailHidden=mode==='street'&&(high||flightPhase==='dash'||flightSpeed>25);
  // Its single city-wide mesh contains only extra light pools and crowd shadows.
  // Reduced mode keeps the local spill lighting baked into the street materials.
  setStreetOverlay(!groundDetailHidden&&fullPresentation&&!shift&&(mode==='street'||mode==='panorama'));
  streetDetails.suspend(groundDetailHidden);
  nearDetails.suspend(groundDetailHidden);
  architecture.prefetch(landingFocus);
  nearDetails.prefetch(landingFocus);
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
    streetDetails.update(entranceApproach[0],entranceApproach[2],true,!fullPresentation);
    architecture.update(entranceApproach[0],entranceApproach[2],true,!fullPresentation);
    nearDetails.update(entranceApproach[0],entranceApproach[2],true,!fullPresentation);
  }else if((!shift&&mode!=='home')||performance.now()>=retainStreetUntil){
    // The home and instances sit outside the street camera range. Keep the last
    // neighbourhood through a short visit so returning reuses its meshes.
    entranceApproach=null;
    const showLocalStreet=!shift&&mode!=="home"&&p[1]<(fullPresentation?135:32);
    if(!landingFocus)streetDetails.update(p[0],p[2],showLocalStreet,!fullPresentation);
    // Only the optional frontage layer uses 3D flight coverage. Restore it as
    // descent begins, while the district mesh always supplies the building mass.
    const aerial=baseReady&&flightPhase!=='land'&&flightPhase!=='impact'&&
      (flightCamera||mode==='street'&&p[1]>28);
    architecture.update(p[0],p[2],!shift&&mode!=="home"&&p[1]<(fullPresentation?110:72),!fullPresentation,
      aerial?{height:p[1],speed:flightPhase==='dash'?Math.max(13,speed):speed}:undefined);
    nearDetails.update(p[0],p[2],!shift&&mode!=="home"&&p[1]<(fullPresentation?100:43),!fullPresentation);
    if(landingFocus)streetDetails.update(p[0],p[2],showLocalStreet,!fullPresentation);
  }
  const visible=reflectionVisible(p,flightCamera);
  if(visible!==showMirrors){
   showMirrors=visible;
   for(const district of districts.values()){
    if(district.mirror!==undefined)world.set(district.mirror,Visibility,{state:visible&&district.visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
    else if(visible)installDistrictMirror(district);
   }
  }
  updateFogPlane(p,q,mode==='home');
  const outdoors=mode==='street'||mode==='panorama';
  if(outdoors&&!shift)localLights.update(p,q,actorLightPosition,!reduceMotion.matches,flightCamera||mode==='panorama');
  // Panorama cameras do not approach surfaces as closely as the walking camera.
  const near=mode==='home'?.055:mode==='panorama'&&p[1]>=8?.55:.13;
  view.camera(p,q,a,outdoors?1.06:1.03,fov??(mode==="panorama"?53*Math.PI/180:Math.PI/3),near);},
 actor(p:V,yaw:number,visible:boolean,pitch=0,roll=0,grounded=false){
  actorLightPosition=visible?p:undefined;
  if(actorPosition&&actorPosition[0]===p[0]&&actorPosition[1]===p[1]&&actorPosition[2]===p[2]&&actorShift===shift&&
    actorYaw===yaw&&actorPitch===pitch&&actorRoll===roll&&actorVisible===visible&&actorGrounded===grounded)return;
  actorPosition=[...p];actorShift=shift;
  actorYaw=yaw;actorPitch=pitch;actorRoll=roll;actorVisible=visible;actorGrounded=grounded;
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
  if(shape==='street-walker'){
   let model=streetWalkerModels.get(color);
   if(!model){
    model=keep(assets.create(streetWalkerMesh(color)).unwrap(),h=>assets.release(h).unwrap());
    streetWalkerModels.set(color,model);
   }
   return parkNewDrawable(drawable(model,streetCast,[0,-800,0]));
  }
  if(shape==='water-ripple'){
   waterRipple??=keep(assets.create(riverRippleMesh()).unwrap(),h=>assets.release(h).unwrap());
   return parkNewDrawable(drawable(waterRipple,surface(color,true),[0,-800,0]));
  }
  if(shape==='foot-shadow')return parkNewDrawable(projection('foot-shadow',[0,-800,0]));
  if(shape==='blade')return parkNewDrawable(drawable(bladeMesh,bladeMat,[0,-800,0]));
  return parkNewDrawable(drawable(shape==='ring'?ring:shape==='sphere'?sphere:cube,surface(color,lit),[0,-800,0]));},
 turnWing(joint:EntityHandle,quat:Q){world.set(joint,Transform,{quat}).unwrap();},
 pose(e:EntityHandle,pos:V,quat:Q,scale:V){
  if(pooled.has(e)){
   const parked=pos[0]===0&&pos[1]<=-800&&pos[2]===0;
   setDrawableParked(e,parked);
   if(parked)return;
  }
  world.set(e,Transform,{pos:project(pos),quat,scale}).unwrap();
 },
 showModel(e:EntityHandle,visible:boolean){
  const state=pooled.get(e);
  if(state){
   if(state.enabled!==visible){
    state.enabled=visible;
    if(!state.parked)world.set(e,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
   }
   return;
  }
  const data={state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden};
  if(world.get(e,Visibility).ok)world.set(e,Visibility,data).unwrap();
  else world.addComponent(e,{component:Visibility,data}).unwrap();
 },
 dispose(){stopped=true;trims.dispose();readAhead.clear();transferredScope.dispose();reduceMotion.removeEventListener('change',syncLightMotion);window.removeEventListener('forgeax:frame-completed',presented,true);releaseFrame?.();finishStreetFlight(false);clearFlightWarmup();nearDetails.dispose();streetDetails.dispose();architecture.dispose();localLights.dispose();closeInstance();for(const [key,district] of districts)unloadDistrict(key,district);worldDespawnScene(world,instance).unwrap();for(const id of owned.reverse())world.despawn(id).unwrap();view.dispose();for(const r of resources.reverse())r.release();}
 };
}
