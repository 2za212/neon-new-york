// Surveyed sites whose fitted geometry must survive the native city's LOD cook.
const towerSeeds = new Set([16431, 17176, 17179, 17182, 17185, 19765, 19771]);
const streetSeeds = new Set([8288, 8524, 15066, 17025]);
const serviceYards = [[1001.638, -910.601], [-1171.447, -799.233], [802.723, 1294.492]];

module.exports = function reviewSites(inventory) {
  const towers = inventory.background.filter(site => towerSeeds.has(site.seed));
  const streets = inventory.lots.filter(site => streetSeeds.has(site.seed)
    && (site.seed !== 15066 || site.tag === 'east'));
  const yards = serviceYards.map(([x, z]) => {
    const site = inventory.housingAudit.parcels.find(site => Math.hypot(site.x - x, site.z - z) < .03);
    if (!site) throw Error(`Missing survey parcel at ${x}, ${z}`);
    return site;
  });
  if (towers.length !== towerSeeds.size || streets.length !== streetSeeds.size) {
    throw Error(`Unexpected survey matches: ${towers.length} towers, ${streets.length} street buildings`);
  }
  return [...towers, ...streets, ...yards];
};
