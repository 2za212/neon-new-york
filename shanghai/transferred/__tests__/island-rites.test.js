import {expect,it} from 'vitest';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';

const feet={x:0,y:0,z:10};
const hand=p=>({...p,y:1.15});
const foot=p=>({x:p.x,y:0,z:p.z});
const fight=(openingSkill,roll=.38)=>createCaveSpiritFight(undefined,()=>roll,{duel:true,openingSkill});
function until(f,test,p=feet){
  for(let i=0;i<800;i++){
    const s=f.update(1/60,p).state;
    if(test(s))return s;
  }
  throw Error('Missed checkpoint during '+f.getState().skill);
}
function chase(f,p,reason){
  const s=f.getState();
  expect(s.opening).toMatchObject({reason,duration:2.2,spent:false});
  const aim=Math.atan2(s.origin.x-p.x,s.origin.z-p.z);
  expect(f.releaseArt('rift',hand(p),aim)).toBe(true);
  expect(f.releaseArt('rift',hand(p),aim)).toBe(false);
  expect(f.update(.45,p).state.hp).toBe(s.hp-36);
}
function ward(){
  const f=fight('bloodTide');
  const seed=foot(f.update(1.61,feet).state.bloodTide.seed);
  f.update(.05,seed);
  expect(f.update(.59,seed).state.bloodTide.primed).toBe(false);
  expect(f.releaseArt('skill-1',hand(seed),0)).toBe(false);
  const held=f.update(.16,seed).state;
  expect(held.bloodTide).toMatchObject({absorbed:true,primed:true,countered:false,returnAge:-1});
  return {f,seed};
}

it('puts the shelter diagonally ahead on either side while keeping the entire ward on the island at a cliff',()=>{
  const core={x:7,y:18,z:-50};
  for(const p of [feet,{x:44,y:0,z:0},{x:0,y:0,z:-36},{x:-25,y:0,z:29}]){
    for(const roll of [.15,.85]){
      const f=fight('bloodTide',roll);
      f.update(0,p);
      const seed=f.update(1.61,{...p,core}).state.bloodTide.seed;
      const dx=seed.x-p.x,dz=seed.z-p.z;
      expect(Math.hypot(dx,dz)).toBeCloseTo(13+4*roll);
      expect(Math.hypot(seed.x/34.2,seed.z/28.5)).toBeLessThanOrEqual(1);
      expect(seed.y).toBe(0);
      if(p===feet){
        const bearing=Math.atan2(dz,dx)-Math.atan2(core.z-p.z,core.x-p.x);
        expect(bearing*180/Math.PI).toBeCloseTo(roll<.5?-32.7:32.7);
      }
    }
  }
});

it.each(['skill-1','rapier-skill-1'])('returns a fully held tide once via %s without sacrificing the shield',id=>{
  const {f,seed}=ward();
  const rapier=id==='rapier-skill-1';
  expect(f.releaseArt(id,hand(seed),0,false,null,8)).toBe(true);
  const start=f.getState();
  expect(start.arts[0].tideReturn).toBe(true);
  expect(start.bloodTide).toMatchObject({primed:false,countered:true,returnAge:0,returnImpactAge:-1});
  expect(f.releaseArt(id,hand(seed),0,false,null,9)).toBe(false);
  const hit=f.update(start.arts[0].duration+.01,feet).state;
  expect(hit.lastBossHit).toMatchObject({reaction:'tideReturn',amount:26+(rapier?3:9)});
  expect(hit.bloodTide.returnImpactAge).toBeGreaterThanOrEqual(0);
  expect(hit.opening).toBeNull();
  if(rapier){
    expect(f.releaseArt(id,hand(feet),0,false,null,8)).toBe(true);
    expect(f.releaseArt(id,hand(feet),0,true,null,8)).toBe(true);
    expect(f.getState().arts.filter(a=>a.tideReturn)).toHaveLength(1);
  }
  expect(hit.bloodTide.opensIn).toBeCloseTo(1.13,1);
  const wave=f.update(.78,feet);
  expect(wave.hits).toEqual([]);
  expect(wave.state.bloodTide).toMatchObject({stage:'impact',absorbed:true,sheltered:true});
  expect(wave.state.bloodTide.opensIn).toBeCloseTo(.35,1);
  expect(wave.state.hp).toBe(300-26-(rapier?13:9));
  const opened=until(f,s=>s.opening);
  expect(opened.time-hit.time).toBeGreaterThan(1.05);
  expect(opened.time-hit.time).toBeLessThan(1.18);
  expect(f.getState().bloodTide).toBeNull();
  chase(f,feet,'bloodTide');
});

