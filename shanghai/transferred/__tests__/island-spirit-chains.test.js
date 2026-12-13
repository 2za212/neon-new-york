import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';
vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));
async function inspect(run){
  const native=nativeSourceFixture(),actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  let boss;
  try{
    boss=await loadCaveSpiritAvatar();
    run(boss);
  }finally{boss?.dispose();restore();actors.dispose?.();}
}
function pose(boss,phase,progress,action={}){
  boss.update(1/60,{phase,progress,elapsed:progress,time:2,hitSerial:0,flash:0,orbs:[],...action});
  const root=boss.group.getObjectByName('镇灵 · 锁身');
  const heart=boss.getSocket('core'),links=[],wraps=[];
  for(const node of root.children){
    expect(node.count).toBeLessThanOrEqual(node.instanceMatrix.count);
    if(!node.name.startsWith('缚灵')&&!node.name.startsWith('锁身'))continue;
    const list=node.name.startsWith('缚灵')?links:wraps;
    for(let i=0;i<node.count;i++){
      const m=new T.Matrix4();node.getMatrixAt(i,m);m.premultiply(boss.group.matrixWorld);
      const at=x=>new T.Vector3(x,0,0).applyMatrix4(m);
      list.push({a:at(-1.5),b:at(1.5),p:at(0),up:new T.Vector3(0,1,0).transformDirection(m)});
    }
  }
  return {root,links,heart,wraps};
}
function branches(links,side){
  const left=links.filter(link=>link.p.x*side>0);
  // Trace each lead from its island anchor to its own binding point.
  const trace=last=>{
    const result=[last];
    let current=last;
    while(current=left.find(link=>link.b.distanceTo(current.a)<.001))result.unshift(current);
    return result;
  };
  // The belly can swing closer to the player than the fixed stone eye.
  // Follow continuity through the ironwork to identify the true ends.
  const ends=left.filter(link=>!left.some(other=>other.a.distanceTo(link.b)<.001));
  expect(ends).toHaveLength(side<0?2:1);
  const high=side<0?trace(ends.find(link=>link.b.y>50)):[];
  const low=trace(ends.find(link=>link.b.y<5));
  return {high,low};
}

it('draws taut from the stele eyes, interlocks the rings and leaves the heart open',()=>inspect(boss=>{
  expect(pose(boss,'forming',0).root.visible).toBe(false);
  // The shoulder has to resolve before its chains load.
  expect(pose(boss,'forming',.21).root.visible).toBe(false);
  const slack=pose(boss,'forming',.34);
  const taut=pose(boss,'forming',.54);
  const bind=pose(boss,'active',.2,{skill:'seal',wrist:{stage:'bound',age:.44,progress:.2}});
  const sag=chain=>chain[12].p.y-(chain[0].a.y+chain.at(-1).b.y)*.5;
  for(const side of [-1,1]){
    const before=branches(slack.links,side),hold=branches(taut.links,side);
    if(side<0)expect(sag(hold.high)-sag(before.high)).toBeGreaterThan(6);
    const {high,low}=branches(bind.links,side);
    expect(high).toHaveLength(side<0?25:0);
    expect(low).toHaveLength(12);
    if(side<0){
      // The low tether now begins at the mobile sleeve, not the ribs.
      expect(high[0].a.x-low[0].a.x).toBeGreaterThan(5);
      expect(high.at(-1).b.distanceTo(hold.high.at(-1).b)).toBeLessThan(.001);
      expect(hold.high[0].a.distanceTo(high[0].a)).toBeGreaterThan(1);
    }
    expect(low.at(-1).b.distanceTo(hold.low.at(-1).b)).toBeLessThan(.001);
    expect(low.at(-1).b.z).toBeCloseTo(-34.39,1);
    for(let j=1;j<high.length;j++)expect(Math.abs(high[j-1].up.dot(high[j].up))).toBeLessThan(.22);
  }
  for(const {a} of bind.links)expect(Math.abs(a.x-bind.heart.x)).toBeGreaterThan(6);
}));

