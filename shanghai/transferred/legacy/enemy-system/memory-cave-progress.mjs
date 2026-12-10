import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

export const MEMORY_CAVE_LANDMARKS = {
  clue: CAVE_LAYOUT.torches.clue,
  rightGateApproach: CAVE_LAYOUT.fork.rightGateApproach,
};
export const MEMORY_CAVE_TORCHES = CAVE_LAYOUT.torches.torches;
export const MEMORY_CAVE_CLUE = '久旱的土，等来一滴甘霖。土里探出一点新绿。枝头的花开过，最后一片叶才落下。';
const order = ['rain', 'sprout', 'flower', 'leaf'];
const empty = Object.freeze([]);
const openingWaves = ['rats-1', 'rats-2', 'rats-3'];
const cinematicLengths = {'fog-in': 1.8, 'fog-out': 2.2, shake: 2.0, 'torch-glow': .8, 'torch-black': .26, 'fork-return': .65};

function near(position, point, radius = point.radius) {
  return Math.hypot(position.x - point.x, position.z - point.z) <= radius;
}

function insideBossArena(position) {
  const {center, width, depth} = CAVE_LAYOUT.boss;
  return Math.hypot((position.x-center.x)/(width*.29), (position.z-center.z)/(depth*.15)) < 1;
}

function fresh() {
  return {zone:'fork', phase:'fork', leftVisited:false, rightUnlocked:false, objectiveComplete:false,
    litTorches:empty, stoneOpen:false, shoreOpen:false, exitOpen:false, locked:false, autoWalk:false,
    fog:0, black:0, shake:0};
}

