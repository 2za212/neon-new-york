import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnemyAI, containsEnemyAttack,createEnemyAttackCoordinator} from './ai.js';
import {enemyDefinitions,getDungeonEnemyDefinition} from './definitions.js';
import {createStatusSet} from './status.js';

const dt=1/60;
function setup(type='CyberRat',extra={}){
  const events=[],player={position:{x:0,y:0,z:3},hp:10000,maxHP:100};
  let clear=true,agents=[];
  const agent=createEnemyAI({type,id:'test',position:{x:0,y:0,z:0},player,
    world:{hasLOS:()=>clear,move:p=>p},allies:()=>agents,
    events:e=>{events.push(e);if(e.type==='damage')player.hp=Math.max(0,player.hp-e.amount);},...extra});
  agents=[agent];
  const step=(n=1)=>{for(let i=0;i<n;i++)agent.update(dt);};
  const advance=seconds=>step(Math.ceil(seconds/dt));
  const until=(predicate,limit=1800)=>{for(let i=0;i<limit;i++){if(predicate(agent.getState()))return;step();}assert.fail('Expected state was not reached.');};
  return {agent,events,player,step,advance,until,setLOS:v=>clear=v,setAllies:a=>agents=a};
}
const only=(type,kind)=>({...enemyDefinitions[type],attacks:enemyDefinitions[type].attacks.filter(a=>a.kind===kind)});

test('locked cone, line and circle use the same safe-inner and height geometry as the UE prototype',()=>{
  const origin={x:0,y:0,z:0},facing={x:0,y:0,z:1};
  assert.equal(containsEnemyAttack({shape:'cone',range:4,angle:60,innerRadius:1},origin,facing,{x:0,y:0,z:.5}),false);
  assert.equal(containsEnemyAttack({shape:'cone',range:4,angle:60},origin,facing,{x:3,y:0,z:1}),false);
  assert.equal(containsEnemyAttack({shape:'line',range:4,width:.7},origin,facing,{x:.5,y:0,z:3}),true);
  assert.equal(containsEnemyAttack({shape:'circle',range:4},origin,facing,{x:0,y:1.8,z:1}),false);
});

test('detection respects cover and a pounce retains its telegraph origin and direction',()=>{
  const {agent,player,setLOS,step,until}=setup();setLOS(false);step(60);assert.equal(agent.getState().state,'Idle');
  setLOS(true);until(s=>s.state==='Windup');const warning=agent.getState().telegraph;
  player.position.x=5;until(s=>s.state==='Active');
  assert.deepEqual(agent.getState().telegraph.origin,warning.origin);
  assert.deepEqual(agent.getState().telegraph.direction,warning.direction);
  assert.equal(player.hp,10000);
});

test('dungeon settlement clears an enemy windup and releases its attack slot',()=>{
  const released=[];
  const {agent,until}=setup('CyberRat',{definition:getDungeonEnemyDefinition('CyberRat'),dungeon:true,
    requestAttackSlot:()=>true,releaseAttackSlot:(_,reason)=>released.push(reason)});
  agent.alertToTarget();until(s=>s.state==='Windup');
  assert.ok(agent.getState().telegraph);
  agent.standDown();
  const state=agent.getState();
  assert.equal(state.state,'Idle');assert.equal(state.target,false);
  assert.equal(state.telegraph,null);assert.equal(state.skill,null);
  assert.equal(state.animationRole,'Idle');assert.ok(released.includes('idle'));
});

test('each rat pounce hits once and a second claw hit applies bleeding',()=>{
  const {agent,events,until,advance}=setup('CyberRat',{definition:only('CyberRat','ClawPounce')});
  until(()=>events.filter(e=>e.type==='damage').length===1);advance(.2);
  assert.equal(events.filter(e=>e.type==='damage').length,1);
  until(()=>events.filter(e=>e.type==='damage').length===2);
  const hit=events.filter(e=>e.type==='damage')[1];assert.ok(hit.statuses.some(s=>s.id==='Bleeding'));
  assert.equal(agent.getState().skill,'ClawPounce');
});

