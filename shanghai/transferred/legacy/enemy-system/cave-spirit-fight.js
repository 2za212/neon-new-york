import {CAVE_LAYOUT} from './memory-cave-layout.mjs';
import {sweepSeconds,sweepTravel} from './island-sweep.js';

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
// Sample once per cast. Crossing a health threshold never retimes a warning
// that the player has already seen or inserts a strike into a live pattern.
const cadences = {
  calm:{orbs:5,fires:2,pillars:3,recovery:1},
  fury:{orbs:6,fires:3,pillars:3,recovery:.72},
  last:{orbs:7,fires:4,pillars:4,recovery:.46},
};
const tideRise = 7;
const wardHold = .72;
// Keep the full approach for an unsealed ward. A return that has actually
// struck the heart folds the remaining rise into one crest and a short ebb.
const returnCrest = .60;
const returnEbb = .54;
const linkRange = 15.5;
const riteOpening = 2.2;
const isQ = id => id==='skill-1'||id==='rapier-skill-1';
const sealDrop = .22;
const sealCommit = .50; // Last half second has a fixed impact point, including the fall.
const runeRadius = 1.45;
const wristReach = 10;
const wristWindow = 3.25;
const wristWindup = .95;
const wristRecovery = .80;
const wristArts = new Set(['skill-1','skill-2','rapier-skill-1','rapier-skill-2']);
const pillarSpacing = .95;
const pillarWarning = 1.05;
const waveSpeed = 22;
const waveWidth = .94;
const wavePadding = waveWidth/2+.20;
const surgeReach = 10.5;
const surgePunish = 1.25;
const surgeImpact = 1.56;
const surgeSpacing = 1;
const emberLife = 3.4;
const trapCooldown = 16;
const fireHP = 24;
const feedbackDamage = {ember:32, orb:24, spark:26};
// Aimed arts have their own flight, separate from the melee-only orb proxy.
// Each blade is released after its own authored sweep finishes. The chase
// requires an exposed heart and spends that opportunity once, at release.
const heartArts = new Map([
  ['skill-1',{type:'frost',damage:9,speed:139}],
  ['skill-2',{type:'lightning',damage:15,speed:490}],
  ['thunder',{type:'lightning',damage:19,speed:333}],
  ['rift',{type:'rift',damage:36,speed:410}],
  ['charged-punch',{type:'qi',damage:12,speed:166}],
  ['slash-3',{type:'qi',damage:16,speed:205}],
  ['rapier-skill-1',{type:'water',damage:3,finish:7,speed:151}],
  ['rapier-skill-2',{type:'fire',damage:3,finish:8,speed:168}],
]);
const orbSpeed = 32;
const orbInterval = .86;
const counterRadius = 3.5;
const approachSpeed = 6.4;
const markLife = 3;
const shatterTime = .36;

function safeGround(layout, p) {
  const dx = p.x-layout.center.x, dz = p.z-layout.center.z;
  const scale = Math.max(1, Math.hypot(dx/(layout.width*.38), dz/(layout.depth*.38)));
  return {x:layout.center.x+dx/scale, y:.86, z:layout.center.z+dz/scale};
}

