// Show the exact detachment pose for one frame. Both the animated blade and
// its wave then recover the subframe time together over the next 80 ms.
export function createBladeReleaseClock(remainder) {
  let first = true, debt = remainder;
  return {
    get done() { return !first && debt === 0; },
    advance(dt) {
      if (first) {
        first = false;
        return -remainder;
      }
      const recovered = Math.min(debt, dt * remainder / .08);
      debt -= recovered;
      return recovered;
    },
  };
}
