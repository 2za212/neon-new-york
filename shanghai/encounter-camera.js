// Pick a three-quarter view once, leaving the player free to turn the camera.
export function encounterBearing(orbit,player,opponents){
 const directions=opponents.map(e=>[e.x-player.x,e.z-player.z])
  .filter(([x,z])=>Math.hypot(x,z)>.15)
  .map(([x,z])=>Math.atan2(x,z));
 if(!directions.length)return orbit;
 function separation(bearing){
  return Math.min(...directions.map(angle=>Math.abs(Math.sin(angle-bearing))));
 }
 let best=orbit;
 for(const offset of [0,-.6,.6,-.86,.86]){
  const bearing=orbit+offset,score=separation(bearing);
  if(score>=.54)return bearing;
  if(score>separation(best))best=bearing;
 }
 return best;
}
