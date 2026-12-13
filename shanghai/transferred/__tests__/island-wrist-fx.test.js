import * as T from 'three';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createIslandFeedback} from '../legacy/enemy-system/island-feedback.js';
import {createMemoryCaveWorld} from '../legacy/enemy-system/memory-cave.js';
import {testDocument} from './native-session-fixture.js';

const core=new T.Vector3(0,14,-44),sockets={core,left:core,right:core,eyes:core};
const rune={x:-1,y:0,z:3.1},point={x:-1,y:.8,z:1.38};
const wrist={key:'test',rune,point,radius:1.45,aligned:true,age:.21,duration:3.25,progress:.08};
const sweep={from:point,to:{...point,z:13.38},radius:2.3};
const shot={key:'blade',from:{x:2,y:1,z:7},to:point,duration:.21,age:.105,progress:.5};
let scene,spawn,audio,fx;
const at=name=>scene.getObjectByName(name);
function draw(time,stage,state={},motion=false){
  fx.draw(time,spawn,null,{time,phase:'active',origin:core,orbs:[],targets:[],flash:0,hitSerial:0,
    wrist:{...wrist,stage},...state},sockets,motion);
}
beforeEach(()=>{
  vi.stubGlobal('document',testDocument().document);
  ({scene,spawn}=createMemoryCaveWorld('boss'));
  audio={play:vi.fn()};
  fx=createIslandFeedback(scene,{group:new T.Group()},audio);
});
afterEach(()=>{fx.dispose();vi.unstubAllGlobals();});

it('forms one right palm in local mist, with no residue after a break or retry',()=>{
  draw(.3,'bound');
  const hand=at('术法体素 · print'),mist=at('镇灵印 · 掌根云气'),silk=at('镇灵印 · 离形');
  expect(hand.material.userData.effectFamily).toBe('spirit-imprint');
  for(const part of [hand,at('术法体素 · wisp'),at('术法体素 · dew')]){
    expect(part.geometry).toBe(hand.geometry);
    expect(part.geometry.type).toBe('PlaneGeometry');
    expect(part.material.transparent).toBe(true);
    expect(part.material.depthWrite).toBe(false);
    expect(part.material.depthTest).toBe(true);
    expect(part.material.side).toBe(T.DoubleSide);
    expect(Object.keys(part.geometry.attributes).sort()).toEqual(Object.keys(silk.geometry.attributes).sort());
  }
  expect(at('术法体素 · sun').geometry.getAttribute('color')).toBeDefined();
  expect(hand.material.uniforms.b.value.z).toBeCloseTo(1/2.1,3);
  expect(at('术法体素 · dew').count).toBe(5);
  expect(hand.material.uniforms.progress.value).toBe(0);
  expect(mist.count).toBe(5);
  expect(silk.count).toBe(4);
  draw(.5,'bound',{wrist:{...wrist,stage:'bound',wet:true}});
  expect(hand.material.uniforms.progress.value).toBe(1);
  draw(.6,'sweep',{wrist:{...wrist,stage:'sweep',broken:true,sweep}});
  expect(hand.material.uniforms.shape.value).toBe(1);
  expect(hand.material.uniforms.isActive.value).toBe(1);
  draw(.7,'recover',{wrist:{...wrist,progress:.48,stage:'recover'}});
  expect(hand.material.opacity).toBeGreaterThan(.35);
  expect(hand.material.opacity).toBeLessThan(.6);
  draw(.8,'recover',{wrist:{...wrist,progress:1,stage:'recover'}});
  for(const mesh of [hand,mist,silk]){
    expect(mesh.visible).toBe(false);
    expect(mesh.count).toBe(0);
  }
  draw(.1,'bound');
  fx.reset();
  for(const mesh of [hand,mist,silk])expect(mesh.visible).toBe(false);
});

it('holds the ground framing from lock through the sweep and leaves aimed shots alone',()=>{
  const camera=aiming=>{
    const cam=new T.PerspectiveCamera(65,16/9);
    fx.frame(cam,aiming);
    return cam;
  };
  for(let i=1;i<=14;i++)draw(.05*i,'bound');
  const locked=camera(false);
  expect(locked.position.y).toBeGreaterThan(.23);
  expect(locked.rotation.x).toBeLessThan(-.06);
  for(let i=15;i<=24;i++)draw(.05*i,'sweep',{wrist:{...wrist,sweep,stage:'sweep',progress:(i-14)/10}});
  expect(camera(false).position.y).toBeGreaterThan(locked.position.y);
  expect(camera(true).position.length()).toBe(0);
  draw(1.3,'bound',{},true);
  expect(camera(false).position.length()).toBe(0);
});

