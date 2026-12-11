import * as T from 'three';
import {loadNativeGLTF,nativeJSONResponse,legacyAssetOwner} from '../native-assets.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {enemyMotionProfile,enemyVisualRole,prepareEnemyClips,sampleEnemyMotion} from './animation-motion.js';
import {createEnemyPoseLayer} from './pose-layer.js';
import {createOverseerChassis} from './overseer-chassis.js';

const root='./enemy-system/assets/';
export function createEnemyAssetStore({fetchManifest=()=>nativeJSONResponse(root+'manifest.json'),loadGLTF=loadNativeGLTF}={}){
  const cache=new Map();let manifestPromise;
  function loadManifest(){
    if(!manifestPromise){
      const request=Promise.resolve().then(fetchManifest).then(response=>{
        if(!response.ok)throw new Error('敌人资源清单加载失败：'+response.status);
        return response.json();
      }).catch(error=>{if(manifestPromise===request)manifestPromise=null;throw error;});
      manifestPromise=request;
    }
    return manifestPromise;
  }
  async function load(model){
    const manifest=await loadManifest(),entry=manifest.models[model];
    if(!entry)throw new Error('未知敌人模型：'+model);
    if(!cache.has(model)){
      const request=Promise.resolve().then(()=>loadGLTF(root+entry.file))
        .catch(error=>{if(cache.get(model)===request)cache.delete(model);throw error;});
      cache.set(model,request);
    }
    return {asset:await cache.get(model),entry};
  }
  return {loadManifest,load};
}
// Actor proxies retain handles from the scene that loaded their geometry.
// Recreating the runtime must never instantiate a previous registry's proxy.
const stores=new WeakMap();
function assetStore(){
  const owner=legacyAssetOwner();if(!owner)throw new Error('Enemy avatars require an active native asset provider.');
  let store=stores.get(owner);
  if(!store){
    store=createEnemyAssetStore({fetchManifest:()=>nativeJSONResponse(root+'manifest.json',owner),loadGLTF:path=>loadNativeGLTF(path,owner)});
    stores.set(owner,store);
  }
  return store;
}
// Keep visual authoring axes separate from the AI/telegraph's +Z heading.
export function orientEnemyModel(object,entry){
  object.rotation.y=entry.modelYawOffset??0;
}
export function loadEnemyManifest(){
  return assetStore().loadManifest();
}
export async function loadEnemyAvatar(model,options={}){
  const {asset,entry}=await assetStore().load(model);
  return createEnemyAvatar(asset,entry,{...options,model});
}
export function createEnemyAvatar(asset,entry,{model,scale=1,appearance}={}){
  const object=clone(asset.scene),group=new T.Group(),skeletons=new Set();
  orientEnemyModel(object,entry);
  const chassis=appearance==='overseer-furnace'?createOverseerChassis(object):null;
  group.name=model;group.add(object);group.scale.setScalar(scale);
  object.traverse(node=>{
    if(node.isMesh){node.castShadow=node.receiveShadow=true;node.frustumCulled=false;}
    if(node.isSkinnedMesh)skeletons.add(node.skeleton);
  });
  const clips=new Map(prepareEnemyClips(asset.animations,entry.rootBone).map(clip=>[clip.name,clip]));
  const mixer=new T.AnimationMixer(object),actions=new Map(),sample={};
  const poses=createEnemyPoseLayer(object,model);
  // Tilt the struck upper body in world space; keep the feet, AI and telegraph planted.
  const torso=object.getObjectByName('spine_01')??object.getObjectByName('carapace');
  const restRotation=new T.Quaternion(),worldRotation=new T.Quaternion(),tilt=new T.Quaternion();
  const impactAxis=new T.Vector3(),localAxis=new T.Vector3();
  let hitAge=1,kick=0,tilted=false;
  function hit({amount,direction,strength=.5,killed=false,armored=false}){
    if(disposed||!torso||!(amount>0))return;
    if(killed){kick=0;return;}
    impactAxis.set(direction?.z??1,0,-(direction?.x??0));
    if(impactAxis.lengthSq()<.0001)impactAxis.set(1,0,0);
    impactAxis.normalize();hitAge=0;
    kick=(armored ? .095 : .23)*(.65+.65*T.MathUtils.clamp(strength,0,1));
  }
  let current=null,fading=null,fadeRemaining=0,serial=null,visualRole='Idle',disposed=false;
  function update(dt,state){
    if(disposed)return;
    dt=Math.max(0,Number.isFinite(dt)?dt:0);
    const p=state.position;group.position.set(p.x,p.y,p.z);group.rotation.y=state.heading??0;
    const role=enemyVisualRole(state,model),profile=enemyMotionProfile(model,role);
    const mapped=entry.clips[role]??role;
    const key=clips.has(mapped)?mapped:entry.clips[profile?.clipRole??state.animationGenericRole]??entry.clips[role==='Death'?'Death':role==='Walk'?'Walk':'Idle'];
    let next=actions.get(key);
    if(!next&&clips.has(key)){next=mixer.clipAction(clips.get(key));actions.set(key,next);}
    if(next&&(next!==current||serial!==state.animationSerial)){
      if(fading){fading.stop();fading=null;}
      if(current&&current!==next){fading=current;fadeRemaining=.10;fading.fadeOut(fadeRemaining);}
      next.reset().setEffectiveWeight(1).fadeIn(.10);
      const looping=role==='Idle'||role==='Walk';next.setLoop(looping?T.LoopRepeat:T.LoopOnce,looping?Infinity:1).play();
      next.clampWhenFinished=true;current=next;serial=state.animationSerial;
    }
    if(tilted){torso.quaternion.copy(restRotation);tilted=false;}
    poses.restore();visualRole=role;
    if(current){
      sampleEnemyMotion(state,model,role,current.getClip().duration,sample);
      current.paused=sample.phased;
      if(sample.phased)current.time=sample.time;
      if(!sample.phased)current.setEffectiveTimeScale((state.animationRate??1)*1.08);
    }
    mixer.update(dt);
    if(fading&&(fadeRemaining-=dt)<=0){fading.stop();fading=null;}
    poses.apply(role,sample);
    if(hitAge<.23)hitAge+=dt;
    if(kick&&hitAge<.23&&role!=='Death'){
      restRotation.copy(torso.quaternion);
      torso.getWorldQuaternion(worldRotation);
      localAxis.copy(impactAxis).applyQuaternion(worldRotation.invert());
      const resistance=['Windup','Active'].includes(state.state) ? .6 : 1;
      const angle=kick*resistance*Math.exp(-17*hitAge)*Math.cos(23*hitAge);
      torso.quaternion.multiply(tilt.setFromAxisAngle(localAxis,angle));tilted=true;
    }
  }
  return {group,height:(chassis?.height??entry.height??1.75)*scale,update,hit,siphonSocket:chassis?.siphonSocket,
    getAnimationState(){return {role:visualRole,clip:current?.getClip().name,time:current?.time,
      stage:sample.stage,stageProgress:sample.progress,activeActions:mixer.stats.actions.inUse};},
    dispose(){
      if(disposed)return;
      disposed=true;poses.restore();mixer.stopAllAction();mixer.uncacheRoot(object);
      chassis?.dispose();
      // SkeletonUtils clones these per instance. Skeleton.dispose releases the
      // current/previous GPU bone textures; shared mesh resources stay cached.
      for(const skeleton of skeletons)skeleton.dispose();
      skeletons.clear();group.removeFromParent();
    }};
}
