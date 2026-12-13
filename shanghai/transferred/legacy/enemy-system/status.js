// Same refresh/strongest-value rules as UZeroHealthStatusComponent.
export function createStatusSet() {
  const statuses = new Map();
  function add(id, duration, magnitude = 1, dps = 0, source = null) {
    if (!(duration > 0)) return;
    const old = statuses.get(id), value = Math.max(0, Math.min(1, magnitude));
    statuses.set(id, {id, remaining: Math.max(old?.remaining ?? 0, duration),
      magnitude: Math.min(old?.magnitude ?? 1, value), dps: Math.max(old?.dps ?? 0, dps), source});
  }
  function tick(dt, damage = () => {}) {
    for (const status of [...statuses.values()]) {
      if (status.dps > 0) damage(status.dps * Math.min(status.remaining, dt), status.source, status.id);
      status.remaining -= dt;
      if (status.remaining <= 0) statuses.delete(status.id);
    }
  }
  function movementMultiplier() {
    if (statuses.has('Grabbed') || statuses.has('Staggered')) return 0;
    return Math.min(1, ...[...statuses.values()].filter(s => ['Slow','Paralysis','DivineSuppression'].includes(s.id)).map(s => s.magnitude));
  }
  return {add, tick, remove: id => statuses.delete(id), has: id => statuses.has(id),
    clear: () => statuses.clear(), movementMultiplier,
    abilitiesBlocked: () => statuses.has('Paralysis') || statuses.has('Grabbed'),
    dodgeWindowMultiplier: () => statuses.has('Tinnitus') ? .5 : 1,
    snapshot: () => [...statuses.values()].map(s => ({...s})),
  };
}
