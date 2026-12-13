import {expect,it,vi} from 'vitest';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

const p={x:0,y:0,z:10,invulnerable:true};
const hand={x:.2,y:1.1,z:10};
it('only aims at a live apparition in front, never at the back or during formation',()=>{
  const duel=createCaveSpiritFight(undefined,()=>.5,{duel:true});
  const plain=createCaveSpiritFight();
  expect(duel.releaseArt('skill-1',hand,Math.PI)).toBe(false);
  duel.update(1.65,p);plain.update(4,p);
  expect(plain.releaseArt('skill-1',hand,Math.PI)).toBe(false);
  expect(duel.releaseArt('skill-1',hand,0)).toBe(false);
  expect(duel.releaseArt('skill-1',hand,Math.PI*.5)).toBe(false);
  expect(duel.releaseArt('punch',hand,Math.PI)).toBe(false);
  expect(duel.update(.91,p).state.hp).toBe(300);
});
it.each([
  ['thunder','lightning',19,false],
  ['skill-1','frost',9,false],['skill-2','lightning',15,false],
  ['rapier-skill-1','water',3,false],['rapier-skill-2','fire',3,false],
  ['rapier-skill-1','water',7,true],['rapier-skill-2','fire',8,true],
])('delivers %s only on arrival at the moving heart, once per released cut',(skill,type,damage,finish)=>{
  const duel=createCaveSpiritFight(undefined,()=>.5,{duel:true});
  duel.update(1.73,p);
  expect(duel.releaseArt(skill,hand,Math.PI,finish)).toBe(true);
  const flight=duel.getState().arts[0];
  expect(flight.type).toBe(type);
  expect(duel.update(flight.duration-.012,p).state.hp).toBe(300);
  const core={x:-2,y:18,z:-51};
  const state=duel.update(.013,{...p,core}).state;
  expect(state.lastBossHit).toMatchObject({...core,kind:type,amount:damage});
  expect(state.hp).toBe(300-damage);
  expect(duel.update(.8,p).state.hitSerial).toBe(1);
  expect(duel.getState().arts.length).toBe(0);
  duel.releaseArt(skill,hand,Math.PI);
  expect(duel.reset().arts).toHaveLength(0);
});
it('clears pending strikes, honors overkill and enters the normal death sequence once',()=>{
  const fight=createCaveSpiritFight(undefined,()=>.5,{duel:true});
  fight.update(1.73,p);
  fight.releaseArt('skill-1',hand,Math.PI);
  fight.update(.6,p);
  for(let i=0;i<21;i++)fight.releaseArt('skill-2',hand,Math.PI);
  const state=fight.update(.2,p).state;
  expect(state.lastBossHit.amount).toBe(6);
  expect(state.hp).toBe(0);
  expect(state.hitSerial).toBe(21);
  expect(fight.releaseArt('skill-2',hand,Math.PI)).toBe(false);
  expect(fight.update(2,p).state.finished).toBe(true);
});
it('does not emit frost on an interrupted windup and replaces the floor patch with a visible flight',async()=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const session=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const tick=(impulse={},moveZ=0)=>session.tick(1/60,{input:{moveX:0,moveZ,sprint:true},impulse});
  try{
    await session.enter('memory-cave-boss');
    for(let i=0;i<160&&!session.loading;i++)tick({},1);
    await vi.waitFor(()=>expect(session.arena.spiritViewState).toBeTruthy(),{timeout:6000});
    for(let i=0;i<300&&session.arena.spiritViewState.phase==='forming';i++)tick();
    expect(session.arena.spiritViewState.phase).toBe('windup');
    tick({skill:1});
    expect(session.combat.presentation.heart).toBe(true);
    session.combat.receiveDamage(2,null);
    for(let i=0;i<48;i++)tick();
    expect(session.arena.spiritViewState.arts).toHaveLength(0);
    expect(session.arena.spiritViewState.hp).toBe(300);
    tick({skill:1});
    for(let i=0;i<30&&!session.arena.spiritViewState.arts.length;i++)tick();
    const state=session.arena.spiritViewState;
    expect(state.arts[0].type).toBe('frost');
    expect(state.hp).toBe(300);
    expect(session.scene.getObjectByName('破冰 · 凝锋').count).toBe(1);
    for(let i=0;i<18&&session.arena.spiritViewState.arts[0].progress<.45;i++)tick();
    expect(session.scene.getObjectByName('破冰 · 凝锋').count).toBe(5);
    expect(session.scene.getObjectByName('术式落点').visible).toBe(false);
    for(let i=0;i<35;i++)tick();
    expect(session.arena.spiritViewState.hp).toBe(291);
  }finally{session.dispose();actors.dispose?.();vi.unstubAllGlobals();}
},15000);
