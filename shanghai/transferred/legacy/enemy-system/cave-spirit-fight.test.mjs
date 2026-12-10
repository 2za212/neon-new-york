import test from 'node:test';
import assert from 'node:assert/strict';
import {createCaveSpiritFight} from './cave-spirit-fight.js';

const here={x:0,y:0,z:0};
const make=(rng=()=>.62)=>createCaveSpiritFight(undefined,rng);
function firstCast(skill,rng=()=>.62){
  const firstRoll=(['seal','sweep','orb','pillars','clasp','bloodTide'].indexOf(skill)+.5)/6;
  let first=true;
  return make(()=>{if(!first)return rng();first=false;return firstRoll;});
}
function until(fight,match,p=here,limit=130) {
  for(let i=0;i<limit*60;i++){
    const s=fight.getState();
    if(match(s))return s;
    fight.update(1/60,p);
  }
  const {time,skill,phase}=fight.getState();
  assert.fail(`Timed out at ${time}s, ${skill}/${phase}`);
}
const at=(f,skill,phase,p=here)=>until(f,s=>s.skill===skill&&s.phase===phase,p);
function almost(a,b,eps=.0001){assert.ok(Math.abs(a-b)<eps,`${a} differs from ${b}`);}

test('seal tracks to full charge, then commits to a short, advertised drop; the black print fades with no weak point',()=>{
  const f=firstCast('seal');
  assert.deepEqual(f.update(3.7,here).hits,[]);
  assert.equal(f.strike('boss',999),0);
  at(f,'seal','windup');
  const a=f.update(2.20,{x:9,z:0}).state.circles[0];
  almost(a.x,9);
  assert.equal(a.locked,false);
  const locked=at(f,'seal','active',{x:10,z:0});
  almost(locked.circles[0].x,10);
  assert.equal(locked.circles[0].locked,true);
  const markKey=locked.circles[0].key;
  f.update(.1,{x:10.6,z:0});
  almost(f.getState().circles[0].x,10);
  const impact=f.update(.14,{x:11.5,z:0});
  assert.equal(impact.hits[0].skill,'seal');
  const print=impact.state.impacts.find(i=>i.key===markKey);
  assert.ok(print && print.age<.08);
  assert.equal(f.strike(markKey,1000),0);
  assert.deepEqual(f.update(.65,{x:10,z:0}).hits,[]);
  assert.ok(f.getState().impacts.some(i=>i.key===markKey));
  const later=f.update(5.6,{x:10,z:0}).state;
  assert.ok(!later.impacts.some(i=>i.key===markKey));
});
test('seal catches sprint speed and aerial jumps; a dodge during impact survives, or sufficient exit distance clears it',()=>{
  function impact(player) {
    const f=firstCast('seal');
    at(f,'seal','active');
    return f.update(.23,player).hits.length;
  }
  assert.equal(impact({x:6.6*.23,y:0,z:0}),1);
  assert.equal(impact({x:0,y:1.1,z:0}),1);
  assert.equal(impact({...here,invulnerable:true}),0);
  assert.equal(impact({x:2.9,y:0,z:0}),0);
});
test('one to four spaced shielded fires launch from the live casting palm; old exposed fires persist across casts',()=>{
  for(const [n,random] of [[1,.04],[2,.28],[3,.65],[4,.95]]){
    const f=firstCast('sweep',()=>random);
    const palm={x:-8,y:21,z:-55};
    at(f,'sweep','windup',{...here,palm});
    const s=at(f,'sweep','active',{...here,palm});
    assert.equal(s.fires.length,n);
    for(const fire of s.fires){
      assert.equal(fire.stage,'flying');
      assert.deepEqual(fire.from,palm);
      assert.ok(fire.shielded);
      assert.equal(f.strike(fire.key,100),0);
      for(const other of s.fires.filter(other=>other.key!==fire.key))
        assert.ok(Math.hypot(other.to.x-fire.to.x,other.to.z-fire.to.z)>5);
    }
    const before=f.getState().hp;
    until(f,s=>s.fires.every(fire=>fire.stage==='exposed'));
    assert.equal(f.getState().hp,before);
    const fire=s.fires[0];
    assert.equal(f.strike(fire.key,16),16);
    assert.equal(f.getState().hp,before);
    assert.equal(f.getState().targets.find(t=>t.key===fire.key).hp,8);
    assert.equal(f.strike(fire.key,99),8);
    assert.equal(f.strike(fire.key,99),0);
    assert.equal(f.getState().hp,before-32);
    assert.equal(f.getState().lastBossHit.key,fire.key);
    if(n>1){
      at(f,'pillars','active');
      assert.ok(f.getState().targets.some(t=>t.key===s.fires[1].key));
    }
  }
});
test('traps can fire twice independently of the boss, retaining shields through their first wave',()=>{
  const randoms=[.28,.11,.45,.12,.45,.85]; // two placements: first gets a second volley.
  const f=firstCast('sweep',()=>randoms.shift()??.85);
  const deployed=at(f,'sweep','active');
  const [a,b]=deployed.fires;
  const between=until(f,s=>s.fires.find(v=>v.key===a.key)?.stage==='between');
  assert.equal(between.fires.find(v=>v.key===a.key).wavesFired,1);
  assert.ok(between.rings.some(r=>r.key===a.key+'/0'));
  assert.equal(f.strike(a.key,500),0);
  const exposed=until(f,s=>s.fires.every(v=>v.stage==='exposed'));
  assert.notEqual(exposed.skill,'sweep');
  assert.equal(exposed.fires.find(v=>v.key===a.key).wavesFired,2);
  assert.equal(exposed.fires.find(v=>v.key===b.key).wavesFired,1);
  assert.ok(exposed.rings.some(r=>r.key===a.key+'/1'));
  const r=exposed.rings[0];
  const farthestCorner=Math.hypot(45+Math.abs(r.x),37.5+Math.abs(r.z));
  assert.ok(r.maxRadius>farthestCorner);
  const after=f.update(.2,here).state.rings.find(v=>v.key===r.key);
  almost(after.radius-r.radius,4.4,.03);
});
test('a passing wave hits a grounded player once; jump height or active dodge clears the same crest',()=>{
  function receive(mode) {
    const rolls=[.1,.25,.4,.9];
    const f=firstCast('sweep',()=>rolls.shift()??.9);
    const wave=until(f,s=>s.rings.length>0).rings[0];
    const hits=[],range=Math.hypot(wave.x,wave.z);
    while(f.getState().rings.some(r=>r.key===wave.key)) {
      const r=f.getState().rings.find(r=>r.key===wave.key);
      const crossing=Math.abs(r.radius-range)<2;
      const result=f.update(1/60,{...here,y:crossing&&mode==='jump'?.9:0,invulnerable:crossing&&mode==='dodge'});
      hits.push(...result.hits.filter(h=>h.skill==='sweep'));
    }
    return hits;
  }
  assert.equal(receive('ground').length,1);
  assert.deepEqual(receive('jump'),[]);
  assert.deepEqual(receive('dodge'),[]);
});
test('a larger volley launches in sequence from distinct positions; flying beads commit to a straight line at 32m/s',()=>{
  const f=firstCast('orb');
  const s=at(f,'orb','windup');
  assert.equal(s.orbs.length,6);
  assert.equal(new Set(s.orbs.map(o=>o.x)).size,6);
  const first=s.orbs[0];
  const launch=until(f,s=>s.orbs.find(o=>o.key===first.key)?.stage==='flying');
  assert.ok(launch.orbs.slice(1).every(o=>o.stage!=='flying'));
  const a=launch.orbs[0], moved={x:8,y:0,z:0};
  const b=f.update(.1,moved).state.orbs[0];
  assert.deepEqual(a.to,b.to);
  almost(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),3.2,.02);
  const dx=b.x-a.x, dz=b.z-a.z;
  almost(dx*(a.to.z-a.from.z)-dz*(a.to.x-a.from.x),0,.0001);
  const second=until(f,state=>state.orbs.find(o=>o.key===s.orbs[1].key)?.stage==='flying',moved);
  assert.ok(second.orbs.find(o=>o.key===s.orbs[2].key).stage!=='flying');
  assert.equal(f.strike(first.key,42),0,'the first shot was sidestepped');
});
test('only incoming melee contact can return a bead; each reflection damages the boss when it reaches the chest',()=>{
  const f=firstCast('orb');
  const volley=at(f,'orb','windup');
  assert.equal(f.strike(volley.orbs[0].key,16,{skill:'slash-1'}),0);
  for (const bead of volley.orbs) {
    const incoming=until(f,s=>s.targets.some(t=>t.key===bead.key));
    assert.equal(f.strike(bead.key,16,{skill:'rapier-skill-1'}),0);
    const dealt=f.strike(bead.key,16,{skill:'slash-1'});
    assert.equal(dealt,24);
    const reflected=f.getState();
    assert.equal(reflected.hp,incoming.hp);
    assert.equal(reflected.orbs.find(o=>o.key===bead.key).stage,'returning');
    assert.equal(f.strike(bead.key,16),0);
  }
  const done=until(f,s=>s.hp===300-24*volley.orbs.length);
  assert.equal(done.lastBossHit.kind,'orb');
  assert.equal(done.hitSerial,volley.orbs.length);
  const idle=firstCast('orb');at(idle,'orb','windup');
  assert.equal(idle.update(10,here).hits.filter(h=>h.skill==='orb').length,volley.orbs.length);
});
test('each of three pillars snapshots its own warning circle, deals one ground eruption, and leaves no attackable target',()=>{
  const f=make();
  at(f,'pillars','windup');
  const b={x:7,y:0,z:0},c={x:13,y:0,z:1};
  f.update(.70,b);
  const second=until(f,s=>s.circles.filter(c=>c.kind==='pillar').length===2,b);
  almost(second.circles[0].x,0);almost(second.circles[1].x,7);
  const third=until(f,s=>s.circles.some(m=>m.kind==='pillar'&&m.key.endsWith('/2')),c);
  const last=third.circles.find(m=>m.key.endsWith('/2'));
  almost(last.x,13);
  f.update(.3,{x:16,y:0,z:1});
  almost(f.getState().circles.find(m=>m.key===last.key).x,13);
  const result=f.update(1.2,c);
  assert.equal(result.hits.filter(h=>h.skill==='pillars').length,1);
  assert.ok(result.state.impacts.some(m=>m.key===last.key));
  assert.equal(f.strike(last.key,65),0);
});
test('at most four independent traps exist; re-summoning is cooled down and fills available slots',()=>{
  const f=firstCast('sweep',()=>.95);
  const first=at(f,'sweep','active');
  const exposed=until(f,s=>s.fires.every(v=>v.stage==='exposed'));
  const keys=first.fires.map(f=>f.key);
  const spawns=[];
  for(let i=0;i<60*45;i++){
    const {state:s}=f.update(1/60,here);
    assert.ok(s.fires.length<=4);
    if(s.fires.some(v=>!keys.includes(v.key)))spawns.push(s.time);
  }
  assert.equal(spawns.length,0);
  f.strike(exposed.fires[1].key,99);
  const second=until(f,s=>s.fires.some(v=>!keys.includes(v.key)));
  assert.ok(second.time-first.time>=16);
  assert.equal(second.fires.length,4);
});
test('lethal feedback clears all autonomous hazards, and retry ignores keys from previous attempts',()=>{
  const f=make();
  let stale;
  for(let frame=0;frame<10000 && !f.getState().finished;frame++){
    const s=f.getState();
    for(const target of s.targets){stale??=target.key;f.strike(target.key,99);}
    f.update(1/60,here);
  }
  const dead=f.getState();
  assert.equal(dead.hp,0);
  assert.equal(dead.finished,true);
  for(const list of [dead.targets,dead.fires,dead.rings,dead.orbs])assert.deepEqual(list,[]);
  assert.deepEqual(f.update(20,here).hits,[]);
  const retry=f.reset();
  assert.equal(retry.phase,'forming');
  assert.equal(retry.hp,300);
  assert.equal(retry.hitSerial,0);
  const first=until(f,s=>s.targets.length>0);
  assert.notEqual(stale,first.target.key);
  assert.equal(f.strike(stale,24),0);
});

