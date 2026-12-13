import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadPlayerAvatar} from '../legacy/nyc-player-avatar.js';
import {createIslandStrikePose} from '../legacy/enemy-system/island-strike-pose.js';
import {swordEnergy} from '../legacy/nyc-sword-projectiles.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

it('keeps the actual blade exactly on both ends of every released trail',async()=>{
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  try{
    const avatar=await loadPlayerAvatar(new T.Scene());
    expect(avatar.setWeapon('rapier')).toBe(true);
    const {accentPose,restorePose}=createIslandStrikePose(avatar);
    const {group}=avatar,heading=1.1;
    const point=name=>group.getObjectByName(name).getWorldPosition(new T.Vector3());
    const blade=()=>avatar.getBladePosition(new T.Vector3());
    const chest=()=>group.getObjectByName('spine_04').getWorldQuaternion(new T.Quaternion());
    for(const [role,spec] of Object.entries(swordEnergy)){
      const clip=avatar.getAuthoredActionDuration(role);
      const duration=clip/1.846;
      avatar.playAction(role,{duration});
      let elapsed=0;
      for(const marker of spec.releases){
        for(const t of [marker-.1,avatar.getBladeTrailStart(role,marker),marker,marker+.056]){
          const dt=t/1.846-elapsed;
          elapsed+=dt;
          avatar.update({dt,grounded:true,heading,verticalSpeed:0,speed:0});
          const before=blade(),arm=point('hand_l'),foot=point('foot_r'),torso=chest();
          // Simulate a large tick crossing the release. The mixer parks on
          // the exact blade, even if the combat age is already ahead.
          const age=t===marker?elapsed+.037:elapsed;
          accentPose({role,age,heading,duration,contact:marker/1.846});
          const gap=before.distanceTo(blade());
          expect(gap).toBeLessThan(.11);
          if(t<=marker&&t>marker-.1){
            expect(gap).toBeLessThan(1e-6);
            expect(arm.distanceTo(point('hand_l'))).toBeGreaterThan(.001);
          }else{
            expect(torso.angleTo(chest())).toBeGreaterThan(.065);
          }
          expect(point('foot_r').distanceTo(foot)).toBeLessThan(1e-6);
          restorePose();
          expect(before.distanceTo(blade())).toBeLessThan(1e-6);
        }
      }
      avatar.clearAction();
    }
  }finally{restore();actors.dispose?.();}
});

function simpleRig(){
  const group=new T.Group();
  const bone=(name,parent)=>{
    const node=new T.Bone();
    node.name=name;
    parent.add(node);
    return node;
  };
  const waist=bone('spine_02',group),chest=bone('spine_04',waist);
  const neck=bone('neck_01',chest),guard=bone('upperarm_l',chest),arm=bone('clavicle_r',chest);
  const pose=createIslandStrikePose({group});
  return {...pose,waist,chest,guard,joints:[waist,chest,neck,guard,arm]};
}

it('uses the authored direction of all seven cuts and recovers before the idle transition',()=>{
  const {accentPose,chest,waist}=simpleRig();
  for(const [role,duration,directions,end] of [
    ['rapier-skill-1',2.466667,[-1,1,-1],1.9],
    ['rapier-skill-2',2.8,[-1,-1,1,-1],2.3],
  ]){
    const markers=swordEnergy[role].releases;
    const pose={role,heading:0,duration,contact:markers[0]};
    for(const [i,at] of markers.entries()){
      accentPose({...pose,age:at-.1});
      expect(Math.sign(waist.quaternion.y)).toBe(-directions[i]);
      accentPose({...pose,age:at+.06});
      expect(Math.sign(chest.quaternion.y)).toBe(directions[i]);
    }
    accentPose({...pose,age:end-.01});
    expect(chest.quaternion.equals(new T.Quaternion())).toBe(true);
  }
});

it('separates the three normal cuts and the last thrust from its five short jabs',()=>{
  const {accentPose,waist}=simpleRig();
  const hits=[];
  for(const [role,duration,contact] of [['slash-1',1.6,.34],['slash-2',1.566667,.36],['slash-3',1.6,.4]]){
    accentPose({role,duration,contact,age:contact+.065,heading:0});
    hits.push(waist.quaternion.x);
  }
  expect(hits[2]).toBeGreaterThan(hits[0]);
  expect(hits[0]).toBeGreaterThan(hits[1]);
  const stabs=[.26,.53,.86,1.16,1.43,2.1].map(contact=>{
    accentPose({role:'rapier-skill-3',duration:3.333333,age:contact+.046,contact,heading:0});
    return waist.quaternion.x;
  });
  expect(stabs.slice(0,-1).every(value=>value>.01&&value<stabs[5])).toBe(true);
});

