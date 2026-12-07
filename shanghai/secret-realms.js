export const scanRadius=100, scanHalfAngle=Math.PI/4, entranceReach=2.5;
const passages=[
 ['rift-stair','石阶洞',158,-681,'island',[['rat'],['rat']],55],
 ['rift-well','苔井',157,-657,'core',[['rat','spore']],75],
 ['rift-arch','断桥石窟',141,-632,'tower',[['rat'],['armor']],95],
 ['rift-court','回廊',192,-209,'facility',[['spore'],['rat','rat']],90],
 ['rift-bank','沉沙洞',114,165.5,'island',[['rat','rat'],['spore']],95],
 ['rift-market','石鳞窟',-363.6,96.7,'core',[['armor'],['spore']],100],
 ['rift-viaduct','悬石谷',179,561,'tower',[['spore','rat'],['armor']],115],
 ['rift-port','潮眼',-1575.41,212.12,'island',[['spore','spore'],['armor']],120]
];
export const rifts=passages.map(([id,name,x,z,room,waves,xp])=>({id,name,x,z,room,waves,xp,enemyCount:waves.flat().length}));
export const riftById=Object.fromEntries(rifts.map(r=>[r.id,r]));
// The avatar faces +Z at zero yaw, +X at a quarter turn.
export function scanRifts(x,z,heading){
 const sin=Math.sin(heading),cos=Math.cos(heading),hits=[];
 for(const rift of rifts){
  const dx=rift.x-x,dz=rift.z-z,distance=Math.hypot(dx,dz);
  const ahead=dx*sin+dz*cos,right=dz*sin-dx*cos;
  const angle=distance<1e-6?0:Math.atan2(right,ahead);
  if(distance<=scanRadius+1e-8&&Math.abs(angle)<=scanHalfAngle+1e-8)hits.push({rift,distance,angle});
 }
 return hits.sort((a,b)=>a.distance-b.distance);
}
export function closestEntrance(known,x,z){
 let closest=null,best=entranceReach;
 for(const rift of rifts){
  if(!known?.[rift.id])continue;
  const distance=Math.hypot(rift.x-x,rift.z-z);
  if(distance<=best){closest=rift;best=distance;}
 }
 return closest;
}
