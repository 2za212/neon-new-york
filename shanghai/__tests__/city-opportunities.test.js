import {describe,expect,it} from 'vitest';
import {SITES} from '../city-cultivation.js';
import {createStore,evolve,fresh} from '../cultivation-state.js';
import {cityPracticeSchedule,currentCityOpportunity,practiceCount} from '../city-opportunities.js';

function worker(stage,hours) {
  return {...fresh(),stage,hours,credits:150,items:{scrap:1},learned:['sword','edge'],
    wins:['field','boss','g-crystal'],flags:{field:true}};
}
function visit(s,site) {
  const {x,z} = SITES[site];
  const street = evolve(s,{type:'cityMove',id:site,x,z});
  return evolve(street,{type:'cityVisit',id:site,x,z});
}
function work(s) {
  const job = currentCityOpportunity(s);
  return evolve(visit(s,job.site),{type:'cityPractice',id:job.id});
}

describe('城市换班委托', () => {
  it.each([
    [1,0,'fish',3,205,{},{}], [1,8,'eastport',2,150,{health:1,mana:1},{}],
    [1,16,'dojo',2,125,{},{sword:9}], [4,0,'nav',3,235,{},{}],
    [4,8,'island',2,175,{},{edge:10}], [4,16,'repair',1,150,{scrap:0,mana:2},{}],
    [7,0,'sea',2,115,{health:2},{}], [7,8,'telecom',3,275,{},{}],
    [7,16,'viaduct',2,185,{},{edge:12}]
  ])('境界 %i · %i 时在 %s 办理，实扣工时和用料', (stage,hours,site,duration,cash,items,mastery) => {
    const s = worker(stage,hours);
    const job = currentCityOpportunity(s);
    expect(job.site).toBe(site);
    expect(job.hours).toBe(duration);
    const next = work(s);
    expect(next.hours).toBe(hours+duration);
    expect(next.credits).toBe(cash);
    expect(next.items).toEqual({...s.items,...items});
    expect(next.mastery).toEqual(mastery);
    expect(currentCityOpportunity(next)).toBeNull();
    expect(practiceCount(next)).toBe(1);
  });

  it('换班时刻准确，跨班完工归入登记日，过期委托不能再接', () => {
    const s = worker(3,23.75);
    const {current,next,endsAt} = cityPracticeSchedule(s);
    expect(endsAt).toBe(24);
    expect(next.site).toBe('fish');
    const finished = work(s);
    expect(finished.city.practiceDays[current.id]).toBe(0);
    expect(currentCityOpportunity(finished).site).toBe('fish');
    expect(()=>evolve(finished,{type:'cityPractice',id:current.id})).toThrow('换班');
    expect(currentCityOpportunity({...s,hours:24}).site).toBe('fish');
    for(const stage of [0,10])expect(currentCityOpportunity({...s,stage})).toBeNull();
  });

  it('结算只在当班工位交谈后开放，战斗、出街后的旧对话和跨站都不能领', () => {
    const s = worker(1,0);
    const here = visit(s,'fish');
    const {x,z} = SITES.fish;
    for(const invalid of [s,visit(s,'eastport'),{...here,active:{id:'field'}},
      evolve(here,{type:'cityMove',id:'fish',x,z}),evolve(here,{type:'travel',id:'school'})]) {
      expect(()=>evolve(invalid,{type:'cityPractice',id:'fish-unload'})).toThrow('交谈');
    }
  });

  it('行动条件与结算一致，条件不符不会扣时间或资源', () => {
    const cases = [
      {...worker(1,8),flags:{}}, {...worker(2,16),credits:24},
      {...worker(3,16),learned:[]}, {...worker(3,16),mastery:{sword:90}},
      {...worker(4,8),wins:[]}, {...worker(5,16),items:{}}, {...worker(8,8),wins:[]}
    ];
    for(const s of cases) {
      const job = currentCityOpportunity(s), here = visit(s,job.site);
      const before = structuredClone(here);
      expect(job.blocked).not.toBe('');
      expect(()=>evolve(here,{type:'cityPractice',id:job.id})).toThrow(job.blocked);
      expect(here).toEqual(before);
    }
  });

  it('货场开侧门救人的见习记录可在东港指认货笼', () => {
    const student = {...fresh(),stage:1,flags:{awake:true,duel:true}};
    const yard = evolve(visit(student,'cargo'),{type:'travel',id:'cargo'});
    const rescued = evolve(yard,{type:'fieldEvacuate'});
    const eastport = visit(rescued,'eastport');
    const command = {type:'cityPractice',id:'dock-manifest'};
    expect(currentCityOpportunity(eastport)).toMatchObject({id:command.id,blocked:''});
    const worked = evolve(eastport,command);
    expect(worked.items).toEqual({health:1,mana:1});
    expect(worked.hours).toBe(eastport.hours+2);
    expect(worked.wins).toEqual([]);
    expect(worked.metrics.encounters).toEqual([]);
    expect(practiceCount(worked)).toBe(1);
    expect(()=>evolve(worked,command)).toThrow('已经结算');
  });

  it('同陈岑打过核心的角色有合击复勘，满熟练后只领实际工钱', () => {
    const s = worker(4,8);
    s.flags.chenHired = true;
    expect(work(s).mastery.edge).toBe(14);
    s.mastery.edge = 89;
    expect(currentCityOpportunity(s).reward).toContain('贯锋熟练度 +1');
    expect(work(s).mastery.edge).toBe(90);
    s.mastery.edge = 90;
    expect(currentCityOpportunity(s).reward).toBe('25 信用点');
  });

  it('旧档和刷新都保留周期去重，每境只统计不同工种', () => {
    const saved = new Map(), storage = {getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
    const store = createStore(storage);
    const old = worker(1,0);
    expect(old.city).toBeUndefined();
    expect(practiceCount(old)).toBe(0);
    store.importSave(JSON.stringify(visit(old,'fish')));
    const event = {type:'cityPractice',id:'fish-unload',tx:'fish-first-day'};
    const result = store.apply(event);
    const loaded = createStore(storage);
    expect(loaded.apply(event)).toEqual(result);
    expect(()=>loaded.apply({...event,tx:'again'})).toThrow('已经结算');
    const tomorrow = work({...loaded.data,stage:2,hours:24});
    expect(tomorrow.credits).toBe(result.credits+55);
    expect(practiceCount(tomorrow)).toBe(1);
    const both = work({...tomorrow,stage:3,hours:32});
    expect(practiceCount(both)).toBe(2);
    expect(practiceCount({...both,stage:4})).toBe(0);
    const foundation = work({...both,stage:4,hours:48});
    expect(practiceCount({...foundation,stage:6})).toBe(1);
    expect(practiceCount({...foundation,stage:7})).toBe(0);
  });
});