test('patrol burst emits three independently deduplicated damage pulses and reloads',()=>{
  const {agent,events,until,advance}=setup('Patrol',{definition:only('Patrol','BurstShot')});
  agent.alertToTarget();until(s=>s.state==='Active');advance(.72);
  const hits=events.filter(e=>e.type==='damage');assert.equal(hits.length,3);
  assert.ok(hits.every(e=>e.amount===9&&e.statuses[0].id==='Slow'));
  assert.equal(agent.getState().state,'Recovery');advance(.7);
  assert.equal(events.filter(e=>e.type==='damage').length,3);
});

test('an interruptible acid windup enters recovery and produces no attack damage',()=>{
  const {agent,events,until,advance}=setup('CyberRat',{definition:only('CyberRat','AcidSpit')});
  until(s=>s.state==='Windup');assert.equal(agent.tryInterrupt(),true);
  assert.equal(agent.getState().state,'Recovery');advance(.5);
  assert.equal(events.filter(e=>e.type==='damage').length,0);
  assert.equal(agent.getState().animationRole,'Hit');
});

test('the siphon warning in the practice arena uses the actual hold duration',()=>{
  const definition={...only('Overseer','Siphon'),siphonDuration:1.15};
  const {agent,until}=setup('Overseer',{definition});
  agent.alertToTarget();until(state=>state.state==='Active');
  const {telegraph}=agent.getState();
  assert.equal(telegraph.total,definition.siphonDuration);
  assert.ok(Math.abs(telegraph.total-telegraph.remaining)<1e-6);
});

test('executioner ablative armor precedes the one-time three-second exposed-core restart',()=>{
  const {agent,step,advance}=setup('Executioner');
  assert.ok(Math.abs(agent.receiveDamage(100)-15)<1e-8);assert.ok(Math.abs(agent.getState().armor-85)<1e-8);
  agent.receiveDamage(220,{bypassArmor:true});step();
  assert.equal(agent.getState().state,'ArmorRestart');assert.equal(agent.getState().armorReduction,0);
  assert.equal(agent.getState().armor,100);assert.equal(agent.receiveDamage(10),10);
  advance(2.9);assert.equal(agent.getState().state,'ArmorRestart');advance(.2);
  assert.notEqual(agent.getState().state,'ArmorRestart');assert.equal(agent.getState().coreExposed,true);
});

test('hook hold releases after five presses or executes for half maximum HP after two seconds',()=>{
  for(const escape of [true,false]){
    const {agent,events,until,advance}=setup('Executioner',{definition:only('Executioner','ExecutionHook')});
    until(s=>s.state==='GrabHold');assert.ok(events.some(e=>e.type==='status'&&e.status.id==='Grabbed'));
    if(escape)for(let i=0;i<5;i++)agent.registerEscapePress();else advance(2.1);
    assert.notEqual(agent.getState().state,'GrabHold');
    assert.ok(events.some(e=>e.type==='remove-status'&&e.status==='Grabbed'));
    assert.equal(events.filter(e=>e.type==='damage'&&e.bypassArmor).reduce((v,e)=>v+e.amount,0),escape?0:50);
  }
});

test('dodging a hook rejects its grab before entering the hold state',()=>{
  const {agent,player,events,until}=setup('Executioner',{definition:only('Executioner','ExecutionHook')});
  player.isInvulnerable=()=>true;until(s=>s.state==='Recovery');
  assert.equal(events.some(e=>e.type==='status'&&e.status.id==='Grabbed'),false);
  assert.equal(events.some(e=>e.type==='state'&&e.state==='GrabHold'),false);
  assert.equal(agent.getState().escapePresses,0);
});

test('patrol reinforcements arrive five seconds after a completed call and cannot recurse',()=>{
  const {agent,events,until,advance}=setup('Patrol',{definition:only('Patrol','Reinforce')});agent.alertToTarget();
  until(s=>s.state==='Active');advance(4.9);assert.equal(events.filter(e=>e.type==='reinforcement').length,0);
  advance(.2);const summons=events.filter(e=>e.type==='reinforcement');assert.equal(summons.length,1);assert.equal(summons[0].count,2);
  advance(40);assert.equal(events.filter(e=>e.type==='reinforcement').length,1);
});

