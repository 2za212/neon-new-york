import {it,expect,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));


async function inspect(check){
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  let boss;
  try{
    boss=await loadCaveSpiritAvatar();
    check((changes,dt=0)=>{
      boss.update(dt,{phase:'windup',progress:.54,sequence:1,hitSerial:0,flash:0,realm:'calm',...changes});
      const out={left:boss.getSocket('left'),right:boss.getSocket('right'),heart:boss.getSocket('core'),eyes:boss.getSocket('eyes')};
      for(const p of Object.values(out))expect(p.toArray().every(Number.isFinite)).toBe(true);
      return out;
    });
  }finally{boss?.dispose();restore();actors.dispose?.();}
}

it('withdraws the struck palm first, then sags after the last spark',()=>inspect(pose=>{
  const spark={key:'test',from:{x:8}},clasp={stage:'closing',closure:.68,sparks:[spark],lastKey:spark.key};
  const link=pulseAge=>pose({skill:'clasp',clasp:{...clasp,pulseAge}});
  const closing=link(-1),hit=link(.115),settled=link(.78);
  const broken=age=>pose({skill:'clasp',phase:'exposed',progress:age/2.2,
    clasp:{...clasp,stage:'broken',age,progress:age/2.2}});
  const split=broken(.21),rest=broken(1.13);
  expect(hit.left.x-closing.left.x).toBeGreaterThan(4);
  expect(hit.left.y-hit.right.y).toBeGreaterThan(2);
  expect(hit.heart.z).toBeLessThan(closing.heart.z-2);
  expect(settled.left.distanceTo(closing.left)).toBeLessThan(.01);
  expect(split.left.x-split.right.x).toBeGreaterThan(35);
  expect(rest.heart.y).toBeLessThan(split.heart.y-5);
  expect(rest.left.y-rest.right.y).toBeGreaterThan(4);
  const reversed=pose({skill:'clasp',clasp:{...clasp,pulseAge:.115,sparks:[{...spark,from:{x:-8}}]}});
  expect(reversed.right.x).toBeLessThan(closing.right.x-4);
  expect(reversed.right.y-reversed.left.y).toBeGreaterThan(2);
}));

it('raises both arms and only reels when the tide return hits',()=>inspect(pose=>{
  const tide=(stage,progress,extra={})=>pose({skill:'bloodTide',bloodTide:{stage,progress,...extra}});
  const low=tide('rising',.18),high=tide('rising',.92),slam=tide('breaking',1);
  const counter=returnImpactAge=>tide('breaking',.27,{primed:true,countered:true,returnAge:.82,returnImpactAge});
  const before=counter(-1),contact=counter(0),recoil=counter(.145),sag=counter(1);
  const opening=pose({skill:'bloodTide',phase:'exposed',opening:{reason:'bloodTide'},progress:0});
  for(const hand of ['left','right']){
    expect(high[hand].y).toBeGreaterThan(low[hand].y+15);
    expect(slam[hand].y).toBeLessThan(high[hand].y-15);
    expect(before[hand].distanceTo(contact[hand])).toBeLessThan(.01);
    expect(opening[hand].distanceTo(sag[hand])).toBeLessThan(.05);
  }
  expect(recoil.heart.z).toBeLessThan(contact.heart.z-3);
  expect(recoil.left.y-recoil.right.y).toBeGreaterThan(15);
  expect(sag.heart.y).toBeLessThan(recoil.heart.y-5);
}));

it('changes the guard and shifts the body forward when the realm changes',()=>inspect(pose=>{
  const level=realm=>pose({realm,realmAge:1,skill:'orb',progress:0},.6);
  const calm=level('calm'),guard=level('fury'),last=level('last');
  expect(guard.left.x-guard.right.x).toBeLessThan(calm.left.x-calm.right.x-10);
  expect(guard.heart.z).toBeGreaterThan(calm.heart.z+2);
  expect(last.heart.z).toBeGreaterThan(guard.heart.z+1);
  expect(last.left.y).toBeGreaterThan(last.right.y+10);
}));

it('continues a late return after the tide has cleared and the next hit has landed',()=>inspect(pose=>{
  const state={skill:'bloodTide',phase:'exposed',opening:{reason:'bloodTide'},progress:0};
  const start=pose({...state,time:12,lastBossHit:{reaction:'tideReturn',at:12}});
  const recoil=pose({...state,time:12.145,lastBossHit:{kind:'water',at:12.119}});
  expect(recoil.heart.z).toBeLessThan(start.heart.z-3);
  expect(recoil.left.y-recoil.right.y).toBeGreaterThan(12);
}));
