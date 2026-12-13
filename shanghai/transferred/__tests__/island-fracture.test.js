import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {createIslandFracture} from '../legacy/enemy-system/island-fracture.js';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';

function fixture(){
  const group=new T.Group(),play=vi.fn();
  const fx=createIslandFracture(group,{play},{
    glow:()=>new T.Object3D(),show(node,p,gain){node.visible=gain>0;node.position.copy(p);},
  });
  const sockets={core:new T.Vector3(0,16,-47),right:new T.Vector3(-9,23,-39),left:new T.Vector3(9,23,-39)};
  const feet={x:0,y:0,z:9,invulnerable:true};
  const draw=(time,s={},reduced=false)=>fx.draw(time,{time,orbs:[],targets:[],...s},sockets,feet,reduced);
  const blocks=()=>group.children.filter(n=>n.visible&&n.count);
  const count=()=>blocks().reduce((a,b)=>a+b.count,0);
  const matrices=()=>blocks().flatMap(n=>Array.from(n.instanceMatrix.array.slice(0,n.count*16)));
  const inks=()=>blocks().map(n=>n.name.split(' · ').at(-1));
  return {fx,draw,inks,sockets,feet,count,matrices,play};
}

it('splits from the physical impact, leaves earlier ice fragments in flight during a second hit and has a hard lifetime',()=>{
  const {fx,draw,sockets,count,inks,matrices}=fixture();
  const frost={hitSerial:1,lastBossHit:{kind:'frost',at:1,amount:9}};
  draw(1.12,frost);
  expect(inks()).toContain('ice');
  const ice=matrices();expect(count()).toBeGreaterThan(70);
  draw(1.12,frost);expect(matrices()).toEqual(ice);
  sockets.core.x+=60;
  draw(1.32,{hitSerial:2,lastBossHit:{kind:'fire',at:1.21,amount:8}});
  expect(inks()).toEqual(expect.arrayContaining(['red','ice']));
  const x=matrices().filter((_,i)=>i%16===12);
  expect(Math.min(...x)).toBeLessThan(0);expect(Math.max(...x)).toBeGreaterThan(55);
  expect(matrices().every(Number.isFinite)).toBe(true);
  draw(2.61);expect(count()).toBe(0);
  fx.contact(new T.Vector3(2,.9,4),true);
  draw(2.7);expect(inks()).toContain('sun');
  fx.reset();expect(count()).toBe(0);
});
it('uses the actual incoming bead contact and has less debris under reduced motion',()=>{
  const {fx,draw,feet,count,inks,matrices}=fixture();
  const at={x:2.2,y:1,z:4};
  draw(.1);fx.hurt(feet,at,'orb');draw(.2);
  expect(inks()).toContain('green');
  const full=count(),xs=matrices().filter((_,i)=>i%16===12);
  expect(Math.min(...xs)).toBeGreaterThan(1.2);
  expect(Math.max(...xs)).toBeLessThan(3.2);
  fx.reset();draw(.1);fx.hurt(feet,at,'orb');draw(.2,{},true);
  expect(count()).toBeGreaterThan(0);expect(count()).toBeLessThan(full);
  draw(.02);expect(count()).toBe(0);
});
it('keeps the original telegraph until impact, shatters the seal once and releases the exact same blocks after a retry',()=>{
  const {draw,count,matrices,play,fx}=fixture();
  const mark={x:0,z:9,key:'seal/0',kind:'seal',radius:2.1,status:'warn',locked:false,progress:.89};
  draw(.8,{phase:'windup',progress:.94,circles:[mark]});
  expect(count()).toBeGreaterThan(153);expect(play).not.toHaveBeenCalled();
  const impact={...mark,age:.135};
  const strike={phase:'active',progress:.52,circles:[{...mark,status:'impact',locked:true,progress:.24}],impacts:[impact]};
  draw(1.3,strike);const a=matrices();
  draw(1.3,strike);expect(matrices()).toEqual(a);
  expect(play).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledWith(expect.objectContaining({kind:'stampFall'}));
  fx.reset();draw(1.3,strike);expect(matrices()).toEqual(a);
  draw(3.1);expect(count()).toBe(0);
});
it('keeps both rising pillars out of the middle of the next warning',()=>{
  const {draw,matrices}=fixture();
  const mark={kind:'pillar',key:'pillar/0',x:3,z:9,radius:2.6};
  draw(1.17,{impacts:[{...mark,age:.17}],circles:[{...mark,key:'pillar/1',status:'warn',progress:.21}]});
  const all=matrices(),columns=[];
  for(let i=0;i<all.length;i+=16){
    if(all[i+13]>2)columns.push(all[i+12]-mark.x);
  }
  expect(columns.filter(x=>x>1)).toHaveLength(columns.filter(x=>x< -1).length);
  expect(columns.length).toBeGreaterThan(60);
  expect(columns.every(x=>Math.abs(x)>1)).toBe(true);
});
it('covers the six live attacks without changing targets, warnings or protected player health',()=>{
  const {draw,feet,sockets,count,matrices,play}=fixture();
  const fight=createCaveSpiritFight(undefined,()=>.36,{duel:true}),seen=new Set();
  let releases=0;
  for(let frame=0;frame<1350;frame++){
    const {state,hits}=fight.update(1/15,{...feet,core:sockets.core,palm:sockets.left});
    const before=JSON.stringify(state);
    const ongoing=state.orbs.filter(o=>o.stage==='flying'&&-o.launchIn<1/15).length;
    releases+=ongoing;
    draw(state.time,state);
    expect(JSON.stringify(state)).toBe(before);
    if(!state.bloodTide&&!state.clasp)expect(hits).toHaveLength(0);
    if(state.phase==='active'&&count()&&!seen.has(state.skill)){
      expect(matrices().every(Number.isFinite)).toBe(true);seen.add(state.skill);
    }
    if(seen.size===6)break;
  }
  expect([...seen].sort()).toEqual(['bloodTide','clasp','orb','pillars','seal','sweep']);
  expect(play.mock.calls.filter(([v])=>v.kind==='pearlRelease')).toHaveLength(releases);
});
