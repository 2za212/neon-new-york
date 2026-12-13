import {expect,it} from 'vitest';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';

const p={x:0,y:0,z:10};
const hand={...p,y:1.1};
const duel=()=>createCaveSpiritFight(undefined,()=>.49,{duel:true});
function until(f,check,player=p){
  for(let i=0;i<900;i++){
    const {state}=f.update(1/60,player);
    if(check(state))return state;
  }
  throw Error('Unreached checkpoint during '+f.getState().skill);
}
function parry(f,index){
  const state=until(f,s=>s.targets.some(t=>t.id==='orb'&&t.key.endsWith('/'+index)));
  const bead=state.targets.find(t=>t.id==='orb');
  expect(f.strike(bead.key,12,{skill:'punch'})).toBe(24);
  expect(f.getState().hp).toBe(state.hp);
}
function hit(f,id){
  expect(f.releaseArt(id,hand,Math.PI)).toBe(true);
  return f.update(f.getState().arts.at(-1).duration+.01,p).state;
}
function openPair(f){
  parry(f,0);parry(f,1);
  return until(f,s=>s.opening);
}

it('breaks the volley only on two consecutive arrivals and branches away from the seed-matched missed volley',()=>{
  const missed=duel(),f=duel();
  expect(until(missed,s=>s.sequence===1).skill).toBe('sweep');
  parry(f,0);parry(f,1);
  const before=f.getState();
  expect(before.counterChain).toBe(1);
  expect(before.opening).toBeNull();
  const open=until(f,s=>s.opening);
  expect(open).toMatchObject({hp:252,phase:'exposed',counterChain:2,orbs:[],targets:[],
    opening:{reason:'counter',duration:2.5,spent:false},lastBossHit:{reaction:'counter'}});
  const wait=f.update(open.opening.remaining-.02,p);
  expect(wait.hits).toEqual([]);
  expect(wait.state.phase).toBe('exposed');
  expect(f.update(.03,p).state).toMatchObject({skill:'seal',phase:'windup',counterChain:0,opening:null});
  const skipped=duel();parry(skipped,0);parry(skipped,2);
  expect(until(skipped,s=>s.hitSerial===2)).toMatchObject({hp:252,opening:null});
});

it('honours weapon reach for the cue and allows a real four-frame unarmed counter at 30Hz',()=>{
  const short=duel(),long=duel();
  const first=s=>s.targets.some(t=>t.id==='orb');
  const a=until(short,first),b=until(long,first,{...p,counterRange:3.5});
  expect(a.time).toBeGreaterThan(b.time);
  expect(Math.hypot(a.target.x,a.target.z-p.z)).toBeLessThanOrEqual(2.55);
  expect(Math.hypot(b.target.x,b.target.z-p.z)).toBeGreaterThan(2.55);
  expect(short.update(4/30,p).state.target.key).toBe(a.target.key);
});

it('allows one aimed chase per opening, amplifies other arts, resets cleanly',()=>{
  const f=duel();
  f.update(1.7,p);
  expect(f.releaseArt('rift',hand,Math.PI)).toBe(false);
  openPair(f);
  expect(f.aimedAtHeart('rift',hand,0)).toBe(false);
  expect(f.releaseArt('rift',hand,Math.PI)).toBe(true);
  expect(f.getState().opening.spent).toBe(true);
  expect(f.releaseArt('rift',hand,Math.PI)).toBe(false);
  expect(f.update(.35,p).state.lastBossHit).toMatchObject({kind:'rift',amount:36});
  expect(hit(f,'skill-1').lastBossHit.amount).toBe(14);
  expect(f.reset()).toMatchObject({opening:null,comboMark:null,counterChain:0,stagger:0,enraged:false});
});