export function createMemoryCaveProgress() {
  let state = fresh();
  let elapsed = 0;
  const current = (event = null) => ({state, event});

  function enter(phase, patch, event) {
    elapsed = 0;
    state = {...state, locked:false, autoWalk:false, fog:0, black:0, shake:0, phase, ...patch};
    return current(event);
  }

  function getInteraction(position) {
    if (state.locked) return null;
    switch (state.zone) {
      case 'fork':
        if (state.rightUnlocked && near(position, CAVE_LAYOUT.fork.rightFog)) return 'right-portal';
        if (!state.rightUnlocked && near(position, CAVE_LAYOUT.fork.rightGateApproach)) return 'right-blocked';
        break;
      case 'trial':
        if (state.phase === 'door' && near(position, CAVE_LAYOUT.trial.gateApproach)) return 'stone-door';
        break;
      case 'torches': {
        if (state.phase !== 'puzzle') break;
        if (near(position, CAVE_LAYOUT.torches.clue)) return 'clue';
        const torch = MEMORY_CAVE_TORCHES.find(point => near(position, point, 2.25));
        if (torch) return 'torch:' + torch.id;
        break;
      }
      case 'boss':
        if (state.exitOpen && near(position, CAVE_LAYOUT.boss.exit)) return 'exit-portal';
    }
    return null;
  }

  function update(position, dt = 0, grounded = true) {
    const phase = state.phase;
    if (Object.hasOwn(cinematicLengths, phase)) {
      elapsed += Math.max(0, dt);
      const t = Math.min(1, elapsed / cinematicLengths[phase]);
      switch (phase) {
        case 'fog-in':
          if (t === 1) return enter('fog-out', {zone:'trial', fog:1, locked:true, autoWalk:true}, 'zone:trial');
          state = {...state, fog:t};
          break;
        case 'fog-out':
          if (t === 1) return enter('door', {});
          state = {...state, fog:1-t};
          break;
        case 'shake':
          if (t === 1) return enter('rats-1', {}, 'spawn:rats-1');
          state = {...state, shake:Math.sin(Math.PI*t)};
          break;
        case 'torch-glow':
          if (t === 1) return enter('torch-black', {locked:true, black:1, litTorches:empty});
          break;
        case 'torch-black':
          if (t === 1) return enter('fork-return', {zone:'fork', locked:true, black:1, rightUnlocked:true}, 'zone:fork');
          break;
        case 'fork-return':
          if (t === 1) return enter('right-open', {});
          state = {...state, black:1-t};
          break;
      }
    } else if (phase === 'fork' && near(position, CAVE_LAYOUT.fork.leftFog)) {
      return enter('fog-in', {locked:true, autoWalk:true, leftVisited:true}, 'fog');
    } else if (phase === 'crossing' && grounded && near(position, CAVE_LAYOUT.trial.shore)) {
      return enter('shore', {}, 'spawn:shore');
    } else if (phase === 'shore-clear' && near(position, CAVE_LAYOUT.trial.shoreFog)) {
      return enter('puzzle', {zone:'torches'}, 'zone:torches');
    } else if (phase === 'island-entry' && insideBossArena(position)) {
      return enter('boss', {}, 'spawn:boss');
    }
    return current();
  }

  function clearWave(wave) {
    if (wave !== state.phase) return current();
    const i = openingWaves.indexOf(wave);
    if (i >= 0 && i+1 < openingWaves.length) {
      const next = openingWaves[i+1];
      return enter(next, {}, 'spawn:'+next);
    }
    if (wave === 'rats-3') return enter('crossing', {stoneOpen:true}, 'spawn:ranged');
    if (wave === 'shore') return enter('shore-clear', {shoreOpen:true});
    if (wave === 'boss') return enter('complete', {exitOpen:true}, 'victory');
    return current();
  }

  function interact(position) {
    const target = getInteraction(position);
    if (target === 'stone-door') return enter('shake', {locked:true}, 'door-shake');
    if (target === 'right-portal') return enter('island-entry', {zone:'boss'}, 'zone:boss');
    if (target === 'exit-portal') {
      const destination = CAVE_LAYOUT.boss.exitDestination;
      if (destination && Number.isFinite(destination.x) && Number.isFinite(destination.z)) {
        return {state, event:'exit-transfer', destination};
      }
      return current('exit-unbound');
    }
    if (!target?.startsWith('torch:')) return current(target);
    const id = target.slice(6);
    if (state.litTorches.includes(id)) return current('already-lit');
    if (order[state.litTorches.length] !== id) {
      state = {...state, litTorches:empty};
      return current('wrong');
    }
    const litTorches = [...state.litTorches, id];
    if (litTorches.length === order.length) {
      return enter('torch-glow', {locked:true, litTorches, objectiveComplete:true}, 'torches-complete');
    }
    state = {...state, litTorches};
    return current('lit');
  }

  function retry() {
    switch (state.phase) {
      case 'fog-in': case 'fog-out': case 'shake':
        return enter('door', {zone:'trial', leftVisited:true});
      case 'torch-glow': case 'torch-black': case 'fork-return':
        return enter('right-open', {zone:'fork', litTorches:empty, rightUnlocked:true});
      case 'boss':
        return enter('island-entry', {});
      default:
        return current();
    }
  }

  function getCheckpoint() {
    const {zone, phase} = state;
    const area = CAVE_LAYOUT[zone];
    if (zone === 'fork' && state.rightUnlocked) return {position:area.returnSpawn, waves:[]};
    if (phase === 'crossing') return {position:{x:0, z:area.lavaStart.z+2}, waves:['ranged']};
    if (phase === 'shore' || phase === 'shore-clear') {
      return {position:{x:0, z:area.shore.z+5}, waves:phase === 'shore'?['shore']:[]};
    }
    return {position:area.spawn, waves:openingWaves.includes(phase)?[phase]:[]};
  }
  function reset() {
    state = fresh();
    elapsed = 0;
    return state;
  }
  function startAtBossIsland() {
    reset();
    return enter('island-entry', {zone:'boss',leftVisited:true,stoneOpen:true,shoreOpen:true,objectiveComplete:true,rightUnlocked:true});
  }
  return {update, getInteraction, interact, clearWave, retry, getCheckpoint, getState:() => state, reset, startAtBossIsland};
}
