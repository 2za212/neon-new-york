// @ts-nocheck
import {it,expect} from 'vitest';
import {fresh,evolve,stats,quest,damage,createStore,SAVE_KEY} from '../cultivation-state.js';
import {BREAKTHROUGHS,EXPEDITIONS,goldenQuest,routeMissions,routeRecipe} from '../golden-route.js';
import {createBattle} from '../cultivation-battle.js';
function foundation(){const s=fresh();Object.assign(s,{stage:4,film:true,trait:'blade',contract:'sponsor',samples:['leaf','ore','dew'],jobs:{research:true,freelance:true},wins:['boss','final'],learned:['sword','edge','guard'],equipped:{basic:'sword',special:'edge',heart:'guard'}});for(const k of ['awake','duel','field','equipSpecial','equipHeart','shortcut','ready','foundation','divineLesson','chapter'])s.flags[k]=true;s.hp=stats(s).hp;s.mp=stats(s).mp;return s;}
for(const reverse of [false,true])it('earned progression, both collection orders: '+reverse,()=>{
 let s=foundation(),serial=0;const act=(type,id,extra={})=>s=evolve(s,{type,id,tx:'gold-'+(++serial),...extra});
 expect(quest(s)).toBe(14);s.flags.chenHired=true;act('goldenBrief','river');
 for(const stage of Object.keys(BREAKTHROUGHS)){
  const from=Number(stage),recipe=routeRecipe(s);expect(s.stage).toBe(from);
  let ids=[15,17,19,20,22,24,26,27].flatMap(q=>routeMissions(s,q)).filter(k=>EXPEDITIONS[k].stage===from);if(reverse)ids=ids.reverse().sort((a,b)=>Number(['g-crystal','g-golden'].includes(a))-Number(['g-crystal','g-golden'].includes(b)));
  expect(()=>act('advanceRealm')).toThrow();
  for(const id of ids){act('enter',id);const before=structuredClone(s);act('finish',null,{instance:s.active.instance,outcome:'lost'});expect(s.items).toEqual(before.items);expect(s.wins).toEqual(before.wins);act('enter',id);act('finish',null,{instance:s.active.instance,outcome:'won',hp:stats(s).hp,mp:stats(s).mp,hits:['sword'],seconds:50});expect(s.items[EXPEDITIONS[id].reward]).toBe(1);expect(()=>act('enter',id)).toThrow();}
  act('meditate',null,{hours:'cap'});for(const item of recipe.materials){const missing=structuredClone(s);missing.items[item]=0;expect(()=>evolve(missing,{type:'advanceRealm'})).toThrow('材料不齐');}
  const before=structuredClone(s);act('advanceRealm');expect(s.stage).toBe(recipe.to);expect(s.hours-before.hours).toBe(recipe.hours);expect(s.xp).toBe(0);expect(s.hp).toBe(stats(s).hp);for(const item of recipe.materials)expect(s.items[item]).toBe(0);expect(evolve(s,{type:'advanceRealm',tx:'gold-'+serial})).toEqual(s);
 }
 expect(goldenQuest(s)).toBe(29);act('goldenTrait','blade');act('enter','g-release');act('finish',null,{instance:s.active.instance,outcome:'won',hp:stats(s).hp,mp:stats(s).mp});act('goldenComplete');expect(quest(s)).toBe(32);const cash=s.credits;act('goldenComplete');expect(s.credits).toBe(cash);expect(()=>act('meditate',null,{hours:'cap'})).toThrow();expect(()=>act('advanceRealm')).toThrow();
 const map=new Map([[SAVE_KEY,JSON.stringify(s)]]);const saved=createStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});expect(saved.data.stage).toBe(10);expect(quest(saved.data)).toBe(32);
});
it('old completed foundation save opens the new route without erasing progress',()=>{const s=foundation(),map=new Map([[SAVE_KEY,JSON.stringify(s)]]);const store=createStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});expect(store.data).toEqual({...s,flags:{...s.flags,spiritRoot:true}});expect(()=>store.apply({type:'goldenBrief',id:'river'})).toThrow();store.apply({type:'goldenBrief',id:'east'});expect(quest(store.data)).toBe(15);expect(store.data.wins).toEqual(s.wins);expect(()=>store.apply({type:'enter',id:'g-golden'})).toThrow();});
it('higher cultivation does not scale old enemies up and grants actual damage',()=>{const a=foundation(),b=foundation();b.stage=10;expect(createBattle(a,'g-release').enemies.map(e=>e.hp)).toEqual(createBattle(b,'g-release').enemies.map(e=>e.hp));expect(damage(b,1,32,'sword')).toBeGreaterThan(damage(a,1,32,'sword')*3);const old=damage(b,1,32,'sword');b.goldenTrait='blade';expect(damage(b,1,32,'sword')).toBeGreaterThan(old);});

