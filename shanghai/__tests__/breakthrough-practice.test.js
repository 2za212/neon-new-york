import {describe, expect, it} from 'vitest';
import {breakthroughPractice} from '../breakthrough-practice.js';
import {CITY_RECIPES, SITES} from '../city-cultivation.js';
import {currentCityOpportunity} from '../city-opportunities.js';
import {createBattle} from '../cultivation-battle.js';
import {BASE, MATERIALS, createStore, earlyTrainingCount, evolve, fresh, quest, stats} from '../cultivation-state.js';
import {routeRecipe} from '../golden-route.js';

function visit(s, site) {
  const {x, z} = SITES[site];
  s = evolve(s, {type: 'cityMove', id: site, x, z});
  return evolve(s, {type: 'cityVisit', id: site, x, z});
}

function workShift(s, hours) {
  s = {...s, hours};
  const job = currentCityOpportunity(s);
  return evolve(visit(s, job.site), {type: 'cityPractice', id: job.id});
}

function atThreshold(stage, previous = fresh()) {
  const s = {...previous, stage, xp: BASE[stage].cap, branch: previous.branch ?? 'river', credits: 500,
    contract: 'independent', learned: ['sword', 'edge', 'guard'],
    flags: {...previous.flags, field: true, ready: true, goldenBrief: true},
    wins: ['field', 'boss', 'g-crystal'], items: {...previous.items}};
  const materials = stage === 3 ? MATERIALS : routeRecipe(s).materials;
  for (const id of materials) s.items[id] = 1;
  return s;
}

