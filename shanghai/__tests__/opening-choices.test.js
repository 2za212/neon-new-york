import {arriveAtTraining} from '../../scripts/rooftop-checkpoints.mjs';
import {describe, expect, it} from 'vitest';
import {SITES} from '../city-cultivation.js';
import {createStore, evolve, fresh, quest} from '../cultivation-state.js';
import {canVisitTide} from '../pier-tide.js';

function afterLessons() {
  let s = evolve(fresh(), {type: 'film'});
  for(const event of arriveAtTraining)s=evolve(s,event);
  s = evolve(s, {type: 'lesson', id: 'attackLesson'});
  return evolve(s, {type: 'lesson', id: 'dodgeLesson'});
}

function visit(s, id) {
  const {x, z} = SITES[id];
  const street = evolve(s, {type: 'cityMove', id, x, z});
  return evolve(street, {type: 'cityVisit', id, x, z});
}

function fight(s, id, outcome = 'won') {
  s = evolve(s, {type: 'enter', id, tx: 'enter-' + id});
  return evolve(s, {type: 'finish', instance: s.active.instance, outcome,
    hp: 75, mp: 10, seconds: 25, hits: ['sword']});
}

describe('学校随队登记和货场疏散', () => {
  it.each([
    [true, true], [true, false], [false, true], [false, false],
  ])('随队登记 %s、货场疏散 %s 均可去渡口取样、回住宅修炼和晋升', (sign, evacuate) => {
    let s = afterLessons();
    s = sign ? evolve(s, {type: 'schoolSignoff'}) : fight(s, 'duel');
    expect(quest(s)).toBe(3);
    expect(s.flags.duel).toBe(true);
    expect(!!s.flags.schoolSignoff).toBe(sign);
    expect(s.learned).toEqual(['sword', 'edge']);
    s = evolve(visit(s, 'cargo'), {type: 'travel', id: 'cargo'});
    const before = s;
    s = evacuate ? evolve(s, {type: 'fieldEvacuate', tx: 'open-gate'}) : fight(s, 'field');
    expect(quest(s)).toBe(4);
    expect(s.flags.field).toBe(true);
    expect(!!s.flags.fieldEvacuated).toBe(evacuate);
    expect(s.credits - before.credits).toBe(160);
    expect(s.wins).toEqual(evacuate ? [] : ['field']);
    expect(s.metrics.encounters.map(e => e.id)).toEqual([
      ...(sign ? [] : ['duel']), ...(evacuate ? [] : ['field']),
    ]);
    expect(s.mastery).toEqual(evacuate ? {} : {sword: 18});
    if (evacuate) {
      expect(s.metrics).toEqual(before.metrics);
      expect([s.hp, s.mp, s.xp, s.hours]).toEqual([before.hp, before.mp, before.xp, before.hours]);
      expect(evolve(s, {type: 'fieldEvacuate', tx: 'open-gate'})).toEqual(s);
    }
    expect(() => evolve(s, {type: 'fieldEvacuate', tx: 'new-click'})).toThrow('已经完成');
    expect(canVisitTide(s)).toBe(true);
    s = evolve(visit(s, 'westpier'), {type: 'pierSample'});
    s = evolve(visit(s, 'home'), {type: 'travel', id: 'home'});
    s = evolve(s, {type: 'meditate', hours: 'cap'});
    s = evolve(s, {type: 'break'});
    expect(s.stage).toBe(2);
    expect(s.city.proofs.dew).toBe(true);
    expect(quest(s)).toBe(5);
    expect(evolve(s, {type: 'accept', id: 'research'}).flags.accepted).toBe('research');
  });

  it('周岚只在学校给完成 J、K 的角色登记，进入战斗或重复登记均不受理', () => {
    const s = afterLessons(), sign = {type: 'schoolSignoff', tx: 'sign'};
    for (const missing of ['awake', 'attackLesson', 'dodgeLesson']) {
      expect(() => evolve({...s, flags: {...s.flags, [missing]: false}}, sign)).toThrow();
    }
    for (const absent of [visit(s, 'school'), evolve(s, {type: 'travel', id: 'home'}),
      evolve(s, {type: 'enter', id: 'duel', tx: 'ongoing'})]) {
      expect(() => evolve(absent, sign)).toThrow();
    }
    const signed = evolve(s, sign);
    expect(evolve(signed, sign)).toEqual(signed);
    expect(() => evolve(signed, {type: 'schoolSignoff'})).toThrow('已经完成');
    const priorDuel = fight(s, 'duel', 'lost');
    expect(() => evolve(priorDuel, sign)).toThrow('已经完成');
    expect(priorDuel.flags.schoolSignoff).toBeUndefined();
  });

  it('开门需学校资格、滨江货场作业现场和非战斗状态，街面和同属货运的别站不可代办', () => {
    const s = afterLessons(), evacuate = {type: 'fieldEvacuate'};
    expect(() => evolve(evolve(visit(s, 'cargo'), {type: 'travel', id: 'cargo'}), evacuate)).toThrow('学校入门');
    const signed = evolve(s, {type: 'schoolSignoff'});
    const arrived = visit(signed, 'cargo');
    for (const wrong of [signed, arrived, evolve(visit(signed, 'eastport'), {type: 'travel', id: 'cargo'}),
      evolve(evolve(arrived, {type: 'travel', id: 'cargo'}), {type: 'enter', id: 'field', tx: 'field'})]) {
      expect(() => evolve(wrong, evacuate)).toThrow();
    }
  });

  it('V1 旧档可接续，疏散存档重读后补贴只结算一次，真正参战才登记命中与熟练', () => {
    const saves = new Map();
    const storage = {getItem: k => saves.get(k) ?? null, setItem: (k, v) => saves.set(k, v)};
    const old = fight(afterLessons(), 'duel');
    delete old.city; // Early V1 saves tracked the activity area alone.
    const store = createStore(storage);
    store.importSave(JSON.stringify({...old, area: 'cargo'}));
    const evacuated = store.apply({type: 'fieldEvacuate', tx: 'gate'});
    const reopened = createStore(storage);
    expect(reopened.apply({type: 'fieldEvacuate', tx: 'gate'})).toEqual(evacuated);
    expect(() => reopened.apply({type: 'fieldEvacuate'})).toThrow('已经完成');
    expect(reopened.data.flags.schoolSignoff).toBeUndefined();
    expect(reopened.data.flags.fieldEvacuated).toBe(true);
    expect(reopened.data.wins).toEqual([]);
    const battle = fight(reopened.data, 'field');
    expect(battle.credits).toBe(evacuated.credits);
    expect(battle.wins).toContain('field');
    expect(battle.mastery.sword).toBe(18);
    expect(() => evolve(battle, {type: 'enter', id: 'field', tx: 'again'})).toThrow();
    reopened.importSave(JSON.stringify({...fight(old, 'field'), area: 'cargo'}));
    expect(() => reopened.apply({type: 'fieldEvacuate'})).toThrow('已经完成');
    expect(reopened.data.flags.fieldEvacuated).toBeUndefined();
  });
});