test('all magenta sparks can be reached from the island rim and must reach the spirit to interrupt the clasp',()=>{
  for(const [roll,count,start] of [[.2,3,{x:-39,y:0,z:0}],[.9,4,{x:0,y:0,z:33}]]){
    const f=createCaveSpiritFight(undefined,()=>roll,{openingSkill:'clasp'});
    const opening=at(f,'clasp','windup',start);
    assert.equal(opening.clasp.total,count);
    assert.deepEqual(opening.clasp.addSpawns.map(m=>m.id).sort(),['CyberRat','CyberRat','Patrol']);
    const p={...start},hits=[];
    let airborne=false,allCollectedBeforeInterrupt=false;
    for(let i=0;i<1800;i++){
      const c=f.getState().clasp;
      if(c.stage!=='closing')break;
      const ground=c.sparks.filter(s=>s.stage==='ground');
      ground.sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
      if(ground.length){
        const dx=ground[0].x-p.x,dz=ground[0].z-p.z;
        const fraction=Math.min(1,4.2/60/Math.max(.0001,Math.hypot(dx,dz)));
        p.x+=dx*fraction;p.z+=dz*fraction;
      }else{
        assert.equal(f.getState().hp,300);
        allCollectedBeforeInterrupt=true;
      }
      airborne ||= c.sparks.some(s=>s.stage==='seeking'&&s.y>3);
      hits.push(...f.update(1/60,p).hits);
    }
    const s=f.getState();
    assert.ok(airborne && allCollectedBeforeInterrupt);
    assert.equal(s.clasp.stage,'broken');
    assert.ok(s.clasp.closure<1);
    assert.equal(s.clasp.landed,count);
    assert.equal(s.hp,274);
    assert.equal(s.hitSerial,1);
    assert.deepEqual(hits,[]);
    assert.deepEqual(f.update(1.55,p).hits,[]);
    assert.equal(f.getState().clasp,null);
    f.reset();
    const retry=at(f,'clasp','windup');
    assert.notEqual(retry.clasp.key,s.clasp.key);
    assert.ok(retry.clasp.sparks.every(s=>s.stage==='ground'));
  }
});

