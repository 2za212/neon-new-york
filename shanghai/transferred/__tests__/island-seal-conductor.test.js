import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';
vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));
async function inspect(run){
  const native=nativeSourceFixture(),actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  let boss;
  try{
    boss=await loadCaveSpiritAvatar();
    const bone=name=>boss.group.getObjectByName(name);
    const pos=name=>bone(name).getWorldPosition(new T.Vector3());
    run((stage,progress,side=1)=>{
      const phase=stage==='trace'?'windup':stage==='recover'?'recover':'active';
      const duration={trace:1.63,drop:.22,bound:3.25,windup:.95,sweep:.50,recover:.8}[stage];
      const broken=['windup','sweep','recover'].includes(stage);
      const sweep=broken?{from:{x:0,z:6},to:{x:side*12,z:6}}:undefined;
      const wrist={stage:stage==='drop'?'trace':stage,age:progress*duration,progress,broken,sweep};
      boss.update(0,{phase,skill:'seal',progress,duration,elapsed:progress*duration,wrist,wristBroken:broken,
        realm:'calm',sequence:1,time:4,hitSerial:0,flash:0});
      const normal=new T.Vector3(0,1,0).applyQuaternion(bone('hand_r').getWorldQuaternion(new T.Quaternion()));
      return {hand:boss.getSocket('right'),heart:boss.getSocket('core'),normal,shoulder:pos('upperarm_r'),elbow:pos('lowerarm_r'),wrist:pos('hand_r')};
    },boss);
  }finally{boss?.dispose();restore();actors.dispose?.();}
}
it('projects the downward seal from above the rim at the original arm length',()=>inspect(pose=>{
  const ready=pose('trace',0),raised=pose('trace',1);
  expect(raised.normal.z).toBeGreaterThan(.9);
  let previous=raised;
  for(let i=0;i<=30;i++){
    const frame=pose('drop',i/30);
    expect(frame.normal.y).toBeLessThanOrEqual(previous.normal.y+1e-5);
    expect(frame.normal.angleTo(previous.normal)).toBeLessThan(.09);
    expect(frame.wrist.distanceTo(frame.elbow)).toBeCloseTo(ready.wrist.distanceTo(ready.elbow),4);
    expect(frame.elbow.distanceTo(frame.shoulder)).toBeCloseTo(ready.elbow.distanceTo(ready.shoulder),4);
    previous=frame;
  }
  const landed=pose('bound',0),press=pose('bound',.06),strain=pose('bound',.5);
  expect(landed.hand.distanceTo(previous.hand)).toBeLessThan(.01);
  expect(landed.normal.y).toBeLessThan(-.85);
  expect(landed.hand.y).toBeGreaterThan(8);
  expect(landed.wrist.z).toBeLessThan(-26);
  expect(landed.hand.z).toBeLessThan(-22);
  expect(press.hand.y).toBeLessThan(landed.hand.y-2);
  expect(strain.hand.y).toBeGreaterThan(landed.hand.y+1);
  expect(pose('windup',0).hand.distanceTo(strain.hand)).toBeLessThan(.01);
}));

it('exposes five fingers on the source hand and seats the socket on the visible pad',()=>inspect((pose,boss)=>{
  const palm=boss.group.getObjectByName('镇灵印 · 本体右掌');
  const pads=palm.getObjectByName('指腹');
  const at=i=>{
    const m=new T.Matrix4();pads.getMatrixAt(i,m);
    return pads.localToWorld(new T.Vector3().setFromMatrixPosition(m));
  };
  const planted=pose('bound',.22);
  expect(palm.visible).toBe(true);
  expect(at(2).distanceTo(planted.hand)).toBeCloseTo(.45,4);
  const fingers=[6,10,14,18,22].map(at);
  const sign=palm.getObjectByName('掌心山纹');
  expect(sign.visible).toBe(true);
  expect(sign.count).toBe(16);
  expect(fingers[1].distanceTo(fingers[0])).toBeLessThan(2.1);
  expect(fingers[1].y-Math.max(...fingers.slice(2).map(p=>p.y))).toBeGreaterThan(3.5);
  expect(fingers[1].y).toBeGreaterThan(planted.hand.y+5);
  expect(fingers[0].x-fingers[3].x).toBeGreaterThan(5);
  expect(fingers.every(p=>p.z<-14)).toBe(true);
  const closed=pose('windup',1);
  expect(sign.visible).toBe(false);
  expect(at(10).y-closed.hand.y).toBeLessThan(fingers[1].y-planted.hand.y-2);
  pose('recover',1);
  expect(palm.visible).toBe(false);
  boss.update(0,{skill:'orb',phase:'active',progress:0,sequence:2,hitSerial:0,orbs:[]});
  expect(palm.visible).toBe(false);
  expect(boss.getSocket('right').distanceTo(boss.group.getObjectByName('hand_r').localToWorld(new T.Vector3(0,5.4,0)))).toBeLessThan(.001);
}));

it.each([-1,1])('carries a broken seal through the shoulder then recovers after a sweep in direction %i',side=>inspect(pose=>{
  const rest=pose('trace',0),bound=pose('bound',1);
  const recoil=pose('windup',.095,side),coil=pose('windup',1,side);
  expect(recoil.shoulder.z).toBeLessThan(bound.shoulder.z-2);
  expect(recoil.normal.z).toBeGreaterThan(bound.normal.z+.25);
  const begin=pose('sweep',0,side),end=pose('sweep',1,side);
  expect(begin.hand.distanceTo(coil.hand)).toBeLessThan(.01);
  expect((end.hand.x-begin.hand.x)*side).toBeGreaterThan(10);
  expect((end.normal.x-begin.normal.x)*side).toBeGreaterThan(.3);
  const finish=pose('recover',1,side);
  expect(finish.hand.distanceTo(rest.hand)).toBeLessThan(.01);
  expect(finish.normal.angleTo(rest.normal)).toBeLessThan(.01);
}));
