import {expect,it,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

it('earns the pursuit through the live punch, chases once, interrupts a seal and cancels a sword string after reload',async()=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const tick=(impulse={},moveZ=0)=>s.tick(1/60,{input:{moveX:0,moveZ,sprint:true},impulse});
  const state=()=>s.arena.spiritViewState;
  const until=(check,max=300)=>{
    for(let i=0;i<max;i++){
      const v=state();
      if(check(v))return v;
      tick();
    }
    const v=state();
    throw Error(JSON.stringify({time:v.time,phase:v.phase,hp:v.hp,player:s.combat.playerHP,role:s.combat.presentation?.role,hit:v.lastBossHit,skill:v.skill}));
  };
  async function enter(rapier=false){
    await s.enter('memory-cave-boss');
    if(rapier)expect(s.setWeapon('rapier')).toBe(true);
    for(let i=0;i<150&&!s.loading;i++)tick({},1);
    await vi.waitFor(()=>expect(state()).toBeTruthy(),{timeout:7000});
    until(v=>v.skill==='orb');
  }
  try{
    await enter();
    tick({skill:1});
    until(v=>v.comboMark?.kind==='frost'&&!s.combat.presentation);
    tick({skill:2});
    until(v=>v.stagger>0);
    expect(s.arena.getState().energy).toBe(80);
    for(let i=0;i<2;i++){
      const ready=until(()=>s.arena.getState().counterReady);
      expect(ready.targets.some(t=>t.id==='orb')).toBe(true);
      for(let j=0;j<3;j++)tick();
      tick({punch:true});
      expect(state().orbs.some(o=>o.stage==='returning')).toBe(true);
      for(let j=0;j<12;j++)tick();
    }
    const opened=until(v=>v.opening?.reason==='counter');
    expect(opened.hp).toBe(228);
    expect(s.combat.playerHP).toBe(100);
    expect(s.arena.getState().energy).toBe(100);
    const z=s.arena.motor.position.z;
    tick({mystic:{id:'rift'}});
    expect(s.combat.presentation).toMatchObject({role:'rift',heart:true});
    const contact=until(v=>v.lastBossHit?.kind==='rift');
    expect(contact.hp).toBe(192);
    expect(s.arena.motor.position.z).toBeLessThan(z-1);
    until(v=>v.skill==='seal'&&v.phase==='windup');
    tick({mystic:{id:'thunder'}});
    expect(until(v=>v.opening?.reason==='thunder').hp).toBe(173);
    expect(state().circles).toEqual([]);
    s.leave();
    await enter(true);
    expect(state().hp).toBe(300);
    tick({skill:1});
    until(v=>v.arts.some(a=>a.type==='water')&&s.combat.getState().dodgeWindow==='ready');
    tick({dodge:'right'});
    expect(s.combat.presentation.role).toBe('dodge-right');
    expect(until(v=>v.lastBossHit?.kind==='water').hp).toBe(297);
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
},30000);
