// Each twelve-hour cycle ends with four hours of low water.
export function pierTide(hours) {
  const phase = hours % 12;
  const low = phase >= 8;
  return {low, waitHours: low ? 0 : 8 - phase};
}

export function canVisitTide(s) {
  return !!s.flags.field && s.stage >= 1 && s.stage <= 3
    && !s.city?.proofs?.dew && !s.city?.made?.dew
    && !s.items.dew && !s.samples.includes('dew');
}
