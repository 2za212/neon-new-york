import {expect,it,vi} from 'vitest';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

const start={x:0,y:0,z:10}, step={...start,x:3.4};
function seal(){
  const f=createCaveSpiritFight(undefined,()=>.49,{duel:true});
  for(let i=0;i<450;i++){
    const {state:s}=f.update(1/30,start);
    if(s.target?.id==='orb')f.strike(s.target.key,12,{skill:'punch'});
    if(s.wrist)return f;
  }
  throw Error('No seal after the returning pair');
}
function bound(){
  const f=seal();
  const lock=f.update(1.36,start).state.wrist;
  expect(lock).toMatchObject({stage:'trace',aligned:true,locked:true,rune:start});
  const {state:s,hits}=f.update(.51,step);
  expect(hits).toEqual([]);
  expect(s.wrist).toMatchObject({stage:'bound',near:true,broken:false});
  expect(s.circles).toEqual([]);
  expect(s.wrist.point).toEqual(lock.point);
  return f;
}
function cast(f,id,series,finisher=false){
  // Looking away from the heart is deliberate. Only the trapped cuff is near.
  expect(f.releaseArt(id,{...step,y:1},0,finisher,undefined,series)).toBe(true);
  const shot=f.getState().arts.at(-1);
  expect(shot.to).toEqual(f.getState().wrist.point);
  return f.update(shot.duration+.01,step).state;
}
function broken(){
  const f=bound();
  const primed=cast(f,'skill-1');
  expect(primed.wrist).toMatchObject({wet:true,element:'frost'});
  expect(primed.comboMark).toBeNull();
  const s=cast(f,'skill-2');
  expect(s.lastBossHit).toMatchObject({...s.wrist.point,atWrist:true,reaction:'wristBreak',amount:47});
  expect(s.wrist).toMatchObject({stage:'windup',broken:true,wet:false,duration:.95});
  return f;
}

it('keeps the rune fixed, allows the early dodge, and never binds on a face-tanked palm',()=>{
  const f=seal();
  f.update(.46,step);
  const moved=f.update(.9,step).state;
  expect(moved.wrist).toMatchObject({rune:start,aligned:false,locked:true});
  expect(moved.circles[0].x).toBe(step.x);
  const miss=f.update(.53,start);
  expect(miss.hits).toEqual([]);
  expect(miss.state.wrist).toBeNull();
  const hit=seal().update(1.9,start);
  expect(hit.hits).toMatchObject([{skill:'seal',amount:19}]);
  expect(hit.state.wrist).toBeNull();
  const stop=seal();
  expect(stop.releaseArt('thunder',start,Math.PI)).toBe(true);
  expect(stop.update(.4,start).state).toMatchObject({wrist:null,wristBroken:false,opening:{reason:'thunder'}});
});

it('honours reach, releases an unbroken palm and never mixes heart and wrist elements',()=>{
  const f=bound(),far={...start,x:12};
  expect(f.update(.3,far).state.wrist.near).toBe(false);
  expect(f.aimedAtHeart('skill-1',far,0)).toBe(false);
  expect(f.releaseArt('skill-1',far,Math.PI)).toBe(true);
  expect(f.update(.65,step).state.comboMark.kind).toBe('frost');
  const hit=cast(f,'skill-2');
  expect(hit.lastBossHit).toMatchObject({amount:15,atWrist:true});
  expect(hit.wristBroken).toBe(false);
  const timeout=f.update(2.25,step);
  expect(timeout.state.wrist).toMatchObject({stage:'recover',broken:false});
  expect(timeout.hits).toEqual([]);
  expect(f.update(.6,step).state.wrist).toBeNull();
});

it('breaks once and keeps the rest of that fire string on the wrist',()=>{
  const f=bound();
  cast(f,'rapier-skill-1',1);
  const first=cast(f,'rapier-skill-2',2);
  expect(first.lastBossHit).toMatchObject({reaction:'wristBreak',amount:43,atWrist:true});
  const last=cast(f,'rapier-skill-2',2,true);
  expect(last.lastBossHit).toMatchObject({amount:8,displayAmount:51,atWrist:true,finisher:true});
  expect(last.lastBossHit.reaction).toBeUndefined();
  expect(f.releaseArt('rapier-skill-2',step,0,false,undefined,3)).toBe(false);
});

