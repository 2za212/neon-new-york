import * as T from 'three';
import {loadNativeGLTF,loadNativeTexture,nativeJSONResponse} from './native-assets.js';
import {loadPalmAvatar} from './nyc-palm-avatar.js';
import {sprintSpeed} from './nyc-motor.js';
import {createRapierBlendSpace, gaitPhaseOffset, isCardinalRapierSample, rapierBlendInput} from './nyc-rapier-locomotion.js';
import {createBladeSweepSampler, createSwordEffects} from './nyc-sword-effects.js';
import {createRapierAfterimages} from './nyc-rapier-afterimages.js';
import {createPoseMixer} from './nyc-pose-mixer.js';
import {createBladeReleaseClock} from './nyc-blade-timing.js';
import {swordEnergy} from './nyc-sword-projectiles.js';

const directory = './ue-voxel/';
const locomotionFiles = {Idle: 'idle', Walking: 'walk', Running: 'run', Jump: 'jump'};
const actionRoles = [
  'dodge-forward', 'dodge-left', 'dodge-right', 'dodge-back',
  'punch', 'charged-punch', 'hurt', 'death',
  'skill-1', 'skill-2', 'skill-3',
  'meditate-enter', 'meditate-rise', 'meditate-idle',
];
const avatarHeight = 1.75;
const walkingSpeed = 1.35;
const authoredWalkingSpeed = 1.1; // m/s on the unscaled voxel rig.
const fittedSprintSpeed = 6.6; // m/s at the existing fitted run cadence.
const facingCorrection = -Math.PI / 2; // UE +X to the motor's +Z.
const jumpTakeoff = 10 / 34;
const jumpTouchdown = 22 / 34;
const landingDuration = .18;
const fadeDuration = .08;
const strideRate = 1.08;
function playbackRate(role) {
  if (role.startsWith('slash-')) return 1.25;
  if (role.startsWith('rapier-skill-')) return 1.3;
  if (role.startsWith('skill-') || role === 'charged-punch') return 1.22;
  if (role === 'punch') return 1.3;
  if (role.startsWith('dodge-') || ['hurt', 'knockdown', 'rise'].includes(role)) return 1.16;
  if (role === 'Running') return 1.2;
  return strideRate;
}
const rapierFiles = {
  Idle: 'idle', Jump: 'jump',
  'slash-1': 'attack-1', 'slash-2': 'attack-2', 'slash-3': 'attack-3',
  'dodge-forward': 'dodge-forward', 'dodge-back': 'dodge-back',
  'dodge-left': 'dodge-left', 'dodge-right': 'dodge-right',
  'rapier-skill-1': 'skill-1', 'rapier-skill-2': 'skill-2', 'rapier-skill-3': 'skill-3',
  hurt: 'hurt', death: 'death', knockdown: 'knockdown', rise: 'rise',
};
// The seven mystic skills keep the original voxel casting clips even while
// equipped. Q/E/R sword skills use their own explicit roles.
const allActionRoles = [...actionRoles, 'slash-1', 'slash-2', 'slash-3',
  'rapier-skill-1', 'rapier-skill-2', 'rapier-skill-3', 'knockdown', 'rise'];
// Measured from the skinned model at 32 equal intervals across each named clip.
// These local lifts compensate for poses that intersect the ground while
// preserving the original midair poses and the meditation rise into a hover.
const groundLifts = {
  A_Dead: [
    0, 0, 0, 0, 0, 0, 0, .014, .052, .167, .114, .206, .204, .189, .2, .226,
    .277, .365, .344, .237, .244, .222, .211, .211, .218, .23, .246, .257, .261,
    .262, .261, .261, .261,
  ],
  MonkH__Anim_Monk_sit: [
    0, 0, .004, .005, .002, 0, 0, 0, 0, 0, 0, 0, .004, .025, .033, .041, .053,
    .064, .074, .08, .087, .13, .175, .199, .196, .197, .198, .199, .201, .201,
    .2, .2, .2,
  ],
  MonkH__Anim_Monk_sitrise: [.2, .191, .18, .168, .149, .123, .094, .064, .034, .003, 0],
  A_Voxel_Rapier_Dead1: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .002, .013, .019, .017,
    .032, .044, .072, .099, .094, .122, .149, .136, .087, .065, .09,
    .136, .155, .152, .158, .149,
  ],
  A_Voxel_Rapier_hit_knockdown01: [
    0, 0, .012, .074, .137, .265, .365, .425, .454, .46, .458, .448,
    .432, .41, .386, .365, .345, .328, .315, .301, .286, .269, .253,
    .233, .199, .15, .12, .088, .069, .088, .142, .204, .264,
  ],
  A_Voxel_Rapier_rise1: [
    .264, .305, .346, .391, .425, .447, .461, .482, .501, .509, .496,
    .495, .533, .522, .558, .392, .502, .474, .385, .278, .154, 0, 0, 0,
    .002, .004, .005, .005, .006, .007, .005, 0, 0,
  ],
};

