import type {World} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetHandle} from '@forgeax/engine/types';
import {Scene,PerspectiveCamera,type Object3D,type Material} from 'three';
import {createNativeActorLoader} from './actors.ts';
import {createNativeBridge,type LegacyNode,type LegacyMaterial} from './bridge.ts';
import {createTransferredMaterials} from './materials.ts';
import {deformTransferredGeometry} from './deformations.ts';
import {createTransferredSession} from './session.js';
import cityDurations from '../durations.json';

type Position=[number,number,number];
type TransferredOptions={
 projectPosition?:(position:Position)=>Position;
 setResidentReplaced?:(value:boolean,sword?:AssetHandle<'scene'>)=>void;
 exitLabel?:string;
 portrait?:string;
 restartCaveOnEntry?:boolean;
};
export function createTransferredRuntime(world:World,assets:AssetRegistry,canvas:HTMLCanvasElement,{
 projectPosition=p=>p,setResidentReplaced=()=>{},exitLabel,portrait,restartCaveOnEntry
}:TransferredOptions={}){
 const actors=createNativeActorLoader(world,assets);
 let materials:Awaited<ReturnType<typeof createTransferredMaterials>>|undefined;
 async function preload(){
  await actors.preload();
  if(materials)return;
  const loaded=await createTransferredMaterials(assets);
  if(disposed){loaded.dispose();throw Error('Shanghai encounter was closed while loading materials');}
  materials=loaded;
 }
 const options={actors:{syncActor:(node:LegacyNode)=>actors.syncActor(node as Object3D),releaseActor:(node:LegacyNode)=>actors.releaseActor(node as Object3D)},
  resolveShaderMaterial:(...args:Parameters<NonNullable<typeof materials>['resolveShaderMaterial']>)=>materials!.resolveShaderMaterial(...args),customDeformGeometry:deformTransferredGeometry};
 const encounterBridge=createNativeBridge(world,assets,options);
 const streetBridge=createNativeBridge(world,assets,{...options,activateCamera:false,lights:false,fog:false});
 const streetScene=new Scene(),streetCamera=new PerspectiveCamera(55,1,.1,4000);
 let disposed=false,previousAction='',previousSerial=-1,lastStreet:any,error:string|null=null,currentResolver:unknown;
 let weaponRequest=0,pendingWeapon: null|'rapier'=null;
 const subscribers=new Set<()=>void>();
 const session=createTransferredSession({canvas,actors:{...actors,preload},world,assets,exitLabel,portrait,restartCaveOnEntry,onExit:()=>{
  encounterBridge.endScene();previousAction='';for(const notify of subscribers)notify();
 }});
 const encounterResolver=(material:Material,node:Object3D)=>encounterBridge.resolveMaterial(material as LegacyMaterial,node as unknown as LegacyNode);
 const streetResolver=(material:Material,node:Object3D)=>streetBridge.resolveMaterial(material as LegacyMaterial,node as unknown as LegacyNode);
 function resolver(value:typeof encounterResolver){if(currentResolver===value)return;currentResolver=value;actors.setMaterialResolver(value);}
 resolver(encounterResolver);
 function parkStreet(){streetBridge.suspend();previousAction='';previousSerial=-1;}
 function setWeapon(weapon:null|'rapier'){
  if(disposed)return false;
  const request=++weaponRequest;pendingWeapon=weapon;
  if(session.equipment)return session.setWeapon(weapon);
  if(!weapon)return true;
  return session.init().then(()=>{
   if(disposed||weaponRequest!==request)return false;
   return session.setWeapon(weapon);
  }).catch((reason:unknown)=>{
   if(weaponRequest===request){pendingWeapon=null;error=String(reason);}
   throw reason;
  });
 }
 async function enter(mode:string){
  error=null;
  parkStreet();encounterBridge.setActive(true);resolver(encounterResolver);
  session.avatar?.group.rotation.set(0,session.avatar.group.rotation.y,0);
  try{return await session.enter(mode);}catch(reason){error=String(reason);encounterBridge.endScene();throw reason;}
 }
 function streetTick(state:any){
  if(disposed||session.active)return;
  lastStreet=state;
  const avatar=session.avatar,armed=session.equipment?.weapon==='rapier';
  if(!armed||!avatar||state.nativePose||state.visible===false){
   parkStreet();
   setResidentReplaced(false,armed&&state.nativePose&&state.visible!==false?actors.sceneHandle('sword'):undefined);
   return;
  }
  setResidentReplaced(true);
  streetBridge.setActive(true);resolver(streetResolver);
  if(avatar.group.parent!==streetScene)streetScene.add(avatar.group);
  if(avatar.effectsGroup&&avatar.effectsGroup.parent!==avatar.group)avatar.group.add(avatar.effectsGroup);
  const p=projectPosition(state.position??[0,0,0]);avatar.group.position.set(...p);avatar.group.visible=state.visible!==false;
  const role=typeof state.action==='string'?state.action:state.action?.role??'';
  const action=role&&session.equipment.weapon==='rapier'?({'punch':'slash-1','charged-punch':'slash-2','skill-1':'rapier-skill-1','skill-2':'rapier-skill-2','skill-3':'rapier-skill-3'} as Record<string,string>)[role]??role:role;
  if(action!==previousAction||action&&state.motionSerial!==previousSerial){
   if(avatar.getActionDuration(action)){
    const nativeDuration=(cityDurations as Record<string,number>)[role],rate=state.motion?.rate??1,seek=state.motion?.seek??0;
    avatar.playAction(action,{...(nativeDuration&&rate?{duration:nativeDuration/Math.abs(rate),reverse:rate<0,startFraction:Math.max(0,Math.min(1,seek/nativeDuration))}:{}),loop:action==='meditate-idle'});
   }else avatar.clearAction();previousAction=action;previousSerial=state.motionSerial;
  }
  avatar.update({dt:state.dt??0,grounded:state.grounded!==false,heading:state.heading??0,verticalSpeed:state.verticalSpeed??0,
   speed:state.speed??0,velocityX:state.velocityX,velocityZ:state.velocityZ});
  avatar.group.rotation.x=state.lean??0;avatar.group.rotation.z=state.bow??0;
  const eye=state.cameraPosition?projectPosition(state.cameraPosition):[p[0]+4,p[1]+3,p[2]+5];streetCamera.position.set(eye[0],eye[1],eye[2]);
  if(state.cameraQuaternion)streetCamera.quaternion.fromArray(state.cameraQuaternion);else streetCamera.lookAt(p[0],p[1]+1.1,p[2]);
  streetCamera.fov=(state.cameraFov??Math.PI/3)*180/Math.PI;streetCamera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);streetCamera.updateProjectionMatrix();
  streetBridge.sync(streetScene as unknown as LegacyNode,streetCamera as unknown as LegacyNode);
 }
 return {
  enter,leave:()=>session.leave(),setPaused:(value:boolean)=>session.setPaused(value),setWeapon,streetTick,
  tick(dt:number){
   if(!session.active)return;
   // The session clamps each movement step at 50 ms. Split an occasional slow
   // frame on the island so the existing clip and attack clocks stay together.
   if(session.scene?.userData?.islandFeedback&&dt>.05){
    const half=Math.min(.05,dt*.5);
    session.tick(half,{realDt:half});session.tick(half,{realDt:half});
   }else session.tick(dt,{realDt:dt});
   if(session.scene){encounterBridge.setActive(true);encounterBridge.sync(session.scene,session.camera);}
  },
  onExit(fn:()=>void){subscribers.add(fn);return()=>subscribers.delete(fn);},
  get active(){return session.active;},get avatar(){return session.avatar;},get equipment(){return session.equipment;},get artLoadout(){return session.artLoadout;},
  get weapon(){return session.equipment?session.equipment.weapon:pendingWeapon;},
  getState(){return {...session.getState(),weapon:session.equipment?session.equipment.weapon:pendingWeapon,error,streetReady:!disposed,combatAssetsReady:!!session.arena,street:lastStreet,
   native:encounterBridge.diagnostics(),streetNative:streetBridge.diagnostics(),materials:materials?.inspect(),actors:actors.diagnostics()};},
  dispose(){if(disposed)return;disposed=true;session.dispose();encounterBridge.dispose();streetBridge.dispose();materials?.dispose();actors.dispose();subscribers.clear();}
 };
}