test('a lateral escape breaks siphon and creates two seconds of unarmored recovery',()=>{
  const {agent,player,events,until,step}=setup('Overseer',{definition:only('Overseer','Siphon')});
  until(s=>s.state==='Active');step();assert.ok(events.some(e=>e.type==='drain'));
  player.position.x=2;step();assert.equal(agent.getState().state,'Recovery');
  assert.equal(agent.getState().armorReduction,0);assert.ok(agent.getState().remaining>1.9);
});

test('overseer thirty-percent threshold starts an eight-second covered explosion and death cancels it',()=>{
  for(const cancel of [false,true]){
    const {agent,events,setLOS,advance,step}=setup('Overseer');agent.receiveDamage(360,{bypassArmor:true});step();
    assert.ok(agent.getState().explosionRemaining>7.9);
    if(cancel)agent.receiveDamage(1000,{bypassArmor:true});else setLOS(false);
    advance(8.1);
    assert.equal(agent.getState().state,'Dead');
    assert.equal(events.some(e=>e.type==='scenario'&&e.name==='FurnaceExploded'),!cancel);
    if(!cancel)assert.ok(events.some(e=>e.type==='damage'&&e.amount===12));
  }
});

test('mutant persistent regeneration can be disabled for fifteen seconds',()=>{
  const {agent,events,advance}=setup('RampantMutant');agent.receiveDamage(50,{bypassArmor:true});
  advance(1);assert.ok(agent.getState().hp>50);assert.ok(events.some(e=>e.type==='damage'&&e.skill==='RegenerationField'));
  agent.disableBeam();assert.ok(agent.getState().beamDisabledRemaining>14.9);
  const hp=agent.getState().hp;advance(1);assert.equal(agent.getState().hp,hp);
  assert.equal(agent.getState().fields.some(f=>f.kind==='regeneration'),false);
});

test('a forced mutant chain explosion propagates to a nearby ally and kills its owner',()=>{
  const a=setup('RampantMutant'),b=setup('RampantMutant',{ownsRegenerationField:false});
  b.agent.position.x=3;a.setAllies([a.agent,b.agent]);b.setAllies([a.agent,b.agent]);
  a.agent.startForcedChainExplosion();a.advance(2.2);
  assert.equal(a.agent.getState().state,'Dead');assert.equal(b.agent.getState().skill,'ChainExplosion');
  assert.equal(b.agent.getState().state,'Windup');
});

test('divine avatar is invulnerable and sends a protection event before a zero-damage execution',()=>{
  const {agent,events,until,advance}=setup('DivineAvatar');assert.equal(agent.receiveDamage(9999),0);
  until(s=>s.state==='Windup');advance(1.85);
  assert.ok(events.some(e=>e.type==='grant-invulnerability'));
  assert.ok(events.some(e=>e.type==='status'&&e.status.id==='DivineSuppression'));
  advance(.3);assert.ok(events.some(e=>e.type==='scenario'&&e.name==='DivineExecutionProtected_ZeroDamage'));
  assert.equal(events.filter(e=>e.type==='damage').length,0);
});

test('friendly NPC interaction is static and dead enemies reject future damage',()=>{
  const friendly=setup('OldZhuo');friendly.advance(4);assert.equal(friendly.agent.getState().state,'Idle');
  assert.equal(friendly.agent.interact(),true);assert.ok(friendly.events.some(e=>e.type==='interaction'));
  friendly.advance(.5);assert.equal(friendly.agent.getState().animationRole,'Interact');
  friendly.advance(.6);assert.equal(friendly.agent.getState().animationRole,'Idle');
  const enemy=setup();enemy.agent.receiveDamage(1000,{bypassArmor:true});assert.equal(enemy.agent.getState().state,'Dead');
  assert.equal(enemy.agent.receiveDamage(10),0);enemy.advance(1);assert.equal(enemy.agent.getState().animationRole,'Death');
});