function authoredJumpLift(asset, clip) {
  const left = asset.scene.getObjectByName('foot_l');
  const right = asset.scene.getObjectByName('foot_r');
  if (!left || !right) throw new Error('The rapier jump needs both foot bones.');
  const mixer = new T.AnimationMixer(asset.scene);
  const action = mixer.clipAction(clip).play();
  action.paused = true;
  const point = new T.Vector3();
  const heights = [];
  for (let frame = 0; frame <= 32; frame++) {
    action.time = clip.duration * frame / 32;
    mixer.update(0);
    asset.scene.updateMatrixWorld(true);
    heights.push(Math.min(left.getWorldPosition(point).y, right.getWorldPosition(point).y));
  }
  mixer.stopAllAction();
  return heights.map(height => -Math.max(0, height - heights[0]));
}

function getSkeleton(model) {
  const bones = new Map();
  model.traverse(node => {
    if (node.isBone) bones.set(node.name, node);
  });
  if (!bones.has('root')) throw new Error('The voxel character has no root bone.');
  return bones;
}

function hasMotion(track) {
  const {values} = track;
  const size = track.getValueSize();
  if (track instanceof T.QuaternionKeyframeTrack && size === 4) {
    const first = new T.Quaternion().fromArray(values).normalize();
    const sample = new T.Quaternion();
    for (let offset = size; offset < values.length; offset += size) {
      sample.fromArray(values, offset).normalize();
      if (1 - Math.abs(first.dot(sample)) > 1e-7) return true;
    }
    return false;
  }
  return values.some((value, index) => Math.abs(value - values[index % size]) > 1e-4);
}

function getClip(asset, file, bones, modelScale) {
  if (asset.animations.length !== 1 || !(asset.animations[0].duration > 0)) {
    throw new Error(`${file}.glb must contain one animation.`);
  }
  const [clip] = asset.animations;
  const exportedBones = getSkeleton(asset.scene);
  for (const [name, bone] of bones) {
    const exported = exportedBones.get(name);
    if (!exported || exported.parent?.isBone !== bone.parent?.isBone ||
        (bone.parent?.isBone && exported.parent.name !== bone.parent.name) ||
        exported.position.distanceToSquared(bone.position) > 1e-8 ||
        1 - Math.abs(exported.quaternion.dot(bone.quaternion)) > 1e-6 ||
        exported.scale.distanceToSquared(bone.scale) > 1e-8) {
      throw new Error(`${file}.glb uses a different skeleton at ${name}.`);
    }
  }
  for (const track of clip.tracks) {
    const {nodeName} = T.PropertyBinding.parseTrackName(track.name);
    if (!bones.has(nodeName)) throw new Error(`Cannot bind the animation track ${track.name}.`);
  }
  // The collision motor supplies world travel and airborne height.
  clip.tracks = clip.tracks.filter(track => track.name !== 'root.position');
  if (!clip.tracks.some(hasMotion)) {
    throw new Error(`${file}.glb has no changing bone keys after discarding root travel.`);
  }
  const rootRotation = clip.tracks.find(track => track.name === 'root.quaternion');
  if (rootRotation) {
    const {values} = rootRotation;
    if (rootRotation.getValueSize() !== 4) {
      throw new Error(`${file}.glb must use linear or step root rotation keys.`);
    }
    // Retargeted clips can begin with a different forward axis. Align the
    // first key to the bind pose and preserve turns relative to that key.
    const rotation = new T.Quaternion();
    const correction = bones.get('root').quaternion.clone()
      .multiply(rotation.fromArray(values).invert());
    for (let offset = 0; offset < values.length; offset += 4) {
      rotation.fromArray(values, offset).premultiply(correction).normalize().toArray(values, offset);
    }
  }
  const isRapierJump = clip.name.startsWith('A_Voxel_Rapier_jump1_Z1');
  const lift = isRapierJump ? authoredJumpLift(asset, clip) : groundLifts[clip.name.replace(/_\d+$/, '')];
  if (lift) {
    const root = bones.get('root').position;
    const times = lift.map((_, frame) => clip.duration * frame / 32);
    const positions = lift.flatMap(y => [root.x, root.y + y / (isRapierJump ? 1 : modelScale), root.z]);
    clip.tracks.push(new T.VectorKeyframeTrack('root.position', times, positions));
  }
  clip.optimize();
  return clip;
}

