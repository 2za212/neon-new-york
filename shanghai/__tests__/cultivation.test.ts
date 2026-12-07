// @ts-nocheck -- game JS modules are exercised with production inputs.
import {arriveAtTraining,sitOnTerrace} from '../../scripts/rooftop-checkpoints.mjs';
import {describe,it,expect} from 'vitest';
import {fresh,evolve,stats,quest,damage,createStore,MATERIALS} from '../cultivation-state.js';
function route(jobs=['research','dojo'],contract='sponsor',coop=false,basic='sword'){
 let s=fresh(),i=0;const act=(type,id,extra={})=>s=evolve(s,{type,id,tx:'t'+(++i),...extra});
 const fight=id=>{act('enter',id,{coop});act('finish',null,{instance:s.active.instance,outcome:'won',hp:stats(s).hp,mp:stats(s).mp,hits:[s.equipped.basic,s.equipped.special],seconds:45});};
 act('film');for(const {type,id,...extra} of arriveAtTraining)act(type,id,extra);act('lesson','attackLesson');act('lesson','dodgeLesson');fight('duel');act('equip','edge');fight('field');if(basic==='bolt'){act('claimLightning');act('equip','bolt');act('equip','storm');}
 act('meditate',null,{hours:'cap'});act('break');
 for(const job of jobs){act('accept',job);fight('job-'+job);act('job',job);}
 act('equip',s.learned.includes('attack')?'attack':'guard');act('buy','meridian');act('meditate',null,{hours:'cap'});act('break');act('lesson','sampling');act('contract',contract);
 for(const [id,sample] of [['island-a','leaf'],['island-b',null],['facility-a','ore'],['facility-b','dew']]){fight(id);if(sample)act('sample',sample);}
 act('shortcut');fight('boss');act('report');act('pill');act('meditate',null,{hours:'cap'});act('ready');
 return {get state(){return s;},act,fight};
}
describe('cultivation progression and economic branches',()=>{
 for(const jobs of [['research','dojo'],['research','freelance'],['dojo','freelance']])for(const contract of ['sponsor','independent'])for(const coop of [false,true])for(const basic of ['sword','bolt']){
  it(`${jobs.join('+')} ${contract} ${coop?'partner':'solo'} ${basic} reaches the real ending`,()=>{
   const r=route(jobs,contract,coop,basic);expect(quest(r.state)).toBe(11);const before=structuredClone(r.state);
   r.act('foundation');expect(r.state.stage).toBe(4);expect(r.state.hours-before.hours).toBe(6);for(const k of MATERIALS)expect(r.state.items[k]).toBe(before.items[k]-1);
   r.act('trait','chain');r.act('lesson','divineLesson');expect(quest(r.state)).toBe(13);r.fight('final');r.act('chapter');expect(quest(r.state)).toBe(14);
   const cash=r.state.credits;r.act('chapter');expect(r.state.credits).toBe(cash);expect(()=>r.act('foundation')).toThrow();
  });
 }
 it('cannot spend a missing protected material or duplicate a committed breakthrough',()=>{
  const r=route(),s=r.state;const broken=structuredClone(s);broken.items.ore=0;expect(()=>evolve(broken,{type:'foundation',tx:'b'})).toThrow('筑基条件');
  const once=evolve(s,{type:'foundation',tx:'b'});expect(evolve(once,{type:'foundation',tx:'b'})).toEqual(once);
 });
 it('fails safely when storage cannot commit',()=>{
  const map=new Map();let fail=false;const storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>{if(fail)throw Error('quota');map.set(k,v);}};
  const store=createStore(storage);store.apply({type:'film'});for(const event of sitOnTerrace)store.apply(event);fail=true;expect(()=>store.apply({type:'awake'})).toThrow('quota');expect(store.data.stage).toBe(0);fail=false;store.apply({type:'awake'});expect(store.data.credits).toBe(200);
  const stale=createStore(storage);store.apply({type:'lesson',id:'attackLesson'});expect(()=>stale.apply({type:'lesson',id:'dodgeLesson'})).toThrow('另一页面');
 });
 it('withdrawal cannot complete training and defeats preserve scarce consumables',()=>{
  let s=fresh();for(const e of [{type:'film'},...arriveAtTraining,{type:'lesson',id:'attackLesson'},{type:'lesson',id:'dodgeLesson'},{type:'enter',id:'duel',tx:'d'}])s=evolve(s,e);
  s=evolve(s,{type:'finish',instance:'d',outcome:'withdrawn'});expect(s.flags.duel).toBeFalsy();expect(s.items.health).toBe(1);
 });
 it('same enemies show real growth without a hidden realm multiplier',()=>{const s=fresh();s.stage=3;expect(damage(s,1,2,'sword')).toBe(29);s.stage=4;expect(damage(s,1,2,'sword')).toBe(45);});
 it('full cap cannot consume extra time and switching guard cannot heal',()=>{
  const r=route();const s=r.state;expect(()=>r.act('meditate',null,{hours:'cap'})).toThrow('瓶颈');s.hp=90;r.act('equip','guard');expect(r.state.hp/stats(r.state).hp).toBeCloseTo(.5,2);
 });
});