test('uninterrupted palms explode once over the whole island and knock down even a dodging player',()=>{
  const f=createCaveSpiritFight(undefined,()=>.2,{openingSkill:'clasp'});
  const p={x:0,z:-34,y:2,invulnerable:true};
  const windup=at(f,'clasp','windup',p);
  const burst=f.update(windup.duration+.12,p);
  assert.equal(burst.state.clasp.stage,'burst');
  assert.equal(burst.state.clasp.closure,1);
  assert.equal(burst.hits.length,1);
  assert.ok(burst.hits[0].knockdown&&burst.hits[0].bypassDodge&&burst.hits[0].amount>=60);
  assert.deepEqual(f.update(2,p).hits,[]);
});

test('a gold seed protects once at tide impact; entering and leaving beforehand or dodging elsewhere is lethal',()=>{
  for(const outcome of ['protected','outside','left']){
    const f=createCaveSpiritFight(undefined,()=>.47,{openingSkill:'bloodTide'});
    const windup=at(f,'bloodTide','windup');
    const seed=windup.bloodTide.seed;
    assert.ok(Math.hypot(seed.x,seed.z)>=10);
    assert.ok(windup.bloodTide.stage==='rising'&&!windup.bloodTide.sheltered);
    const p={...seed,y:0,z:seed.z+seed.radius-.1,invulnerable:true};
    f.update(6.9,outcome==='outside'?here:p);
    const brim=f.update(.22,outcome==='protected'?p:here);
    assert.deepEqual(brim.hits,[]);
    assert.equal(brim.state.bloodTide.stage,'breaking');
    assert.equal(brim.state.bloodTide.sheltered,outcome==='protected');
    const hit=f.update(.88,outcome==='protected'?p:{...here,invulnerable:true});
    assert.equal(hit.state.bloodTide.stage,'impact');
    assert.equal(hit.state.bloodTide.absorbed,outcome==='protected');
    assert.equal(hit.hits.length,outcome==='protected'?0:1);
    if(hit.hits.length)assert.ok(hit.hits[0].fatal&&hit.hits[0].bypassDodge);
    assert.deepEqual(f.update(1.4,{x:30,z:0,y:0}).hits,[]);
    assert.equal(f.getState().bloodTide,null);
  }
});

test('normal casting order varies, offers all six skills and mixes fixed pillars with incoming beads; rituals have clear ground',()=>{
  function casts(roll){
    const fight=make(()=>roll),order=[];
    let sequence=-1,mixed=false;
    for(let i=0;i<210*20;i++){
      const s=fight.update(.05,here).state;
      if(s.sequence!==sequence){
        order.push(s.skill);
        assert.ok(order.length<2||order.at(-2)!==s.skill);
        sequence=s.sequence;
      }
      if(s.clasp||s.bloodTide){
        assert.equal(s.rings.length,0);
        assert.equal(s.orbs.length,0);
        assert.ok(s.fires.every(f=>f.stage==='exposed'));
      }
      if(s.combo?.skill==='pillars' && s.circles.some(c=>c.kind==='pillar') && s.orbs.some(o=>o.stage==='flying'))mixed=true;
    }
    assert.equal(new Set(order).size,6);
    assert.ok(mixed);
    return order;
  }
  assert.notDeepEqual(casts(.1).slice(0,6),casts(.82).slice(0,6));
  for(const [roll,count] of [[.1,5],[.5,6],[.99,7]]){
    assert.equal(at(firstCast('orb',()=>roll),'orb','windup').orbs.length,count);
  }
});

