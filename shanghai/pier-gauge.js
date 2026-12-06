const upright = [0, 0, 0, 1];
const parked = [0, -900, 0];
const tiny = [.001, .001, .001];

export function createPierGauge(r) {
  let parts, visibleStop = null, visibleLow = false;

  function build() {
    const box = (color, height, size, lit = false, lowOnly = false) =>
      ({ id: r.model('cube', color, lit), height, size, lowOnly });
    return [
      box('#4a5d60', .10, [.65, .20, .64]),
      box('#56696b', 1.19, [.26, 2.12, .26]),
      box('#263d43', 1.67, [.38, 1.19, .38]),
      box('#a6b4ad', 2.30, [.55, .08, .55]),
      // Bands wrap the post so the same reading is visible from both approaches.
      box('#fff0bd', 2.08, [.48, .12, .48], true),
      box('#a5edda', 1.71, [.58, .15, .58], true, true),
      box('#8de5d5', 1.33, [.69, .18, .69], true, true)
    ];
  }

  function show(stop, low) {
    if (visibleStop === stop && visibleLow === low) return;
    parts ??= build();
    for (const part of parts) {
      if (part.lowOnly && !low) r.pose(part.id, parked, upright, tiny);
      else r.pose(part.id, [stop.x + .75, stop.y + part.height, stop.z + 1], upright, part.size);
    }
    visibleStop = stop;
    visibleLow = low;
  }

  function hide() {
    if (!visibleStop) return;
    for (const part of parts) r.pose(part.id, parked, upright, tiny);
    visibleStop = null;
  }

  return {show, hide};
}