it('restores each sampled joint on interruption without accumulating over held frames',()=>{
  const {accentPose,joints,restorePose}=simpleRig();
  for(const [i,joint] of joints.entries())joint.rotation.set(.15,-.03*i,.07*i);
  const read=()=>joints.map(node=>node.quaternion.toArray());
  const original=read();
  for(const role of ['skill-1','skill-2','slash-2','rift','hurt','dodge-left']){
    const pose={role,heading:2.3,age:.17,duration:.72,contact:.19};
    accentPose(pose);
    const first=read();
    expect(first).not.toEqual(original);
    for(let n=0;n<60;n++)accentPose(pose);
    expect(read()).toEqual(first);
    accentPose(null);
    restorePose();
    expect(read()).toEqual(original);
  }
});

it('opposes frost and lightning weight shifts, then yields to a jump without overwriting its pose',()=>{
  const {accentPose,restorePose,waist,chest}=simpleRig();
  const pose={heading:0,age:.34,duration:.6,contact:.34};
  accentPose({...pose,role:'skill-1'});
  const frost=waist.quaternion.clone();
  accentPose({...pose,role:'skill-2'});
  expect(waist.quaternion.x).toBeGreaterThan(frost.x);
  expect(waist.quaternion.y*frost.y).toBeLessThan(0);
  restorePose();
  chest.rotation.x=.32;
  const jump=chest.quaternion.clone();
  accentPose(null);
  expect(chest.quaternion.equals(jump)).toBe(true);
});

it('folds a leading knee, trailing leg and sword arm only while vaulting the palm',async()=>{
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  try{
    const avatar=await loadPlayerAvatar(new T.Scene());
    const {group}=avatar;
    const {accentPose,restorePose}=createIslandStrikePose(avatar);
    const joints=[];
    group.traverse(node=>{if(node.isBone)joints.push(node);});
    const sample=()=>joints.map(node=>node.quaternion.toArray());
    const point=name=>group.worldToLocal(group.getObjectByName(name).getWorldPosition(new T.Vector3()));
    for(const weapon of [null,'rapier']){
      avatar.setWeapon(weapon);
      const state={dt:.02,heading:weapon?2.7:-1.1,verticalSpeed:0,speed:0,velocityX:0,velocityZ:0};
      for(let i=0;i<10;i++)avatar.update({...state,grounded:true});
      for(let i=0;i<=40;i++){
        const t=i/40;
        avatar.update({...state,grounded:false,verticalSpeed:13*(1-2*t)});
        const original=sample(),origin=point('pelvis'),root=group.matrix.clone();
        const knee=point('calf_l'),foot=point('foot_r');
        accentPose(null,t);
        expect(group.matrix.equals(root)).toBe(true);
        expect(point('pelvis').distanceTo(origin)).toBeLessThan(1e-6);
        if(i===0||i===40)expect(sample()).toEqual(original);
        if(i<=1||i>=39){
          expect(point('calf_l').distanceTo(knee)).toBeLessThan(.02);
          expect(point('foot_r').distanceTo(foot)).toBeLessThan(.02);
        }
        if(i===20){
          expect(point('calf_l').y).toBeGreaterThan(point('thigh_l').y+.04);
          expect(point('foot_r').z).toBeLessThan(point('calf_r').z-.17);
          expect(point('foot_l').x-point('foot_r').x).toBeGreaterThan(.38);
          expect(point('head').z-point('spine_02').z).toBeGreaterThan(.15);
          expect(point('hand_l').z-point('hand_r').z).toBeGreaterThan(.37);
          expect(point('hand_l').x-point('hand_r').x).toBeGreaterThan(.53);
          if(weapon)expect(group.worldToLocal(avatar.getBladePosition(new T.Vector3())).z).toBeLessThan(-.3);
          const held=sample();
          accentPose(null,t);
          expect(sample()).toEqual(held);
        }
        restorePose();
        expect(sample()).toEqual(original);
      }
    }
  }finally{restore();actors.dispose?.();}
});
