import {describe, expect, it} from 'vitest';
import {SITES} from '../city-cultivation.js';
import {createStore, evolve, fresh} from '../cultivation-state.js';
import {canVisitTide, pierTide} from '../pier-tide.js';

function afterField() {
  return {...fresh(), stage: 1, flags: {awake: true, duel: true, field: true}};
}

function visit(s, id) {
  const {x, z} = SITES[id];
  const street = evolve(s, {type: 'cityMove', id, x, z});
  return evolve(street, {type: 'cityVisit', id, x, z});
}

describe('七街水站低潮', () => {
  it('每天两次开窗，结束时刻归入下一轮候潮', () => {
    for (const [hour, low, waitHours] of [
      [0, false, 8], [7.75, false, 0.25], [8, true, 0], [11.99, true, 0],
      [12, false, 8], [19.75, false, 0.25], [20, true, 0], [23.99, true, 0],
      [24, false, 8], [32, true, 0],
    ]) {
      expect(pierTide(hour)).toEqual({low, waitHours});
    }
  });

  it('机会在见习后炼气期间可见，也兼容尚未登记过城市站点的 V1 角色', () => {
    const s = afterField();
    for (const stage of [1, 2, 3]) expect(canVisitTide({...s, stage})).toBe(true);
    for (const change of [
      {flags: {}}, {stage: 0}, {stage: 4}, {city: {proofs: {dew: true}}},
      {city: {made: {dew: true}}}, {items: {dew: 1}}, {samples: ['dew']},
    ]) {
      const ineligible = {...s, ...change};
      expect(canVisitTide(ineligible)).toBe(false);
      const atPier = visit(ineligible, 'westpier');
      expect(() => evolve(atPier, {type: 'pierSample'})).toThrow();
      expect(() => evolve({...atPier, hours: 12}, {type: 'waitForPierTide'})).toThrow();
    }
  });

  it('候潮和取样都要求已与七街水站值班员现场交谈', () => {
    const s = afterField();
    const pier = visit(s, 'westpier');
    const {x, z} = SITES.westpier;
    for (const absent of [
      s, visit(s, 'eastpier'), evolve(pier, {type: 'cityMove', id: 'westpier', x, z}),
      evolve(pier, {type: 'travel', id: 'home'}), {...pier, active: {id: 'field'}},
    ]) {
      expect(() => evolve(absent, {type: 'pierSample'})).toThrow();
      expect(() => evolve({...absent, hours: 12}, {type: 'waitForPierTide'})).toThrow();
    }
  });

  it('候潮只把游戏钟推进到窗口起点，重复事务和连续点击均不会多等一轮', () => {
    const atPier = visit({...afterField(), hours: 38.25, hp: 60, mp: 5}, 'westpier');
    expect(() => evolve(atPier, {type: 'pierSample'})).toThrow('低潮');
    const wait = {type: 'waitForPierTide', tx: 'wait'};
    const next = evolve(atPier, wait);
    expect(next).toEqual({...atPier, hours: 44, settled: ['wait'], revision: atPier.revision + 1});
    expect(evolve(next, wait)).toEqual(next);
    expect(() => evolve(next, {type: 'waitForPierTide', tx: 'wait-again'})).toThrow('已是低潮');
    const sampled = evolve(next, {type: 'pierSample'});
    expect(() => evolve({...sampled, hours: 48}, {type: 'waitForPierTide'})).toThrow();
  });

  it('早期封样保存来源与水样编号，读档后必须签约并到冷库才能得到一份凝露', () => {
    const saved = new Map();
    const storage = {getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v)};
    // This V1 role predates streets and has no city, proof or origin fields.
    const store = createStore(storage);
    store.importSave(JSON.stringify(afterField()));
    const {x, z} = SITES.westpier;
    store.apply({type: 'cityMove', id: 'westpier', x, z});
    store.apply({type: 'cityVisit', id: 'westpier', x, z});
    const original = store.data;
    const sample = {type: 'pierSample', tx: 'seal'};
    const sealed = store.apply(sample);
    expect(sealed).toEqual({
      ...original, city: {...original.city, proofs: {dew: true}},
      flags: {...original.flags, pierWaterSample: true},
      settled: [...original.settled, 'seal'], revision: original.revision + 1,
    });
    const loaded = createStore(storage);
    expect(loaded.apply(sample)).toEqual(sealed);
    expect(loaded.data).toMatchObject({city: {proofs: {dew: true}}, flags: {pierWaterSample: true}});
    expect(() => loaded.apply({type: 'pierSample'})).toThrow();

    const early = visit(loaded.data, 'cold');
    const make = {type: 'cityMake', id: 'dew', tx: 'make'};
    expect(() => evolve(early, make)).toThrow('境界');
    const eligible = {...early, stage: 3, jobs: {research: true, dojo: true},
      flags: {...early.flags, sampling: true, equipSpecial: true, equipHeart: true}};
    expect(() => evolve(eligible, make)).toThrow('资格');
    const signed = evolve(eligible, {type: 'contract', id: 'sponsor'});
    const tower = visit(signed, 'tower');
    expect(() => evolve(tower, {type: 'cityProof', id: 'dew'})).toThrow('已经取得记录');
    expect(() => evolve(tower, make)).toThrow('工位');

    const made = evolve(signed, make);
    expect(made.hours).toBe(signed.hours + 2);
    expect(made.credits).toBe(signed.credits);
    expect(made.items.dew).toBe(1);
    expect(made.samples).toEqual(['dew']);
    expect(made.city.made.dew).toBe(true);
    expect(evolve(made, make)).toEqual(made);
    expect(() => evolve(made, {...make, tx: 'make-again'})).toThrow();
    expect(() => evolve({...made, wins: ['facility-b']}, {type: 'sample', id: 'dew'})).toThrow('已采集');
  });

  it('旧档的塔下编号仍可制备，塔下取号和岛上采样都不会写入七街来源', () => {
    const s = {...afterField(), stage: 3, contract: 'independent'};
    const tower = visit(s, 'tower');
    const numbered = evolve(tower, {type: 'cityProof', id: 'dew'});
    const old = JSON.parse(JSON.stringify(numbered));
    const cold = visit(old, 'cold');
    const dew = evolve(cold, {type: 'cityMake', id: 'dew'});
    expect(dew.items.dew).toBe(1);
    expect(dew.flags.pierWaterSample).toBeUndefined();
    expect(() => evolve(visit(old, 'westpier'), {type: 'pierSample'})).toThrow();

    const island = evolve({...old, wins: ['facility-b']}, {type: 'sample', id: 'dew'});
    expect(island.flags.pierWaterSample).toBeUndefined();
    expect(() => evolve(visit(island, 'cold'), {type: 'cityMake', id: 'dew'})).toThrow();
  });
});
