export const scanRadius=100, entranceReach=2.5;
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
const salvage={
 'rift-stair':{credits:30,items:{health:1,scrap:1}},
 'rift-well':{credits:40,items:{mana:1,scrap:1}},
 'rift-arch':{credits:55,items:{health:1,scrap:2}}
};
const standardSalvage={credits:45,items:{scrap:1}};
export function newRiftLoot(d,id){
 if(!Object.hasOwn(riftById,id)||d.riftLoot?.[id])return null;
 return salvage[id]??standardSalvage;
}
export const riftById=Object.fromEntries(rifts.map(r=>[r.id,r]));
export function scanRifts(x,z,radius=scanRadius){
 const hits=[];
 for(const rift of rifts){
  const distance=Math.hypot(rift.x-x,rift.z-z);
  if(distance<=radius+1e-8)hits.push({rift,distance});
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
