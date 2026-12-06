import {practiceCount} from './city-opportunities.js';

const majorRealms = [
  {stage: 4, realmLabel: '筑基', hp: 20, mp: 5},
  {stage: 7, realmLabel: '结晶', hp: 40, mp: 10},
  {stage: 10, realmLabel: '金丹', hp: 60, mp: 15},
];

// This checks the additional practice requirement. The ordinary recipe still
// controls cultivation, materials, and permission to perform the breakthrough.
export function breakthroughPractice(s) {
  const realm = majorRealms.find(r => s.stage < r.stage);
  const count = realm ? practiceCount(s) : 0;
  const required = 2;
  return {
    count, required, extraHours: 12,
    hp: realm?.hp ?? 0, mp: realm?.mp ?? 0, realmLabel: realm?.realmLabel ?? '',
    eligible: !!realm && s.stage === realm.stage - 1 && count >= required,
  };
}

export function applyPracticeBonuses(s, attributes) {
  for (const realm of majorRealms) {
    const milestone = s.milestones?.[realm.stage];
    if (s.stage >= realm.stage && milestone?.refined === true) {
      attributes.hp += milestone.hp;
      attributes.mp += milestone.mp;
    }
  }
}