it('east calibration needs both physical contacts and awards the chart only once',()=>{
 const s=foundation();s.flags.chenHired=true;
 let d=evolve(s,{type:'goldenBrief',id:'east'});
 expect(()=>evolve(d,{type:'goldenBrief',id:'river'})).toThrow();
 expect(()=>evolve(d,{type:'enter',id:'g-sunken'})).toThrow();
 function visit(site){d.city={mode:'street',site,contact:site};}
 visit('station');expect(()=>evolve(d,{type:'decodeEcho'})).toThrow();
 visit('nav');d=evolve(d,{type:'readEcho'});expect(()=>evolve(d,{type:'decodeEcho'})).toThrow();
 visit('station');d=evolve(d,{type:'decodeEcho'});
 expect(d.items.phaseChart).toBe(1);expect(d.flags.weaknessRead).toBe(true);expect(quest(d)).toBe(16);
 expect(()=>evolve(d,{type:'decodeEcho'})).toThrow();
 expect(routeRecipe(d,6).materials).toEqual(['phaseChart','coilEssence','crystalCore']);
 expect(routeRecipe(d,9).materials).toEqual(['danFire','starCopper','phaseLens','danEmbryo']);
});
it('existing registered saves keep their location in the previous route and recipe',()=>{
 const s=foundation();s.flags.goldenBrief=true;s.stage=6;s.wins.push('g-river','g-grid');
 expect(quest(s)).toBe(19);expect(routeRecipe(s)).toEqual(BREAKTHROUGHS[6]);
});
it('returning blade needs two stacks and refunds once per successful cast',()=>{
 function cast(stage,stacks){
  const s=foundation();s.stage=stage;s.flags.returningBlade=true;if(stage===10)s.coreForm='潮剑金丹';
  const b=createBattle(s,'g-crystal'),enemy=b.enemies[0];b.p.sword=stacks;b.p.swordTTL=8;
  b.p.x=enemy.x;b.p.z=enemy.z+6;b.p.mp=40;
  b.command('special');for(let i=0;i<26;i++)b.update(.01);
  return b;
 }
 expect(cast(4,1).branchHits.returningBlade).toBe(0);
 const b=cast(4,2);expect(b.branchHits.returningBlade).toBe(1);expect(b.p.mp).toBeCloseTo(34.26);
 expect(cast(7,2).p.mp).toBeCloseTo(36.39);expect(cast(10,2).cd.special).toBeCloseTo(3.74);
});
it('the chart exposes a recovering boss and the finished core extends it to other foes',()=>{
 const s=foundation();s.flags.weaknessRead=true;
 function strike(id,phase){
  const b=createBattle(s,id),e=b.enemies[0];b.p.x=e.x;b.p.z=e.z+1;
  e.phase=phase;e.duration=2;e.time=0;b.command('basic');const hp=e.hp;
  for(let i=0;i<17;i++)b.update(.01);
  return {damage:hp-e.hp,hits:b.branchHits.weakness};
 }
 expect(strike('g-crystal','recover').damage).toBeGreaterThan(strike('g-crystal','gather').damage);
 expect(strike('g-release','recover').hits).toBe(0);s.coreForm='定相金丹';expect(strike('g-release','recover').hits).toBe(1);
});
