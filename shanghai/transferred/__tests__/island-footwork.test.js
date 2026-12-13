import {expect,it,vi} from 'vitest';
import {Group,Scene,Vector3} from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {createCombat} from '../legacy/nyc-combat.js';
import {createMotor} from '../legacy/nyc-motor.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

const dt=1/60;
async function play(rapier,run){
  const native=nativeSourceFixture(),{document,canvas,win}=testDocument();
  vi.stubGlobal('document',document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  Object.assign(win,{setTimeout,clearTimeout});
  function lock(element){
    document.pointerLockElement=element;
    document.dispatchEvent(new Event('pointerlockchange'));
  }
  canvas.requestPointerLock=vi.fn(()=>lock(canvas));
  document.exitPointerLock=()=>lock(null);
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas,actors,restartCaveOnEntry:true});
  const key=(code,down=true)=>win.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code}));
  const tick=()=>s.tick(dt);
  const state=()=>s.arena.spiritViewState;
  const click=(button=0)=>{
    canvas.dispatchEvent(Object.assign(new Event('pointerdown',{cancelable:true}),{button,pointerType:'mouse'}));
    tick();
  };
  function until(check,max=300){
    for(let i=0;i<max;i++){
      if(check(state()))return state();
      tick();
    }
    throw Error(JSON.stringify({time:state().time,skill:state().skill,hp:s.combat.playerHP,role:s.combat.presentation?.role}));
  }
  try{
    await s.enter('memory-cave-boss');
    if(rapier){s.setPaused(true);expect(s.setWeapon('rapier')).toBe(true);s.setPaused(false);}
    key('ShiftLeft');key('KeyW');
    for(let i=0;i<150&&!s.loading;i++)tick();
    key('KeyW',false);key('ShiftLeft',false);
    await vi.waitFor(()=>expect(state()).toBeTruthy(),{timeout:7000});
    until(v=>v.skill==='orb');
    await run({s,state,tick,until,click,key,canvas});
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
}

it('uses one unarmed sidestep for the first star and plain walking for the next after interrupting the seal',()=>play(false,({s,state,until,tick,key,click})=>{
  for(let i=0;i<2;i++){
    until(()=>s.arena.getState().counterReady);
    click();
    expect(state().returnOrb).toBeTruthy();
  }
  until(v=>v.opening?.reason==='counter');
  until(v=>v.skill==='seal'&&v.phase==='windup');
  key('Digit4');key('Digit4',false);tick();
  until(v=>v.opening?.reason==='thunder');
  const first=until(v=>v.skill==='pillars'&&v.circles[0]?.progress>=.36).circles[0];
  key('KeyD');key('ControlLeft');tick();
  key('ControlLeft',false);key('KeyD',false);
  expect(s.combat.presentation?.role).toBe('dodge-right');
  const clear=m=>Math.hypot(s.motor.position.x-m.x,s.motor.position.z-m.z)>m.radius;
  const impact=until(v=>v.impacts.some(e=>e.key===first.key));
  expect(clear(first)).toBe(true);
  expect(s.combat.playerHP).toBe(100);
  const second=impact.circles.find(m=>m.status==='warn'&&m.key!==first.key);
  expect(second).toBeDefined();
  key('KeyD');
  until(v=>v.impacts.some(e=>e.key===second.key));
  key('KeyD',false);
  expect(clear(second)).toBe(true);
  expect(s.combat.playerHP).toBe(100);
}),30000);

it('returns the pearl with the same left click that first captures the mouse after equipping the rapier',()=>play(true,({s,state,canvas,until,click})=>{
  until(()=>s.arena.getState().counterReady);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  click();
  expect(canvas.requestPointerLock).toHaveBeenCalledTimes(1);
  expect(state().returnOrb).toBeTruthy();
  expect(until(v=>v.lastBossHit?.kind==='orb').hp).toBe(276);
  expect(s.combat.playerHP).toBe(100);
}),30000);

it.each([false,true])('sends qi from a normal melee finisher and registers it only at the heart (rapier=%s)',rapier=>play(rapier,({state,s,click,until})=>{
  click(2); // Capture first without attacking.
  click();
  expect(s.combat.presentation.role).toBe(rapier?'slash-1':'punch');
  click();
  if(rapier){until(()=>s.combat.presentation?.role==='slash-2');click();}
  until(v=>v.arts.some(a=>a.type==='qi'));
  expect(state().hp).toBe(300);
  const hit=until(v=>v.lastBossHit?.kind==='qi');
  expect(hit.hp).toBeLessThan(300);
  expect(hit.hitSerial).toBe(1);
}),30000);

it('keeps a close opponent as the finisher target even with an aligned heart',()=>{
  const world={spawn:new Vector3(),bounds:{minX:-25,maxX:25,minZ:-25,maxZ:25},colliders:[]};
  const motor=createMotor(world,world.spawn);
  const avatar={group:new Group(),playAction:()=>true,getActionDuration:()=>.9,clearAction(){}};
  const foe={actor:new Group(),hp:100,hitRadius:.4,receiveDamage:vi.fn(()=>true)};
  foe.actor.position.set(0,0,-1.2);
  const boss={aimedAtHeart:role=>role==='charged-punch',releaseArt:vi.fn(()=>true)};
  const combat=createCombat({scene:new Scene(),world,motor,avatar,effects:{update(){},clear(){}},
    islandDuel:true,islandSpirit:()=>boss,opponents:[foe]});
  for(let i=0;i<100;i++){
    const move=combat.beforeMove(dt,{moveX:0,moveZ:0},{punch:i<2},0);
    combat.update(dt,motor.update(dt,move,0),false);
  }
  expect(foe.receiveDamage).toHaveBeenCalledWith(28,expect.objectContaining({skill:'charged-punch'}));
  expect(boss.releaseArt).not.toHaveBeenCalled();
  combat.disposeEffects();
});