it('keeps five closed bindings through the sleeve motion and clears the core',()=>inspect(boss=>{
  for(const skill of ['orb','seal','clasp']){
    const {wraps,heart,links}=pose(boss,'active',.5,{skill});
    const remaining=new Set(wraps),sizes=[];
    while(remaining.size){
      const first=remaining.values().next().value;
      let n=0,current=first;
      do{
        expect(remaining.delete(current)).toBe(true);
        n++;
        current=wraps.find(next=>next.a.distanceTo(current.b)<.001);
      }while(current!==first);
      sizes.push(n);
    }
    expect(sizes.sort((a,b)=>a-b)).toEqual([22,22,30,30,32]);
    for(const link of wraps)expect(link.p.distanceTo(heart)).toBeGreaterThan(3);
    for(const lead of [branches(links,-1).high,branches(links,1).low,branches(links,-1).low]){
      expect(wraps.some(w=>w.a.distanceTo(lead[0].a)<.001)).toBe(true);
    }
  }
}));

it('joins each pin to the moving cuff and routes its tension down to the stone eye',()=>inspect(boss=>{
  const skin=boss.group.getObjectByName('SKM_Nemesis');
  const uniforms=skin.material.uniforms;
  const ends=[];
  for(const [phase,skill,progress] of [['windup','seal',.97],['active','clasp',.5],['active','orb',.25]]){
    const {root,links,wraps}=pose(boss,phase,progress,{skill});
    const bridge=root.getObjectByName('牵臂 · 锁索');
    expect(bridge.count).toBe(12);
    const point=(i,x)=>{
      const m=new T.Matrix4();bridge.getMatrixAt(i,m);
      return new T.Vector3(x,0,0).applyMatrix4(m).applyMatrix4(boss.group.matrixWorld);
    };
    for(const side of [-1,1]){
      const start=side<0?0:6;
      const end=point(start+5,1.5);
      expect(wraps.some(l=>l.a.distanceTo(point(start,-1.5))<.001)).toBe(true);
      expect(end.distanceTo(branches(links,side).low[0].a)).toBeLessThan(.001);
      for(let j=start;j<start+5;j++)expect(point(j,1.5).distanceTo(point(j+1,-1.5))).toBeLessThan(.001);
      const plane=side<0?uniforms.uCuffR.value:uniforms.uCuffL.value;
      expect(Math.abs(plane.dot(new T.Vector4(...end.toArray(),1)))).toBeLessThan(.001);
      if(side<0)ends.push(end);
    }
  }
  expect(ends[0].distanceTo(ends[1])).toBeGreaterThan(5);
}));

it('takes up slack under load, with an impulse travelling from the shoulder to the stele',()=>inspect(boss=>{
  const wind={skill:'seal',circles:[{kind:'seal',status:'warn',x:0,z:7}]};
  const free=branches(pose(boss,'windup',.2,wind).links,-1).low;
  const loaded=branches(pose(boss,'windup',.98,wind).links,-1).low;
  const arc=links=>links.reduce((s,l)=>s+l.a.distanceTo(l.b),0)-links[0].a.distanceTo(links.at(-1).b);
  expect(arc(free)).toBeGreaterThan(arc(loaded)+.6);
  const shock=age=>branches(pose(boss,'active',.7,{skill:'seal',elapsed:.31,impacts:[{kind:'seal',age,x:0,z:7}]}).links,-1).high;
  const reference=shock(0),early=shock(.16),late=shock(.51);
  expect(early[4].p.distanceTo(reference[4].p)).toBeGreaterThan(.6);
  expect(early[15].p.distanceTo(reference[15].p)).toBeLessThan(late[15].p.distanceTo(reference[15].p));
  const pitches=free.map(l=>l.a.distanceTo(l.b));
  expect(Math.max(...pitches)/Math.min(...pitches)).toBeLessThan(1.03);
}));

it('transfers impacts along the locks and sheds every link before a fresh encounter',()=>inspect(boss=>{
  const hot=boss.group.getObjectByName('缚灵 · 传光');
  const cast=pose(boss,'active',.2,{skill:'orb'});
  expect(cast.links).toHaveLength(49);
  expect(hot.count).toBe(0);
  pose(boss,'active',.24,{skill:'orb',lastBossHit:{amount:33,at:1.8},hitSerial:1});
  expect(hot.count).toBeGreaterThan(0);
  const fall=pose(boss,'dying',.51);
  expect(fall.links.length).toBeGreaterThan(0);
  expect(fall.links.length).toBeLessThan(cast.links.length);
  const ended=pose(boss,'dying',.82);
  expect(ended.root.visible).toBe(false);
  expect(ended.root.children.every(node=>node.count===0)).toBe(true);
  expect(pose(boss,'forming',.99).links).toHaveLength(49);
}));
