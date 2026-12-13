import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {createCaveSpiritFight} from '../legacy/enemy-system/cave-spirit-fight.js';
import {createMotor} from '../legacy/nyc-motor.js';

const p={x:0,y:0,z:10},hand={...p,y:1};
const arena={bounds:{minX:-45,maxX:45,minZ:-37.5,maxZ:37.5}};
function until(f,test,pos=p){
  for(let i=0;i<600;i++){
    const s=f.update(1/30,pos).state;
    if(test(s))return s;
  }
  throw Error('Missed checkpoint during '+f.getState().skill);
}
function sweep(casts=0,roll=.46){
  const f=createCaveSpiritFight(undefined,()=>roll,{duel:true});
  f.update(1.7,p);
  for(let i=0;i<casts;i++)f.releaseArt('skill-2',hand,Math.PI);
  until(f,s=>s.surge);
  return f;
}

it.each([[0,2,30],[10,3,60],[15,4,30]])('keeps each crossing jumpable with the actual motor (%i casts, %i beats, %i Hz)',(casts,count,hz)=>{
  const f=sweep(casts);
  const motor=createMotor(arena,new Vector3(p.x,p.y,p.z));
  const jumps=[],hits=[];
  const start=f.getState();
  expect(start.surge).toMatchObject({total:count,stage:'charge',index:1,target:null});
  for(let i=0;i<7*hz;i++){
    const s=f.getState();
    if(!s.surge)break;
    expect(s.circles).toEqual([]);
    expect(s.orbs).toEqual([]);
    expect(s.rings.filter(r=>!r.passed).length).toBeLessThanOrEqual(1);
    const jump=s.surge.jumpNow&&!jumps.includes(s.surge.index);
    if(jump)jumps.push(s.surge.index);
    motor.update(1/hz,{moveX:0,moveZ:0,jump},0);
    hits.push(...f.update(1/hz,motor.position).hits);
  }
  expect(jumps).toHaveLength(count);
  expect(hits).toEqual([]);
  const end=f.getState();
  expect(end.time-start.time).toBeLessThan(6);
  expect(end.surge).toBeNull();
  expect(end.fires.every(e=>e.stage==='exposed'&&e.wavesFired===1)).toBe(true);
  expect(f.update(1.4,p).state.fires).toEqual([]);
});

it('delays the jump cue when a crest is chasing a sprinting player',()=>{
  const f=sweep();
  const motor=createMotor(arena,new Vector3(p.x,0,p.z));
  let jumps=0;
  for(let i=0;i<45;i++){
    const s=f.getState();
    if(s.surge.index!==1)break;
    const jump=s.surge.jumpNow&&!jumps;
    if(jump)jumps++;
    motor.update(.05,{moveX:1,moveZ:0,sprint:true,jump},0);
    expect(f.update(.05,motor.position).hits).toEqual([]);
  }
  expect(jumps).toBe(1);
  expect(f.getState().surge.index).toBe(2);
});

it('resolves one hit per pulse, gives a clean punish and keeps a late break from cancelling the following spell',()=>{
  const f=sweep(15);
  const times=[];
  for(let i=0;i<130&&f.getState().surge;i++){
    const {state,hits}=f.update(.05,p);
    for(const hit of hits){
      expect(hit.skill).toBe('sweep');
      times.push(state.time);
    }
  }
  expect(times.length).toBe(4);
  for(let i=1;i<times.length;i++)expect(times[i]-times[i-1]).toBeCloseTo(1,1);
  const {fires,skill,time}=f.getState();
  expect(time-times.at(-1)).toBeGreaterThanOrEqual(1.2);
  expect(f.strike(fires[0].key,24)).toBe(24);
  expect(f.getState()).toMatchObject({opening:null,skill,hp:43,lastBossHit:{kind:'ember',amount:32}});
});

it('keeps lane shots and ember cuts distinct, and spends a single pursuit on a three-cut break',()=>{
  const f=sweep();
  const raised=f.getState().fires[0];
  const cut=id=>f.releaseArt('rapier-skill-1',hand,0,false,null,3,id);
  expect(cut(raised.key)).toBe(false);
  expect(f.strike(raised.key,40)).toBe(0);
  const cue=until(f,s=>s.surge?.stage==='wave').surge;
  expect(cue).toMatchObject({target:{key:raised.key},canQ:true,canE:true});
  expect(cue.targetDistance).toBeCloseTo(4.7);
  for(let i=1;i<=3;i++){
    expect(cut(raised.key)).toBe(true);
    const shot=f.getState().arts.at(-1);
    expect(shot).toMatchObject({emberKey:raised.key,damage:8,to:raised.to});
    expect(f.update(.12,p).state.hp).toBe(300);
    const hit=f.update(.05,p).state;
    if(i<3)expect(hit.surge.target.hp).toBe(24-8*i);
  }
  const open=f.getState();
  expect(open).toMatchObject({phase:'exposed',hp:268,opening:{reason:'ember',duration:1.8},
    rings:[],fires:[],surge:null,lastBossHit:{reaction:'emberBreak',kind:'ember',amount:32}});
  expect(cut(raised.key)).toBe(false);
  expect(f.releaseArt('rift',hand,Math.PI)).toBe(true);
  expect(f.releaseArt('rift',hand,Math.PI)).toBe(false);
  const out=f.update(1.9,p);
  expect(out.hits).toEqual([]);
  expect(out.state.hp).toBe(232);
  expect(out.state.sequence).toBe(2);
});

it('allows a player who runs past the visible edge to stay out without delaying later attacks',()=>{
  const f=sweep(15);
  const far={...p,x:-35};
  f.update(1.1,far);
  expect(f.getState().surge).toMatchObject({inRange:false,jumpNow:false});
  const {state,hits}=f.update(4.95,far);
  expect(hits).toEqual([]);
  expect(state).toMatchObject({sequence:2,surge:null,rings:[]});
});

it('keeps direct damage unchanged and clears the entire hazard on lethal contact or retry',()=>{
  const f=sweep(17);
  f.releaseArt('skill-2',hand,Math.PI);
  expect(f.update(.3,p).state.hp).toBe(30);
  const cue=until(f,s=>s.surge?.stage==='wave');
  const key=cue.surge.target.key;
  expect(f.strike(key,40)).toBe(24);
  expect(f.getState()).toMatchObject({phase:'dying',opening:null,surge:null,rings:[],fires:[],targets:[],
    lastBossHit:{amount:30,kind:'ember'}});
  expect(f.update(2,p)).toMatchObject({hits:[],state:{finished:true,arts:[]}});
  const retry=f.reset();
  expect(retry).toMatchObject({hp:300,surge:null,rings:[],fires:[],lastBossHit:null});
  expect(f.strike(key,99)).toBe(0);
  expect(until(f,s=>s.surge).surge.fireKey).not.toBe(key);
});

it('separates the late volley parry from both ground pre-strikes and the next warning',()=>{
  const f=sweep(15,.94);
  let previous=-1,seen=false;
  for(let i=0;i<1000;i++){
    const {state:s}=f.update(.1,p);
    if(s.combo?.skill==='pillars'){
      seen=true;
      if(s.circles.some(c=>c.status==='warn'))expect(s.orbs.some(o=>o.stage==='flying')).toBe(false);
      if(s.targets.some(t=>t.id==='orb'))expect(s.circles.some(c=>c.status==='warn')).toBe(false);
      previous=s.sequence;
    }
    if(seen&&s.sequence>previous){
      expect(s.orbs.filter(o=>o.stage==='flying')).toHaveLength(0);
      return;
    }
  }
  throw Error('No later volley');
});
