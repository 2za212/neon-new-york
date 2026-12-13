import * as T from 'three';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createCaveSpiritEffects} from '../legacy/enemy-system/cave-spirit-effects.js';
import {createIslandFeedback} from '../legacy/enemy-system/island-feedback.js';
import {createMemoryCaveWorld} from '../legacy/enemy-system/memory-cave.js';
import {testDocument} from './native-session-fixture.js';

let fx,stage,scene;
const player={x:0,y:0,z:5},core=new T.Vector3(0,16,-52);
const sockets={core,left:core,right:core,eyes:core};
const seed={x:-12,y:0,z:10,radius:3.25};
function draw(time,state,reduced=false){
  const s={time,phase:'windup',skill:'clasp',progress:.4,origin:core,player,sockets,orbs:[],targets:[],
    flash:0,hitSerial:0,...state};
  stage.update(.016,s);
  fx.draw(time,s.player,null,s,s.sockets,reduced);
}
const at=name=>scene.getObjectByName(name);
const stream=(mesh,i)=>{
  const m=new T.Matrix4();
  mesh.getMatrixAt(i,m);
  expect(m.elements.every(Number.isFinite)).toBe(true);
  return new T.Vector3().setFromMatrixPosition(m);
};
beforeEach(()=>{
  vi.stubGlobal('document',testDocument().document);
  scene=createMemoryCaveWorld('boss').scene;
  stage=createCaveSpiritEffects(scene);
  fx=createIslandFeedback(scene,{group:new T.Group()},{play:vi.fn()});
});
afterEach(()=>{fx.dispose();stage.dispose();vi.unstubAllGlobals();});

it('builds one relief for both palms and fades only the hand nearest the player',()=>{
  const c={stage:'closing',progress:.43,closure:.43,sparks:[],pulseAge:-1};
  draw(.4,{clasp:c});
  const [left,right]=at('合掌天狱').children.filter(o=>o.name==='天掌');
  const hand=left.children[0],other=right.children[0];
  const {geometry}=hand;
  expect(geometry).toBe(other.geometry);
  const {position,normal}=geometry.attributes;
  expect(position.count).toBeLessThan(20000);
  const levels=new Set(),axes=new Set();
  for(let i=0;i<position.count;i++){
    const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i);
    axes.add([nx,ny,nz].join(','));
    if(nz===1)levels.add(position.getZ(i));
  }
  expect(axes.size).toBe(6);
  expect(levels.size).toBeGreaterThan(6);
  expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
  const far=other.material.uniforms.opacity.value;
  draw(.45,{clasp:c,player:{...player,x:left.position.x}});
  expect(hand.material.uniforms.opacity.value).toBeLessThan(far*.3);
  expect(other.material.uniforms.opacity.value).toBeCloseTo(far);
  expect(hand.geometry).toBe(geometry);
});

it('keeps reflected hits on the moving heart without a circular stamp or a radial spray',()=>{
  const hit={at:.3,amount:19,kind:'orb',key:'test'};
  const state={lastBossHit:hit,flash:.7,hitSerial:1};
  draw(.34,state);
  const glint=at('返照·碎金'),fault=at('返照·裂隙');
  expect(glint.material.map).not.toBe(at('运气').material.map);
  expect(glint.scale.x).toBeGreaterThan(4*glint.scale.y);
  expect(fault.count).toBe(16);
  const p=stream(fault,0);
  draw(.37,{...state,sockets:{...sockets,core:core.clone().addScalar(1)}});
  expect(stream(fault,0).sub(p).distanceTo(new T.Vector3(1,1,1))).toBeLessThan(.0001);
  draw(1.4,{});
  expect(fault.visible).toBe(false);
  expect(glint.visible).toBe(false);
});

it('keeps the collapsing crests offshore, points to the seed and preserves the charged ward',()=>{
  const e={key:'seed',stage:'rising',seed,hold:0,progress:1,absorbed:false,sheltered:false};
  const state={skill:'bloodTide',bloodTide:e};
  draw(1,state);
  const sea=at('血海 · 两重崩浪'),guide=at('神念 · 追种与凝印'),ward=at('金种 · 凝印护罩');
  expect(sea.count).toBe(336);
  expect(guide.count).toBeLessThan(120);
  expect(ward.visible).toBe(false);
  for(let i=0;i<sea.count;i++){
    const p=stream(sea,i);
    expect(Math.hypot(p.x/45,p.z/37.5)).toBeGreaterThan(1);
  }
  // The seeded point is behind the player. The foot marker still points at it.
  const middle=stream(guide,0).lerp(stream(guide,2),.5);
  expect(middle.x).toBeLessThan(player.x);
  expect(middle.z).toBeGreaterThan(player.z);
  state.player=seed;
  Object.assign(e,{absorbed:true,hold:1,primed:true,sheltered:true});
  draw(2,state);
  expect(ward.visible).toBe(true);
  expect(ward.position.x).toBe(seed.x);
  expect(at('金色护种').visible).toBe(false);
  Object.assign(e,{stage:'breaking',progress:.8,primed:false,countered:true,returnAge:.45,returnImpactAge:.1});
  draw(2.5,state);
  expect(at('血海 · 近浪').scale.y).toBeLessThan(.05);
  expect(ward.visible).toBe(true);
  Object.assign(e,{stage:'impact',progress:.45});
  draw(2.8,state);
  expect(ward.visible).toBe(true);
  expect(sea.visible).toBe(false);
  draw(3.4,{});
  expect(guide.visible).toBe(false);
  expect(at('覆岛血潮').visible).toBe(false);
});

