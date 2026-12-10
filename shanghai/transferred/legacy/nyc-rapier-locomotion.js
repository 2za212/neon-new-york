import {sprintSpeed} from './nyc-motor.js';

export function rapierBlendInput({speed, heading, velocityX, velocityZ}, walkingSpeed = 1.35, runningSpeed = sprintSpeed) {
  const vx = Number.isFinite(velocityX) ? velocityX : Math.sin(heading) * speed;
  const vz = Number.isFinite(velocityZ) ? velocityZ : Math.cos(heading) * speed;
  const left = vx * Math.cos(heading) - vz * Math.sin(heading);
  const forward = vx * Math.sin(heading) + vz * Math.cos(heading);
  const magnitude = Math.hypot(left, forward);
  const extent = magnitude < 1e-6 ? 0 : Math.max(Math.abs(left), Math.abs(forward)) / magnitude;
  const strength = speed <= walkingSpeed
    ? speed / walkingSpeed * .5
    : .5 + .5 * Math.max(0, Math.min(1, (speed - walkingSpeed) / (runningSpeed - walkingSpeed)));
  const factor = magnitude > 1e-6 ? 50 * strength / (magnitude * extent) : 0;
  // UE's leftward axis maps to the rendered character's local +X.
  return [Math.max(0, Math.min(100, 50 + left * factor)),
    Math.max(0, Math.min(100, 50 - forward * factor))];
}

// Normalized phase of the left-foot swing peak, measured from the ankle and
// toe height relative to the right foot over each exported animation cycle.
const leftFootPeak = new Map([
  ['move-walk-front.glb', .5471],       ['move-run-front.glb', .3713],
  ['move-walk-right.glb', .4188],       ['move-run-right.glb', .3886],
  ['move-walk-back.glb', .4801],        ['move-run-back.glb', .9417],
  ['move-walk-left.glb', .9093],        ['move-run-left.glb', .8976],
  ['walk.glb', .7405],                  ['run.glb', .5060],
]);
const referencePeak = leftFootPeak.get('move-run-front.glb');

export function gaitPhaseOffset(file) {
  const peak = leftFootPeak.get(file);
  return peak === undefined ? 0 : (peak - referencePeak + 1) % 1;
}

const center = 50;
export function isCardinalRapierSample({position: [x, y]}) {
  // This includes the idle at the intersection of the two axes.
  return x === center || y === center;
}

export function createRapierBlendSpace(samples) {
  // The UE file still contains the original diagonal samples. Keep weights
  // aligned with the supplied array even if a caller passes the full export.
  const ringSpacing = 25;
  const points = samples.map(sample => {
    if (!isCardinalRapierSample(sample)) return null;
    const [x, y] = sample.position;
    const dx = x - center, dy = y - center;
    return {ring: Math.max(Math.abs(dx), Math.abs(dy)) / ringSpacing,
      side: Math.sign(dx), forward: Math.sign(dy)};
  });

  function weights(x, y) {
    const dx = x - center, dy = y - center;
    const radius = Math.max(Math.abs(dx), Math.abs(dy));
    if (!Number.isFinite(radius) || radius > center)
      throw new RangeError(`Rapier BlendSpace input lies outside its sample hull: ${x}, ${y}`);
    const gait = radius / ringSpacing;
    const total = Math.abs(dx) + Math.abs(dy);
    return points.map(point => {
      if (!point) return 0;
      const gaitWeight = Math.max(0, 1 - Math.abs(gait - point.ring));
      if (point.ring === 0 || gaitWeight === 0) return gaitWeight;
      // Opposite directions never contribute to the same target pose. At 45°
      // each neighboring cardinal supplies half of this gait's weight.
      const contribution = dx * point.side + dy * point.forward;
      return gaitWeight * Math.max(0, contribution) / total;
    });
  }

  return {weights};
}