test('status refreshes keep the strongest movement reduction and DOT bypasses armor',()=>{
  const set=createStatusSet(),ticks=[];set.add('Slow',1,.8);set.add('Slow',2,.5);set.add('Bleeding',.5,1,3);
  assert.equal(set.movementMultiplier(),.5);set.tick(1,(amount)=>ticks.push(amount));assert.deepEqual(ticks,[1.5]);
  set.add('Grabbed',1,0);assert.equal(set.movementMultiplier(),0);assert.equal(set.abilitiesBlocked(),true);
  set.add('Tinnitus',1);assert.equal(set.dodgeWindowMultiplier(),.5);set.tick(2);
  assert.equal(set.movementMultiplier(),1);assert.equal(set.snapshot().length,0);
});

const dungeonOnly=(type,kind)=>{
  const definition=getDungeonEnemyDefinition(type);
  return {...definition,attacks:definition.attacks.filter(a=>a.kind===kind)};
};
const freeMovement={hasLOS:()=>true,move(p,dx,dz){p.x+=dx;p.z+=dz;return p;}};

test('dungeon tuning is opt-in, trash takes at most three normal punches, and patrol summons need explicit opt-in',()=>{
  for(const id of ['CyberRat','Patrol'])assert.ok(Math.ceil(getDungeonEnemyDefinition(id).maxHP/12)<=3);
  assert.equal(enemyDefinitions.CyberRat.maxHP,90);assert.equal(enemyDefinitions.Patrol.maxHP,140);
  assert.equal(enemyDefinitions.Patrol.attacks.some(a=>a.kind==='Reinforce'),true);
  const patrol=getDungeonEnemyDefinition('Patrol');
  assert.equal(patrol.maxReinforcements,0);assert.equal(patrol.attacks.some(a=>a.kind==='Reinforce'),false);
  assert.equal(getDungeonEnemyDefinition('Patrol',{allowReinforcements:true}).maxReinforcements,2);
  patrol.attacks[0].damage=999;
  assert.equal(getDungeonEnemyDefinition('Patrol').attacks[0].damage,4);
  assert.equal(getDungeonEnemyDefinition('Overseer').maxHP,120);
  assert.throws(()=>getDungeonEnemyDefinition('DivineAvatar'),/Unsupported dungeon enemy/);
});

test('dungeon patrol chooses its claw up close and its fixed-lane burst at range without reinforcements',()=>{
  for(const [range,kind] of [[1.5,'StunBaton'],[6,'BurstShot']]){
    const run=setup('Patrol',{definition:getDungeonEnemyDefinition('Patrol')});
    run.player.position.z=range;run.agent.alertToTarget();run.until(s=>s.state==='Windup');
    assert.equal(run.agent.getState().skill,kind);
    assert.ok(run.agent.getState().telegraph.total>=.9);
    run.advance(35);assert.equal(run.events.some(e=>e.type==='reinforcement'),false);
  }
});

test('dungeon heavy prefers stomp nearby, siphon farther away and only deposits when hurt beside a chamber',()=>{
  for(const [range,kind] of [[1.5,'Stomp'],[4.5,'Siphon']]){
    const run=setup('Overseer',{definition:getDungeonEnemyDefinition('Overseer')});
    run.player.position.z=range;run.until(s=>s.state==='Windup');assert.equal(run.agent.getState().skill,kind);
  }
  const without=setup('Overseer',{definition:dungeonOnly('Overseer','Deposit')});
  without.agent.receiveDamage(50,{bypassArmor:true});without.advance(3);
  assert.equal(without.events.some(e=>e.name==='AttackTelegraph'),false);
  const withChamber=setup('Overseer',{definition:dungeonOnly('Overseer','Deposit'),chamberPosition:{x:0,y:0,z:0}});
  withChamber.advance(2);assert.equal(withChamber.events.some(e=>e.name==='AttackTelegraph'),false);
  withChamber.agent.receiveDamage(50,{bypassArmor:true});withChamber.until(s=>s.state==='Windup');
  withChamber.agent.receiveDamage(1);assert.equal(withChamber.agent.state,'Recovery');
  assert.equal(withChamber.agent.getState().armorReduction,0);
  assert.equal(withChamber.events.some(e=>e.name==='DepositCompleted_ConcentrationIncrease'),false);
});