describe('本境机缘与精修突破', () => {
  it.each(['river', 'east'])('%s 三次大境使用原配方，另付十二小时，根基叠加且读档后在战斗内有效', branch => {
    let s = {...fresh(), branch};
    for (const [stage, label, baseHours, hp, mp] of [
      [3, '筑基', 6, 20, 5], [6, '结晶', 18, 40, 10], [9, '金丹', 24, 60, 15],
    ]) {
      s = atThreshold(stage, s);
      const type = stage === 3 ? 'foundation' : 'advanceRealm';
      const command = {type, tx: 'refine-' + stage, refined: true};
      expect(breakthroughPractice(s).count).toBe(0);
      expect(() => evolve(s, command)).toThrow('两种');
      const day = Math.ceil(s.hours / 24) * 24;
      s = workShift(s, day);
      s = workShift(s, day + 8);
      expect(breakthroughPractice(s)).toEqual({count: 2, required: 2, eligible: true,
        extraHours: 12, realmLabel: label, hp, mp});
      const materials = stage === 3 ? MATERIALS : routeRecipe(s).materials;
      expect(() => evolve({...s, xp: s.xp-1}, command)).toThrow();
      expect(() => evolve({...s, items: {...s.items, [materials[0]]: 0}}, command)).toThrow();
      const normal = evolve(s, {type});
      const refined = evolve(s, command);
      expect(refined.stage).toBe(normal.stage);
      expect(refined.xp).toBe(0);
      expect(refined.hours).toBe(s.hours + baseHours + 12);
      expect(normal.hours).toBe(s.hours + baseHours);
      expect(refined.items).toEqual(normal.items);
      expect(refined.credits).toBe(s.credits);
      expect(refined.city.practiceDays).toEqual(s.city.practiceDays);
      expect(refined.hp).toBe(stats(normal).hp + hp);
      expect(refined.mp).toBe(stats(normal).mp + mp);
      expect(refined.milestones[refined.stage]).toEqual({
        tx: command.tx, hours: baseHours + 12, extraHours: 12, practiceCount: 2,
        materials, refined: true, hp, mp,
      });
      expect(evolve(refined, command)).toEqual(refined);
      expect(() => evolve(refined, {...command, tx: 'second-click'})).toThrow();
      s = refined;
    }
    const saves = new Map();
    const storage = {getItem: k => saves.get(k), setItem: (k, v) => saves.set(k, v)};
    createStore(storage).importSave(JSON.stringify(s));
    s = createStore(storage).data;
    expect(s.coreForm).toBe(branch === 'river' ? '潮剑金丹' : '定相金丹');
    expect(stats(s)).toMatchObject({hp: 1220, mp: 240});
    const rested = evolve({...s, hp: 1, mp: 1}, {type: 'rest'});
    expect([rested.hp, rested.mp]).toEqual([1220, 240]);
    const fight = createBattle({...rested, hp: 1200, mp: 239.5, items: {health: 1}}, 'g-release');
    expect(fight.command('health')).toBe(true);
    for (let i = 0; i < 10; i++) fight.update(0.05);
    expect([fight.p.hp, fight.p.mp]).toEqual([1220, 240]);
  });

  it('跨天重复同一机缘只算一种，旧档可直接普通突破，小境不能精修', () => {
    const old = atThreshold(3);
    const normal = evolve(old, {type: 'foundation'});
    expect(stats(normal)).toEqual(BASE[4]);
    expect(normal.milestones[4].refined).toBeUndefined();
    const oldMilestones = {...normal, stage: 7, milestones: {7: {materials: ['crystalCore'], hours: 18}}};
    expect(stats(oldMilestones)).toEqual(BASE[7]);

    let s = workShift(old, 24);
    s = workShift(s, 48);
    expect(breakthroughPractice(s)).toMatchObject({count: 1, eligible: false});
    expect(() => evolve(s, {type: 'foundation', refined: true})).toThrow('两种');
    const ready = workShift(s, 56);
    expect(() => evolve({...ready, xp: 299}, {type: 'foundation', refined: true})).toThrow('筑基条件');
    expect(() => evolve({...ready, items: {...ready.items, core: 0}}, {type: 'foundation', refined: true})).toThrow('筑基条件');

    let small = atThreshold(4, normal);
    small = workShift(workShift(small, 72), 80);
    expect(breakthroughPractice(small)).toMatchObject({count: 2, eligible: false});
    expect(() => evolve(small, {type: 'advanceRealm', refined: true})).toThrow('大境');
    expect(evolve(small, {type: 'advanceRealm'}).stage).toBe(5);
  });

  it('炼气期用一种已办机缘替代第二类委托，保留首次委托与实际配装要求', () => {
    let s = {...fresh(), stage: 2, xp: 200, flags: {awake: true, duel: true, field: true},
      items: {meridian: 1}, learned: ['edge'], wins: ['field']};
    s = workShift(s, 0);
    expect(earlyTrainingCount(s)).toBe(0);
    expect(earlyTrainingCount(workShift(s, 8))).toBe(0);
    expect(quest(s)).toBe(5);
    expect(() => evolve(s, {type: 'break'})).toThrow('历练');
    s = evolve(s, {type: 'accept', id: 'dojo'});
    s = evolve(s, {type: 'enter', id: 'job-dojo', tx: 'dojo'});
    s = evolve(s, {type: 'finish', instance: 'dojo', outcome: 'won', hp: 100, mp: 30});
    s = evolve(s, {type: 'job', id: 'dojo'});
    expect(earlyTrainingCount(s)).toBe(2);
    expect(earlyTrainingCount({...s, city: {known: {dojo: true}, proofs: {dew: true}}})).toBe(1);
    s = evolve(s, {type: 'equip', id: 'edge'});
    expect(() => evolve(s, {type: 'break'})).toThrow('心法');
    s = evolve(s, {type: 'equip', id: 'attack'});
    expect(quest(s)).toBe(6);
    s = evolve(s, {type: 'break'});
    expect(s.stage).toBe(3);
    expect(s.items.meridian).toBe(0);
    const foundation = {...s, stage: 4, contract: 'sponsor', samples: ['ore', 'dew', 'leaf'],
      wins: ['boss'], flags: {...s.flags, shortcut: true, ready: true, foundation: true}};
    expect(breakthroughPractice(foundation).count).toBe(0);
    expect(earlyTrainingCount(foundation)).toBe(2);
    expect(quest(foundation)).toBe(12);
  });
});

