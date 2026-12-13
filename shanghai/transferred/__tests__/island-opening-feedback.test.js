import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {createIslandFeedback} from '../legacy/enemy-system/island-feedback.js';
import {createMemoryCaveWorld} from '../legacy/enemy-system/memory-cave.js';
import {testDocument} from './native-session-fixture.js';

function run(check){
  vi.stubGlobal('document',testDocument().document);
  const {scene,spawn}=createMemoryCaveWorld('boss');
  const audio={play:vi.fn()},group=new T.Group(),spine=new T.Bone();
  spine.name='spine_02';group.add(spine);
  const fx=createIslandFeedback(scene,{group,weapon:'rapier'},audio);
  const core=new T.Vector3(0,14,-44),sockets={core,left:core,right:core,eyes:core};
  function draw(time,state,pose=null,reduced=false){
    fx.draw(time,spawn,pose,{time,phase:'active',origin:core,orbs:[],targets:[],flash:0,hitSerial:0,...state},sockets,reduced);
  }
  const at=name=>scene.getObjectByName(name);
  try{check({draw,fx,at,spine,audio});}
  finally{fx.dispose();vi.unstubAllGlobals();}
}

it('sounds one jump per flame across re-entry and keeps the camera still for reduced motion',()=>run(({draw,fx,audio})=>{
  function wave(t,key,jumpNow,inRange=true,reduced=false){
    draw(t,{surge:{stage:'wave',fireKey:key,jumpNow,inRange}},null,reduced);
  }
  wave(1,'one',true,false);wave(1.1,'one',false);
  expect(audio.play).not.toHaveBeenCalled();
  wave(1.2,'one',true);wave(1.2,'one',true);
  wave(1.3,'one',false);wave(1.4,'one',true);
  const view=new T.PerspectiveCamera(55,1.8);
  fx.frame(view,false);expect(view.position.y).toBeGreaterThan(0);
  wave(2.2,'two',true,true,true);
  const steady=new T.PerspectiveCamera(55,1.8);
  fx.frame(steady,false);expect(steady.position.length()).toBe(0);
  expect(audio.play.mock.calls.map(([cue])=>cue.kind)).toEqual(['surgeJump','surgeJump']);
  fx.reset();wave(3,'one',true);
  expect(audio.play).toHaveBeenCalledTimes(3);
}));

it('plays the ember answer once and lets the defeat chord replace a second impact',()=>run(({draw,fx,audio})=>{
  const hit={hitSerial:1,flash:.64,lastBossHit:{kind:'ember',reaction:'emberBreak',at:.98,amount:32}};
  draw(1,hit);draw(1,hit);
  const ending={phase:'dying',progress:0,duration:1.6,hitSerial:2,
    lastBossHit:{kind:'rift',reaction:'rift',at:1.5,amount:10}};
  draw(1.5,ending);draw(1.55,ending);
  draw(2.5,{...ending,progress:.625});
  const view=new T.PerspectiveCamera(55,1.8);
  fx.frame(view,false);expect(view.fov).toBe(55);
  expect(audio.play.mock.calls.map(([cue])=>cue.kind)).toEqual(['emberBreak','spiritFade']);
  fx.reset();draw(3,ending);expect(audio.play).toHaveBeenCalledTimes(3);
}));

it('reserves the opening accent for a confirmed break and the double cut for arrival',()=>run(({draw,fx,at,audio})=>{
  const state={phase:'exposed',opening:{reason:'counter',remaining:2,duration:2.5},hitSerial:1,
    lastBossHit:{kind:'orb',amount:24,reaction:'counter',at:.93},flash:.72};
  draw(1,state);draw(1,state);
  expect(at('灵台 · 破绽').visible).toBe(true);
  expect(audio.play).toHaveBeenCalledTimes(1);
  expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({kind:'heartBreak'}));
  const shot={key:'chase',type:'rift',skill:'rift',from:new T.Vector3(0,1,8),duration:.21,age:.16,progress:.76};
  draw(1.2,{...state,arts:[shot]});
  const cut=at('折界 · 斩痕'),flight=cut.count;
  expect(flight).toBeGreaterThan(0);
  draw(1.26,{...state,hitSerial:2,lastBossHit:{kind:'rift',reaction:'rift',amount:36,at:1.25,key:'chase'},
    arts:[{...shot,hit:true,progress:1,age:.22}]});
  expect(cut.count).toBeGreaterThan(flight);
  expect(Array.from(cut.instanceMatrix.array).every(Number.isFinite)).toBe(true);
  expect(audio.play).toHaveBeenLastCalledWith(expect.objectContaining({kind:'riftCut'}));
  const aim=new T.PerspectiveCamera(55,1.8),view=aim.clone();
  fx.frame(aim,true);fx.frame(view,false);
  expect(view.fov).not.toBe(55);expect(aim.fov).toBe(55);
  draw(1.27,state,null,true);fx.frame(aim,false);
  expect(aim.fov).toBe(55);expect(aim.position.length()).toBe(0);
  draw(3.54,{});expect(cut.visible).toBe(false);expect(at('灵台 · 破绽').visible).toBe(false);
}));

it.each([['frost','shatter','iceBreak'],['water','steam','steamBreak']])(
  'keeps the %s mark at the heart until its reaction dissolves', (kind,reaction,timbre)=>run(({draw,at,audio})=>{
    draw(.8,{comboMark:{kind,remaining:2.81,duration:3}});
    const sign=at('灵台 · 灵痕');
    expect(sign.count).toBeGreaterThan(10);
    const hit={hitSerial:1,lastBossHit:{reaction,at:1,amount:11,kind:'fire'}};
    draw(1.05,hit);
    expect(sign.count).toBeGreaterThan(10);
    expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({kind:timbre}));
    draw(1.64,hit);expect(sign.count).toBe(0);
  })
);

it('sounds only a real parry target and restores the rapier pose on reset',()=>run(({draw,fx,spine,audio})=>{
  const orb={key:'bead1',stage:'flying',x:0,y:1,z:5,from:new T.Vector3(0,7,-21)};
  const pose={age:.13,duration:.41,contact:.19,role:'slash-1',heading:Math.PI};
  const state={orbs:[orb],targets:[{id:'orb',key:orb.key}]};
  draw(.5,{orbs:[orb]});
  expect(audio.play).not.toHaveBeenCalled();
  draw(.6,state,pose);draw(.6,state,pose);
  expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({kind:'parryCue'}));
  expect(audio.play).toHaveBeenCalledTimes(1);
  expect(spine.quaternion.angleTo(new T.Quaternion())).toBeGreaterThan(.008);
  fx.reset();expect(spine.quaternion.angleTo(new T.Quaternion())).toBeLessThan(.001);
}));
