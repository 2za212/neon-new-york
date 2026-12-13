import {expect,it,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';
vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));
import * as T from 'three';
import {heartTrails} from '../legacy/enemy-system/island-heart.js';
import {createAttackTelegraph} from '../legacy/enemy-system/attack-telegraph.js';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';

function fixture(){
  const root=new T.Group(),trails=new Map(),core=new T.Vector3(0,15,-51);
  const fx=heartTrails(root,{
    glow(name){
      const sprite=new T.Sprite(new T.SpriteMaterial());sprite.name=name;root.add(sprite);return sprite;
    },
    show(node,p,strength){node.visible=strength>.001;node.position.copy(p);},
    streaks(_,capacity,name){
      const segments=[];
      trails.set(name,segments);
      return {begin(){segments.length=0;},end(){},add(a,b,width){
        if(width>0&&segments.length<capacity)segments.push({a:a.clone(),b:b.clone(),width});
      }};
    },
    paint(_,paint){
      const image=testDocument().document.createElement('canvas'),c=image.getContext('2d');
      const map={image,dispose(){}};
      image.getContext=()=>c;
      c.fillText=text=>{map.label=text;};
      paint(c);
      return map;
    },
  });
  const at=name=>root.getObjectByName(name);
  const draw=(arts,state={},reduced=false)=>fx.draw({time:1,arts,...state},{core},reduced);
  return {at,draw,trails,root,core,fx};
}
const hand=new T.Vector3(0,1,9);
const swing={type:'water',key:'edge',skill:'rapier-skill-1',duration:.4,age:.2,progress:.5,from:hand};
const vector=(mesh,col=0,index=0)=>new T.Vector3().fromArray(mesh.instanceMatrix.array,index*16+col*4);

it('carries one transparent arc per release, oriented by the real blade span',()=>{
  const {at,draw,trails,core,fx}=fixture();
  const shot={...swing,orientation:{x:0,y:0,z:0,w:1}};
  draw([shot]);
  const edge=at('水剑气 · 离锋弧光');
  expect(edge.count).toBe(1);
  expect(edge.material.transparent).toBe(true);
  expect(edge.material.depthWrite).toBe(false);
  expect(edge.material.userData.effectFamily).toBe('spirit-edge');
  expect(edge.material.uniforms.time.value).toBe(1);
  expect(edge.geometry.getAttribute('uv').count).toBeGreaterThan(24);
  expect(vector(edge).normalize().x).toBeCloseTo(1);
  expect(edge.geometry.attributes.position.getZ(0)).toBeLessThan(edge.geometry.attributes.position.getZ(12));
  expect(trails.get('贯心 · 锋芒')).toHaveLength(0);
  expect(at('水剑气 · 心口切痕').count).toBe(0);
  const q=Math.SQRT1_2;
  draw([{...shot,orientation:{x:0,y:0,z:q,w:q}}],{},true);
  expect(edge.count).toBe(1);
  expect(vector(edge).normalize().y).toBeGreaterThan(.94);
  core.x=7;
  draw([{...shot,progress:1}]);
  expect(vector(edge,3).x).toBeCloseTo(7);
  expect(at('水剑气 · 心口切痕').count).toBe(0);
  draw([]);expect(edge.visible).toBe(false);fx.dispose();
});

it.each(['water','fire'])('keeps the %s wash on the hand-to-heart path and pulls it in on impact',type=>{
  const {at,draw,fx}=fixture(),name=type==='water'?'水剑气':'火剑气';
  const trail=at(name+' · 行气'),head=at(name+' · 离锋弧光');
  const drawAt=progress=>draw([{...swing,type,progress,age:.4*progress}]);
  drawAt(.06);
  const releaseWidth=vector(head).length();
  drawAt(.5);
  expect(vector(head).length()).toBeLessThan(releaseWidth*.25);
  const section=trail.geometry.getAttribute('position');
  const widest=Math.max(...Array.from({length:section.count},(_,i)=>section.getX(i)));
  expect(Math.abs(section.getX(0))).toBeLessThan(.05*widest);
  expect(Math.abs(section.getX(section.count-1))).toBeLessThan(.05*widest);
  expect(trail.count).toBe(1);
  expect(vector(trail,3).distanceTo(vector(head,3))).toBeLessThan(.001);
  expect(vector(trail,3).add(vector(trail,1)).distanceTo(hand)).toBeLessThan(.001);
  const mid=vector(trail,3).addScaledVector(vector(trail,1),.5).add(vector(trail,2));
  drawAt(.25);
  expect(mid.distanceTo(vector(head,3))).toBeLessThan(.001);
  draw([{...swing,type,progress:1,hit:true,age:.44}]);
  expect(head.count).toBe(0);
  expect(trail.count).toBe(1);
  draw([{...swing,type,progress:1,hit:true,age:.53}]);
  expect(trail.count).toBe(0);
  fx.dispose();
});

it('writes only confirmed cuts at the heart and gives the finisher a deeper second facet',()=>{
  const {draw,at,core,fx}=fixture();
  const hit={...swing,progress:1,age:.49,hit:true};
  draw([hit]);
  const mark=at('水剑气 · 心口切痕'),width=vector(mark).length();
  expect(mark.count).toBe(1);
  expect(at('水剑气 · 离锋弧光').count).toBe(0);
  const x=vector(mark,3).x;
  core.x+=4;
  draw([{...hit,finisher:true}]);
  expect(mark.count).toBe(2);
  expect(vector(mark).length()).toBeGreaterThan(width*1.6);
  expect(vector(mark,3).x-x).toBeGreaterThan(3);
  draw([{...hit,age:1}]);
  expect(mark.count).toBe(0);fx.dispose();
});

