// Ported from ZeroEnemyDefinition.{h,cpp}. Distances/speeds are metres.
// HP, damage and unspecified timing remain the original editable prototype values.
const attack = (kind, name, shape, range, damage, windup, recovery, cooldown, extra = {}) => ({
  kind, name, shape, range, damage, windup, recovery, cooldown, active: .25,
  width: .7, innerRadius: 0, angle: 90, knockback: 1.8, statusDuration: 3,
  dps: 3, slowMultiplier: .65, interruptible: true, requireLOS: true, ...extra,
});
const base = {
  detectionRange: 16, loseTargetRange: 26, homeLeashRange: 35,
  scanHalfAngle: 42, scanPeriod: 4, patrolReaction: .4, patrolBlind: .5,
  loseSightSeconds: 3, lockdownDiscoveries: 3, armorReduction: 0, armorPoints: 0,
  armorRestartThreshold: .5, armorRestartSeconds: 3, restartAttackSpeed: 1.3,
  explosionThreshold: .3, explosionCountdown: 8, deathCancelsExplosion: true,
  explosionRadius: 10, coveredExplosionDamage: 12, shieldDuration: 6, shieldReduction: .5,
  siphonDuration: 3, siphonEnergyPerSecond: 10, siphonCooldownPerSecond: .5, siphonPullSpeed: 1.1,
  hookEscapeSeconds: 2, escapePresses: 5, executionUsesMaximumHealth: true,
  poolDuration: 4, poolRadius: 1.4, reinforcementRadius: 7.5, maxReinforcements: 2,
  reinforcementDelay: 5, alertSeconds: 30, beamDisabledSeconds: 15,
  beamRadius: 5.2, beamHeal: 4, beamMove: 1.25, beamAttack: 1.25, beamCorrosion: 3,
  electricRadius: 1.9, electricDamage: 4, electricPeriod: .5, hammerKnockdown: .7,
  divineMove: .3,
};
export const enemyDefinitions = {
  CyberRat: {...base, id: 'CyberRat', name: '赛博变异鼠', model: 'CyberRat', scale: 1,
    maxHP: 90, speed: 3.3, attacks: [
      attack('ClawPounce', '锐爪扑击', 'line', 4.7, 14, .65, .6, 2.8),
      attack('AcidSpit', '腐液喷吐', 'cone', 6.5, 10, .9, .65, 5, {angle: 60, active: .5}),
    ]},
  Executioner: {...base, id: 'Executioner', name: '清道夫处刑官·工装重击型', model: 'RecyclingBoss', scale: 1.25,
    maxHP: 420, speed: 2.05, armorReduction: .7, armorPoints: 100, attacks: [
      attack('HammerSlam', '液压重锤·裂地', 'circle', 3.7, 32, 1.1, 1, 5),
      attack('ArmSweep', '铁臂横扫', 'cone', 3.4, 23, .8, .9, 4, {innerRadius: 1.05, angle: 150, knockback: 6.2}),
      attack('ExecutionHook', '处刑钩·拖拽', 'line', 8.5, 0, 1, 1, 9),
    ]},
  Patrol: {...base, id: 'Patrol', name: '清道夫巡逻兵·雷蛛侦察型', model: 'ThunderSpider', scale: .8,
    maxHP: 140, speed: 2.55, attacks: [
      attack('BurstShot', '脉冲·三连点射', 'line', 11, 9, .65, 1.5, 4, {width: .35, active: .7}),
      attack('Reinforce', '天线·呼叫增援', 'circle', 12, 0, 1.3, .1, 30),
      attack('StunBaton', '机械爪·近身电击', 'cone', 2.3, 10, .9, .6, 3.4),
    ]},
  Overseer: {...base, id: 'Overseer', name: '重型清道夫·熔炉监工', model: 'ThunderSpider',
    appearance:'overseer-furnace', scale:1.6, bodyRadius:1.3, bodyHeight:2.68, hitRadius:1.12,
    maxHP: 500, speed: 1.7, armorReduction: .35, attacks: [
      attack('Stomp', '外骨骼践踏·震地', 'circle', 3.7, 30, .5, .8, 5),
      attack('Siphon', '虹吸软管·灵能抽取', 'line', 8.5, 0, .3, 2, 10, {width: .55, active: 3}),
      attack('Deposit', '活体投放·抽取舱', 'circle', 11, 0, 1.8, 2, 15),
    ]},
  RampantMutant: {...base, id: 'RampantMutant', name: '暴走赛博变异体·机械猎犬', model: 'HoundKing', scale: 1,
    maxHP: 100, speed: 3.3, attacks: [
      attack('PackPounce', '群体扑咬', 'line', 4.8, 13, .7, 1, 3.5),
      attack('ChainExplosion', '灵能过载·自爆', 'circle', 4.3, 65, 2, .1, 18),
      attack('Beam', '地脉光柱·再生', 'circle', 5.2, 0, .8, 0, 15),
      attack('CeilingDrop', '天降突袭', 'circle', 2.2, 23, 1, 1, 9),
    ]},
  DivineAvatar: {...base, id: 'DivineAvatar', name: '无敌尊上·神念化身', model: 'Nemesis', scale: 1.1,
    maxHP: 1000, speed: 0, attacks: [attack('DivineExecution', '神念处决·剧情保护', 'circle', 18, 0, 2, 2, 8)]},
  RecyclingBoss: {...base, id: 'RecyclingBoss', name: '回收站老板', model: 'RecyclingBoss', scale: 1,
    friendly: true, maxHP: 100, speed: 0, attacks: []},
  OldZhuo: {...base, id: 'OldZhuo', name: '老卓', model: 'OldZhuo', scale: 1,
    friendly: true, maxHP: 100, speed: 0, attacks: []},
};
export const enemyTypes = ['CyberRat','Executioner','Patrol','Overseer','RampantMutant','DivineAvatar'];
export function getEnemyDefinition(input = 'CyberRat') {
  const template = typeof input === 'string' ? enemyDefinitions[input] : enemyDefinitions[input.id] ?? base;
  if (!template) throw new Error(`Unknown enemy definition: ${input}`);
  const definition = {...template, ...(typeof input === 'object' ? input : {})};
  return {...definition, attacks: definition.attacks.map(spec => ({...spec}))};
}