test('dungeon pounce reaches the victim before damaging and never damages through a movement-blocking wall',()=>{
  const run=setup('CyberRat',{definition:dungeonOnly('CyberRat','ClawPounce'),world:freeMovement});
  run.until(s=>s.state==='Active');assert.equal(run.events.some(e=>e.type==='damage'),false);
  const telegraph=run.agent.getState().telegraph;run.advance(.08);
  assert.equal(run.events.some(e=>e.type==='damage'),false);
  run.until(()=>run.events.some(e=>e.type==='damage'));
  assert.ok(run.agent.position.z>=2.8&&run.agent.position.z<=3.4);
  assert.deepEqual(run.agent.getState().telegraph.origin,telegraph.origin);
  run.advance(.4);assert.equal(run.events.filter(e=>e.type==='damage').length,1);
  const blocked=setup('CyberRat',{definition:dungeonOnly('CyberRat','ClawPounce')});
  blocked.until(s=>s.state==='Recovery');assert.equal(blocked.events.some(e=>e.type==='damage'),false);
});

test('dungeon pounce can be side-stepped and a successful invulnerable crossing consumes the hit',()=>{
  const side=setup('CyberRat',{definition:dungeonOnly('CyberRat','ClawPounce'),world:freeMovement});
  side.until(s=>s.state==='Windup');const warning=side.agent.getState().telegraph;
  side.player.position.x=1.2;side.until(s=>s.state==='Recovery');
  assert.equal(side.events.some(e=>e.type==='damage'),false);
  assert.deepEqual(side.agent.getState().attack.kind,warning.kind);
  const dodge=setup('CyberRat',{definition:dungeonOnly('CyberRat','ClawPounce'),world:freeMovement});
  let invulnerable=true;dodge.player.isInvulnerable=()=>invulnerable;
  dodge.until(s=>s.state==='Active');dodge.until(()=>dodge.agent.position.z>=3);
  invulnerable=false;dodge.until(s=>s.state==='Recovery');
  assert.equal(dodge.events.some(e=>e.type==='damage'),false);
});

test('a dungeon dodge breaks siphon before emitting any more pull/drain and leaves its full vulnerability',()=>{
  const run=setup('Overseer',{definition:dungeonOnly('Overseer','Siphon')});
  run.until(s=>s.state==='Active');run.step();assert.ok(run.events.some(e=>e.type==='drain'));
  const count=run.events.length;run.player.isInvulnerable=()=>true;run.step();
  assert.equal(run.agent.state,'Recovery');assert.equal(run.agent.getState().armorReduction,0);
  assert.ok(run.agent.getState().remaining>1.98);
  assert.equal(run.events.slice(count).some(e=>['pull','drain'].includes(e.type)),false);
  run.advance(2.1);assert.equal(run.agent.getState().armorReduction,.15);
});

test('attack coordinator staggers starts, queues turns fairly and keeps hard control exclusive',()=>{
  const director=createEnemyAttackCoordinator({maxAttackers:2,startGap:.55,queueTimeout:5});
  const [a,b,c,d]=['a','b','c','d'].map(id=>({id,hp:1})),pounce={kind:'ClawPounce'};
  assert.equal(director.requestAttackSlot(a,pounce),true);
  assert.equal(director.requestAttackSlot(b,pounce),false);director.update(.55);
  assert.equal(director.requestAttackSlot(b,pounce),true);
  assert.equal(director.requestAttackSlot(c,pounce),false);director.releaseAttackSlot(a);
  director.update(.55);assert.equal(director.requestAttackSlot(d,pounce),false);
  assert.equal(director.requestAttackSlot(c,pounce),true);
  assert.equal(director.getState().active.length,2);
  director.reset();assert.equal(director.getState().active.length,0);
  assert.equal(director.requestAttackSlot(a,{kind:'Siphon'}),true);director.update(1);
  assert.equal(director.requestAttackSlot(b,pounce),false);
  director.releaseAttackSlot(a);assert.equal(director.requestAttackSlot(b,pounce),true);
});

