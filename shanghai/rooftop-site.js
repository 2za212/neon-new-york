// The west lift meets the roof of the existing block at X 162..180, Z -678..-664.
export const roofSite={
 lift:[158,-671], deckY:31.14, cushion:[170,-671],
 west:156.85,east:177.7,south:-675.9,north:-666.2
};
export function onRoof(x,z){
 return x>=roofSite.west+.32&&x<=roofSite.east-.32&&z>=roofSite.south+.32&&z<=roofSite.north-.32
   &&(x>=161.8||Math.abs(z-roofSite.lift[1])<=1.14);
}
export function atCushion(x,z){return Math.hypot(x-roofSite.cushion[0],z-roofSite.cushion[1])<=1.25;}
export function onRoofLift(x,z){return Math.abs(x-roofSite.lift[0])<.74&&Math.abs(z-roofSite.lift[1])<1.07;}
