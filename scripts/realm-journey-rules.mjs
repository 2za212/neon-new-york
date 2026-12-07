import {arriveAtTraining} from './rooftop-checkpoints.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {BASE,MATERIALS,createStore,evolve,fresh,quest,stats} from '../shanghai/cultivation-state.js';
import {createBattle} from '../shanghai/cultivation-battle.js';
import {CITY_RECIPES,FIELD_SITES,SITES} from '../shanghai/city-cultivation.js';
import {cityPracticeSchedule,practiceCount} from '../shanghai/city-opportunities.js';
import {openExpeditions,routeRecipe} from '../shanghai/golden-route.js';

// All inventory, progress, clock and permanent stats originate in evolve().
// Encounter outcomes below simulate wins. No input or player-skill claim is made.
export function realmJourney(branch,refined,order) {
  let s=fresh(),serial=0,hpBonus=0,mpBonus=0;
  const checkpoints={},milestones=[],opportunities=[],orders=[],missed=[];
  const act=(type,id,extra={})=>s=evolve(s,{type,id,...extra,tx:'journey-'+(++serial)});
  const record=name=>{checkpoints[name]=structuredClone(s);};
  function visit(id) {
    const {x,z}=SITES[id];
    act('cityMove',id,{x,z});act('cityVisit',id,{x,z});
  }
  function activity(id) {visit(id);act('travel',SITES[id].area);}
  function win(id,coop=false) {
    activity(FIELD_SITES[id]);act('enter',id,{coop});
    act('finish',null,{instance:s.active.instance,outcome:'won',hp:stats(s).hp,mp:stats(s).mp,
      hits:[s.equipped.basic,s.equipped.special],seconds:45});
  }
  function cap() {activity('lab');act('meditate',null,{hours:'cap'});}
  function work(id) {
    for(let i=0;i<18;i++) {
      const {current,completed}=cityPracticeSchedule(s);
      if(current.id===id&&!completed) {
        assert.equal(current.blocked,'');
        visit(current.site);
        const before=s.hours;
        act('cityPractice',id);
        assert.equal(s.hours-before,current.hours);
        opportunities.push({stage:s.stage,id,day:Math.floor(before/24),site:current.site});
        return;
      }
      activity('home');act('rest');
    }
    throw Error('Never reached scheduled shift '+id);
  }
  function make(id) {
    const r=CITY_RECIPES.find(row=>row.id===id);
    visit(r.from);act('cityProof',id);visit(r.at);act('cityMake',id);
  }
  function verifyStats() {
    const attributes=stats(s);
    assert.equal(attributes.hp,BASE[s.stage].hp+20+hpBonus); // 守元心法
    assert.equal(attributes.mp,BASE[s.stage].mp+mpBonus);
    assert.equal(s.hp,attributes.hp);assert.equal(s.mp,attributes.mp);
    const battle=createBattle(s,'job-research');
    battle.update(.05);
    assert.equal(battle.p.hp,attributes.hp);assert.equal(battle.p.mp,attributes.mp);
  }
  function advance(to) {
    const major=[4,7,10].includes(to),type=to===4?'foundation':'advanceRealm';
    const materials=to===4?MATERIALS:routeRecipe(s).materials;
    const hours=to===4?6:routeRecipe(s).hours;
    const before=s;
    if(major) {
      record('before-'+to);
      assert.equal(practiceCount(s),refined?2:to===4?1:0);
      if(!refined)assert.throws(()=>evolve(s,{type,refined:true}),/精修/);
    }
    act(type,null,{refined:major&&refined});
    assert.equal(s.stage,to);assert.equal(s.xp,0);
    assert.equal(s.hours-before.hours,hours+(major&&refined?12:0));
    for(const id of materials)assert.equal(before.items[id]-s.items[id],1);
    if(major&&refined){hpBonus+=({4:20,7:40,10:60})[to];mpBonus+=({4:5,7:10,10:15})[to];}
    verifyStats();
    assert.ok(quest(s)>5,'Never repeat introductory jobs after a major breakthrough');
    // Exercise the official V1 import and reload boundary with in-memory storage.
    const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
    createStore(storage,'qa').importSave(JSON.stringify(s));s=createStore(storage,'qa').data;
    verifyStats();
    milestones.push({to,hp:s.hp,mp:s.mp,xp:s.xp,hours:s.hours-before.hours,
      bonus:[hpBonus,mpBonus],materials:[...materials],quest:quest(s),refined:!!s.milestones[to].refined});
  }

  act('film');for(const {type,id,...extra} of arriveAtTraining)act(type,id,extra);act('lesson','attackLesson');act('lesson','dodgeLesson');
  win('duel');act('equip','edge');win('field');activity('home');act('meditate',null,{hours:'cap'});act('break');
  act('accept','research');win('job-research');act('job','research');act('equip','guard');
  assert.equal(quest(s),5);
  activity('home');
  const first=cityPracticeSchedule(s),originalHour=s.hours;
  for(let i=0;i<4;i++)act('rest');
  visit(first.current.site);
  assert.notEqual(cityPracticeSchedule(s).current.id,first.current.id);
  assert.throws(()=>evolve(s,{type:'cityPractice',id:first.current.id}),/换班/);
  // Street transit has no time charge. Return indoors before resting again.
  activity('home');
  for(let i=0;i<8;i++)act('rest');
  const nextDay=cityPracticeSchedule(s);
  assert.ok(s.hours-originalHour>=24&&s.hours-originalHour<25);assert.equal(nextDay.current.id,first.current.id);
  assert.equal(nextDay.completed,false);
  missed.push({id:first.current.id,from:originalHour,to:s.hours});
  record('practice-home');
  work(first.current.id);
  assert.equal(quest(s),6);assert.equal(Object.keys(s.jobs).length,1);
  if(refined)work(first.current.id==='fish-unload'?'dock-manifest':'fish-unload');
  activity('lab');act('buy','meridian');cap();act('break');
  assert.equal(quest(s),7);
  activity('cargo');act('lesson','sampling');act('contract','sponsor');
  for(const id of ['leaf','ore','dew'])make(id);
  activity('island');act('shortcut');win('boss',true);
  activity('lab');act('report');act('pill');cap();act('ready');advance(4);
  act('trait','blade');act('lesson','divineLesson');win('final');act('chapter');
  activity('lab');record('choice');act('goldenBrief',branch);
  function interchangeable(boss,practice) {
    const actions={boss:()=>win(boss),city:practice,meditate:cap};
    const chosen=order==='boss'?['boss','city','meditate']:order==='city'?['city','meditate','boss']:['meditate','boss','city'];
    assert.ok(openExpeditions(s).includes(boss));
    record('open-'+s.stage);
    const stage=s.stage;
    const detail=[];
    for(const name of chosen){
      actions[name]();
      if(name===chosen[0])assert.throws(()=>evolve(s,{type:'advanceRealm'}),/修满|材料/);
      detail.push({name,xp:s.xp,hours:s.hours,won:s.wins.includes(boss)});
    }
    assert.equal(s.stage,stage);
    orders.push({stage,boss,detail});
  }
  const cityStart=()=>{
    make(branch==='river'?'tideEssence':'coilEssence');
    if(branch==='east'){visit('nav');act('readEcho');visit('station');act('decodeEcho');}
    else if(refined)work('tower-watch');
  };
  interchangeable('g-crystal',cityStart);
  if(branch==='river')win('g-sunken');
  if(refined){
    if(!Number.isInteger(s.city.practiceDays?.['tower-watch']))work('tower-watch');
    work('island-tracks');
  }
  activity('lab');advance(5);win('g-grid');cap();advance(6);
  cap();advance(7);
  interchangeable('g-golden',()=>{
    make('starCopper');if(refined)work('seawall-salve');
  });
  if(refined)work('telecom-relay');
  win(branch==='river'?'g-surf':'g-viaduct');
  activity('lab');advance(8);win('g-clinic');cap();advance(9);
  make(branch==='river'?'pureDew':'danFire');cap();advance(10);
  act('goldenTrait','blade');win('g-release');activity('lab');act('goldenComplete');
  assert.equal(quest(s),32);assert.equal(s.coreForm,branch==='river'?'潮剑金丹':'定相金丹');
  assert.equal(Object.keys(s.jobs).length,1);
  record('ending');
  return {checkpoints,result:{branch,refined,order,opportunities,missed,orders,milestones,
    final:{stage:s.stage,quest:quest(s),core:s.coreForm,hp:stats(s).hp,mp:stats(s).mp}}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const cases=[];
  for(const branch of ['river','east'])for(const refined of [false,true])for(const order of ['meditate','boss','city']){
    cases.push(realmJourney(branch,refined,order).result);
  }
  const dir=new URL('../artifacts/realm-journey/',import.meta.url);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('rules.json',dir),JSON.stringify({evidence:'state commands, simulated encounter outcomes',cases},null,2));
  console.log(JSON.stringify({passed:cases.length,finals:cases.filter(c=>c.order==='boss').map(c=>c.final)}));
}