describe('城中备料和战斗的可交换顺序', () => {
  it('按大境开放现场，只有本传承的辅材能提前在对应工位制备一次', () => {
    for (const [site, stage] of [['station', 4], ['viaduct', 7], ['clinic', 7], ['tower', 7]]) {
      const s = {...fresh(), stage, flags: {goldenBrief: true}};
      expect(evolve(s, {type: 'travel', id: site}).area).toBe(site);
      expect(() => evolve({...s, stage: stage - 1}, {type: 'travel', id: site})).toThrow();
      expect(() => evolve({...s, flags: {}}, {type: 'travel', id: site})).toThrow();
    }
    for (const [stage, branch, wanted, unused] of [
      [4, 'river', 'tideEssence', 'coilEssence'], [4, 'east', 'coilEssence', 'tideEssence'],
      [7, 'river', 'pureDew', 'danFire'], [7, 'east', 'danFire', 'pureDew'],
    ]) {
      const s = {...fresh(), stage, branch, flags: {goldenBrief: true}, credits: 80};
      const r = CITY_RECIPES.find(row => row.id === wanted);
      const wrong = CITY_RECIPES.find(row => row.id === unused);
      expect(() => evolve(visit(s, wrong.from), {type: 'cityProof', id: unused})).toThrow();
      let proof = evolve(visit(s, r.from), {type: 'cityProof', id: wanted});
      expect(() => evolve(proof, {type: 'cityMake', id: wanted})).toThrow('工位');
      proof = visit(proof, r.at);
      expect(() => evolve({...proof, credits: 0}, {type: 'cityMake', id: wanted})).toThrow('信用点');
      const made = evolve(proof, {type: 'cityMake', id: wanted});
      expect([made.items[wanted], made.credits, made.hours]).toEqual([1, 80-r.fee, proof.hours+2]);
      expect(() => evolve(made, {type: 'cityMake', id: wanted})).toThrow();
    }
  });

  it.each([false, true])('签约后可提前挑战核心守兽，协战 %s 时只结算首胜且仍须备齐材料', coop => {
    let s = {...fresh(), stage: 3, xp: 300, contract: 'independent', jobs: {research: true, dojo: true},
      flags: {awake: true, duel: true, field: true, equipSpecial: true, equipHeart: true}};
    const enter = {type: 'enter', id: 'boss', coop, tx: 'island-core'};
    expect(() => evolve({...s, contract: null}, enter)).toThrow();
    for (const stage of [2, 4]) expect(() => evolve({...s, stage}, enter)).toThrow();
    s = evolve(s, enter);
    const win = {type: 'finish', instance: 'island-core', outcome: 'won', hp: 100, mp: 30, tx: 'reward'};
    s = evolve(s, win);
    expect(evolve(s, win)).toEqual(s);
    expect(() => evolve(s, {...enter, tx: 'again'})).toThrow('已完成');
    expect(s.items.core).toBe(1);
    expect(!!s.flags.chenHired).toBe(coop);
    expect(s.credits).toBe(coop ? 200 : 400);
    expect(quest(s)).toBe(8);
    expect(() => evolve(s, {type: 'shortcut'})).toThrow();
    expect(() => evolve(s, {type: 'ready'})).toThrow();
    s = evolve(s, {type: 'report'});
    s = evolve(s, {type: 'pill'});
    expect(() => evolve(s, {type: 'ready'})).toThrow();
    for (const r of CITY_RECIPES.filter(row => row.stage === 3)) {
      s = evolve(visit(s, r.from), {type: 'cityProof', id: r.id});
      s = evolve(visit(s, r.at), {type: 'cityMake', id: r.id});
    }
    s = evolve(s, {type: 'shortcut'});
    expect(quest(s)).toBe(10);
    s = evolve(s, {type: 'ready'});
    s = evolve(s, {type: 'foundation'});
    expect(s.stage).toBe(4);
    expect(MATERIALS.every(id => s.items[id] === 0)).toBe(true);
  });
});