it('rewards a shot still in flight at the end of the wave only upon arrival',()=>{
  const {f}=ward();
  until(f,s=>s.phase==='active'&&s.elapsed>1.24);
  expect(f.releaseArt('skill-1',hand(feet),0)).toBe(true);
  expect(f.update(.1,feet).state).toMatchObject({hp:300,opening:null});
  expect(until(f,s=>s.opening).hp).toBe(265);
  chase(f,feet,'bloodTide');
});

it('links only after a physical pickup and keeps all rapier cuts on one spark when the player reaches it first',()=>{
  const f=fight('clasp');
  const start=f.update(1.61,feet).state.clasp;
  expect(start.linkTarget).toBeNull();
  expect(f.releaseArt('skill-1',hand(feet),0)).toBe(false);
  const a=foot(start.sparks[0]);
  const link=f.update(.04,a).state.clasp.linkTarget;
  expect(link.stage).toBe('ground');
  expect(f.releaseArt('rapier-skill-1',hand(a),0,false,null,7)).toBe(true);
  expect(f.getState().arts[0]).toMatchObject({sparkKey:link.key,to:{x:link.x,y:link.y,z:link.z},damage:0});
  const b=foot(link);
  f.update(.10,b);
  expect(f.releaseArt('rapier-skill-1',hand(b),0,false,null,7)).toBe(true);
  f.update(.14,b);
  expect(f.releaseArt('rapier-skill-1',hand(b),0,true,null,7)).toBe(true);
  const s=f.update(.08,b).state;
  expect(s.arts.map(a=>a.sparkKey)).toEqual([link.key,link.key,link.key]);
  expect(s.arts.at(-1).to.y).toBeGreaterThan(1);
  expect(s.hp).toBe(300);
  const landed=f.update(1.2,b).state;
  expect(landed.clasp.landed).toBe(2);
  expect(landed.hitSerial).toBe(2);
  expect(landed.hp).toBe(284);
  expect(landed.lastBossHit).toMatchObject({kind:'spark',reaction:'sparkLink',key:landed.clasp.lastKey});
  expect(landed.clasp.pulseAge).toBeGreaterThan(0);
  const final=landed.clasp.linkTarget;
  expect(f.releaseArt('skill-1',hand(b),0)).toBe(true);
  const done=until(f,v=>v.opening,b);
  expect(done).toMatchObject({hp:268,hitSerial:3,clasp:{stage:'broken',landed:3,lastKey:final.key,linkTarget:null},
    lastBossHit:{reaction:'sparkBreak',amount:16}});
  chase(f,b,'clasp');
  const next=f.update(1.9,b).state;
  expect(next.clasp).toBeNull();
  expect(next.bloodTide).toBeNull();
});

it('still allows every spark to be run down, and a failed clasp still lands only once',()=>{
  const f=fight('clasp',.72);
  const s=f.update(1.61,feet).state;
  for(const spark of s.clasp.sparks)f.update(.26,foot(spark));
  const broken=f.update(1.3,feet);
  expect(broken.hits).toEqual([]);
  expect(broken.state).toMatchObject({hitSerial:4,hp:260,opening:{reason:'clasp'}});
  const missed=fight('clasp',.72);
  const cast=missed.update(1.61,feet).state;
  const failure=missed.update(cast.duration+.4,feet);
  expect(failure.hits).toMatchObject([{amount:63,skill:'clasp'}]);
  expect(failure.state.opening).toBeNull();
  const after=missed.update(2,feet);
  expect(after.hits).toEqual([]);
  expect(after.state).toMatchObject({phase:'windup',sequence:1,clasp:null,bloodTide:null});
});