test('agents return permits on interruption, death and target death; public state is a cheap name',()=>{
  const director=createEnemyAttackCoordinator({maxAttackers:1,startGap:0});
  const options={definition:dungeonOnly('CyberRat','AcidSpit'),
    requestAttackSlot:director.requestAttackSlot,releaseAttackSlot:director.releaseAttackSlot};
  const a=setup('CyberRat',{...options,id:'a'}),b=setup('CyberRat',{...options,id:'b'});
  for(let i=0;i<3;i++){director.update(dt);a.step();b.step();}
  assert.equal(a.agent.state,'Windup');assert.equal(b.agent.getState().waitingForAttackSlot,true);
  a.agent.tryInterrupt();director.update(dt);b.step();assert.equal(b.agent.state,'Windup');
  b.agent.receiveDamage(999,{bypassArmor:true});assert.equal(director.getState().active.length,0);
  const third=setup('Patrol',{definition:dungeonOnly('Patrol','BurstShot'),
    requestAttackSlot:director.requestAttackSlot,releaseAttackSlot:director.releaseAttackSlot});
  third.agent.alertToTarget();third.until(s=>s.state==='Windup');third.player.hp=0;third.step();
  assert.equal(third.agent.state,'Returning');assert.equal(director.getState().active.length,0);
  third.advance(2);assert.equal(third.events.some(e=>e.type==='damage'),false);
});

test('an agent without a slot waits away from the player rather than walking into their centre',()=>{
  for(const [type,minimum,maximum] of [['CyberRat',1.6,2.8],['Patrol',3.9,5.2],['Overseer',2.7,4]]){
    const run=setup(type,{definition:getDungeonEnemyDefinition(type),world:freeMovement,requestAttackSlot:()=>false});
    run.agent.alertToTarget();run.advance(3);
    const d=Math.hypot(run.agent.position.x-run.player.position.x,run.agent.position.z-run.player.position.z);
    assert.ok(d>minimum&&d<maximum,`${type} waiting distance was ${d}`);
    assert.equal(run.events.some(e=>e.type==='damage'),false);
  }
});

test('dungeon furnace is a stationary readable final phase and exposed damage is survivable at full health',()=>{
  const run=setup('Overseer',{definition:getDungeonEnemyDefinition('Overseer')});
  run.agent.receiveDamage(90,{bypassArmor:true});run.step();
  assert.equal(run.agent.state,'Overload');assert.ok(run.agent.getState().explosionRemaining>7.9);
  run.advance(7.8);assert.equal(run.events.some(e=>e.type==='damage'),false);
  run.advance(.3);assert.equal(run.agent.state,'Dead');
  const blast=run.events.filter(e=>e.type==='damage');assert.equal(blast.length,1);assert.equal(blast[0].amount,48);
});

test('dungeon simulation produces the same skill effects at 10Hz and 60Hz and does not advance while paused',()=>{
  const a=setup('CyberRat',{definition:dungeonOnly('CyberRat','AcidSpit')}),
    b=setup('CyberRat',{definition:dungeonOnly('CyberRat','AcidSpit')});
  for(let i=0;i<60;i++)a.agent.update(.1);
  for(let i=0;i<360;i++)b.agent.update(dt);
  assert.equal(a.agent.state,b.agent.state);assert.equal(a.agent.getState().time,b.agent.getState().time);
  const damageLog=run=>run.events.filter(e=>e.type==='damage').map(({agent,...event})=>event);
  assert.deepEqual(damageLog(a),damageLog(b));
  const snapshot=JSON.stringify(a.agent.getState());a.agent.update(3,{active:false});
  assert.equal(JSON.stringify(a.agent.getState()),snapshot);
});
