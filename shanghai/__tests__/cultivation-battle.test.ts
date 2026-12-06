// @ts-nocheck
import {describe,it,expect} from 'vitest';
import {fresh,stats} from '../cultivation-state.js';
import {createBattle,ENEMIES} from '../cultivation-battle.js';
const hero=(stage=3)=>{const s=fresh();s.stage=stage;s.learned=['sword','edge','bolt','storm'];s.items={health:3,mana:3};Object.assign(s,{hp:stats(s).hp,mp:stats(s).mp});return s;};
const advance=(b,seconds,dt=.01)=>{for(let t=0;t<seconds-.00001;t+=dt)b.update(dt);};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
describe('actual combat rules',()=>{
 it('wins the first dock visit with ordinary beginner swings after exactly its two visible guards fall',()=>{
  for(const dt of [1/24,1/30,1/60,1/120]){
   const b=createBattle(hero(1),'field'),guards=b.enemies;
   expect(guards.map(e=>e.kind)).toEqual(['rat','rat']);
   let singleGuard=false,minPlayer=Infinity,minGuards=Infinity;
   for(let t=0;t<15&&!b.outcome;t+=dt){
    const live=guards.filter(e=>e.hp>0).sort((a,c)=>gap(a,b.p)-gap(c,b.p));
    const target=live[0];if(live.length===1)singleGuard=true;
    const walk=gap(b.p,target)>1.65;
    b.update(dt,{x:walk?target.x-b.p.x:0,z:walk?target.z-b.p.z:0,attack:!walk});
    for(const e of guards)if(e.hp>0)minPlayer=Math.min(minPlayer,gap(b.p,e));
    if(guards.every(e=>e.hp>0))minGuards=Math.min(minGuards,gap(...guards));
   }
   expect(singleGuard).toBe(true);expect(b.outcome).toBe('won');
   expect(b.enemies).toBe(guards);expect(b.wave).toBe(1);expect(b.ally).toBeNull();
   expect(b.p.hp).toBeGreaterThan(0);expect(b.hits.has('sword')).toBe(true);
   expect(minPlayer).toBeGreaterThanOrEqual(1.4899);expect(minGuards).toBeGreaterThanOrEqual(2.1799);
  }
  expect(createBattle(hero(3),'boss',{coop:true}).ally).toBeTruthy();
  const final=createBattle(hero(4),'final');for(const e of final.enemies)e.hp=0;
  final.update(.01);expect(final.outcome).toBeNull();expect(final.enemies.map(e=>e.kind)).toEqual(['armor','machine']);
 });
 it('stops head-on lunges and dodges at contact and keeps a lateral dodge available',()=>{
  for(const dt of [1/24,1/60,1/120]){
   const b=createBattle(hero(4),'island-a'),e=b.enemies[0];b.enemies[1].hp=0;
   Object.assign(b.p,{x:0,z:1.6});Object.assign(e,{x:0,z:0,yaw:0,phase:'strike',time:0});
   expect(b.command('dodge',{x:0,z:-1})).toBe(true);
   for(let t=0;t<.45;t+=dt){b.update(dt);expect(b.p.z-e.z).toBeGreaterThanOrEqual(1.4899);}
   expect(e.hit).toBe(true);
   b.cd.dodge=0;b.p.stun=0;const x=b.p.x;
   expect(b.command('dodge',{x:1,z:0})).toBe(true);
   advance(b,.38,dt);expect(b.p.x-x).toBeCloseTo(2.2,6);
  }
 });
 it('keeps both charging bodies and the player separate at a wall corner, with a guard still reachable by sword',()=>{
  const b=createBattle(hero(4),'field'),[first,second]=b.enemies;
  Object.assign(b.p,{x:8.9,z:8.9});
  Object.assign(first,{x:8.9,z:6.4,yaw:0,phase:'strike',time:0});
  Object.assign(second,{x:6.4,z:8.9,yaw:Math.PI/2,phase:'strike',time:0});
  for(let i=0;i<40;i++){
   b.update(.02,{x:1,z:1});
   for(const e of b.enemies)expect(gap(b.p,e)).toBeGreaterThanOrEqual(1.4899);
   expect(gap(first,second)).toBeGreaterThanOrEqual(2.1799);
   expect(b.p.x).toBeLessThanOrEqual(9);expect(b.p.z).toBeLessThanOrEqual(9);
  }
  expect(b.command('basic')).toBe(true);advance(b,.18);
  expect(b.hits.has('sword')).toBe(true);
 });
 it('locks the direction before a strike and leaves recovery after it',()=>{
  const b=createBattle(hero(),'facility-b'),e=b.enemies[0];b.p.x=e.x;b.p.z=e.z+1;advance(b,.7);expect(['gather','plant']).toContain(e.phase);const yaw=e.yaw;b.p.x=7;advance(b,.2);expect(e.yaw).toBeCloseTo(yaw);advance(b,.5);expect(e.phase).toBe('recover');
 });
 it('an empty dodge cannot refill spirit',()=>{const s=hero(4);s.trait='breath';const b=createBattle(s,'boss');b.p.mp=0;b.command('dodge',{x:1,z:0});advance(b,.35);expect(b.p.mp).toBeLessThan(.5);expect(b.cd.dodge).toBeGreaterThan(1.6);});
 it('a real avoided hit refunds spirit once inside its trait cooldown',()=>{const s=hero(4);s.trait='breath';const b=createBattle(s,'facility-a'),e=b.enemies[0];b.p.x=e.x;b.p.z=e.z+1;b.p.mp=0;b.p.dodge=.1;e.yaw=0;e.phase='strike';e.time=0;e.hit=false;b.update(.01);expect(b.p.mp).toBeCloseTo(8.01);e.hit=false;b.update(.01);expect(b.p.mp).toBeCloseTo(8.02);});
 it('a full blade stack is consumed once and retains exactly one',()=>{const s=hero(4);s.trait='blade';const b=createBattle(s,'boss');b.p.sword=4;b.command('special');expect(b.p.sword).toBe(1);expect(b.p.action.stack).toBe(4);expect(b.command('special')).toBe(false);expect(b.p.sword).toBe(1);});
 it('lightning transmission hits one neighbour and does not propagate marks',()=>{const s=hero(4);s.trait='chain';s.equipped.special='storm';const b=createBattle(s,'training',{training:true});const e=b.enemies[0],other=b.enemies[1];b.p.x=e.x;b.p.z=e.z+2;e.mark=3;e.markTTL=6;const hp=other.hp;b.command('special');advance(b,1.15);expect(other.hp).toBeLessThan(hp);expect(other.mark).toBe(0);expect(hp-other.hp).toBe(27);});
 it('spends divine spirit once and cannot dodge-cancel its startup',()=>{const b=createBattle(hero(4),'final');expect(b.command('divine')).toBe(true);expect(b.p.mp).toBe(45);expect(b.command('divine')).toBe(false);expect(b.command('dodge')).toBe(false);advance(b,.65);expect(b.p.mp).toBeCloseTo(45.65);expect(b.cd.divine).toBeGreaterThan(23);});
 it('medicine shares a real cooldown and can be interrupted before consumption',()=>{const b=createBattle(hero(),'boss');b.p.hp=50;b.p.mp=0;expect(b.command('health')).toBe(true);advance(b,.2);expect(b.used.health).toBe(0);b.p.action=null;advance(b,.5);expect(b.p.hp).toBe(50);b.command('health');advance(b,.7);expect(b.used.health).toBe(1);expect(b.p.hp).toBe(95);expect(b.command('mana')).toBe(false);});
 it('the beginner duel awards points without subtracting HP',()=>{const b=createBattle(hero(1),'duel');b.p.x=b.enemies[0].x;b.p.z=b.enemies[0].z+1;b.command('basic');advance(b,.2);expect(b.score).toEqual([1,0]);expect(b.p.hp).toBe(100);});
 it('foundation retains the same low-tier enemy stats',()=>{for(const stage of [1,3,4]){const b=createBattle(hero(stage),'final');expect(b.enemies[0].hp).toBe(ENEMIES.rat.hp);expect(b.enemies[2].hp).toBe(ENEMIES.spore.hp);}});
 it('manual special targeting respects its eight metre limit',()=>{const s=hero();s.equipped.special='storm';const b=createBattle(s,'boss');b.command('special',{}, {x:50,z:50});expect(Math.hypot(b.p.action.x-b.p.x,b.p.action.z-b.p.z)).toBeCloseTo(8);expect(b.p.mp).toBe(45);});
 it('a short input buffer accepts the recovery edge but discards old commands',()=>{const b=createBattle(hero(),'boss');b.command('basic');advance(b,.42);b.command('special');advance(b,.12);expect(b.p.action.type).toBe('edge');const c=createBattle(hero(),'boss');c.command('basic');c.command('special');advance(c,.6);expect(c.p.mp).toBe(55);});
 it('clearing input while paused cannot fire a queued spell later',()=>{const b=createBattle(hero(),'boss');b.command('basic');advance(b,.42);b.command('special');b.clearInput();advance(b,.12);expect(b.p.mp).toBe(55);});
 it('training resources remain isolated from the real save',()=>{const s=hero(4),before=structuredClone(s),b=createBattle(s,'training',{training:true});b.p.hp=30;b.command('health');advance(b,.7);expect(b.p.hp).toBe(75);expect(s).toEqual(before);b.p.x=-2.5;b.p.z=-1;advance(b,5);expect(b.p.hp).toBe(75);expect(b.outcome).toBeNull();});
 it('an empty lightning spell consumes spirit but grants no sword stack',()=>{const s=hero();s.equipped.special='storm';const b=createBattle(s,'boss');b.p.x=9;b.p.z=9;b.command('special');advance(b,1.2);expect(b.p.mp).toBeCloseTo(45.6);expect(b.p.sword).toBe(0);expect(b.hits.size).toBe(0);});
 it('ends a diagonal dodge at the same distance across frame rates',()=>{
  for(const step of [1/24,1/30,1/60,1/120]){
   const b=createBattle(hero(),'boss');
   b.command('dodge',{x:1,z:1});
   while(b.p.dodge)b.update(step);
   expect(Math.hypot(b.p.x,b.p.z-5)).toBeCloseTo(2.2,8);
  }
 });
 it('moves during recovery and consumes an early dodge press only after the spell lands',()=>{
  const b=createBattle(hero(),'boss');
  b.command('special');advance(b,.33);expect(b.p.action.done).toBe(true);
  expect(b.command('dodge',{x:1,z:0})).toBe(false);
  advance(b,.10);expect(b.p.dodge).toBeGreaterThan(0);expect(b.p.action).toBeNull();
  const c=createBattle(hero(),'boss');c.command('basic');advance(c,.26);
  const yaw=c.p.yaw;c.update(.04,{x:1,z:0});expect(c.p.x).toBeGreaterThan(0);
  expect(c.p.yaw).toBe(yaw);expect(c.p.action).toBeTruthy();
 });
 it('staggers two simultaneous attack opportunities and lets both machines strike',()=>{
  const b=createBattle(hero(4),'facility-a'),times=[];
  b.p.z=0;
  for(const [i,e] of b.enemies.entries()){e.x=i?1:-1;e.z=-2;}
  for(let i=0;i<220;i++){
   b.update(.01);
   for(const e of b.enemies)if(e.fired?.at===b.seconds)times.push({id:e.id,time:b.seconds});
  }
  expect(times.length).toBe(2);expect(times[0].id).not.toBe(times[1].id);
  expect(times[1].time-times[0].time).toBeGreaterThanOrEqual(.60);
 });
 it('gives two approaching machines separate lanes without moving a planted warning',()=>{
  const b=createBattle(hero(4),'facility-a'),[left,right]=b.enemies;
  left.x=-.1;right.x=.1;left.z=right.z=-4;advance(b,1);
  expect(right.x-left.x).toBeGreaterThan(1.4);
  left.phase='plant';left.duration=1;left.time=.8;
  const x=left.x,z=left.z;advance(b,.15);expect([left.x,left.z]).toEqual([x,z]);
 });
});