export function createCaveSpiritFight(layout = CAVE_LAYOUT.boss, random = Math.random, {openingSkill,duel=false,formationSeconds=duel?1.6:3.8}={}) {
  const moves=duel?duelMoves:baseMoves;
  const fallbackCore = {x:layout.center.x, y:15.5, z:layout.center.z-layout.depth*.5-18};
  let attempt = 0, hp, phase, skill, elapsed, duration, time, sequence, flash, hitSerial;
  let core, palm, player, castStart, sweepReady, lastFireCount, marks, impacts, fires, waves, orbs, lastBossHit;
  let flights,shotSerial,bladeSeries;
  let clasp,tide,combo,lastUse,lastRitualEnd,orbSinceCombo;
  let opening,mark,counterChain,lastReturn,counterRange,castPosition,stagger;
  let wrist,wristBroken;
  let realm,realmStart,cadence,nextRite,riteString;
  let surge,emberString,moveX,moveZ;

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
    flights=[];shotSerial=0;bladeSeries=null;
    opening=mark=lastReturn=castPosition=null;
    wrist=null;wristBroken=false;
    realm='calm';cadence=cadences.calm;realmStart=0;nextRite=riteString=null;
    surge=emberString=null;
    moveX=moveZ=0;
    counterChain=stagger=0;
    counterRange=duel?2.55:counterRadius;
    player = {...layout.spawn,y:0};
    core = {...fallbackCore};
    marks = []; impacts = []; fires = []; waves = []; orbs = [];
    clasp=tide=combo=null;
    lastUse=new Map();
    lastRitualEnd=-Infinity;
    orbSinceCombo=0;
    enter('forming',formationSeconds);
    return getState();
  }
  const keyFor = (kind, i) => [attempt,sequence,kind,i].join('/');
  // Check the caster's feet, not the blade tip. A wide swing can start and
  // end on opposite sides of the reach boundary in the same sword string.
  const nearWrist=()=>distance(player,wrist.point)<=wristReach;
  function aimsAtWrist(id,series){
    if(wrist?.stage==='bound')return wristArts.has(id)&&nearWrist();
    // The animation asks about aim first, then supplies its series id when
    // each cut launches. Keep the rest of a breaking fire string on the cuff.
    return wrist?.stage==='windup'&&id==='rapier-skill-2'&&wrist.series!=null&&
      (series===undefined||wrist.series===series);
  }
  function linkTarget(){
    if(!clasp?.touched||clasp.stage!=='closing'||time<clasp.readyAt)return null;
    let nearest=null,best=linkRange;
    for(const spark of clasp.sparks){
      if(spark.stage!=='ground')continue;
      const d=distance(spark,player);
      if(d<=best){nearest=spark;best=d;}
    }
    return nearest;
  }
  const tideReady=()=>tide?.held>=wardHold&&tide.returnAt==null;
  // A sword animation asks for aim before handing over its series id.
  // Only the remaining cuts of that same animation may reuse the lock.
  const sameString=(id,series)=>id==='rapier-skill-1'&&!!riteString&&time<riteString.until&&
    (series===undefined||series===riteString.series);
  function aimedAtHeart(skill,from,heading,series){
    if(!duel||!heartArts.has(skill)||phase==='forming'||hp<=0||!from)return false;
    if(aimsAtWrist(skill,series))return true;
    if(isQ(skill)&&(tideReady()||sameString(skill,series)||linkTarget()))return true;
    if(skill==='rift'&&(!opening||opening.spent))return false;
    const dx=core.x-from.x,dz=core.z-from.z;
    return (dx*Math.sin(heading)+dz*Math.cos(heading))>.815*Math.hypot(dx,dz);
  }
  function releaseArt(skill,from,heading,finisher=false,orientation,series=null,emberKey){
    if(duel&&emberKey!=null){
      if(!hp||!from||!Number.isFinite(from.y)||!['rapier-skill-1','rapier-skill-2'].includes(skill))return false;
      const fire=fires.find(f=>f.stage==='exposed'&&f.key===emberKey);
      if(!fire||distance(fire,player)>(skill==='rapier-skill-1'?12:9.5)+.86)return false;
      if(series!=null){
        if(emberString?.series===series&&emberString.key!==emberKey)return false;
        emberString={series,key:emberKey};
      }
      // A finishing cut already released inside the punish window must get
      // its short flight before another cast can claim the same opening.
      if(surge?.stage==='punish'&&fire.hp<=8&&surge.until-time<.16){
        surge.until=time+.16;
        duration=elapsed+.16;
      }
      flights.push({key:keyFor('art',++shotSerial),skill,type:heartArts.get(skill).type,series,
        from:position(from),to:position(fire),emberKey,finisher,at:time,duration:.15,damage:8,
        ...(orientation&&{orientation:{x:orientation.x,y:orientation.y,z:orientation.z,w:orientation.w}})});
      return true;
    }
    if(!aimedAtHeart(skill,from,heading,series)||!Number.isFinite(from.y))return false;
    const {type,damage,finish,speed}=heartArts.get(skill);
    const follow=sameString(skill,series);
    const spark=follow?riteString.spark:isQ(skill)&&linkTarget();
    const tideReturn=!follow&&isQ(skill)&&tideReady();
    const target=spark||(aimsAtWrist(skill,series)?wrist.point:core);
    const length=Math.hypot(target.x-from.x,target.y-from.y,target.z-from.z);
    const flight=Math.max(type==='lightning'?.079:.21,length/speed);
    if(tideReturn){tide.returnAt=time;tide.arrival=time+flight;}
    if(spark&&!follow)clasp.readyAt=time+Math.max(flight,skill==='rapier-skill-1'?.72:0);
    if(skill==='rapier-skill-1'&&(spark||tideReturn||follow)){
      if(finisher)riteString=null;
      else if(!follow)riteString={series,spark,until:time+1.05};
    }
    if(skill==='rift')opening.spent=true;
    flights.push({...(orientation&&{orientation:{x:orientation.x,y:orientation.y,z:orientation.z,w:orientation.w}}),
      ...(target!==core&&{to:position(target)}),...(spark&&{sparkKey:spark.key}),
      ...(tideReturn&&{tideReturn:true}),
      ...(series!=null&&{series}),key:keyFor('art',++shotSerial),type,from:position(from),finisher,skill,
      duration:flight,at:time,damage:spark?0:finisher&&finish?finish:damage});
    return true;
  }
  function expose(reason,seconds){
    // Break the current gesture and any unreleased combo. Previous terrain
    // impacts and already-released player arts keep their original clocks.
    marks=[];orbs=[];combo=wrist=surge=null;
    // The last returns can land during the following sweep. Extinguish
    // its waves, but keep the embers destructible at their real landing sites.
    waves=[];
    for(const fire of fires){
      if(fire.stage==='flying')fire.disarmed=true;
      else {fire.stage='exposed';fire.expires=time+emberLife;}
    }
    stagger=0;
    opening={reason,spent:false};
    enter('exposed',seconds);
  }
  function breakWrist(series){
    const from=position(wrist.point);
    const d=distance(player,from);
    const dx=d>0?(player.x-from.x)/d:1,dz=d>0?(player.z-from.z)/d:0;
    wrist.sweep={from,to:{x:from.x+12*dx,y:from.y,z:from.z+12*dz},radius:2.3};
    wristBroken=true;
    if(!lastUse.has('bloodTide'))nextRite='bloodTide';
    wrist.series=series;
    wrist.stage='windup';
    wrist.element=null;
    enter('active',wristWindup);
  }
  function artContact(shot){
    if(shot.emberKey){
      strike(shot.emberKey,shot.damage);
      return;
    }
    if(shot.sparkKey){
      // Walking through an already targeted spark may launch it first.
      // Only its arrival at the core will ever register boss damage.
      const spark=clasp?.sparks.find(s=>s.key===shot.sparkKey);
      if(clasp?.stage==='closing'&&spark?.stage==='ground')launchSpark(spark);
      return;
    }
    const chase=shot.type==='rift';
    const interrupt=shot.skill==='thunder'&&skill==='seal'&&phase==='windup';
    let reaction=chase?'rift':null;
    let damage=shot.damage;
    if(shot.to){
      // The seal and the heart carry separate marks. A projectile cast
      // before the palm lands cannot prime the exposed wrist.
      if(wrist?.stage==='bound'){
        if(shot.type==='frost'||shot.type==='water')wrist.element=shot.type;
        else if((shot.type==='fire'&&wrist.element==='water')||
                (shot.type==='lightning'&&wrist.element==='frost')){
          reaction='wristBreak';
          damage+=32+(shot.type==='fire'?8:0);
          breakWrist(shot.series);
        }
      }
    }else if(shot.type==='frost'||shot.type==='water'){
      mark={kind:shot.type,until:time+markLife};
    }else if(shot.type==='lightning'&&mark?.kind==='frost'){
      mark=null;
      reaction='shatter';
      // Delay the gesture, never the player's movement, projectiles already
      // in flight, nor the encounter clock. Rituals keep their own deadlines.
      if(!isRitual(skill)&&!surge&&(phase==='windup'||phase==='active')&&(!wrist||wrist.stage==='trace'))stagger=shatterTime;
      else {reaction='iceBurst';damage+=8;}
    }else if(shot.type==='fire'&&mark?.kind==='water'){
      mark=null;
      reaction='steam';
      damage+=8;
    }
    if(shot.tideReturn){
      reaction='tideReturn';
      damage+=26;
      if(tide){
        tide.returnHit=time;
        tide.crestRate=Math.max(1,(duration-elapsed)/returnCrest);
      }
    }
    if(opening&&!chase)damage=Math.round(damage*1.5);
    // One rolling readout per actual sword animation. Count only damage
    // delivered, including reaction bonuses and the remaining HP on overkill.
    if(shot.series!=null&&(shot.type==='water'||shot.type==='fire')){
      if(bladeSeries?.id!==shot.series)bladeSeries={id:shot.series,total:0,hits:0};
      bladeSeries.total+=Math.min(hp,damage);
      bladeSeries.hits++;
    }
    bossDamage(shot.type,{...(shot.to??core),key:shot.key},damage,interrupt?'thunder':reaction);
    if(shot.to)lastBossHit.atWrist=true;
    if(shot.finisher)lastBossHit.finisher=true;
    if(shot.series!=null&&bladeSeries?.id===shot.series){
      lastBossHit.displayAmount=bladeSeries.total;
      lastBossHit.hitCount=bladeSeries.hits;
    }
    if(hp>0&&interrupt){
      if(!lastUse.has('clasp'))nextRite='clasp';
      expose('thunder',1.8);
    }
    if(hp>0&&shot.tideReturn&&skill==='bloodTide'&&phase==='recover')expose('bloodTide',riteOpening);
  }
  function updateArts(){
    for(const shot of flights){
      if(shot.hit)continue;
      if(shot.sparkKey){
        const spark=clasp?.sparks.find(s=>s.key===shot.sparkKey);
        if(spark)shot.to=position(spark);
      }
      if(time-shot.at+1e-8<shot.duration)continue;
      shot.hit=true;
      artContact(shot);
      if(hp<=0)return;
    }
    flights=flights.filter(shot=>time-shot.at<shot.duration+.51);
  }
  function bossDamage(kind, source, damage=feedbackDamage[kind], reaction=null) {
    const amount=Math.min(hp,damage);
    hp -= amount;
    if(duel&&hp>0){
      const stage=hp<=maxHP*.25?'last':hp<=maxHP*.5?'fury':'calm';
      if(stage!==realm){realm=stage;realmStart=time;}
    }
    flash = 1;
    hitSerial++;
    lastBossHit = {...position(source),key:source.key,kind,amount,at:time};
    if(reaction)lastBossHit.reaction=reaction;
    if (hp === 0) {
      marks = []; impacts=[]; fires = []; waves = []; orbs = [];
      flights=flights.filter(shot=>shot.hit);
      clasp=tide=combo=wrist=null;
      surge=emberString=riteString=nextRite=null;
      opening=mark=lastReturn=null;
      counterChain=stagger=0;
      enter('dying',1.6);
    }
  }

  function addMark(kind,index,warnAt) {
    const seal = kind==='seal';
    let x=player.x,z=player.z;
    // Read two completed steps before committing the last descending star.
    // A reversal or a pause baits it back to the feet. Never move a warning
    // after it appeared, nor retime the earlier dodge or a mixed volley.
    if(duel&&!seal&&skill==='pillars'&&index===cadence.pillars-1&&cadence!==cadences.calm){
      const last=marks[index-1],prev=marks[index-2];
      const ax=last.x-prev.x,az=last.z-prev.z,bx=x-last.x,bz=z-last.z;
      const first=Math.hypot(ax,az),second=Math.hypot(bx,bz);
      if(Math.min(first,second)>1.4&&(ax*bx+az*bz)>.76*first*second){
        const lead=Math.min(cadence===cadences.last?3.2:2.45,Math.min(first,second)*.54)/second;
        const aimX=x+bx*lead,aimZ=z+bz*lead;
        if(Math.hypot((aimX-layout.center.x)/layout.width,(aimZ-layout.center.z)/layout.depth)<.44){
          x=aimX;z=aimZ;
        }
      }
    }
    marks.push({key:keyFor(kind,index),kind,x,z,radius:(seal?2.1:index===2?3.1:2.6)+(duel?.20:0),
      warnAt, hitAt:warnAt+(seal?moves.seal.windup+sealDrop:pillarWarning),hit:false});
  }
  function addOrbs() {
    const offsets = [[-13,3.4,7],[8.5,9.2,5],[-4,12.8,6],[13.8,1.5,8],[-8.5,-1.6,9],[3.4,6.4,10],[0,.3,12]];
    const count=Math.max(cadence.orbs,5+Math.min(2,Math.floor(clamp01(random())*3)));
    counterChain=0;lastReturn=null;
    offsets.slice(0,count).forEach(([dx,dy,dz],i) => {
      const from = {x:core.x+dx,y:core.y+dy,z:core.z+dz};
      orbs.push({...from,from,to:{...from},key:keyFor('orb',i),i,stage:'forming',
        volley:sequence,born:time,launchAt:time+moves.orb.windup+i*(duel?.74:orbInterval)});
    });
  }
  function plantFires() {
    if(duel){
      // Pick a repeatable pattern in front of the player. At the island
      // edge, rotate the fan inward rather than piling flames on the rim.
      const total=Math.min(4-fires.length,cadence.fires);
      if(!total)return;
      const side=player.x>layout.center.x?-1:1;
      const forward=Math.atan2(core.z-player.z,core.x-player.x);
      const from=position(palm??core);
      const group=[];
      for(let i=0;i<total;i++){
        const fan=forward+side*[.52,-.58,1.28,-1.31][i];
        const reach=4.7+i*.70;
        let to,best=-Infinity;
        for(const offset of [0,.56,-.56,1.12,-1.12,1.8,-1.8,Math.PI]){
          const a=fan+offset;
          const at=safeGround(layout,{x:player.x+reach*Math.cos(a),z:player.z+reach*Math.sin(a)});
          const space=Math.min(distance(at,player),...fires.map(f=>distance(f.to,at)));
          if(space>best){best=space;to=at;}
          if(space>=3.8)break;
        }
        const fire={...from,from,to,key:keyFor('ember',i),order:i+1,hp:fireHP,stage:'flying',
          born:time,landAt:time+.72+i*.11,wavesFired:0};
        group.push(fire);fires.push(fire);
      }
      const lastBead=Math.max(time,...orbs.filter(o=>o.stage==='flying').map(o=>o.launchAt+o.flight));
      const start=Math.max(time,lastBead+.52-surgeImpact);
      surge={start,group,index:0,stage:'charge',chargeAt:time};
      sweepReady=time+trapCooldown;
      return;
    }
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
  const activeHazards=()=>orbs.length>0||waves.length>0||fires.some(f=>f.stage!=='exposed');
  function chooseSkill() {
    if(duel&&sequence===0)return 'orb';
    if(duel&&sequence===1&&skill==='orb'&&!opening)return 'sweep';
    // Teach the palm and the pursuit once. Subsequent breaks return to
    // the normal move selection rather than looping orb / seal / pillars.
    if(opening&&!wristBroken&&(opening.reason==='counter'||opening.reason==='thunder')){
      const reply=opening.reason==='thunder'||hp<=maxHP*.5?'pillars':'seal';
      if(!lastUse.has(reply))return reply;
    }
    // Preserve the first pillar lesson after thunder. A broken arm instead
    // leads directly into the tide. Either route leaves at least two ordinary
    // moves after a ritual and no stray wave or bead during the next one.
    const previousRite=Math.max(lastUse.get('bloodTide')??-Infinity,lastUse.get('clasp')??-Infinity);
    const unsafeRitual=(duel&&(sequence===1||sequence-previousRite<3))||activeHazards()||time-lastRitualEnd<7;
    if(duel&&nextRite){
      if(!unsafeRitual)return nextRite;
      // Do not queue another lingering hazard while waiting for the last
      // wave to clear. A short ground pattern gives the island time to empty.
      if(sequence-previousRite>=3&&skill!=='pillars')return 'pillars';
    }
    let choices=skillNames.filter(name=>name!==skill && !(wristBroken&&name==='seal') && !(isRitual(name)&&unsafeRitual) &&
      !(name==='sweep'&&(time<sweepReady||fires.length>=4)));
    // Prefer unseen moves. After that the oldest eventually becomes compulsory,
    // while two consecutive attacks and the opening still vary between attempts.
    const oldest=Math.min(...choices.map(n=>lastUse.get(n)??-Infinity));
    if(sequence-oldest>=7)choices=choices.filter(n=>(lastUse.get(n)??-Infinity)===oldest);
    else if(choices.length>1)choices=choices.filter(n=>sequence-(lastUse.get(n)??-Infinity)>=2);
    if(duel&&hp<=maxHP*.5&&castPosition){
      // Catch a moving player with a tracking seal. Force a stationary
      // caster to leave their position. Neither changes the dodge deadline.
      const punish=distance(player,castPosition)>4?(wristBroken?'orb':'seal'):'pillars';
      if(choices.includes(punish))return punish;
    }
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
  function forwardSeed(roll,reach){
    const aim=Math.atan2(core.z-player.z,core.x-player.x);
    const side=roll<.5?-1:1;
    const skew=side*(18+42*Math.abs(roll-.5))*Math.PI/180;
    const inward=Math.atan2(layout.center.z-player.z,layout.center.x-player.x);
    // Prefer an oblique path towards the spirit. Try its mirror, then wider
    // arcs at a cliff before finally favouring a safe route towards the hub.
    for(const a of [aim+skew,aim-skew,aim,aim+side,aim-side,aim+1.5*side,aim-1.5*side,inward]){
      const at={x:player.x+Math.cos(a)*reach,z:player.z+Math.sin(a)*reach};
      const ground=safeGround(layout,at);
      if(distance(at,ground)<1e-6)return ground;
    }
  }
  function spawnTide() {
    const roll=random(),angle=roll*Math.PI*2,reach=13+random()*4;
    let seed=duel?forwardSeed(roll,reach):null;
    if(!seed)for(let j=0;j<12;j++){
      const a=angle+2.4*j;
      const candidate=safeGround(layout,{x:player.x+Math.cos(a)*reach,z:player.z+Math.sin(a)*reach});
      if(!seed||Math.abs(distance(player,candidate)-reach)<Math.abs(distance(player,seed)-reach))seed=candidate;
      if(Math.abs(distance(player,candidate)-reach)<1)break;
    }
    tide={key:keyFor('bloodTide',0),seed:{...seed,y:0,radius:3.25},absorbed:false,held:0};
  }
  function beginCast() {
    surge=null;
    sequence++;
    skill = sequence===0 && isRitual(openingSkill) ? openingSkill : chooseSkill();
    if(opening){opening=lastReturn=null;counterChain=0;}
    castPosition=position(player);
    cadence=cadences[realm];
    riteString=null;
    lastUse.set(skill,sequence);
    if(duel&&isRitual(skill)){
      const other=skill==='clasp'?'bloodTide':'clasp';
      nextRite=lastUse.has(other)?null:other;
    }
    castStart = time;
    marks = [];
    clasp=tide=combo=null;
    let windup=moves[skill].windup;
    wrist=null;
    if (skill==='seal') {
      addMark('seal',0,0);
      if(duel)wrist={key:keyFor('wrist',0),stage:'trace',element:null,
        rune:{x:player.x,y:0,z:player.z},radius:runeRadius,
        point:heel(marks[0]),locked:false,aligned:true};
    }
    if (skill==='pillars') addMark('pillar',0,0);
    if (skill==='orb') {
      const allowFollow=!duel||sequence>0&&!activeHazards();
      addOrbs();
      if(allowFollow&&((duel&&hp<=maxHP*.5)||orbSinceCombo>=1||random()<.52)){combo={skill:'pillars'};orbSinceCombo=0;}
      else orbSinceCombo++;
      if(duel&&combo){
        // The combo's last pillar lands on launch, not on the parry beat.
        addMark('pillar',0,0);
        combo.delay=realm==='last'?pillarSpacing:0;
        windup+=combo.delay;
        for(const o of orbs)o.launchAt+=combo.delay;
      }
    }
    if(skill==='clasp')windup=spawnClasp();
    if(skill==='bloodTide')spawnTide();
    enter('windup',windup);
  }
  const inShelter = () => distance(player,tide.seed)<=tide.seed.radius && Math.abs(player.y-tide.seed.y)<3.5;
  function chargeWard(step){
    // A short continuous hold earns a safe, faster resolution. Anyone
    // arriving at the last moment still has the full original deadline.
    if(tide.held<wardHold){
      tide.held=inShelter()?Math.min(wardHold,tide.held+step):0;
      if(tide.held>=wardHold)tide.absorbed=true;
    }
    if(tide.returnHit!=null){
      // Only the water animation changes speed. The combat clock, the
      // remaining sword cuts and the eventual pursuit keep real time.
      elapsed=Math.min(duration,elapsed+step*(tideRate()-1));
    }else if(tide.absorbed&&phase==='windup'&&elapsed<tideRise){
      elapsed+=Math.min(tideRise-elapsed,step*3.4);
    }
  }
  function tideRate(){
    return phase==='windup'?tide.crestRate:Math.max(1,duration/returnEbb);
  }
  function untilTideOpening(){
    if(tide.returnHit==null)return null;
    return Math.max(0,duration-elapsed)/tideRate()+(phase==='windup'?returnEbb:0);
  }
  function nextPhase(hurt) {
    switch (phase) {
      case 'forming': case 'recover': case 'exposed': beginCast(); break;
      case 'windup':
        if (skill==='sweep') plantFires();
        if(clasp){
          clasp.stage='burst';clasp.closure=1;
          hurt(63,layout.center,'clasp',{knockdown:true,bypassDodge:true});
        }
        if(tide){
          tide.absorbed=tide.absorbed||inShelter();
          if(!tide.absorbed)hurt(10000,layout.center,'bloodTide',{fatal:true,bypassDodge:true});
        }
        // Keep every pillar's full warning, including the extra late strike.
        enter('active',moves[skill].active+(skill==='pillars'?(cadence.pillars-3)*pillarSpacing:0));
        break;
      case 'active':
        if(surge){
          enter('recover',surge.start+surgeImpact+(surge.group.length-1)*surgeSpacing+surgePunish+.2-time);
          break;
        }
        if(wrist){
          if(wrist.stage==='windup'){
            wrist.stage='sweep';
            enter('active',sweepSeconds);
          }else{
            wrist.stage='recover';
            wrist.element=null;
            enter('recover',wristBroken?wristRecovery:moves.seal.recovery);
          }
          break;
        }
        if(isRitual(skill))lastRitualEnd=time;
        if(duel&&tide?.returnAt!=null){
          // Shelter must survive through the actual wave. A counter released
          // in the last frame still gets its full opening after arrival.
          const {returnHit,arrival}=tide;
          tide=null;
          if(returnHit!=null)expose('bloodTide',riteOpening);
          else enter('recover',Math.max(moves.bloodTide.recovery,arrival-time+.02));
          break;
        }
        clasp=tide=combo=null;
        enter('recover',moves[skill].recovery*(isRitual(skill)?1:cadence.recovery));
        if(duel&&skill==='orb'&&sequence>0){
          // Let the final bead travel before painting a new tracking mark.
          for(const orb of orbs)if(orb.stage==='flying')duration=Math.max(duration,orb.launchAt+orb.flight-.40-time);
        }
        break;
      case 'dying': enter('dead',0); break;
    }
  }
  function launchSpark(spark){
    spark.stage='seeking';
    spark.flightStart=time;
    spark.flightTime=Math.min(1.2,Math.max(.48,distance(spark,core)/80));
  }
  function updateSparks() {
    if(!clasp || clasp.stage!=='closing')return;
    // Establish the threat early, then leave room for the full traversal.
    // The palms never meet before the original deadline, even on a long route.
    const t=clamp01(elapsed/duration);
    clasp.closure=duel?t+.42*(1-t)*(1-Math.exp(-elapsed*.72)):t;
    for(const spark of clasp.sparks){
      if(spark.stage==='ground' && distance(player,spark)<=1.5 && Math.abs(player.y+.85-spark.y)<2.1){
        if(duel)clasp.touched=true;
        launchSpark(spark);
      }
      if(spark.stage!=='seeking')continue;
      spark.to=position(core);
      spark.progress=clamp01((time-spark.flightStart)/spark.flightTime);
      Object.assign(spark,mix(spark.from,spark.to,spark.progress));
      spark.y+=Math.sin(Math.PI*spark.progress)*6;
      if(spark.progress>=1){
        spark.stage='hit';clasp.landed++;
        if(duel){
          clasp.pulseAt=time;clasp.lastKey=spark.key;
          const final=clasp.landed===clasp.total;
          bossDamage('spark',spark,final?16:8,final?'sparkBreak':'sparkLink');
          if(!hp)return;
        }
      }
    }
    if(clasp.landed===clasp.total){
      clasp.stage='broken';
      if(duel){
        lastRitualEnd=time;
        expose('clasp',riteOpening);
        return;
      }
      bossDamage('spark',clasp.sparks[0]);
      if(hp>0)enter('active',moves.clasp.active);
    }
  }

  // The palm's local heel lies .75 damage radii behind the ground mark.
  function heel(m){return {x:m.x,y:.8,z:m.z-1.72};}
  function advanceSweep(hurt){
    const path=wrist.sweep;
    wrist.point=mix(path.from,path.to,sweepTravel(clamp01(elapsed/duration)));
    if(!wrist.spent&&distance(player,wrist.point)<=path.radius&&player.y<=.65){
      wrist.spent=true;
      hurt(16,wrist.point,'wristSweep');
    }
  }
  function updateMarks(hurt) {
    if (phase!=='active' && phase!=='windup') return;
    const t = time-castStart;
    if (skill==='pillars' || combo?.skill==='pillars') {
      const offsets=combo?(duel?(combo.delay?[0,pillarSpacing]:[0]):[2.1,4.4]):[0,pillarSpacing,pillarSpacing*2];
      if(!combo&&cadence.pillars===4)offsets.push(pillarSpacing*3);
      while (marks.length<offsets.length && t+1e-8>=offsets[marks.length]) {
        addMark('pillar',marks.length,offsets[marks.length]);
      }
    }
    for (const mark of marks) {
      if(mark.hit)continue;
      if(mark.kind==='seal'&&phase==='windup'&&!mark.locked){
        mark.x=player.x;mark.z=player.z;
        if(duel&&t+1e-8>=mark.hitAt-sealCommit)mark.locked=true;
        if(wrist){
          wrist.locked=!!mark.locked;
          wrist.aligned=distance(mark,wrist.rune)<=wrist.radius;
          wrist.point=heel(mark);
        }
      }
      if(t+1e-8<mark.hitAt)continue;
      mark.hit=true;
      impacts.push({key:mark.key,kind:mark.kind,x:mark.x,z:mark.z,radius:mark.radius,at:time});
      const inside=distance(player,mark)<=mark.radius+(duel?0:.20);
      if(inside)hurt(mark.kind==='seal'?19:10,mark,mark.kind==='seal'?'seal':'pillars');
      // Invulnerability can save the player from the impact. Only clearing
      // the actual footprint after luring the hand onto the rune traps it.
      if(mark.kind==='seal'&&wrist){
        if(wrist.aligned&&!inside){
          marks=[];
          wrist.stage='bound';
          enter('active',wristWindow);
        }else wrist=null;
      }
    }
  }
  // A lit stone telegraphs the next crossing. Its launch compensates for
  // distance until release, then the front moves freely at 22 metres/sec.
  function surgeArrival(){
    return surge.start+surgeImpact+surge.index*surgeSpacing;
  }
  function surgeTravel(fire){
    const gap=distance(player,fire.to)-wavePadding;
    return Math.max(0,Math.min(surgeReach,gap))/waveSpeed;
  }
  function updateSurge(step,hurt){
    if(surge?.stage==='charge'){
      const fire=surge.group[surge.index];
      if(fire.stage==='charging'&&time+surgeTravel(fire)>=surgeArrival()-1e-8){
        fire.stage='exposed';
        fire.wavesFired=1;
        const wave={key:fire.key+'/0',x:fire.x,z:fire.z,radius:0,width:waveWidth,maxRadius:surgeReach/.9,passed:false};
        waves.push(wave);
        surge.wave=wave;
        surge.stage='wave';
      }
    }
    for(const wave of waves){
      wave.radius+=waveSpeed*step;
      if(wave.passed)continue;
      const gap=distance(player,wave)-wavePadding;
      if(gap>wave.radius&&wave.radius<surgeReach)continue;
      wave.passed=true;
      if(gap<=surgeReach&&player.y<=.65)hurt(10,wave,'sweep');
      if(surge?.wave!==wave)continue;
      if(surge.index+1<surge.group.length){
        surge.index++;
        surge.stage='charge';
        surge.chargeAt=time;
        surge.wave=null;
      }else{
        surge.stage='punish';
        surge.until=time+surgePunish;
        duration=elapsed+surgePunish;
        for(const fire of surge.group)fire.expires=surge.until+1.25;
      }
    }
    waves=waves.filter(w=>w.radius<w.maxRadius);
    fires=fires.filter(f=>f.expires==null||f.expires>time);
  }
  function updateFires(step,hurt) {
    if(!fires.length&&!waves.length)return;
    for (const fire of fires) {
      if(fire.stage==='flying') {
        const p=clamp01((time-fire.born)/(fire.landAt-fire.born));
        Object.assign(fire,mix(fire.from,fire.to,p));
        fire.y+=Math.sin(Math.PI*p)*2.3;
        if(p>=1){
          if(duel)Object.assign(fire,fire.to);
          fire.stage=fire.disarmed?'exposed':'charging';
          if(duel&&fire.disarmed)fire.expires=time+emberLife;
        }
      }
      if(duel)continue;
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
    if(duel)return updateSurge(step,hurt);
    for (const wave of waves) {
      const old = wave.radius;
      wave.radius += waveSpeed*step;
      const range = distance(player,wave);
      if (!wave.spent && range>=old-wavePadding && range<=wave.radius+wavePadding && player.y<=.65) {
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
      // Close the distance briskly, then linger in actual parry range.
      // A missed bead accelerates through the player instead of floating
      // behind them for another second.
      orb.brake=Math.max(0,length-3.6);
      orb.contact=length;
      orb.total=length+13;
      orb.flight=orb.brake/38+(length-orb.brake)/approachSpeed+13/32;
    }
    orb.stage='flying';
  }
  function flightProgress(orb) {
    const age=time-orb.launchAt;
    if(!duel)return clamp01(age/orb.flight);
    const fast=Math.min(age,orb.brake/38);
    const slow=Math.min(age-fast,(orb.contact-orb.brake)/approachSpeed);
    return clamp01((fast*38+slow*approachSpeed+(age-fast-slow)*32)/orb.total);
  }
  function canCounter(orb) {
    if(orb.stage!=='flying' || distance(orb,player)>counterRange) return false;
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
          // Count impacts, never presses. An unreturned bead in between
          // breaks the pair, even if it missed the player completely.
          if(duel){
            counterChain=lastReturn?.volley===orb.volley&&lastReturn.i+1===orb.i?2:1;
            lastReturn={volley:orb.volley,i:orb.i};
          }
          bossDamage('orb',orb,feedbackDamage.orb,counterChain===2?'counter':null);
          if(hp===0)return;
          if(counterChain===2){expose('counter',2.5);return;}
        }
      }
    }
    orbs=orbs.filter(o=>o.stage!=='spent');
    if(!opening&&counterChain&&!orbs.some(o=>o.volley===lastReturn.volley&&o.i===lastReturn.i+1)){
      counterChain=0;lastReturn=null;
    }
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
  function surgeState(embers){
    if(!surge)return null;
    const {stage,index,group,wave}=surge;
    const fire=group[index];
    let target=null,nearest=Infinity;
    for(const e of embers){
      if(e.stage!=='exposed')continue;
      const d=distance(player,e);
      if(d<nearest){target=e;nearest=d;}
    }
    const d=distance(player,fire.to),gap=d-wavePadding;
    // Closing speed, not distance alone, determines whether the crest will
    // catch a sprinting player before they land. Never steer a launched wave.
    const radial=((player.x-fire.to.x)*moveX+(player.z-fire.to.z)*moveZ)/Math.max(.01,d);
    const due=Math.max(0,surgeArrival()-time);
    const wait=stage==='charge'?Math.min(due,Math.max(0,(due*waveSpeed-gap)/(waveSpeed+radial))):0;
    const travel=(gap+wait*radial-(wave?.radius??0))/(waveSpeed-radial);
    const eta=stage==='punish'?null:Math.min(due+surgeReach/waveSpeed,wait+Math.max(0,travel));
    const inRange=gap<=surgeReach;
    return {stage,index:index+1,total:group.length,fireKey:fire.key,point:position(fire.to),
      eta,inRange,jumpNow:inRange&&eta!=null&&eta>=.16&&eta<=.41,
      remaining:stage==='punish'?Math.max(0,surge.until-time):0,window:surgePunish,
      target,targetDistance:target?nearest:null,
      canQ:nearest<=(counterRange===counterRadius?12.86:6.31),
      canE:nearest<=(counterRange===counterRadius?10.36:8.31)};
  }
  function getState() {
    const t = time-castStart;
    const circles = [];
    if(phase==='windup' || phase==='active')for(const m of marks) {
      const warning=t<m.hitAt-1e-8;
      if(t+1e-8<m.warnAt || t>m.hitAt+.57)continue;
      circles.push({key:m.key,kind:m.kind,x:m.x,z:m.z,radius:m.radius,status:warning?'warn':'impact',
        locked:m.kind!=='seal'||phase!=='windup'||!!m.locked,
        progress:clamp01(warning?(t-m.warnAt)/(m.hitAt-m.warnAt):(t-m.hitAt)/.57)});
    }
    const embers = fires.map(f=>{
      let progress=1;
      if(f.stage==='flying')progress=clamp01((time-f.born)/(f.landAt-f.born));
      else if(f.stage!=='exposed'&&duel){
        const selected=surge?.group[surge.index]===f;
        const at=selected?Math.max(f.landAt,surge.chargeAt):0;
        progress=selected?clamp01((time-at)/Math.max(.01,surgeArrival()-surgeTravel(f)-at)):0;
      }else if(f.stage!=='exposed')progress=clamp01((time-f.chargeStart)/(f.nextWave-f.chargeStart));
      return {...position(f),key:f.key,stage:f.stage,shielded:f.stage!=='exposed',progress,from:f.from,to:f.to,
        ...(duel?{order:f.order}:{}),
        hp:f.hp,maxHP:fireHP,wavesFired:f.wavesFired};
    });
    const rings=waves.map(({key,x,z,radius,width,maxRadius,passed})=>({key,x,z,radius,width,maxRadius,progress:radius/maxRadius,
      ...(duel?{passed}:{})}));
    const beads=orbs.map(o=>{
      let progress;
      if(o.stage==='returning')progress=(time-o.returnAt)/o.flight;
      else if(o.stage==='flying')progress=flightProgress(o);
      else if(o.stage==='ready')progress=1-clamp01((o.launchAt-time)/.6);
      else progress=(time-o.born)/(.78+o.i*.10);
      const aim=o.stage==='forming'||o.stage==='ready'?{...player,y:player.y+.96}:o.to;
      return {...position(o),key:o.key,index:o.i,launchIn:o.launchAt-time,stage:o.stage,from:o.from,to:aim,progress:clamp01(progress)};
    });
    const exposed=targets();
    const progress=duration?clamp01(elapsed/duration):1;
    const palms=clasp && {key:clasp.key,stage:clasp.stage,age:elapsed,castAge:t,progress,closure:clasp.closure,
      landed:clasp.landed,total:clasp.total,sparks:clasp.sparks.map(s=>({...position(s),key:s.key,stage:s.stage,
        progress:s.progress,from:s.from,to:s.to})),addSpawns:clasp.addSpawns};
    if(duel&&palms){
      const link=linkTarget();
      palms.linkTarget=link?palms.sparks.find(s=>s.key===link.key):null;
      palms.lastKey=clasp.lastKey??null;
      palms.pulseAge=clasp.pulseAt==null?-1:time-clasp.pulseAt;
    }
    let bloodTide=null;
    if(tide){
      const impact=phase==='active',rising=elapsed<tideRise;
      const age=impact||rising?elapsed:elapsed-tideRise;
      const seconds=impact?duration:rising?tideRise:moves.bloodTide.windup-tideRise;
      bloodTide={key:tide.key,stage:impact?'impact':rising?'rising':'breaking',age,castAge:t,progress:clamp01(age/seconds),
        seed:tide.seed,sheltered:tide.absorbed||(!impact&&inShelter()),absorbed:tide.absorbed,
        ...(duel?{hold:tide.held/wardHold,primed:tideReady(),countered:tide.returnAt!=null,
          opensIn:untilTideOpening(),returnAge:tide.returnAt==null?-1:time-tide.returnAt,
          returnImpactAge:tide.returnHit==null?-1:time-tide.returnHit}:{})};
    }
    const arts=flights.map(shot=>({...shot,age:time-shot.at,progress:clamp01((time-shot.at)/shot.duration)}));
    const tracing=wrist?.stage==='trace';
    const age=tracing?t:elapsed,span=tracing?moves.seal.windup+sealDrop:duration;
    const wristView=wrist&&{...wrist,age,duration:span,progress:clamp01(age/span),
      broken:wristBroken,wet:!!wrist.element,near:nearWrist()};
    return {hp,maxHP,phase,skill,progress,elapsed,duration,time,sequence,origin:core,clasp:palms,bloodTide,combo,arts,
      ...(duel?{opening:opening&&{...opening,duration,remaining:duration-elapsed},counterChain,stagger,wrist:wristView,wristBroken,
        player:position(player),realm,realmAge:time-realmStart,surge:surgeState(embers),
        comboMark:mark&&{kind:mark.kind,duration:markLife,remaining:mark.until-time},enraged:hp>0&&hp<=maxHP*.5}:{}),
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
      const broke=surge?.group.includes(fire);
      fires=fires.filter(f=>broke?!surge.group.includes(f):f!==fire);
      if(broke)flights=flights.filter(shot=>!shot.emberKey||shot.hit);
      bossDamage('ember',fire,feedbackDamage.ember,broke?'emberBreak':null);
      if(hp>0&&broke)expose('ember',1.8);
    }
    return damage;
  }

  function update(dt, input) {
    const end={x:input.x,y:input.y??0,z:input.z,invulnerable:!!input.invulnerable};
    if(input.core)core=position(input.core);
    if(input.palm)palm=position(input.palm);
    if(duel)counterRange=input.counterRange===counterRadius?counterRadius:2.55;
    const start=player;
    const total=Number.isFinite(dt)?Math.max(0,dt):0;
    if(duel&&total>0){
      const span=Math.max(total,distance(end,start)/7.5);
      moveX=(end.x-start.x)/span;
      moveZ=(end.z-start.z)/span;
    }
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
      if(mark&&time>=mark.until)mark=null;
      if(stagger>0){
        const held=Math.min(step,stagger);
        stagger-=held;
        elapsed-=held;castStart+=held;
        for(const o of orbs)if(o.stage==='ready'||o.stage==='forming')o.launchAt+=held;
      }
      flash=Math.max(0,flash-step*2.8);
      player={...mix(start,end,advanced/total),invulnerable:end.invulnerable};
      const before=phase;
      if(phase!=='dying') {
        if(duel&&tide&&(phase==='windup'||tide.absorbed))chargeWard(step);
        updateMarks(hurt);
        if(wrist?.stage==='sweep')advanceSweep(hurt);
        updateFires(step,hurt);
        updateOrbs(hurt);
        updateSparks();
        if(hp>0&&flights.length)updateArts();
      }else if(duel&&flights.length)flights=flights.filter(shot=>time-shot.at<shot.duration+.51);
      impacts=impacts.filter(m=>time-m.at<(m.kind==='seal'?6:1.15));
      if(phase===before && elapsed>=duration-1e-8)nextPhase(hurt);
    }
    player=end;
    return {state:getState(),hits};
  }
  reset();
  return {getState,update,strike,reset,aimedAtHeart,releaseArt};
}