it('consumes frost on lightning and pauses only the gesture, never a launched bead or the world clock',()=>{
  const f=duel();f.update(2.33,p);
  expect(hit(f,'skill-1').comboMark.kind).toBe('frost');
  const a=hit(f,'skill-2');
  expect(a).toMatchObject({lastBossHit:{reaction:'shatter'},comboMark:null,hp:276});
  expect(a.stagger).toBeGreaterThan(.3);
  const b=f.update(.21,p).state;
  expect(b.time-a.time).toBeCloseTo(.21,6);
  expect(b.elapsed).toBeCloseTo(a.elapsed,6);
  expect(b.orbs[0].progress).toBeGreaterThan(a.orbs[0].progress);
  expect(b.orbs[1].launchIn).toBeCloseTo(a.orbs[1].launchIn,6);
  expect(f.update(.4,p).state.stagger).toBe(0);
});

it('consumes the water mark once and respects its deadline',()=>{
  const f=duel();f.update(1.7,p);
  expect(hit(f,'rapier-skill-1').comboMark.kind).toBe('water');
  expect(hit(f,'rapier-skill-2').lastBossHit).toMatchObject({reaction:'steam',amount:11});
  expect(hit(f,'rapier-skill-2').lastBossHit.amount).toBe(3);
  hit(f,'rapier-skill-1');f.update(3.2,p);
  expect(hit(f,'rapier-skill-2').lastBossHit.amount).toBe(3);
});

it('disperses a raised palm on thunder contact but cannot undo a committed slam',()=>{
  const f=duel();openPair(f);until(f,s=>s.skill==='seal');
  const stopped=hit(f,'thunder');
  expect(stopped).toMatchObject({opening:{reason:'thunder',duration:1.8},circles:[],lastBossHit:{reaction:'thunder'}});
  const next=f.update(1.9,p);
  expect(next.hits).toEqual([]);
  expect(next.state.skill).toBe('pillars');
  const late=duel();openPair(late);until(late,s=>s.skill==='seal'&&s.phase==='active');
  expect(hit(late,'thunder').opening).toBeNull();
  expect(late.update(.3,p).state.impacts[0].kind).toBe('seal');
});

it('switches to ground pursuit after losing half its health during the counter window',()=>{
  const f=duel();openPair(f);
  hit(f,'rift');
  for(let i=0;i<3;i++)hit(f,'skill-2');
  expect(f.getState().enraged).toBe(true);
  expect(until(f,s=>!s.opening).skill).toBe('pillars');
});

it('disarms flying embers if the last two beads return during a sweep',()=>{
  const rolls=[.9,.49];
  const f=createCaveSpiritFight(undefined,()=>rolls.shift()??.3,{duel:true});
  parry(f,5);parry(f,6);
  const broken=until(f,s=>s.opening);
  expect(broken.skill).toBe('sweep');
  expect(broken.fires[0].stage).toBe('flying');
  const ground=f.update(1.3,p).state;
  expect(ground.fires.every(e=>e.stage==='exposed')).toBe(true);
  expect(ground.targets.some(e=>e.id==='ember')).toBe(true);
  expect(f.update(2,p).state.rings).toHaveLength(0);
});

it('rewards a sustained shelter hold while keeping the full deadline for a late arrival',()=>{
  const tide=()=>{
    const f=createCaveSpiritFight(undefined,()=>.63,{duel:true,openingSkill:'bloodTide'});
    const seed=until(f,s=>s.bloodTide).bloodTide.seed;
    return {f,seed};
  };
  const {f,seed}=tide();
  f.update(.05,seed);
  expect(f.update(.40,seed).state.bloodTide.hold).toBeLessThan(1);
  expect(f.update(.1,p).state.bloodTide.hold).toBe(0);
  f.update(.05,seed);
  expect(f.update(.74,seed).state.bloodTide.absorbed).toBe(true);
  const resolved=f.update(2.55,p);
  expect(resolved.state.bloodTide).toMatchObject({stage:'impact',absorbed:true,sheltered:true});
  expect(resolved.hits).toEqual([]);
  const late=tide();
  const finalMoment=late.f.update(7.81,p);
  expect(finalMoment.state.bloodTide.stage).toBe('breaking');
  expect(finalMoment.hits).toEqual([]);
  late.f.update(.08,late.seed);
  expect(late.f.update(.11,late.seed).hits).toEqual([]);
  expect(tide().f.update(8,p).hits[0].fatal).toBe(true);
});