it('keeps retinue cues on their actual attack footprint and out of the spark palette',()=>{
  const scene=new T.Group(),trial=createAttackTelegraph(scene);
  const retinue=createAttackTelegraph(scene,{retinue:true});
  const [plain,island]=scene.children;
  const fan={kind:'AcidSpit',shape:'cone',angle:60,range:5.4,direction:{x:.6,z:.8},
    phase:'windup',total:1.05,remaining:1.05};
  const frame={hp:23,position:{x:2,y:0,z:-2},telegraph:fan};
  for(const indicator of [trial,retinue])indicator.update(frame);
  const old=plain.material.uniforms,now=island.material.uniforms;
  expect(plain.rotation.y).toBeCloseTo(island.rotation.y);
  expect(old.dimensions.value).toEqual(now.dimensions.value);
  expect(old.lightTint.value.getHexString()).toBe('cce663');
  expect(now.lightTint.value.r).toBeGreaterThan(now.lightTint.value.g);
  const start=now.edge.value.g;
  retinue.update({...frame,telegraph:{...fan,phase:'active'}});
  expect(now.edge.value.g).toBeGreaterThan(start);
  expect(now.progress.value).toBe(1);
  retinue.update({...frame,hp:0});
  expect(island.visible).toBe(false);
  trial.dispose();retinue.dispose();
  expect(scene.children).toHaveLength(0);
});

it('uses the encounter total for one rolling label across a real sword series',()=>{
  const {at,draw,fx}=fixture();
  const duel=createCaveSpiritFight(undefined,()=>.6,{duel:true});
  const p={x:0,y:0,z:9,invulnerable:true};
  duel.update(1.73,p);
  let total=0;
  for(const [i,damage] of [3,3,3,8].entries()){
    expect(duel.releaseArt('rapier-skill-2',hand,Math.PI,i===3,new T.Quaternion(),9)).toBe(true);
    const shot=duel.getState().arts.at(-1);
    const {state}=duel.update(shot.duration+.06,p);
    total+=damage;
    draw(state.arts,state);
    expect(at('灵台 · 伤害').material.map.label).toEqual('−'+total*100);
    expect(at('灵台 · 伤害').material.depthTest).toBe(false);
    expect(at('灵台 · 一线天').material.depthTest).toBe(true);
    expect(at('灵台 · 一线天').visible).toBe(false);
    expect(at('火剑气 · 心口切痕').count).toBeGreaterThan(0);
  }
  fx.dispose();
});

it('keeps warm fist pressure and the final short slash separate, bounded and resettable',()=>{
  const {at,draw,fx}=fixture();
  const qi={...swing,finisher:true,type:'qi'};
  draw([{...qi,skill:'charged-punch'},{...qi,skill:'slash-3'}]);
  expect(at('罡气 · 拳罡').visible).toBe(true);
  expect(at('罡气 · 离锋弧光').visible).toBe(true);
  const group=at('火剑气 · 离锋弧光');
  draw(Array.from({length:20},()=>({...swing,type:'fire',finisher:true})));
  expect(group.count).toBeLessThanOrEqual(group.instanceMatrix.count);
  expect([...group.instanceMatrix.array].every(Number.isFinite)).toBe(true);
  draw([],{finished:true});
  expect(group.count).toBe(0);fx.dispose();
});

it('retains the actual sword pose and counts three releases in one native water cast',async()=>{
  const native=nativeSourceFixture(),dom=testDocument();
  vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true});
  const tick=(impulse={},moveZ=0)=>s.tick(1/60,{input:{moveX:0,moveZ,sprint:true},impulse});
  try{
    await s.enter('memory-cave-boss');
    for(let i=0;i<16;i++)tick();
    expect(s.setWeapon('rapier')).toBe(true);
    for(let i=0;i<160&&!s.loading;i++)tick({},1);
    await vi.waitFor(()=>expect(s.arena.spiritViewState).toBeTruthy(),{timeout:6000});
    // The first arrival and subsequent attempts have different lead-ins.
    for(let i=0;i<300&&s.arena.spiritViewState.phase==='forming';i++)tick();
    expect(s.arena.spiritViewState.phase).toBe('windup');
    tick({skill:1});
    const swings=new Map(),numbers=new Set();
    for(let i=0;i<108;i++){
      tick();
      const state=s.arena.spiritViewState;
      for(const shot of state.arts){
        if(shot.type!=='water'||shot.hit)continue;
        const mesh=s.scene.getObjectByName('水剑气 · 离锋弧光');
        expect(mesh.visible).toBe(true);
        expect([...mesh.instanceMatrix.array].every(Number.isFinite)).toBe(true);
        swings.set(shot.key,shot);
      }
      if(state.lastBossHit)numbers.add(state.lastBossHit.displayAmount);
    }
    expect(swings.size).toBe(3);
    expect(new Set([...swings.values()].map(shot=>shot.series)).size).toBe(1);
    expect(new Set([...swings.values()].map(shot=>shot.orientation?.x)).size).toBe(3);
    expect([...numbers]).toEqual([3,6,13]);
  }finally{s.dispose();actors.dispose?.();vi.unstubAllGlobals();}
},15000);
