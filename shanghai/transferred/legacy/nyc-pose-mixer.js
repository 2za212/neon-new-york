// Blend from the pose that reached the screen. Let the mixer evaluate each
// destination first, so an outgoing sword turn is never a third quaternion
// interleaved with the two incoming strides on the same joint.
export function createPoseMixer(mixer, bones) {
  const playing = new Set();
  const joints = Array.from(bones, bone => ({
    bone,
    lastPosition: bone.position.clone(), lastRotation: bone.quaternion.clone(), lastScale: bone.scale.clone(),
    rawPosition: bone.position.clone(), rawRotation: bone.quaternion.clone(), rawScale: bone.scale.clone(),
  }));
  let duration = 0, elapsed = 0, progress = 1, hasOverlay = false;

  function transition(seconds) {
    duration = playing.size ? seconds : 0;
    elapsed = 0;
    progress = duration > 0 ? 0 : 1;
  }

  function update(dt, targets) {
    const blending = progress < 1;
    if (blending || hasOverlay) {
      for (const joint of joints) {
        const bone = joint.bone;
        if (blending) {
          joint.lastPosition.copy(bone.position);
          joint.lastRotation.copy(bone.quaternion);
          joint.lastScale.copy(bone.scale);
        }
        // Three caches unchanged tracks. Return them to their last evaluated
        // values before asking it for a new frame, even when a clip is paused.
        if (hasOverlay) {
          bone.position.copy(joint.rawPosition);
          bone.quaternion.copy(joint.rawRotation);
          bone.scale.copy(joint.rawScale);
        }
      }
    }
    for (const action of playing) {
      if (!targets.has(action)) {
        action.stop();
        playing.delete(action);
      }
    }
    for (const [action, weight] of targets) {
      action.setEffectiveWeight(weight);
      if (!playing.has(action)) {
        action.play();
        playing.add(action);
      }
    }
    mixer.update(dt);
    hasOverlay = false;
    if (!blending) return;
    elapsed += dt;
    const t = Math.min(elapsed / duration, 1);
    const next = t * t * (3 - 2 * t);
    const step = (next - progress) / (1 - progress);
    progress = next;
    if (next >= 1) return;
    for (const joint of joints) {
      const bone = joint.bone;
      joint.rawPosition.copy(bone.position);
      joint.rawRotation.copy(bone.quaternion);
      joint.rawScale.copy(bone.scale);
      bone.position.lerpVectors(joint.lastPosition, joint.rawPosition, step);
      bone.quaternion.slerpQuaternions(joint.lastRotation, joint.rawRotation, step);
      bone.scale.lerpVectors(joint.lastScale, joint.rawScale, step);
    }
    hasOverlay = true;
  }
  return {transition, update};
}
