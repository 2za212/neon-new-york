import {expect,it,vi} from 'vitest';
import {MeshRenderer} from '@forgeax/engine/render';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

it('opens with a playable return, keeps the old melee requirement and allows time to connect at 30 Hz',()=>{
  const fight=createCaveSpiritFight(undefined,()=>.43,{duel:true});
  const pos={x:0,y:0,z:8};
  expect(fight.update(1.59,pos).state.phase).toBe('forming');
  expect(fight.update(.02,pos).state.skill).toBe('orb');
  let key,frames=0,returned=false;
  for(let i=0;i<175;i++){
    const {state}=fight.update(1/30,pos);
    const target=state.targets.find(t=>t.id==='orb');
    if(!target||returned)continue;
    key??=target.key;
    if(key!==target.key)break;
    expect(fight.strike(key,999,{skill:'skill-2'})).toBe(0);
    if(++frames===4){
      expect(fight.strike(key,12,{skill:'punch'})).toBe(24);
      expect(fight.getState().hp).toBe(300);
      returned=true;
    }
  }
  expect(returned).toBe(true);
  expect(fight.getState().hp).toBe(276);
  expect(fight.getState().hitSerial).toBe(1);
});

it('keeps all six original attacks and their late phase transitions available',()=>{
  const fight=createCaveSpiritFight(undefined,()=>.36,{duel:true});
  const moves=new Set();
  for(let frame=0;frame<1700;frame++){
    const {state}=fight.update(.1,{x:0,y:0,z:5,invulnerable:true});
    if(state.phase==='active')moves.add(state.skill);
  }
  expect([...moves].sort()).toEqual(['bloodTide','clasp','orb','pillars','seal','sweep']);
});

it('resolves early casts via the live cooldown and can dodge after a hit, without affecting the cave entrance',async()=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const tick=(impulse={})=>s.tick(1/60,{input:{moveX:0,moveZ:0},impulse});
  const advance=n=>{for(let i=0;i<n;i++)tick();};
  try{
    expect(await s.enter('memory-cave-boss')).toBe(true);advance(10);
    expect(s.scene.getObjectByName('云外山门 · 悬峰与楼阁').count).toBeGreaterThan(1200);
    expect(s.scene.getObjectByName('法相背光 · 八卦金轮').position.z).toBeLessThan(-70);
    expect(s.arena.world.colliders).toHaveLength(0);
    tick({skill:1});
    const windup=s.combat.presentation.contact;
    expect(windup).toBeLessThan(.46);
    for(let i=0;i<60&&s.combat.recoveryLeft>.28&&s.combat.presentation;i++)tick();
    expect(s.combat.recoveryLeft).toBeGreaterThan(.2);
    tick({skill:2});advance(19);
    expect(s.combat.presentation.role).toBe('skill-2');
    expect(s.arena.getState().energy).toBe(80);
    expect(s.combat.presentation.contact).toBeCloseTo(.283,2);
    for(let i=0;i<60&&s.combat.presentation&&s.combat.presentation.age<s.combat.presentation.contact+.06;i++)tick();
    tick({dodge:'left'});
    expect(s.combat.presentation.role).toBe('dodge-left');
    advance(42);tick({skill:2});
    expect(s.combat.presentation).toBeNull();
    expect(s.arena.getState().energy).toBe(80);
    tick({skill:1});
    for(let i=0;i<60&&s.combat.presentation&&s.combat.recoveryLeft>.27;i++)tick();
    expect(s.combat.recoveryLeft).toBeLessThan(.28);
    tick({skill:1});
    s.setPaused(true);advance(6);s.setPaused(false);advance(22);
    expect(s.combat.presentation).toBeNull();
    s.leave();
    expect(await s.enter('memory-cave')).toBe(true);advance(12);
    expect(s.scene.getObjectByName('云外山门 · 悬峰与楼阁')).toBeUndefined();
    tick({skill:1});
    expect(s.combat.presentation.contact).toBeCloseTo(windup*1.65,5);
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
});


it('loads only hidden retinue rigs up front, then reuses each rig at the real clasp and releases it on exit',async()=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,bossOpeningSkill:'clasp'});
  const tick=(moveZ=0)=>s.tick(1/60,{input:{moveX:0,moveZ,sprint:true},impulse:{}});
  try{
    await s.enter('memory-cave-boss');
    for(let i=0;i<160&&!s.loading;i++)tick(1);
    await vi.waitFor(()=>expect(s.arena.spiritViewState).toBeTruthy(),{timeout:6000});
    const hidden=s.scene.children.filter(n=>!n.visible&&n.isGroup&&n.children.some(node=>node.userData.nativeActor));
    expect(hidden).toHaveLength(3);
    for(const group of hidden)group.traverse(node=>{
      if(node.userData.nativeActor)actors.syncActor(node);
    });
    const prepared=[...native.records.values()].filter(record=>record.get(MeshRenderer)?.preparePipelines);
    expect(prepared.length).toBeGreaterThanOrEqual(hidden.length);
    expect(hidden.every(group=>!group.visible)).toBe(true);
    expect(s.arena.getState().enemies).toHaveLength(0);
    const entry=s.arena.spiritViewState;
    expect(entry.phase).toBe('forming');
    expect(entry.duration).toBeCloseTo(3.8);
    for(let i=0;i<Math.ceil((entry.duration+.19)*60);i++)tick();
    expect(s.arena.spiritViewState.skill).toBe('clasp');
    expect(s.arena.getState().enemies).toHaveLength(3);
    expect(hidden.every(node=>node.visible&&node.parent===s.scene)).toBe(true);
    s.leave();
    expect(hidden.every(node=>!node.parent)).toBe(true);
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
});
