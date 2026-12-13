// One combat point is shown as a hundred units of the spirit's vitality.
// Apply only after clamping/accumulating a hit, never to a combat threshold.
export const spiritUnits=value=>Math.round(value*100);
