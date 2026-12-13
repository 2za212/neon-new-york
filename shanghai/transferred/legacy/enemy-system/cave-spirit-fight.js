import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const clamp01 = value => Math.min(1, Math.max(0, value));
const lerp = (a, b, t) => a + (b - a) * t;
const distance = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
const position = point => ({x:point.x, y:point.y, z:point.z});
const mix = (a,b,t) => ({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
const maxHP = 300;
export const riteRetinue = Object.freeze(['CyberRat','Patrol','CyberRat']);
const baseMoves = {
  seal: {windup:2.55, active:.94, recovery:1.45},
  sweep: {windup:1.85, active:.94, recovery:1.18},
  orb: {windup:1.38, active:5.75, recovery:1.10},
  pillars: {windup:1.05, active:2.50, recovery:1.50},
  clasp: {windup:16, active:1.45, recovery:1.75},
  bloodTide: {windup:7.95, active:1.30, recovery:2.0},
};
// The island budgets leave the active warning, shelter and spark travel
// windows intact. Shorten the dead time between the original six moves.
const duelMoves = {
  seal:{windup:1.63,active:.75,recovery:.51},
  sweep:{windup:1.16,active:.68,recovery:.45},
  orb:{windup:1.05,active:4.68,recovery:.46},
  pillars:{windup:1.05,active:2.32,recovery:.52},
  clasp:{...baseMoves.clasp,recovery:.68},
  bloodTide:{...baseMoves.bloodTide,recovery:.68},
};
const skillNames = Object.keys(baseMoves);
const isRitual = name => name==='clasp' || name==='bloodTide';
const tideRise = 7;
const sealDrop = .22;
const pillarSpacing = .95;
const pillarWarning = 1.05;
const waveSpeed = 22;
const waveWidth = .94;
const trapCooldown = 16;
const fireHP = 24;
const feedbackDamage = {ember:32, orb:24, spark:26};
const orbSpeed = 32;
const orbInterval = .86;
const counterRadius = 3.5;

function safeGround(layout, p) {
  const dx = p.x-layout.center.x, dz = p.z-layout.center.z;
  const scale = Math.max(1, Math.hypot(dx/(layout.width*.38), dz/(layout.depth*.38)));
  return {x:layout.center.x+dx/scale, y:.86, z:layout.center.z+dz/scale};
}

export function createCaveSpiritFight(layout = CAVE_LAYOUT.boss, random = Math.random, {openingSkill,duel=false}={}) {
  const moves=duel?duelMoves:baseMoves;
  const fallbackCore = {x:layout.center.x, y:15.5, z:layout.center.z-layout.depth*.5-18};
  let attempt = 0, hp, phase, skill, elapsed, duration, time, sequence, flash, hitSerial;
  let core, palm, player, castStart, sweepReady, lastFireCount, marks, impacts, fires, waves, orbs, lastBossHit;
  let clasp,tide,combo,lastUse,lastRitualEnd,orbSinceCombo;

  function enter(next, seconds) {
    phase = next;
    elapsed = 0;
    duration = seconds;
  }
  function reset() {
    ++attempt;
    hp = maxHP;
    sequence = -1;
    time = flash = hitSerial = castStart = sweepReady = lastFireCount = 0;
    skill = palm = lastBossHit = null;
    player = {...layout.spawn,y:0};
    core = {...fallbackCore};
    marks = []; impacts = []; fires = []; waves = []; orbs = [];
    clasp=tide=combo=null;
    lastUse=new Map();
    lastRitualEnd=-Infinity;
    orbSinceCombo=0;
    enter('forming',duel?1.6:3.8);
    return getState();
  }
  const keyFor = (kind, i) => [attempt,sequence,kind,i].join('/');
  function bossDamage(kind, source) {
    hp = Math.max(0,hp-feedbackDamage[kind]);
    flash = 1;
    hitSerial++;
    lastBossHit = {...position(source),key:source.key,kind};
    if (hp === 0) {
      marks = []; impacts=[]; fires = []; waves = []; orbs = [];
      clasp=tide=combo=null;
      enter('dying',1.6);
    }
  }

  function addMark(kind,index,warnAt) {
    const seal = kind==='seal';
    marks.push({key:keyFor(kind,index),kind,x:player.x,z:player.z,radius:seal?2.1:index===2?3.1:2.6,
      warnAt, hitAt:warnAt+(seal?moves.seal.windup+sealDrop:pillarWarning),hit:false});
  }
  function addOrbs() {
    const offsets = [[-13,3.4,7],[8.5,9.2,5],[-4,12.8,6],[13.8,1.5,8],[-8.5,-1.6,9],[3.4,6.4,10],[0,.3,12]];
    const count=5+Math.min(2,Math.floor(clamp01(random())*3));
    offsets.slice(0,count).forEach(([dx,dy,dz],i) => {
      const from = {x:core.x+dx,y:core.y+dy,z:core.z+dz};
      orbs.push({...from,from,to:{...from},key:keyFor('orb',i),i,stage:'forming',
        born:time,launchAt:time+moves.orb.windup+i*(duel?.74:orbInterval)});
    });
  }
  function plantFires() {
    const rolled = 1+Math.min(3,Math.floor(clamp01(random())*4));
    const count = Math.min(4-fires.length, Math.max(lastFireCount===1?2:1,rolled));
    lastFireCount=count;
    const from = palm ?? core;
    const gap = Math.min(12,layout.width*.17,layout.depth*.17);
    const angle = random()*Math.PI*2;
    for (let i=0; i<count; i++) {
      // Sample around the player. At a cliff, a projected ring can collapse two
      // points onto the same spot; pick the best separated ground candidate.
      const baseAngle = angle+i*Math.PI*2/count;
      const reach = gap*(.82+.29*random());
      let to, bestSpacing = -1;
      for (let j=0;j<12;j++) {
        const a = baseAngle+j*2.4;
        const candidate=safeGround(layout,{x:player.x+Math.cos(a)*reach,z:player.z+Math.sin(a)*reach});
        const spacing = Math.min(distance(candidate,player),...fires.map(f=>distance(f.to,candidate)));
        if(spacing>bestSpacing){ bestSpacing=spacing; to=candidate; }
        if(spacing>gap*.63)break;
      }
      const flight = .72+i*.12;
      fires.push({...from, key:keyFor('ember',i),stage:'flying',hp:fireHP,wavesFired:0,
        shots:random()<.38?2:1, from:position(from),to, born:time,landAt:time+flight,
        nextWave:time+flight+2.15+i*.98,chargeStart:time+flight});
    }
    sweepReady = time+trapCooldown;
  }
  function chooseSkill() {
    if(duel&&sequence===0)return 'orb';
    const unsafeRitual = (duel&&sequence===1) || orbs.length>0 || waves.length>0 || fires.some(f=>f.stage!=='exposed') || time-lastRitualEnd<7;
    let choices=skillNames.filter(name=>name!==skill && !(isRitual(name)&&unsafeRitual) &&
      !(name==='sweep'&&(time<sweepReady||fires.length>=4)));
    // Prefer unseen moves. After that the oldest eventually becomes compulsory,
    // while two consecutive attacks and the opening still vary between attempts.
    const oldest=Math.min(...choices.map(n=>lastUse.get(n)??-Infinity));
    if(sequence-oldest>=7)choices=choices.filter(n=>(lastUse.get(n)??-Infinity)===oldest);
    else choices=choices.filter(n=>sequence-(lastUse.get(n)??-Infinity)>=2);
    return choices[Math.min(choices.length-1,Math.floor(clamp01(random())*choices.length))];
  }
  function nearerRoute(points) {
    const remaining=[...points];
    let here=player,travel=0;
    while(remaining.length){
      remaining.sort((a,b)=>distance(here,a)-distance(here,b));
      const next=remaining.shift();
      travel+=distance(here,next);
      here=next;
    }
    return travel;
  }
  function spawnClasp() {
    const count=random()<.54?3:4;
    const angle=random()*Math.PI*2;
    // Pull the cluster inwards before laying out its ring. Simply clamping the
    // individual sparks at the cliff would put several on top of one another.
    const inner=safeGround(layout,player);
    const hub=mix({...layout.center,y:0},inner,.74);
    const spread=Math.min(8.5,layout.width*.105,layout.depth*.12);
    const sparks=Array.from({length:count},(_,i)=>{
      const a=angle+i*Math.PI*2/count, r=spread*(.86+.23*random());
      const at=safeGround(layout,{x:hub.x+Math.cos(a)*r,z:hub.z+Math.sin(a)*r});
      return {...at,key:keyFor('spark',i),stage:'ground',from:position(at),to:position(core),progress:0};
    });
    const addSpawns=riteRetinue.map((id,i)=>{
      const a=angle+(i+.5)*Math.PI*2/3;
      const p=safeGround(layout,{x:hub.x+Math.cos(a)*(spread+4),z:hub.z+Math.sin(a)*(spread+4)});
      return {id,x:p.x,z:p.z};
    });
    const deadline=Math.max(13.5,4.3+nearerRoute(sparks)/3.4);
    clasp={key:keyFor('clasp',0),stage:'closing',closure:0,landed:0,total:count,sparks,addSpawns,deadline};
    return deadline;
  }
  function spawnTide() {
    const angle=random()*Math.PI*2,reach=13+random()*4;
    let seed;
    for(let j=0;j<12;j++){
      const a=angle+2.4*j;
      const candidate=safeGround(layout,{x:player.x+Math.cos(a)*reach,z:player.z+Math.sin(a)*reach});
      if(!seed||Math.abs(distance(player,candidate)-reach)<Math.abs(distance(player,seed)-reach))seed=candidate;
      if(Math.abs(distance(player,candidate)-reach)<1)break;
    }
    tide={key:keyFor('bloodTide',0),seed:{...seed,y:0,radius:3.25},absorbed:false};
  }
  function beginCast() {
    sequence++;
    skill = sequence===0 && isRitual(openingSkill) ? openingSkill : chooseSkill();
    lastUse.set(skill,sequence);
    castStart = time;
    marks = [];
    clasp=tide=combo=null;
    let windup=moves[skill].windup;
    if (skill==='seal') addMark('seal',0,0);
    if (skill==='pillars') addMark('pillar',0,0);
    if (skill==='orb') {
      addOrbs();
      if((!duel||sequence>0)&&(orbSinceCombo>=1||random()<.52)){combo={skill:'pillars'};orbSinceCombo=0;}
      else orbSinceCombo++;
    }
    if(skill==='clasp')windup=spawnClasp();
    if(skill==='bloodTide')spawnTide();
    enter('windup',windup);
  }
  const inShelter = () => distance(player,tide.seed)<=tide.seed.radius && Math.abs(player.y-tide.seed.y)<3.5;
  function nextPhase(hurt) {
    switch (phase) {
      case 'forming': case 'recover': beginCast(); break;
      case 'windup':
        if (skill==='sweep') plantFires();
        if(clasp){
          clasp.stage='burst';clasp.closure=1;
          hurt(63,layout.center,'clasp',{knockdown:true,bypassDodge:true});
        }
        if(tide){
          tide.absorbed=inShelter();
          if(!tide.absorbed)hurt(10000,layout.center,'bloodTide',{fatal:true,bypassDodge:true});
        }
        enter('active',moves[skill].active);
        break;
      case 'active':
        if(isRitual(skill))lastRitualEnd=time;
        clasp=tide=combo=null;
        enter('recover',moves[skill].recovery); break;
      case 'dying': enter('dead',0); break;
    }
  }
  function updateSparks() {
    if(!clasp || clasp.stage!=='closing')return;
    clasp.closure=clamp01(elapsed/duration);
    for(const spark of clasp.sparks){
      if(spark.stage==='ground' && distance(player,spark)<=1.5 && Math.abs(player.y+.85-spark.y)<2.1){
        spark.stage='seeking';
        spark.flightStart=time;
        spark.flightTime=Math.min(1.2,Math.max(.48,distance(spark,core)/80));
      }
      if(spark.stage!=='seeking')continue;
      spark.to=position(core);
      spark.progress=clamp01((time-spark.flightStart)/spark.flightTime);
      Object.assign(spark,mix(spark.from,spark.to,spark.progress));
      spark.y+=Math.sin(Math.PI*spark.progress)*6;
      if(spark.progress>=1){spark.stage='hit';clasp.landed++;}
    }
    if(clasp.landed===clasp.total){
      clasp.stage='broken';
      bossDamage('spark',clasp.sparks[0]);
      if(hp>0)enter('active',moves.clasp.active);
    }
  }

  function updateMarks(hurt) {
    if (phase!=='active' && phase!=='windup') return;
    const t = time-castStart;
    if (skill==='pillars' || combo?.skill==='pillars') {
      const offsets=combo?[2.1,4.4]:[0,pillarSpacing,pillarSpacing*2];
      while (marks.length<offsets.length && t+1e-8>=offsets[marks.length]) {
        addMark('pillar',marks.length,offsets[marks.length]);
      }
    }
    for (const mark of marks) {
      if(mark.hit)continue;
      if(mark.kind==='seal' && phase==='windup') {mark.x=player.x;mark.z=player.z;}
      if(t+1e-8<mark.hitAt)continue;
      mark.hit=true;
      impacts.push({key:mark.key,kind:mark.kind,x:mark.x,z:mark.z,radius:mark.radius,at:time});
      if(distance(player,mark)<=mark.radius+.20) hurt(mark.kind==='seal'?19:10,mark,mark.kind==='seal'?'seal':'pillars');
    }
  }
  function updateFires(step,hurt) {
    for (const fire of fires) {
      if(fire.stage==='flying') {
        const p=clamp01((time-fire.born)/(fire.landAt-fire.born));
        Object.assign(fire,mix(fire.from,fire.to,p));
        fire.y+=Math.sin(Math.PI*p)*2.3;
        if(p>=1)fire.stage='charging';
      }
      if ((fire.stage!=='charging' && fire.stage!=='between') || time+1e-8<fire.nextWave) continue;
      // The full bounding rectangle, including the far edge, fits inside this circle.
      const dx = Math.abs(fire.x-layout.center.x)+layout.width*.5;
      const dz = Math.abs(fire.z-layout.center.z)+layout.depth*.5;
      waves.push({key:fire.key+'/'+fire.wavesFired,x:fire.x,z:fire.z,radius:0,
        maxRadius:Math.hypot(dx,dz)+7,width:waveWidth,spent:false});
      fire.wavesFired++;
      fire.stage=fire.wavesFired===fire.shots?'exposed':'between';
      fire.chargeStart=time;
      fire.nextWave=time+1.82;
    }
    for (const wave of waves) {
      const old = wave.radius;
      wave.radius += waveSpeed*step;
      const range = distance(player,wave), padding = wave.width/2+.20;
      if (!wave.spent && range>=old-padding && range<=wave.radius+padding && player.y<=.65) {
        wave.spent=true;
        hurt(10,wave,'sweep');
      }
    }
    waves=waves.filter(w=>w.radius<w.maxRadius);
  }

  function lockShot(orb) {
    const aim = {...player,y:player.y+.96};
    const length = Math.max(.01,Math.hypot(aim.x-orb.x,aim.y-orb.y,aim.z-orb.z));
    const extra = 1+13/length;
    orb.to=mix(orb.from,aim,extra);
    orb.flight=(length+13)/orbSpeed;
    if(duel){
      // The final six metres slow to 14 m/s, giving a real melee counter
      // several frames to connect. A missed pearl still flies past the hero.
      orb.brake=Math.max(0,length-6);
      orb.total=length+13;
      orb.flight=orb.brake/38+(orb.total-orb.brake)/14;
    }
    orb.stage='flying';
  }
  function flightProgress(orb) {
    const age=time-orb.launchAt;
    if(!duel)return clamp01(age/orb.flight);
    const fast=Math.min(age,orb.brake/38);
    return clamp01((fast*38+(age-fast)*14)/orb.total);
  }
  function canCounter(orb) {
    if(orb.stage!=='flying' || distance(orb,player)>counterRadius) return false;
    // Melee uses the bottom of the proxy (.85 below its centre) and a 1.05 m
    // vertical reach. Announce the parry only when the actual blade can connect.
    if(orb.y<player.y-.1 || orb.y>player.y+1.90)return false;
    const dx=orb.to.x-orb.from.x, dz=orb.to.z-orb.from.z;
    // Keep the counter on the incoming side of the player.
    return dx*(player.x-orb.x)+dz*(player.z-orb.z)>=0;
  }
  function updateOrbs(hurt) {
    for (const orb of orbs) {
      if(orb.stage==='forming' && time-orb.born>=.78+orb.i*.10)orb.stage='ready';
      if(orb.stage==='ready' && time+1e-8>=orb.launchAt)lockShot(orb);
      if(orb.stage==='flying') {
        const p=flightProgress(orb);
        Object.assign(orb,mix(orb.from,orb.to,p));
        if(distance(orb,player)<.65 && player.y<orb.y+.34 && player.y+1.55>orb.y-.34) {
          hurt(11,orb,'orb');
          orb.stage='spent';
        } else if(p>=1)orb.stage='spent';
      } else if(orb.stage==='returning') {
        orb.to=position(core);
        const p=clamp01((time-orb.returnAt)/orb.flight);
        Object.assign(orb,mix(orb.from,orb.to,p));
        if(p>=1) {
          orb.stage='spent';
          bossDamage('orb',orb);
          if(hp===0)return;
        }
      }
    }
    orbs=orbs.filter(o=>o.stage!=='spent');
  }
  function targets() {
    const list = [];
    for (const orb of orbs) {
      if(canCounter(orb))list.push({...position(orb),key:orb.key,id:'orb',hp:1,maxHP:1,radius:.85});
    }
    for (const fire of fires) {
      if(fire.stage==='exposed')list.push({...position(fire),key:fire.key,id:'ember',hp:fire.hp,maxHP:fireHP,radius:.86});
    }
    return list;
  }
  function getState() {
    const t = time-castStart;
    const circles = [];
    if(phase==='windup' || phase==='active')for(const m of marks) {
      const warning=t<m.hitAt-1e-8;
      if(t+1e-8<m.warnAt || t>m.hitAt+.57)continue;
      circles.push({key:m.key,kind:m.kind,x:m.x,z:m.z,radius:m.radius,status:warning?'warn':'impact',
        locked:m.kind!=='seal'||phase!=='windup',
        progress:clamp01(warning?(t-m.warnAt)/(m.hitAt-m.warnAt):(t-m.hitAt)/.57)});
    }
    const embers = fires.map(f=>{
      let progress=1;
      if(f.stage==='flying')progress=clamp01((time-f.born)/(f.landAt-f.born));
      else if(f.stage!=='exposed')progress=clamp01((time-f.chargeStart)/(f.nextWave-f.chargeStart));
      return {...position(f),key:f.key,stage:f.stage,shielded:f.stage!=='exposed',progress,from:f.from,to:f.to,
        hp:f.hp,maxHP:fireHP,wavesFired:f.wavesFired};
    });
    const rings=waves.map(({key,x,z,radius,width,maxRadius})=>({key,x,z,radius,width,maxRadius,progress:radius/maxRadius}));
    const beads=orbs.map(o=>{
      let progress;
      if(o.stage==='returning')progress=(time-o.returnAt)/o.flight;
      else if(o.stage==='flying')progress=flightProgress(o);
      else if(o.stage==='ready')progress=1-clamp01((o.launchAt-time)/.6);
      else progress=(time-o.born)/(.78+o.i*.10);
      const aim=o.stage==='forming'||o.stage==='ready'?{...player,y:player.y+.96}:o.to;
      return {...position(o),key:o.key,stage:o.stage,from:o.from,to:aim,progress:clamp01(progress)};
    });
    const exposed=targets();
    const progress=duration?clamp01(elapsed/duration):1;
    const palms=clasp && {key:clasp.key,stage:clasp.stage,age:elapsed,castAge:t,progress,closure:clasp.closure,
      landed:clasp.landed,total:clasp.total,sparks:clasp.sparks.map(s=>({...position(s),key:s.key,stage:s.stage,
        progress:s.progress,from:s.from,to:s.to})),addSpawns:clasp.addSpawns};
    let bloodTide=null;
    if(tide){
      const impact=phase==='active',rising=elapsed<tideRise;
      const age=impact||rising?elapsed:elapsed-tideRise;
      const seconds=impact?duration:rising?tideRise:moves.bloodTide.windup-tideRise;
      bloodTide={key:tide.key,stage:impact?'impact':rising?'rising':'breaking',age,castAge:t,progress:clamp01(age/seconds),
        seed:tide.seed,sheltered:impact?tide.absorbed:inShelter(),absorbed:tide.absorbed};
    }
    return {hp,maxHP,phase,skill,progress,elapsed,duration,time,sequence,origin:core,clasp:palms,bloodTide,combo,
      circles,impacts:impacts.map(m=>({...m,age:time-m.at})),fires:embers,rings,orbs:beads,targets:exposed,
      ring:rings[0]??null,orb:beads.find(o=>o.stage!=='returning')??null,returnOrb:beads.find(o=>o.stage==='returning')??null,
      target:exposed[0]??null,flash,hitSerial,lastBossHit,finished:phase==='dead'};
  }
  function strike(id,amount,context) {
    if (!Number.isFinite(amount)||amount<=0||hp<=0) return 0;
    const orb=orbs.find(o=>o.key===id && canCounter(o));
    if(orb) {
      if(context && !['punch','charged-punch','slash-1','slash-2','slash-3'].includes(context.skill))return 0;
      orb.stage='returning'; orb.from=position(orb); orb.to=position(core); orb.returnAt=time;
      orb.flight=Math.max(.3,Math.hypot(core.x-orb.x,core.y-orb.y,core.z-orb.z)/84);
      return Math.min(hp,feedbackDamage.orb);
    }
    const fire=fires.find(f=>f.key===id && f.stage==='exposed');
    if(!fire)return 0;
    const damage=Math.min(amount,fire.hp);
    fire.hp-=damage;
    if(fire.hp<=0) {
      fires=fires.filter(f=>f!==fire);
      bossDamage('ember',fire);
    }
    return damage;
  }

  function update(dt, input) {
    const end={x:input.x,y:input.y??0,z:input.z,invulnerable:!!input.invulnerable};
    if(input.core)core=position(input.core);
    if(input.palm)palm=position(input.palm);
    const start=player;
    const total=Number.isFinite(dt)?Math.max(0,dt):0;
    const hits=[];
    const hurt=(amount,source,skill,flags)=>{
      if(!player.invulnerable||flags?.bypassDodge)hits.push({amount,skill,x:source.x,y:source.y??0,z:source.z,...flags});
    };
    let advanced=0;
    while(advanced+1e-9<total && phase!=='dead') {
      // At 32 m/s substeps keep even a fast dart inside the player's capsule
      // for at least one hit check, including when the browser misses a frame.
      const step=Math.min(total-advanced,1/90,duration-elapsed);
      advanced+=step; time+=step; elapsed+=step;
      flash=Math.max(0,flash-step*2.8);
      player={...mix(start,end,advanced/total),invulnerable:end.invulnerable};
      const before=phase;
      if(phase!=='dying') {
        updateMarks(hurt);
        updateFires(step,hurt);
        updateOrbs(hurt);
        updateSparks();
      }
      impacts=impacts.filter(m=>time-m.at<(m.kind==='seal'?6:1.15));
      if(phase===before && elapsed>=duration-1e-8)nextPhase(hurt);
    }
    player=end;
    return {state:getState(),hits};
  }
  reset();
  return {getState,update,strike,reset};
}