it('gives a pursuit after the wave and separates rituals with at least two ordinary casts on a clear island',()=>{
  const {f}=ward();
  f.releaseArt('skill-1',hand(feet),0);
  until(f,s=>s.opening);
  chase(f,feet,'bloodTide');
  const next=until(f,s=>s.sequence===1);
  expect(next).toMatchObject({phase:'windup',opening:null,bloodTide:null,clasp:null});
  const ordinary=new Set();
  for(let i=0;i<480;i++){
    const s=f.update(.1,feet).state;
    if(s.clasp){
      expect(ordinary.size).toBeGreaterThanOrEqual(2);
      expect(s.rings).toEqual([]);
      expect(s.orbs).toEqual([]);
      expect(s.fires.every(e=>e.stage==='exposed')).toBe(true);
      return;
    }
    expect(s.bloodTide).toBeNull();
    ordinary.add(s.sequence);
  }
  throw Error('The second ritual was starved');
});

function palm(){
  const f=fight();
  for(let i=0;i<2;i++){
    const s=until(f,v=>v.target?.id==='orb');
    f.strike(s.target.key,12,{skill:'punch'});
  }
  until(f,v=>v.wrist);
  return f;
}
it('answers a broken cuff with the tide, but answers thunder with pillars and then the clasp',()=>{
  const arm=palm(),side={...feet,x:3.6};
  until(arm,s=>s.wrist?.locked);
  until(arm,s=>s.wrist?.stage==='bound',side);
  for(const id of ['skill-1','skill-2']){
    expect(arm.releaseArt(id,hand(side),0)).toBe(true);
    arm.update(.23,side);
  }
  expect(until(arm,s=>s.sequence===2,side).skill).toBe('bloodTide');
  const thunder=palm();
  expect(thunder.releaseArt('thunder',hand(feet),Math.PI)).toBe(true);
  expect(until(thunder,s=>s.sequence===2).skill).toBe('pillars');
  expect(until(thunder,s=>s.sequence===3).skill).toBe('clasp');
});

it.each([true,false])('commits the last star once against repeated footwork (same direction=%s)',straight=>{
  const f=palm();
  for(let i=0;i<7;i++)expect(f.releaseArt('skill-2',hand(feet),Math.PI)).toBe(true);
  f.update(.3,feet);
  expect(f.releaseArt('thunder',hand(feet),Math.PI)).toBe(true);
  until(f,v=>v.skill==='pillars');
  until(f,v=>v.circles.some(m=>m.key.endsWith('/1')),{...feet,x:5});
  const end={...feet,x:straight?10:0};
  const last=until(f,v=>v.circles.some(m=>m.key.endsWith('/2')),end);
  const star=last.circles.find(m=>m.key.endsWith('/2'));
  expect(star.progress).toBeLessThan(.03);
  expect(star.x).toBeCloseTo(straight?12.45:0);
  const bait=f.update(.87,{...feet,x:-4}).state;
  expect(bait.circles.find(m=>m.key===star.key)).toMatchObject({x:star.x,z:star.z,status:'warn'});
  expect(f.update(.21,{...feet,x:-4}).hits).toEqual([]);
});

it('changes tempo only on the next action, keeping a full warning for every late pillar',()=>{
  const f=palm();
  const strike=n=>{
    for(let i=0;i<n;i++)expect(f.releaseArt('skill-2',hand(feet),Math.PI)).toBe(true);
    return f.update(f.getState().arts.at(-1).duration+.02,feet).state;
  };
  expect(strike(7)).toMatchObject({realm:'fury',hp:147});
  const final=strike(5);
  expect(final.realm).toBe('last');
  expect(final.realmAge).toBeLessThan(.05);
  expect(final.duration).toBe(1.63);
  f.releaseArt('thunder',hand(feet),Math.PI);
  until(f,v=>v.skill==='pillars');
  const warnings=new Map(),durations=[];
  for(let i=0;i<300;i++){
    const {state:s}=f.update(1/60,feet);
    for(const c of s.circles){
      if(!warnings.has(c.key))warnings.set(c.key,s.time);
      if(c.status==='impact'&&warnings.get(c.key)!==null){
        durations.push(s.time-warnings.get(c.key));
        warnings.set(c.key,null);
      }
    }
    if(s.phase==='recover'){
      expect(s.duration).toBeLessThan(.3);
      break;
    }
  }
  expect(durations).toHaveLength(4);
  for(const t of durations)expect(t).toBeGreaterThan(1.02);
  expect(f.reset()).toMatchObject({realm:'calm',realmAge:0,opening:null});
});
