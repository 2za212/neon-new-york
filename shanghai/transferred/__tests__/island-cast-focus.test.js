import {expect,it,vi} from 'vitest';
import {islandCastFocus,castStride} from '../legacy/island-cast-focus.js';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

async function play(rapier,run){
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const state=()=>s.arena.spiritViewState;
  const shots=new Map();
  const tick=(impulse={},moveX=0,moveZ=0)=>{
    s.tick(1/30,{input:{moveX,moveZ,sprint:true},impulse});
    for(const shot of state()?.arts??[])shots.set(shot.key,shot);
  };
  const until=check=>{
    for(let i=0;i<590;i++){
      if(check(state()))return state();
      if(!s.combat.playerHP)break;
      tick();
    }
    const v=state();
    throw Error(JSON.stringify({t:v.time,hp:s.combat.playerHP,role:s.combat.presentation?.role,surge:v.surge,
      player:s.motor.position,skill:v.skill,hit:v.lastBossHit,shots:[...shots.values()].map(a=>[a.key,a.skill,a.emberKey])}));
  };
  try{
    await s.enter('memory-cave-boss');
    if(rapier)expect(s.setWeapon('rapier')).toBe(true);
    for(let i=0;i<150&&!s.loading;i++)tick({},0,1);
    await vi.waitFor(()=>expect(state()).toBeTruthy(),{timeout:7000});
    await run({s,tick,state,until,shots,dom});
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
}
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);

it('holds only the first reveal for pending pipelines, never for a missing receipt or a live attack',()=>play(false,({dom,tick,until,state})=>{
  const signal=code=>dom.win.dispatchEvent(Object.assign(new Event('forgeax:frame-completed'),
    {detail:code?{presentationPendingReason:{code}}:{presentation:'ready'}}));
  tick();
  const intro=state().time;
  signal('scene-pipeline-preparation');
  for(let i=0;i<90;i++)tick();
  expect(state().time).toBe(intro);
  signal('draw-entity-missing');
  tick();
  expect(state().time).toBeGreaterThan(intro);
  signal('material-pipeline-preparation');
  const held=state().time;
  tick();
  expect(state().time).toBe(held);
  signal(null);
  const volley=until(v=>v.skill==='orb').time;
  signal('material-pipeline-preparation');
  tick();
  expect(state().time).toBeGreaterThan(volley);
}),30000);

it('only restarts on Enter after the last hit and keeps the equipped blade',()=>play(true,async({s,tick,dom,until})=>{
  const enter=()=>dom.win.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code:'Enter'}));
  until(v=>v.surge?.jumpNow);
  expect(enter()).toBe(true);
  for(let i=0;i<1800&&s.combat.playerHP;i++)tick();
  expect(s.combat.playerHP).toBe(0);
  expect(enter()).toBe(false);
  await vi.waitFor(()=>expect(s.loading).toBe(false));
  tick();
  expect(s.getState()).toMatchObject({weapon:'rapier',arena:{energy:100,cave:{phase:'island-entry'}}});
  expect(s.combat.playerHP).toBe(100);
  expect(s.arena.spiritViewState).toBeNull();
}),30000);

it.each([[false,1],[true,1],[false,2],[true,2]])('jumps the waves and turns to break one exposed flame (rapier=%s, skill=%s)',(rapier,skill)=>play(rapier,({s,tick,state,until,shots})=>{
  const {surge}=until(v=>v.surge?.eta<.7&&v.surge?.eta>.5&&!s.combat.presentation);
  const health=s.combat.playerHP;
  const interrupt=!rapier&&skill===1;
  const serial=s.combat.lightningSerial;
  tick({lookX:510,...(interrupt&&{mystic:{id:'thunder'}})});
  if(interrupt){
    expect(s.combat.presentation?.role).toBe('thunder');
    expect(s.getState().arena.energy).toBe(80);
  }
  for(let index=1;index<=surge.total;index++){
    until(v=>v.surge?.index===index&&v.surge?.jumpNow&&s.motor.grounded);
    tick({jump:true});
    if(interrupt&&index===1){
      expect(s.combat.presentation).toBeNull();
      expect(s.combat.lightningSerial).toBe(serial);
      expect(s.getState().arena).toMatchObject({energy:100,lightningCooldown:0});
    }
  }
  const fire=until(v=>v.surge?.stage==='punish'&&s.motor.grounded).surge.target;
  expect(s.combat.playerHP).toBe(health);
  const intent=s.combat.quickTarget(skill,s.getState().yaw);
  expect(intent).toMatchObject({kind:'ember',key:fire.key});
  const initial=s.motor.position.clone();
  tick({skill});
  expect(Math.cos(s.avatar.group.rotation.y-bearing(initial,fire))).toBeCloseTo(1,3);
  const hit=until(v=>v.lastBossHit?.reaction==='emberBreak');
  expect(hit.opening.reason).toBe('ember');
  expect(s.motor.position.distanceTo(initial)).toBeGreaterThan(.23);
  if(rapier){
    const edges=[...shots.values()].filter(o=>o.emberKey===fire.key);
    expect(edges).toHaveLength(3);
    expect(new Set(edges.map(o=>o.series)).size).toBe(1);
  }
  until(()=>!s.combat.presentation);
  const heading=bearing(s.motor.position,state().origin);
  tick({mystic:{id:'rift'}});
  expect(Math.cos(s.combat.presentation.heading-heading)).toBeCloseTo(1,4);
  expect(until(v=>v.lastBossHit?.kind==='rift').opening.spent).toBe(true);
}),30000);