function fitCharacter(model, root) {
  const bounds = new T.Box3(), meshBounds = new T.Box3();
  let hasSkin = false;
  model.updateMatrixWorld(true);
  model.traverse(node => {
    if (!node.isMesh) return;
    hasSkin ||= node.isSkinnedMesh;
    node.castShadow = node.receiveShadow = true;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    bounds.union(meshBounds.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld));
  });
  const height = bounds.max.y - bounds.min.y;
  if (!hasSkin || !Number.isFinite(height) || height <= 0) {
    throw new Error('idle.glb must contain the voxel character and its skin.');
  }
  const scale = avatarHeight / height;
  const origin = root.getWorldPosition(new T.Vector3());
  origin.y = bounds.min.y;
  const fitted = new T.Group();
  fitted.add(model);
  fitted.rotation.y = facingCorrection;
  fitted.scale.setScalar(scale);
  fitted.position.copy(origin).multiplyScalar(-scale).applyQuaternion(fitted.quaternion);
  return fitted;
}

async function loadUEAvatar(scene) {
  const loader = {loadAsync:loadNativeGLTF};
  const load = file => loader.loadAsync(`${directory}${file}.glb`);
  const idle = await load(locomotionFiles.Idle);
  const model = idle.scene;
  const bones = getSkeleton(model);
  const fittedCharacter = fitCharacter(model, bones.get('root'));
  const mixer = new T.AnimationMixer(model);
  const actions = new Map();
  const clips = {};
  const addClip = (role, file, asset) => {
    const clip = getClip(asset, file, bones, fittedCharacter.scale.x);
    clips[role] = clip.name;
    const action = mixer.clipAction(clip);
    actions.set(role, action);
    return action;
  };
  addClip('Idle', locomotionFiles.Idle, idle);
  const loadAction = async (role, file) => {
    if (role === 'Idle') return;
    try {
      addClip(role, file, await load(file));
    } catch (error) {
      if (Object.hasOwn(locomotionFiles, role)) throw error;
      if (error.response?.status !== 404) console.warn(`[NYC] ${role} animation unavailable`, error);
    }
  };
  await Promise.all([
    ...Object.entries(locomotionFiles).map(([role, file]) => loadAction(role, file)),
    ...actionRoles.map(role => loadAction(role, role)),
  ]);

  const group = new T.Group();
  group.add(fittedCharacter);
  const fittedWalkingSpeed = authoredWalkingSpeed * fittedCharacter.scale.x;
  scene.add(group);
  const rapierClips = {};
  let rapier = null;
  const manifestResponse = await nativeJSONResponse('./ue-rapier/blendspace.json');
  if (manifestResponse.ok) {
    try {
      const manifest = await manifestResponse.json();
      const rapierLoad = file => loader.loadAsync(`./ue-rapier/${file}`);
      for (const [role, file] of Object.entries(rapierFiles)) {
        const asset = await rapierLoad(`${file}.glb`);
        const clip = getClip(asset, file, bones, fittedCharacter.scale.x);
        rapierClips[role] = clip.name;
        actions.set(`rapier:${role}`, mixer.clipAction(clip));
      }
      const samples = [];
      for (const [sourceIndex, sample] of manifest.samples.entries()) {
        if (!isCardinalRapierSample(sample)) continue;
        const asset = await rapierLoad(sample.file);
        const clip = getClip(asset, sample.file, bones, fittedCharacter.scale.x);
        const action = mixer.clipAction(clip);
        const dx = sample.position[0] - 50, dy = sample.position[1] - 50;
        const radius = Math.hypot(dx, dy);
        samples.push({...sample, sourceIndex, action, idle: radius === 0, offset: gaitPhaseOffset(sample.file),
          directionX: radius ? dx / radius : 0, directionY: radius ? dy / radius : 0});
      }
      const swordAsset = await rapierLoad(manifest.sword.file);
      const sword = new T.Group();
      sword.name = 'Equipped rapier';
      sword.position.fromArray(manifest.sword.position);
      sword.quaternion.fromArray(manifest.sword.quaternion);
      sword.scale.fromArray(manifest.sword.scale);
      sword.add(swordAsset.scene);
      sword.traverse(node => {
        if (node.isMesh) node.castShadow = node.receiveShadow = true;
      });
      const hand = bones.get(manifest.sword.bone);
      if (!hand) throw new Error('The rapier attachment bone is unavailable.');
      hand.add(sword);
      sword.visible = false;
      rapier = {manifest, samples, sword, blend: createRapierBlendSpace(samples),
        sourceWeights: Array(manifest.samples.length).fill(0)};
      const notifyResponse = await nativeJSONResponse('./ue-rapier/attack-events.json');
      if (!notifyResponse.ok) throw new Error('The rapier notify data is unavailable.');
      const data = await notifyResponse.json(), textureLoader = {loadAsync:loadNativeTexture};
      rapier.bladeSweeps = new Map();
      for (const role of ['rapier-skill-1', 'rapier-skill-2']) {
        const clip = actions.get(`rapier:${role}`).getClip();
        const events = data.clips[rapierFiles[role]].events;
        const sockets = data.sockets['/Game/VoxelCharacter/SKM_Reference_UniformVoxel'];
        rapier.bladeSweeps.set(role, createBladeSweepSampler(group, sword, clip, events,
          {sockets, releaseTimes:swordEnergy[role].releases}));
      }
      const textureNames = {trail:'Trail_T', slash:'Flow_Sword_T', wave:'wave_T', spark:'Spark_T'};
      const textures = Object.fromEntries(await Promise.all(Object.entries(textureNames).map(async ([key, name]) => {
        const texture = await textureLoader.loadAsync(`./ue-rapier/effects/${name}.png`);
        texture.flipY = false;texture.wrapS = texture.wrapT = T.RepeatWrapping;
        return [key, texture];
      })));
      const slash = await rapierLoad('effects/circle_slash.glb');
      let slashGeometry;
      slash.scene.traverse(node=>{if(node.isMesh&&!slashGeometry)slashGeometry=node.geometry;});
      rapier.effects = createSwordEffects({parent:group,bones,data,textures,slashGeometry,bladeSweeps:rapier.bladeSweeps});
      rapier.afterimages=createRapierAfterimages({actor:group,body:fittedCharacter,sword,parent:rapier.effects.group});
      group.userData.dodgeAfterimages=rapier.afterimages.stats;
    } catch (error) {
      rapier = null;
      console.error('[NYC] Rapier assets failed validation', error);
    }
  } else if (manifestResponse.status !== 404) {
    throw new Error(`Unable to read rapier BlendSpace: HTTP ${manifestResponse.status}`);
  }
  group.userData.avatar = {source: 'Unreal Engine', clips, weapons: {rapier: rapierClips}};
  let active, wasGrounded = true, launchSpeed = 0;
  let forcedAction = null, weapon = null, blendPhase = 0, idleClock = 0;
  const unarmedSamples = ['Idle', 'Walking', 'Running'].map(role => ({
    action: actions.get(role), idle: role === 'Idle', offset: gaitPhaseOffset(locomotionFiles[role] + '.glb'),
  }));
  let gaitWeights = [];
  let pivotTime = 0;
  const targetPose = new Map();
  const poses = createPoseMixer(mixer, bones.values());
  const keyFor = role => weapon === 'rapier' && Object.hasOwn(rapierFiles, role) ? `rapier:${role}` : role;
  const actionFor = role => actions.get(keyFor(role));
  for (const key of ['Jump', 'rapier:Jump']) {
    const action = actions.get(key);
    if (action) {
      action.setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
  }

  function switchPose(key, duration) {
    if (active === key) return false;
    poses.transition(duration);
    active = key;
    targetPose.clear();
    return true;
  }

  function enter(role, restart = false) {
    const key = keyFor(role);
    const next = actions.get(key);
    if (active === key && !restart) return next;
    const duration = role === 'Jump' ? .12 : fadeDuration;
    if (!switchPose(key, duration)) poses.transition(duration);
    next.reset().setEffectiveTimeScale(playbackRate(role));
    targetPose.set(next, 1);
    group.userData.motion = role;
    return next;
  }

  function updateMovement(state) {
    const {dt, speed} = state;
    const armed = weapon === 'rapier';
    const entered = switchPose(armed ? 'rapier:movement' : 'movement', .15);
    const samples = armed ? rapier.samples : unarmedSamples;
    const run = T.MathUtils.clamp((speed - walkingSpeed) / (sprintSpeed - walkingSpeed), 0, 1);
    const idle = Math.max(0, 1 - speed / walkingSpeed);
    const position = armed ? rapierBlendInput(state, walkingSpeed) : null;
    const desired = armed ? rapier.blend.weights(...position) : [idle, 1 - idle - run, run];
    if (entered) {
      gaitWeights = desired.slice();
      pivotTime = 0;
    }
    // The capsule responds immediately. Give the legs and sword arm a short
    // follow-through when the player snaps the stick between two directions.
    if (armed) {
      let fromX = 0, fromY = 0;
      for (let i = 0; i < samples.length; i++) {
        fromX += gaitWeights[i] * samples[i].directionX;
        fromY += gaitWeights[i] * samples[i].directionY;
      }
      const toX = position[0] - 50, toY = position[1] - 50;
      const lengths = Math.hypot(fromX, fromY) * Math.hypot(toX, toY);
      if (lengths > 1 && fromX * toX + fromY * toY < -.45 * lengths) pivotTime = .12;
    }
    const follow = 1 - Math.exp(-dt / (pivotTime > 0 ? .13 : .07));
    pivotTime = Math.max(0, pivotTime - dt);
    let cadence = 0, total = 0;
    for (let i = 0; i < samples.length; i++) {
      let w = T.MathUtils.lerp(gaitWeights[i], desired[i], follow);
      if (w < .0001 && desired[i] === 0) w = 0;
      gaitWeights[i] = w;
      total += w;
    }
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      gaitWeights[i] /= total;
      if (sample.idle) continue;
      let rate = strideRate * (sample.rateScale || 1);
      if (!armed) rate = i === 2 ? playbackRate('Running') : strideRate * Math.min(walkingSpeed / fittedWalkingSpeed, 1.4);
      cadence += gaitWeights[i] * rate / sample.action.getClip().duration;
    }
    const pace = T.MathUtils.lerp(1, sprintSpeed / fittedSprintSpeed, run);
    blendPhase = (blendPhase + dt * cadence * pace) % 1;
    idleClock += dt * strideRate;
    targetPose.clear();
    samples.forEach((sample, i) => {
      const action = sample.action, duration = action.getClip().duration;
      if (armed) rapier.sourceWeights[sample.sourceIndex] = gaitWeights[i];
      if (gaitWeights[i] === 0) return;
      action.paused = true;
      action.time = sample.idle ? idleClock % duration : ((blendPhase + sample.offset + 1) % 1) * duration;
      targetPose.set(action, gaitWeights[i]);
    });
    group.userData.motion = speed < .12 ? 'Idle' : run >= .5 ? 'Running' : 'Walking';
    if (armed) group.userData.blendspace = {position, weights: rapier.sourceWeights, phase: blendPhase};
    else delete group.userData.blendspace;
  }

  function setWeapon(next) {
    if (next !== null && (next !== 'rapier' || !rapier)) return false;
    if (next === weapon) return true;
    if (forcedAction) return false;
    rapier?.afterimages.clear();
    weapon = next;
    if (rapier) rapier.sword.visible = weapon === 'rapier';
    group.userData.weapon = weapon;
    return true;
  }

  updateMovement({dt: 0, speed: 0, heading: 0});
  poses.update(0, targetPose);

  function getAuthoredActionDuration(role) {
    if (!allActionRoles.includes(role)) return null;
    const action = actionFor(role);
    return action?.getClip().duration ?? null;
  }

  function getActionDuration(role) {
    const duration = getAuthoredActionDuration(role);
    return duration ? duration / playbackRate(role) : null;
  }

  function getActionProgress(role = forcedAction?.role) {
    if (keyFor(role) !== active || !allActionRoles.includes(role)) return null;
    const action = actionFor(role);
    return action.time / action.getClip().duration;
  }

  function playAction(role, {
    duration = getActionDuration(role), reverse = false, hold = false, loop = false,
    startFraction = reverse ? 1 : 0, voxelEcho = false,
  } = {}) {
    if (!allActionRoles.includes(role) || !actionFor(role)) return false;
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Action duration must be positive.');
    if (!Number.isFinite(startFraction)) throw new RangeError('Action start fraction must be numeric.');
    const action = enter(role, true);
    const clipDuration = action.getClip().duration;
    action.setLoop(loop ? T.LoopRepeat : T.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = true;
    action.time = T.MathUtils.clamp(startFraction, 0, 1) * clipDuration;
    action.setEffectiveTimeScale((reverse ? -1 : 1) * clipDuration / duration);
    forcedAction = {role, hold};
    if(weapon==='rapier'&&role.startsWith('dodge-'))rapier.afterimages.begin(voxelEcho);
    else rapier?.afterimages.clear();
    if (keyFor(role).startsWith('rapier:')) rapier.effects.begin(role);
    return true;
  }

  function clearAction() {
    forcedAction = null;
    rapier?.effects?.clear();
    rapier?.afterimages.clear();
  }

  function presentBladeRelease(role, authoredTime, remainderSeconds) {
    if (weapon !== 'rapier' || forcedAction?.role !== role || !rapier.bladeSweeps.has(role)) return false;
    const duration = actionFor(role).getClip().duration;
    if (!Number.isFinite(authoredTime) || authoredTime < 0 || authoredTime > duration ||
        !Number.isFinite(remainderSeconds) || remainderSeconds < 0) return false;
    forcedAction.release = {marker: authoredTime, clock: createBladeReleaseClock(remainderSeconds)};
    return true;
  }

  function update(state) {
    const {dt, grounded, heading, verticalSpeed} = state;
    group.rotation.y = heading;
    if (forcedAction) {
      wasGrounded = grounded;
      const action = actionFor(forcedAction.role);
      const release = forcedAction.release;
      let poseDt = dt;
      if (release) {
        poseDt = Math.max(0, dt + release.clock.advance(dt));
        if (release.marker !== null) {
          // This is the first rendered frame containing the detached wave.
          // Seek explicitly in clip seconds; hit stop and playback rates can
          // place the marker between two very different sword orientations.
          action.time = release.marker;
          release.marker = null;
          poseDt = 0;
          poses.transition(0);
        }
        if (release.clock.done) delete forcedAction.release;
      }
      poses.update(poseDt, targetPose);
      if (weapon === 'rapier') rapier.effects.update(dt, action.time);
      rapier?.afterimages.update(dt);
      if (!forcedAction.hold && !action.isRunning()) clearAction();
      return;
    }
    const jump = actionFor('Jump');
    const duration = jump.getClip().duration;
    const takeoff = weapon === 'rapier' ? .02 : jumpTakeoff;
    const touchdown = weapon === 'rapier' ? .9 : jumpTouchdown;
    if (!grounded) {
      if (wasGrounded || active !== keyFor('Jump')) {
        enter('Jump', true);
        launchSpeed = verticalSpeed > 0 ? verticalSpeed : 6.25;
      }
      jump.paused = true;
      const phase = T.MathUtils.clamp((1 - verticalSpeed / launchSpeed) * .5, 0, 1);
      jump.time = T.MathUtils.lerp(takeoff, touchdown, phase) * duration;
    } else if (!wasGrounded && active === keyFor('Jump')) {
      jump.time = touchdown * duration;
      jump.paused = false;
      jump.setEffectiveTimeScale((duration - jump.time) / landingDuration);
    } else if (active !== keyFor('Jump') || !jump.isRunning()) {
      updateMovement(state);
    }
    wasGrounded = grounded;
    poses.update(dt, targetPose);
  }

  return {group, update, walkingSpeed, getAuthoredActionDuration, getActionDuration, getActionProgress, playAction, clearAction,
    getBladePosition(out){return rapier?.effects?.getBladePosition(out);},
    getBladeTrailStart(role, marker) { return rapier?.bladeSweeps.get(role)?.startFor(marker); },
    getBladeSweep(role, time, heading, feet) {
      return weapon === 'rapier' ? rapier.bladeSweeps.get(role)?.(time, heading, feet) : null;
    },
    presentBladeRelease,
    get effectsGroup() { return rapier?.effects?.group; },
    setWeapon, hasWeapon: name => name === 'rapier' && Boolean(rapier),
    get weapon() { return weapon; },
    get activeAction() { return forcedAction?.role ?? null; }};
}

export async function loadPlayerAvatar(scene) {
  if(typeof __NYC_HAS_UE_IDLE__==='undefined'||__NYC_HAS_UE_IDLE__){
    try{return await loadUEAvatar(scene);}
    catch(error){console.warn('[NYC] Unable to load the bundled UE avatar',error);}
  }
  const avatar = await loadPalmAvatar(scene);
  avatar.group.userData.avatar = {source: 'original'};
  return {...avatar, getActionDuration: () => null, getActionProgress: () => null,
    playAction: () => false, clearAction() {}, activeAction: null,
    hasWeapon: () => false, setWeapon: weapon => weapon === null, weapon: null};
}
