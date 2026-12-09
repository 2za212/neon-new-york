import {cultivationSet} from './cultivation-set.js';
import {playerHeight,playerRadius as radius} from './motor.js';

export const streetShelters={
 market:[113,0,-191],
 pier:[130.5,.25,166],
};
export const ticketMachine={
 x:1.79,z:.21,
 body:[[.12,.71,.24,.64],[.83,.57,1.27,.52],[1.62,.74,.50,.63]],
};
export const shelterSeats=[-.88,0,.88];
export const marketStalls=[-3.85,-2.94];

const cells=new Map();
const headroom=playerHeight-.06;
function solidBox(x,y,z,w,h,d){
 const box=[x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2];
 for(let i=Math.floor((box[0]-radius)/16);i<=Math.floor((box[3]+radius)/16);i++)
 for(let j=Math.floor((box[2]-radius)/16);j<=Math.floor((box[5]+radius)/16);j++){
  const key=i+','+j;
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push(box);
 }
}
for(const [name,[x,y,z]] of Object.entries(streetShelters)){
 const box=(dx,h,dz,w,t,d)=>solidBox(x+dx,y+h,z+dz,w,t,d);
 for(const [height,width,length,depth] of ticketMachine.body)box(ticketMachine.x,height,ticketMachine.z,width,length,depth);
 for(const dx of shelterSeats)box(dx,.51,-.26,.82,.09,.49);
 for(const dx of [-1.29,1.29])box(dx,1.25,.07,.085,2.43,.13);
 for(const dx of [-1.22,1.22])box(dx,1.3,0,.12,2.6,.14);
 if(name==='market')for(const dx of marketStalls)box(dx,.50,.15,.93,1,.78);
}
for(const part of cultivationSet(()=>null))if(part.solid)solidBox(...part.position,...part.scale);

// Centre lines and rail thicknesses measured from tile_survey_-5_10
// in city-near/bank-50.glb. The landward side is left open.
const tideRails=[
 [-619.1415,1347.292,-610.7425,1349.185,.047],
 [-619.1085,1347.305,-618.363,1343.998,.050],
 [-610.7775,1349.182,-610.032,1345.875,.050],
];
const distanceToRange=(value,low,high)=>value-Math.max(low,Math.min(value,high));
// Rotated seat, backrest, sign panel and post from the same surveyed platform.
// Keep the seat and panel footprints separate from their thinner supports.
const tideFurniture=[
 [-617.3735,1344.5641,.375,.970,.656,.826],
 [-617.7347,1344.4827,.050,.970,.946,1.196],
 [-616.1165,1341.034,.640,.170,1.441,2.881],
 [-616.0966,1340.946,.065,.065,.311,2.571],
];

export function streetStructureBlocks(x,z,foot){
 const head=foot+headroom;
 const boxes=cells.get(Math.floor(x/16)+','+Math.floor(z/16))??[];
 for(const [minX,minY,minZ,maxX,maxY,maxZ] of boxes){
  if(head<=minY||foot+.07>=maxY)continue;
  if(distanceToRange(x,minX,maxX)**2+distanceToRange(z,minZ,maxZ)**2<radius**2)return true;
 }
 if(x< -620||x> -609||z<1340||z>1350)return false;
 for(const [cx,cz,w,d,low,high] of tideFurniture){
  if(head<=low||foot+.07>=high)continue;
  const dx=x-cx,dz=z-cz,along=dx*.9755+dz*.2199,across=-dx*.2199+dz*.9755;
  if(distanceToRange(along,-w,w)**2+distanceToRange(across,-d,d)**2<radius**2)return true;
 }
 if(z<1343||head<=.77||foot+.07>=1.314)return false;
 for(const [ax,az,bx,bz,width] of tideRails){
  const dx=bx-ax,dz=bz-az;
  const along=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  if((x-ax-dx*along)**2+(z-az-dz*along)**2<(radius+width)**2)return true;
 }
 return false;
}
