import * as T from 'three';
import {cameraClearance} from '../nyc-motor.js';

/** Find a safe alternate boom when a dungeon wall leaves the player no rear room.
 * No player movement, input yaw, collision arrays or non-dungeon cameras change.
 */
export function findDungeonCameraFallback(target,desired,world){
  if(typeof world?.setStage!=='function')return null;
  const solids=[...(world.cameraColliders??world.colliders??[])];
  // Open gates leave the shared movement array. Their raised visual leaves and
  // overhead lintels must nevertheless remain opaque to an overhead camera.
  for(const gate of world.gates??[]){
    const width=gate.half;
    if(!gate.closed)solids.push(new T.Box3(
      new T.Vector3(-width,gate.leaf.position.y-2.7,gate.z-.4),
      new T.Vector3(width,gate.leaf.position.y+2.7,gate.z+.4)));
    solids.push(new T.Box3(new T.Vector3(-width-.5,5.875,gate.z-.65),new T.Vector3(width+.5,6.325,gate.z+.65)));
  }
  const preferred=new T.Vector3().subVectors(desired,target);
  if(cameraClearance(target,desired,solids)>=1.1)return null;
  const azimuth=Math.atan2(preferred.x,preferred.z);
  const candidate=new T.Vector3(),direction=new T.Vector3();
  const positions=[];
  // Prefer a shoulder near the requested view; fixed handedness avoids
  // alternating left/right choices along a straight wall.
  for(const angle of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,3*Math.PI/4,-3*Math.PI/4,Math.PI])
    positions.push(new T.Vector3(Math.sin(azimuth+angle)*3.5,2.4,Math.cos(azimuth+angle)*3.5).add(target));
  positions.push(new T.Vector3(0,3.35,0).add(target));
  let best=null;
  for(const position of positions){
    const length=target.distanceTo(position),allowed=Math.min(length,cameraClearance(target,position,solids));
    if(allowed<2.4)continue;
    direction.subVectors(position,target).normalize();candidate.copy(target).addScaledVector(direction,allowed);
    const result={position:candidate.clone(),distance:allowed,colliders:solids};
    // Fully clear candidates preserve a stable shoulder before considering
    // partially shortened alternatives. Every returned ray includes padding.
    if(allowed>=length-.001)return result;
    if(!best||allowed>best.distance)best=result;
  }
  return best;
}
