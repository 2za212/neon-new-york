import {getDungeonEnemyDefinition, getEnemyDefinition} from './definitions.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const rats = [[0, 2, 4], [5, 1, 3, 7], [1, 4, 5, 6, 3]];
const entry = (id, role, {x,y,z}) => ({id, role, position: y===undefined ? {x,z} : {x,y,z}});

export function getCaveWave(wave) {
  const {trial} = CAVE_LAYOUT;
  const ratIndex = ['rats-1', 'rats-2', 'rats-3'].indexOf(wave);
  if (ratIndex >= 0) return rats[ratIndex].map(i => entry('CyberRat', 'rat', trial.ratSpawns[i]));
  if (wave === 'ranged') return trial.casterLedges.map(p => entry('Patrol', 'ranged', p));
  if (wave === 'shore') return ['CyberRat', 'Patrol', 'CyberRat'].map((id, i) => entry(id, 'shore', trial.shoreSpawns[i]));
  throw new Error('Unknown cave encounter: ' + wave);
}

export function getCaveEnemyDefinition(id, role) {
  const base = getDungeonEnemyDefinition(id);
  if (role === 'ranged') {
    const speed = 7.8, range = 12.4;
    const shot = base.attacks.find(a => a.kind === 'BurstShot');
    return getEnemyDefinition({...base, name:'守台残影', speed:0, bodyRadius:.52, scale:.72,
      detectionRange:range, loseTargetRange:range+3, homeLeashRange:1, maxHP:28,
      attacks:[{...shot, name:'灵矢', projectileSpeed:speed, range, minRange:0, maxRange:range-.65,
        width:.32, damage:4, knockback:0, statusDuration:0, slowMultiplier:1,
        windup:1.05, active:range/speed, recovery:.75, cooldown:3.3}]});
  }
  return getEnemyDefinition({...base, name:id==='CyberRat'?'变异鼠':'清道夫',
    maxHP:id==='CyberRat'?23:52, bodyRadius:id==='CyberRat'?.38:.7,
    detectionRange:35, loseTargetRange:55, homeLeashRange:55});
}
