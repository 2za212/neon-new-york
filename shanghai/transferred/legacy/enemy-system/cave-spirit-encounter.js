import * as T from 'three';
import {createCaveSpiritFight} from './cave-spirit-fight.js';
import {loadCaveSpiritAvatar} from './cave-spirit-avatar.js';
import {createCaveSpiritEffects} from './cave-spirit-effects.js';
import {arrivalDuration,rematchDuration} from './island-sealed-entry.js';

const targetNames = {ember:'无盾灵火', orb:'返心珠'};

// The offshore body never enters the player's list of damageable opponents.
// The live target uses the same foot, height and radius convention as a skinned enemy.
export async function loadCaveSpiritEncounter({scene, opponents, onContact, openingSkill,rematch=false}) {
  const avatar = await loadCaveSpiritAvatar();
  const formationSeconds=rematch?rematchDuration:arrivalDuration;
  const fight = createCaveSpiritFight(undefined,Math.random,{openingSkill,duel:true,formationSeconds});
  const effects = createCaveSpiritEffects(scene);
  const sockets = {core:new T.Vector3(), left:new T.Vector3(), right:new T.Vector3(), eyes:new T.Vector3()};
  let state = fight.getState();
  const proxies = new Map();
  scene.add(avatar.group);

  function removeProxy(proxy) {
    const i = opponents.indexOf(proxy);
    if (i !== -1) opponents.splice(i, 1);
    proxies.delete(proxy.id);
  }

  function syncProxy(t) {
    let proxy = proxies.get(t.key);
    if (!proxy) {
      const key = t.key;
      const actor = new T.Object3D();
      actor.name = targetNames[t.id];
      const target = {
        id:key, name:actor.name, actor, rig:actor, state:'exposed', maxHP:t.maxHP, counterable:t.id==='orb',
        get hp() {
          return state.targets.find(active => active.key === key)?.hp ?? 0;
        },
        receiveDamage(amount, context) {
          const accepted = fight.strike(key, amount, context);
          if (accepted > 0) {
            state = fight.getState();
            onContact(target, accepted, context);
          }
          return accepted;
        },
      };
      proxy = target;
      proxies.set(key,target);
      opponents.push(target);
    }
    proxy.actor.position.set(t.x, Math.max(0, t.y - t.radius), t.z);
    proxy.height = t.y + t.radius - proxy.actor.position.y;
    proxy.hitRadius = t.radius;
    proxy.actor.updateMatrixWorld();
  }

  function pose(dt) {
    avatar.update(dt, state);
    for (const key of Object.keys(sockets)) avatar.getSocket(key, sockets[key]);
    effects.update(dt, {...state, sockets});
    for (const proxy of proxies.values()) {
      if (!state.targets.some(t => t.key === proxy.id)) removeProxy(proxy);
    }
    for (const t of state.targets) syncProxy(t);
  }
  pose(0);
  return {
    getState:() => state,
    formationSeconds,
    aimedAtHeart:fight.aimedAtHeart,
    releaseArt:fight.releaseArt,
    // Borrow the animated pose for one render frame. The fight owns all targets.
    get sockets(){return sockets;},
    update(dt, player) {
      const result = fight.update(dt, {...player, core:sockets.core, palm:sockets.left});
      state = result.state;
      pose(dt);
      return result;
    },
    dispose() {
      for (const proxy of proxies.values()) removeProxy(proxy);
      effects.dispose();
      avatar.group.removeFromParent();
      avatar.dispose();
    },
  };
}