it('commits the sweep once, hits only its lane once across a slow frame and retires the broken seal',()=>{
  const f=broken();
  expect(f.update(.92,step).hits).toEqual([]);
  const swipe=f.update(.55,step);
  expect(swipe.hits).toMatchObject([{amount:16,skill:'wristSweep'}]);
  expect(swipe.state.wrist.stage).toBe('recover');
  const moves=new Set();
  for(let i=0;i<240;i++){
    const {state:s}=f.update(.25,step);
    expect(s.wristBroken).toBe(true);
    if(s.sequence>1)moves.add(s.skill);
  }
  expect(moves.has('seal')).toBe(false);
  expect(moves.size).toBeGreaterThan(2);
  expect(f.reset()).toMatchObject({wrist:null,wristBroken:false});
  const sidestep=broken(),offAxis={...step,x:-4};
  const path=sidestep.getState().wrist.sweep;
  expect(sidestep.update(.8,offAxis).state.wrist.sweep).toEqual(path);
  expect(sidestep.update(.75,offAxis).hits).toEqual([]);
});

it('pays for frost consumed during a ritual without changing its deadline',()=>{
  const f=createCaveSpiritFight(undefined,()=>.49,{duel:true,openingSkill:'bloodTide'});
  f.update(1.7,start);
  f.releaseArt('skill-1',start,Math.PI);
  f.update(.6,start);
  f.releaseArt('skill-2',start,Math.PI);
  const {state:s}=f.update(.2,start);
  expect(s).toMatchObject({stagger:0,comboMark:null,lastBossHit:{reaction:'iceBurst',amount:23}});
  expect(s.elapsed).toBeCloseTo(.9);
});

it.each([false,true])('lands a real sidestep, Q/E and jump over the sweep (rapier=%s)',async rapier=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const tick=(impulse={},moveZ=0)=>s.tick(1/60,{input:{moveX:0,moveZ,sprint:true},impulse});
  const state=()=>s.arena.spiritViewState;
  function until(check){
    for(let i=0;i<320;i++){
      if(check(state()))return state();
      tick();
    }
    const v=state();
    throw Error(JSON.stringify({skill:v.skill,wrist:v.wrist,last:v.lastBossHit,role:s.combat.presentation?.role,hp:s.combat.playerHP}));
  }
  try{
    await s.enter('memory-cave-boss');
    if(rapier)expect(s.setWeapon('rapier')).toBe(true);
    for(let i=0;i<150&&!s.loading;i++)tick({},1);
    await vi.waitFor(()=>expect(state()).toBeTruthy(),{timeout:7000});
    until(v=>v.skill==='orb');
    for(let i=0;i<2;i++){
      until(()=>s.arena.getState().counterReady);
      tick({punch:true});
    }
    until(v=>v.wrist?.locked);
    tick({dodge:'right'});
    until(v=>v.wrist?.stage==='bound'&&!s.combat.presentation);
    tick({skill:1});
    until(v=>v.wrist?.wet&&!s.combat.presentation);
    tick({skill:2});
    const hit=until(v=>v.wristBroken);
    expect(hit.lastBossHit).toMatchObject({atWrist:true,reaction:'wristBreak'});
    until(v=>v.wrist?.stage==='windup'&&v.wrist.age>=.73);
    tick({jump:true});
    expect(s.motor.vaulting).toBe(true);
    until(v=>v.wrist?.stage==='sweep');
    expect(s.motor.position.y).toBeGreaterThan(.65);
    until(v=>v.wrist?.stage==='sweep'&&v.wrist.age>=.16);
    expect(s.motor.position.y).toBeGreaterThan(2.4);
    until(()=>s.motor.velocity.y<0);
    tick({skill:1});
    expect(s.combat.presentation).toBeNull();
    until(v=>v.wrist?.stage==='recover');
    expect(s.combat.playerHP).toBe(100);
    until(()=>s.motor.grounded);
    expect(s.motor.vaulting).toBe(false);
    tick();
    expect(s.combat.presentation?.role).toBe(rapier?'rapier-skill-1':'skill-1');
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
},30000);
