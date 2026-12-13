import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';
import {drawSpiritCast} from '../legacy/enemy-system/island-spirit-cast.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

const point={x:0,y:.8,z:6.28};
const sweep={from:point,to:{x:12,y:.8,z:6.28},radius:2.3};

it('keeps the right wrist connected while recoiling and turning into the sweep',async()=>{
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  let boss;
  try{
    boss=await loadCaveSpiritAvatar();
    const poses={};
    let previous;
    for(const [stage,duration] of [['trace',1.63],['drop',.22],['bound',3.25],['windup',.95],['sweep',.5],['recover',.8]]){
      for(let i=0;i<=10;i++){
        const progress=i/10;
        const wrist={stage:stage==='drop'?'trace':stage,progress,duration,age:duration*progress,
          point,sweep,broken:!['trace','drop','bound'].includes(stage)};
        const phase=stage==='trace'?'windup':stage==='recover'?'recover':'active';
        const state={wrist,wristBroken:wrist.broken,skill:'seal',sequence:1,phase,progress,elapsed:duration*progress,
          time:4,hitSerial:0,flash:0,orbs:[]};
        boss.update(1/30,state);
        const hand=boss.getSocket('right'),heart=boss.getSocket('core');
        // No snap back to the raised arm each time the active timer resets.
        if(i===0&&previous)expect(previous.distanceTo(hand)).toBeLessThan(.5);
        if(i===10)poses[stage]={hand,heart};
        previous=hand;
        expect([...hand,...heart].every(Number.isFinite)).toBe(true);
      }
    }
    expect(poses.trace.hand.y-poses.bound.hand.y).toBeGreaterThan(25);
    expect(poses.windup.hand.x).toBeLessThan(poses.bound.hand.x-4);
    expect(poses.sweep.hand.x).toBeGreaterThan(poses.bound.hand.x+5);
    expect(poses.sweep.heart.z-poses.windup.heart.z).toBeGreaterThan(2);
  }finally{boss?.dispose();restore();actors.dispose?.();}
});

const arm={right:new T.Vector3(-18,4,-26),core:new T.Vector3(-2,12,-47)};
function capture(wrist){
  const state={wrist,wristBroken:wrist.broken,skill:'seal',circles:[],phase:wrist.stage==='recover'?'recover':'active'};
  const cells=[],glows=[];
  drawSpiritCast(state,arm,new T.Vector3(),false,{
    box(ink,x,y,z,w,rx,ry,rz,h,d){
      cells.push({ink,p:new T.Vector3(x,y,z),w,h,d,q:new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz))});
    },
    glowAt(_,p){glows.push(p.clone());},
  });
  return {cells,glows};
}
const bound={stage:'bound',point,age:2.9,progress:2.9/3.25};

it('holds the local seal and five fingers while leaving open air to the caster',()=>{
  for(const wet of [false,true]){
    const {cells,glows}=capture({...bound,wet});
    expect(glows[0].distanceTo(point)).toBeLessThan(.001);
    expect(glows[1].distanceTo(arm.right)).toBeLessThan(.001);
    expect(cells.some(c=>c.ink===(wet?'ice':'sun')&&c.p.distanceTo(point)<.001)).toBe(true);
    const tips=cells.filter(c=>c.ink==='dew');
    expect(cells.some(c=>c.ink==='jade'||c.ink==='mint')).toBe(false);
    expect(tips).toHaveLength(5);
    // Check the settled pads against the island, including the thumb.
    for(const tip of tips){
      const bottom=tip.p.y-new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(tip.w,tip.h,tip.d))
        .applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(tip.q)).max.y;
      expect(bottom).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThan(.05);
    }
    // No rigid connector to the far shoulder, including on a wet hit.
    const core=cells.filter(c=>c.ink==='print');
    expect(core.length).toBeGreaterThan(50);
    expect(cells.every(c=>c.p.distanceTo(point)+Math.hypot(c.w,c.h,c.d)/2<4.5)).toBe(true);
    expect(cells.some(c=>c.ink==='wisp'&&c.p.y>1)).toBe(true);
    expect(cells.every(c=>c.ink!=='bronze')).toBe(true);
  }
});

it('moves the shattered sign with the collision point, then evaporates locally',()=>{
  const intact=capture(bound).cells;
  for(let i=0;i<=10;i++){
    const target=new T.Vector3(1.2*i,.8,6.28);
    const {cells,glows}=capture({stage:'sweep',sweep,age:.05*i,progress:i/10,point:target,broken:true});
    expect(glows).toHaveLength(0);
    expect(cells.length).toBeLessThan(intact.length);
    expect(cells.some(c=>c.ink==='rift'&&c.p.distanceTo(target)<.3)).toBe(true);
    expect(cells.every(c=>[...c.p,...c.q,c.w,c.h,c.d].every(Number.isFinite))).toBe(true);
    for(const ink of new Set(cells.map(c=>c.ink)))expect(cells.filter(c=>c.ink===ink).length).toBeLessThan(512);
  }
  for(const broken of [false,true]){
    for(let i=1;i<9;i++){
      const fading=capture({stage:'recover',sweep:broken?sweep:null,age:.08*i,progress:i/10,broken,point});
      expect(fading.cells.every(c=>c.p.distanceTo(point)<5.4)).toBe(true);
    }
    expect(capture({stage:'recover',sweep:broken?sweep:null,age:.8,progress:1,broken,point}).cells).toHaveLength(0);
  }
});
