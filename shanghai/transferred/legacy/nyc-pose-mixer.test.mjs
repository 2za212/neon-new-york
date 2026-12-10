import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnimationClip, AnimationMixer, Bone, Group, MathUtils, Quaternion,
  QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';
import {createPoseMixer} from './nyc-pose-mixer.js';

const dt = 1 / 60;
const axis = new Vector3(0, 1, 0);
const rotation = degrees => new Quaternion().setFromAxisAngle(axis, MathUtils.degToRad(degrees));

function createRig() {
  const root = new Group();
  const bone = new Bone();
  bone.name = 'pelvis';
  root.add(bone);
  const mixer = new AnimationMixer(root);
  const poses = createPoseMixer(mixer, [bone]);
  function action(name, degrees, position = [0, 0, 0], scale = [1, 1, 1], endDegrees = degrees) {
    return mixer.clipAction(new AnimationClip(name, 1, [
      new QuaternionKeyframeTrack('pelvis.quaternion', [0, .25, 1], [
        ...rotation(degrees).toArray(), ...rotation(endDegrees).toArray(), ...rotation(endDegrees).toArray(),
      ]),
      new VectorKeyframeTrack('pelvis.position', [0], position),
      new VectorKeyframeTrack('pelvis.scale', [0], scale),
    ]));
  }
  return {bone, poses, action};
}

test('entering a held pose blends rotation, translation and nonuniform scale to the exact target', () => {
  const {bone, poses, action} = createRig();
  const start = action('idle', -40);
  const target = action('walk', 50, [3, -1, 2], [.5, 2, 1.25]);
  poses.update(0, new Map([[start, 1]]));
  const targets = new Map([[target, 1]]);
  poses.transition(.2);
  poses.update(0, targets);
  assert.ok(bone.quaternion.angleTo(rotation(-40)) < .001);
  poses.update(dt, targets);
  assert.ok(bone.position.x > 0 && bone.position.x < 1);
  assert.ok(bone.scale.y > 1 && bone.scale.y < 1.4);
  for (let i = 0; i < 15; i++) poses.update(dt, targets);
  assert.ok(bone.position.distanceTo(new Vector3(3, -1, 2)) < 1e-6);
  assert.ok(bone.scale.distanceTo(new Vector3(.5, 2, 1.25)) < 1e-6);
  assert.ok(bone.quaternion.angleTo(rotation(50)) < .001);
});

test('interrupting a partially blended pose continues from the bones last displayed', () => {
  const {bone, poses, action} = createRig();
  const start = action('idle', 0);
  const first = action('right', 100, [1, 0, 0]);
  const second = action('left', -50, [-1, 0, 0]);
  poses.update(0, new Map([[start, 1]]));
  poses.transition(.2);
  for (let i = 0; i < 4; i++) poses.update(dt, new Map([[first, 1]]));
  const previous = bone.quaternion.clone();
  const x = bone.position.x;
  assert.ok(x > 0 && x < 1);
  const targets = new Map([[second, 1]]);
  poses.transition(.2);
  poses.update(0, targets);
  assert.ok(Math.abs(bone.position.x - x) < 1e-6);
  assert.ok(bone.quaternion.angleTo(previous) < .001);
  poses.update(dt, targets);
  assert.ok(bone.position.x < x && bone.position.x > x - .16);
  for (let i = 0; i < 15; i++) poses.update(dt, targets);
  assert.ok(bone.quaternion.angleTo(rotation(-50)) < .001);
});

test('switching from a two-clip pose to a turn crossing 180 degrees takes a continuous arc', () => {
  const {bone, poses, action} = createRig();
  const left = action('strafe', -35), right = action('diagonal', 35);
  poses.update(0, new Map([[left, .5], [right, .5]]));
  const turn = action('turn', 160, [0, 0, 0], [1, 1, 1], 200);
  const targets = new Map([[turn, 1]]);
  poses.transition(.25);
  let previous = bone.quaternion.clone();
  for (let frame = 0; frame < 20; frame++) {
    poses.update(dt, targets);
    const step = MathUtils.radToDeg(bone.quaternion.angleTo(previous));
    assert.ok(step < 28, `frame ${frame} turned ${step.toFixed(1)} degrees`);
    previous.copy(bone.quaternion);
  }
  assert.ok(bone.quaternion.angleTo(rotation(200)) < .001);
});