it('respects the chosen link, follows the lifted spark and recoils the palms on impact',()=>{
  const sparks=[-3,9].map(x=>({x,y:.86,z:5,key:String(x),stage:'ground',from:{x,y:.86,z:5},to:core}));
  const c={stage:'closing',progress:.37,closure:.37,sparks,linkTarget:sparks[1],lastKey:null,pulseAge:-1};
  draw(1,{clasp:c});
  const guide=at('神念 · 追种与凝印'),crack=at('天掌 · 崩纹');
  expect(stream(guide,0).x).toBeGreaterThan(player.x);
  expect(crack.visible).toBe(false);
  const x=crack.parent.position.x;
  const s=sparks[1];
  Object.assign(s,{stage:'seeking',progress:.5,x:4.5,y:14.43,z:-23.5});c.linkTarget=null;
  draw(1.5,{clasp:c});
  expect(stream(guide,guide.count-9).distanceTo(s)).toBeLessThan(1.3);
  Object.assign(s,{stage:'hit',progress:1,x:0,y:16,z:-52});
  Object.assign(c,{lastKey:s.key,pulseAge:.116});
  draw(2,{clasp:c});
  expect(crack.visible).toBe(true);expect(crack.parent.position.x).toBeLessThan(x);
  c.pulseAge=.71;
  draw(2.6,{clasp:c});expect(crack.visible).toBe(false);
});

it.each(['frost','water'])('directs %s Q at a spark or returns over the tide without leaving a cuff cut',type=>{
  const shot={key:'q',sparkKey:'target',type,from:{...player,y:1},to:{x:-7,y:.86,z:2},progress:.5,duration:.21,age:.105};
  draw(.105,{arts:[shot]});
  const head=at(type==='water'?'水剑气 · 离锋弧光':'破冰 · 凝锋');
  expect(stream(head,0).x).toBeCloseTo(-3.5);
  const wake=at('折界 · 斩痕');expect(wake.count).toBeGreaterThan(2);
  draw(.22,{arts:[{...shot,progress:1,age:.22,hit:true}]});
  expect(at('水剑气 · 心口切痕').visible).toBe(false);
  expect(at('灵台 · 闪').visible).toBe(false);
  draw(.93,{arts:[{...shot,to:undefined,sparkKey:null,tideReturn:true}]});
  expect(stream(head,0).z).toBeLessThan(-20);
  expect(stream(wake,0).z).toBeLessThan(stream(wake,wake.count-1).z);
  // The sword follows the rising spark, while a return meets the chest.
  const moving={x:5,y:6,z:-13};
  draw(1,{arts:[{...shot,to:moving,progress:1}]});
  expect(stream(head,0).distanceTo(moving)).toBeLessThan(.01);
  draw(1.1,{arts:[{...shot,to:undefined,sparkKey:null,tideReturn:true,progress:1}]});
  expect(stream(head,0).distanceTo(core.clone().add(new T.Vector3(0,0,3.43)))).toBeLessThan(.01);
});

const flame={x:6,y:.86,z:2,key:'flame',stage:'exposed',shielded:false};
it.each([['water','水剑气','青痕','blue'],['fire','火剑气','赤痕','red']])(
  'ends the %s blade at its own ember without carving a cuff or heart',(type,title,trail,ink)=>{
    const shot={key:'stroke',emberKey:flame.key,type,from:{...player,y:1},to:flame,progress:.5,duration:.15,age:.075};
    const head=at(title+' · 离锋弧光'),wake=at('贯心 · '+trail);
    draw(.075,{arts:[shot]});
    expect(head.count).toBe(1);
    expect(stream(head,0).x).toBeCloseTo(3);
    expect(stream(head,0).z).toBeCloseTo(3.5);
    expect(wake.count).toBeGreaterThan(10);
    draw(.09,{arts:[{...shot,to:null}]});
    expect(head.visible).toBe(false);
    draw(.15,{arts:[{...shot,age:.15,progress:1}]},true);
    expect(stream(head,0).distanceTo(flame)).toBeLessThan(.01);
    expect(wake.count).toBeLessThan(10);
    const contact={arts:[{...shot,hit:true,age:.19,progress:1}],fires:[flame]};
    draw(.19,contact);
    expect(head.visible).toBe(false);
    expect(at(title+' · 心口切痕').visible).toBe(false);
    expect(at('灵台 · 闪').visible).toBe(false);
    expect(at('灵台 · 伤害').visible).toBe(false);
    const flakes=at('术法体素 · '+ink),count=flakes.count;
    expect(count).toBeGreaterThan(0);
    for(let i=0;i<count;i++)expect(stream(flakes,i).distanceTo(flame)).toBeLessThan(.7);
    draw(.19,contact);expect(flakes.count).toBe(count);
    draw(.51,{});expect(flakes.visible).toBe(false);
  });

it('shatters the deleted fire locally and keeps the reflected damage on the heart',()=>{
  const state={fires:[],lastBossHit:{...flame,at:1,kind:'ember',amount:32,reaction:'emberBreak'},hitSerial:1};
  draw(1.09,state);
  const shards=at('术法体素 · mint');
  const cells=Array.from({length:shards.count},(_,i)=>stream(shards,i));
  expect(cells.filter(p=>p.distanceTo(flame)<1.1).length).toBeGreaterThan(4);
  expect(cells.some(p=>p.distanceTo(core)<4)).toBe(true);
  expect(at('灵台 · 伤害').position.z).toBeLessThan(-40);
  draw(1.09,state,true);
  expect(shards.count).toBeLessThan(cells.length);
  draw(2.3,{});expect(shards.count).toBe(0);
});