it('remembers one form during descent without spending it in midair',()=>play(false,({s,tick,until})=>{
  for(let index=1;index<=2;index++){
    until(v=>v.surge?.index===index&&v.surge?.jumpNow&&s.motor.grounded);
    tick({jump:true});
  }
  until(v=>v.surge?.stage==='punish'&&!s.motor.grounded&&s.motor.velocity.y<0&&s.motor.position.y<.9);
  tick({skill:2});
  expect(s.getState().arena.energy).toBe(100);
  until(v=>v.lastBossHit?.reaction==='emberBreak');
  expect(s.getState().arena.energy).toBe(80);
  until(()=>!s.combat.presentation);
  expect(s.getState().arena.energy).toBe(80);
}),30000);

it('turns from sprint to the core for quick thunder at the release marker',()=>play(false,({s,tick,state,until})=>{
  until(v=>v.skill==='orb');
  for(let i=0;i<11;i++)tick(i?{}:{lookX:470},1);
  const bearingToHeart=bearing(s.motor.position,state().origin),before=s.combat.lightningSerial;
  tick({mystic:{id:'thunder'}});
  expect(s.combat.presentation).toMatchObject({role:'thunder',heart:true});
  expect(Math.cos(s.avatar.group.rotation.y-bearingToHeart)).toBeCloseTo(1,3);
  expect(s.combat.presentation.contact).toBeLessThan(.54);
  until(v=>v.arts.some(o=>o.skill==='thunder'));
  expect(s.combat.lightningSerial).toBe(before+1);
}),30000);

it('honours a manual ground cast even when the island quick target is the heart',()=>play(false,({s,tick,until})=>{
  until(v=>v.skill==='orb');
  tick({lookX:420,lookY:115});
  expect(s.combat.quickTarget('thunder',s.getState().yaw)?.kind).toBe('heart');
  tick({mystic:{id:'thunder',aimed:true}});
  expect(s.combat.presentation).toMatchObject({role:'thunder',heart:false});
  expect(Math.cos(s.combat.presentation.heading-s.getState().yaw-Math.PI)).toBeGreaterThan(.8);
}),30000);

it('checks a live opponent in the lane before a nearby exposed flame and ignores returning pearls',()=>{
  const at=(x,z)=>({x,y:0,z});
  const target=(id,x,z,extra={})=>({id,hp:12,actor:{position:at(x,z)},...extra});
  const state={hp:160,origin:at(0,-48),targets:[{key:'fire',id:'ember'}],surge:{target:{key:'fire'}}};
  const retinue=target('guard',.2,-2);
  const targets=[target('orb',0,-.8,{counterable:true}),target('fire',4.7,0),retinue];
  const focus=()=>islandCastFocus(state,targets,at(0,0),Math.PI,5,1.1);
  expect(focus()).toMatchObject({kind:'enemy',key:'guard'});
  retinue.hp=0;
  expect(focus()).toMatchObject({kind:'ember',key:'fire'});
  targets[1].hp=0;
  expect(focus()).toMatchObject({kind:'heart',heading:Math.PI});
});

it('plants both casts at contact and settles the lightning stance farther back',()=>{
  expect(castStride('skill-1',0)).toBe(0);
  expect(castStride('skill-1',.57)).toBe(1);
  expect(castStride('skill-2',.56)).toBeCloseTo(1);
  expect(castStride('skill-2',.86)).toBeLessThan(castStride('skill-1',.86));
});
