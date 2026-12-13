import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {createIslandFeedback} from '../legacy/enemy-system/island-feedback.js';
import {createMemoryCaveWorld} from '../legacy/enemy-system/memory-cave.js';
import {testDocument} from './native-session-fixture.js';

function check(run){
  vi.stubGlobal('document',testDocument().document);
  const map=createMemoryCaveWorld('boss'),scene=map.scene;
  const group=new T.Group(),spine=new T.Bone();spine.name='spine_02';group.add(spine);
  const hand=new T.Bone();hand.name='hand_r';hand.position.set(.28,1.03,.4);spine.add(hand);
  const audio={play:vi.fn()},land=scene.getObjectByName('浮空主岛');
  const surface=land.material,positions=land.geometry.attributes.position;
  const fx=createIslandFeedback(scene,{group},audio);
  const at=name=>scene.getObjectByName(name);
  try{run({fx,group,spine,hand,at,map,audio});}
  finally{fx.dispose();vi.unstubAllGlobals();}
  expect(land.material).toBe(surface);
  expect(land.geometry.attributes.position).toBe(positions);
  expect(at('虚空岛 · 招式与受击')).toBeUndefined();
  expect(spine.quaternion.angleTo(new T.Quaternion())).toBeLessThan(1e-6);
}

const cast={role:'skill-1',heading:Math.PI,range:5,width:1.1,age:.32,contact:.6};
it('samples the actual hand, restores the animated pose and never replays an interrupted cast',()=>check(({fx,spine,hand,at,map,audio})=>{
  const feet=map.spawn.clone();
  fx.draw(.32,feet,cast);
  expect(spine.quaternion.x).not.toBe(0);
  expect(at('右掌').position.distanceTo(hand.getWorldPosition(new T.Vector3()))).toBeLessThan(1e-6);
  fx.restorePose();expect(spine.quaternion.x).toBe(0);
  fx.draw(.61,feet,null);
  expect(at('冰屑与雷丝').count).toBe(0);expect(audio.play).not.toHaveBeenCalled();
  expect(feet).toEqual(map.spawn);
}));
it('keeps the original range and emits a single cast accent on contact, even across held frames',()=>check(({fx,map,at,audio})=>{
  for(const age of [.25,.59,.62,.62,.75])fx.draw(age,map.spawn,{...cast,age});
  expect(audio.play).toHaveBeenCalledTimes(1);
  expect(at('术式落点').position.z).toBeCloseTo(map.spawn.z-5);
  expect(at('冰屑与雷丝').count).toBeGreaterThan(0);
  expect(at('接触闪光').visible).toBe(false);
  fx.contact(new T.Vector3(1,0,2),1.6,true);fx.draw(.78,map.spawn,null);
  expect(at('接触闪光').visible).toBe(true);
  fx.reset();fx.draw(.01,map.spawn,null);
  expect(at('接触闪光').visible).toBe(false);
  expect(at('冰屑与雷丝').count).toBe(0);
}));
it('keeps pose offsets off under reduced motion and uses the original lightning endpoint',()=>check(({fx,map,spine,at})=>{
  fx.draw(.34,map.spawn,{...cast,role:'skill-2',age:.34,range:7},null,null,true);
  expect(spine.quaternion.x).toBe(0);
  fx.draw(.65,map.spawn,{...cast,role:'skill-2',age:.65,range:7},null,null,true);
  expect(at('术式落点').position.z).toBeCloseTo(map.spawn.z-7);
  expect(at('冰屑与雷丝').count).toBeGreaterThan(63);
}));

it('only shifts the draw camera during an untargeted cast and resets the offset on retry',()=>check(({fx,map})=>{
  const aim=new T.PerspectiveCamera(),view=aim.clone();
  fx.draw(.05,map.spawn,cast);
  fx.frame(aim,true);fx.frame(view,false);
  expect(view.position.x).toBeGreaterThan(0);
  expect(aim.position.x).toBe(0);
  fx.reset();fx.frame(aim,false);expect(aim.position.x).toBe(0);
}));

it('follows the existing eye and chest sockets and drops the mist after the fight',()=>check(({fx,map,at})=>{
  const eyes=new T.Vector3(3,18,-40),core=new T.Vector3(2,11,-44);
  const state={origin:new T.Vector3(),phase:'active',orbs:[],targets:[],flash:.4};
  const sockets={eyes,core,left:new T.Vector3(),right:new T.Vector3()};
  fx.draw(1,map.spawn,null,state,sockets);
  expect(at('神念雾障').position.distanceTo(eyes)).toBeLessThan(3.5);
  expect(at('灵台回击').position.equals(core)).toBe(true);
  eyes.y+=8;
  fx.draw(1.1,map.spawn,null,state,sockets);
  expect(at('神念雾障').position.y).toBeCloseTo(26+.5*Math.cos(.55*1.1));
  fx.draw(1.2,map.spawn,null);
  expect(at('神念雾障').visible).toBe(false);
}));