// The dungeon is a many-enemy encounter with a 100HP player. Opt in explicitly:
// the original trial definitions above intentionally retain their old values.
const dungeonTuning = {
  CyberRat: {maxHP:28,speed:2.45,detectionRange:13,loseTargetRange:20,homeLeashRange:28,
    preferredRange:2.1,spacingRange:1.35,postAttackGap:.35,poolRadius:.9,poolDuration:3},
  Patrol: {maxHP:36,speed:2.05,detectionRange:14,loseTargetRange:22,homeLeashRange:30,
    preferredRange:4.5,spacingRange:2.8,postAttackGap:.45},
  Overseer: {maxHP:120,speed:1.45,armorReduction:.15,armorPoints:0,
    preferredRange:3.3,spacingRange:2.2,postAttackGap:.5,
    siphonDuration:2.2,siphonEnergyPerSecond:5,siphonCooldownPerSecond:.25,siphonPullSpeed:.65,
    explosionRadius:6,explosionDamage:48,coveredExplosionDamage:8,holdDuringExplosion:true,
    depositHealthThreshold:.65,depositChamberRange:4,requireChamberForDeposit:true},
};
const dungeonAttacks = {
  ClawPounce:{range:3.4,width:.45,damage:7,windup:.85,active:.32,recovery:.85,cooldown:2.2,
    statusDuration:2.5,dps:1.5,knockback:1.1,minRange:.45,maxRange:3.2,priority:10},
  AcidSpit:{range:5.4,damage:5,windup:1.05,active:.3,recovery:1,cooldown:5.5,
    statusDuration:2.5,dps:1.5,knockback:.4,minRange:1.7,maxRange:5.1,priority:5},
  BurstShot:{range:9,width:.24,damage:4,windup:.95,active:.7,recovery:1.3,cooldown:4,
    statusDuration:.75,slowMultiplier:.9,knockback:.3,minRange:2.1,maxRange:8.6,priority:10},
  StunBaton:{range:2.3,damage:6,windup:.95,recovery:.85,cooldown:3.5,
    statusDuration:1,slowMultiplier:.75,knockback:.8,maxRange:2.05,priority:20},
  Stomp:{range:3,damage:16,windup:1.15,active:.25,recovery:1.2,cooldown:5.5,
    knockback:1.6,staggerDuration:.25,maxRange:2.85,priority:12},
  Siphon:{range:6.5,width:.45,damage:0,windup:1.1,active:2.2,recovery:2,cooldown:7,
    minRange:2.2,maxRange:6.1,priority:8},
  Deposit:{windup:1.6,recovery:2,cooldown:12,maxRange:9,priority:16},
};

/** Encounter-only tuning. Pass allowReinforcements:true only with a spawn/budget handler. */
export function getDungeonEnemyDefinition(input='CyberRat',overrides={}) {
  const source=getEnemyDefinition(input),tuning=dungeonTuning[source.id];
  if(!tuning)throw new Error(`Unsupported dungeon enemy: ${source.id}`);
  const {allowReinforcements=false,...values}=overrides;
  const attacks=source.attacks.filter(a=>allowReinforcements||a.kind!=='Reinforce')
    .map(a=>({...a,...dungeonAttacks[a.kind]}));
  return getEnemyDefinition({...source,...tuning,combatProfile:'dungeon',...values,
    maxReinforcements:allowReinforcements?(values.maxReinforcements??source.maxReinforcements):0,
    attacks:values.attacks??attacks});
}