it('responds to a heavy attack in gameplay without displacing the aiming view or reduced motion',()=>{
  const mark={x:0,z:6.5,kind:'seal',status:'warn',locked:true,progress:.94,radius:2.1};
  const gather={phase:'windup',skill:'seal',progress:.94,wrist:null,circles:[mark]};
  const lens=aiming=>{
    const c=new T.PerspectiveCamera(65,16/9);
    fx.frame(c,aiming);return c;
  };
  for(let i=0;i<15;i++)draw(.05*i,'trace',gather);
  expect(lens(false).fov).toBeGreaterThan(67);
  expect(lens(true).fov).toBe(65);
  expect(lens(true).position.length()).toBe(0);
  draw(.8,'trace',gather,true);
  expect(lens(false).fov).toBe(65);
  expect(at('法相 · 卷地长风').visible).toBe(false);
  fx.reset();
  expect(lens(false).position.length()).toBe(0);
});

it('casts the seal on the island, follows the moving wrist, and sounds each event once',()=>{
  draw(.5,'trace');
  const seal=at('镇灵印 · 缚阵'),shade=at('镇灵印 · 腕下投影');
  expect(seal.visible).toBe(true);expect(seal.position.z).toBe(rune.z);
  expect(shade.visible).toBe(false);
  draw(1,'bound');draw(1,'bound');
  expect(shade.position.z).toBe(point.z);
  const state={wrist:{...wrist,sweep,stage:'windup',age:.08},hitSerial:1,flash:.83,
    lastBossHit:{...point,atWrist:true,kind:'fire',amount:29,at:1.1,reaction:'wristBreak'}};
  draw(1.18,'windup',state);draw(1.18,'windup',state);
  expect(at('灵台 · 闪').position.distanceTo(point)).toBe(0);
  expect(at('灵台 · 伤害').position.distanceTo(point)).toBeLessThan(2);
  expect(at('返照·碎金').visible).toBe(false);
  expect(at('术法体素 · red').count).toBeGreaterThan(4);
  state.wrist={...wrist,sweep,stage:'sweep',point:{...point,z:7.38},progress:.5};
  draw(2.3,'sweep',state,true);draw(2.3,'sweep',state,true);
  expect(shade.position.z).toBe(7.38);
  expect(seal.visible).toBe(false);
  expect(audio.play.mock.calls.map(([e])=>e.kind)).toEqual(['sealChain','jadeBreak','sleeveSweep']);
  state.wrist={...wrist,sweep,stage:'recover',progress:.52};
  draw(2.9,'recover',state);
  expect(shade.visible).toBe(false);
  expect(at('术法体素 · red').count).toBe(0);
});
it.each([['water','水剑气'],['fire','火剑气']])('aims the %s stroke and scar at the cuff',(type,title)=>{
  const art={...shot,type,finisher:true};
  draw(.1,'bound',{arts:[art]});
  const pos=new T.Vector3(),mat=new T.Matrix4();
  const blade=at(title+' · 离锋弧光');
  expect(blade.count).toBe(1);
  expect(blade.material.transparent).toBe(true);
  expect(blade.material.depthWrite).toBe(false);
  blade.getMatrixAt(0,mat);
  const centre=new T.Vector3().lerpVectors(shot.from,point,.5);
  expect(pos.setFromMatrixPosition(mat).distanceTo(centre)).toBeLessThan(.6);
  draw(.25,'bound',{arts:[{...art,hit:true,age:.25,progress:1}]});
  const cut=at(title+' · 心口切痕');
  expect(cut.count).toBe(2);
  cut.getMatrixAt(0,mat);
  expect(pos.setFromMatrixPosition(mat).distanceTo(point)).toBeLessThan(.13);
});

it.each(['frost','lightning'])('keeps every %s branch near the wrist and hand',type=>{
  const art={...shot,type,hit:true,age:.23,progress:1};
  draw(.23,'bound',{arts:[art]});
  const marks=at('贯心 · 锋芒');
  expect(marks.count).toBeGreaterThan(20);
  const pos=new T.Vector3(),mat=new T.Matrix4();
  let nearest=Infinity;
  for(let i=0;i<marks.count;i++){
    marks.getMatrixAt(i,mat);
    pos.setFromMatrixPosition(mat);
    nearest=Math.min(nearest,pos.distanceTo(point));
    expect(pos.distanceTo(point)).toBeLessThan(7);
  }
  expect(nearest).toBeLessThan(.22);
});
