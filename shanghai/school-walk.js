import {SITES} from './city-cultivation.js';

// Pavement centre lines from the apartment doorstep to the entrance beside the market.
export const schoolWalk=[
 [SITES.home.x,SITES.home.z],[158,-682],[157,-657],[151,-649],[142,-636],[140,-635],[141,-632],
 [245,-553],[272,-522],[226,-466],[193,-406],[187,-382],[247,-345],[246,-337],[237,-325],
 [241,-313],[243,-310],[242,-309],[235,-309],[234,-308],[233,-305],[227,-302],[217,-280],
 [209,-271],[202,-260],[197,-241],[192,-209],[162,-190],[133,-195],[SITES.school.x,-195],[SITES.school.x,SITES.school.z]
];
const legs=schoolWalk.slice(1).map(([x,z],i)=>{
 const [startX,startZ]=schoolWalk[i],dx=x-startX,dz=z-startZ;
 return {x:startX,z:startZ,dx,dz,length:Math.hypot(dx,dz)};
});
export function schoolDirections(x,z){
 let best,offset=Infinity;
 for(const leg of legs){
  const t=Math.max(0,Math.min(1,((x-leg.x)*leg.dx+(z-leg.z)*leg.dz)/leg.length**2));
  const px=leg.x+leg.dx*t,pz=leg.z+leg.dz*t,d=Math.hypot(x-px,z-pz);
  if(d<offset){best={leg,t,px,pz};offset=d;}
 }
 const {leg,t,px,pz}=best;
 const vx=offset>5?px-x:leg.dx,vz=offset>5?pz-z:leg.dz;
 const direction=['北','东北','东','东南','南','西南','西','西北'][(Math.round(Math.atan2(vx,vz)/(Math.PI/4))+8)%8];
 const remaining=offset+leg.length*(1-t)+legs.slice(legs.indexOf(leg)+1).reduce((sum,next)=>sum+next.length,0);
 return {direction,remaining,angle:Math.atan2(-vx,-vz)};
}
