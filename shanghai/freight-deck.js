import {quaternion} from './spatial.js';

const west=[46.08735,-161.87263],east=[59.54071,-246.81383];
const length=Math.hypot(east[0]-west[0],east[1]-west[1]);
const dx=(east[0]-west[0])/length,dz=(east[1]-west[1])/length;
export const bridgeHeading=Math.atan2(-dx,-dz);
function along(distance,height){return [west[0]+dx*distance,height,west[1]+dz*distance];}
export const landings=[
 {label:'西货运梯',street:[52.013,-1/6,-160.934],deck:along(6.15,32)},
 {label:'东货运梯',street:[65.467,-1/6,-245.875],deck:along(length-6.15,32)}
];
export function onFreightDeck(x,z,radius=0){
 const ax=x-west[0],az=z-west[1],s=ax*dx+az*dz,t=az*dx-ax*dz;
 return s>=5.10+radius && s<=length-5.10-radius && Math.abs(t)<=1.78-radius;
}
export function nearestLift(position,upstairs){
 return landings.find(stop=>{const [x,y,z]=upstairs?stop.deck:stop.street;
  return Math.abs(position.y-y)<1.35 && Math.hypot(position.x-x,position.z-z)<2.05;});
}
export function freightLiftSigns(sign){
 return landings.flatMap((stop,index)=>[false,true].flatMap(upstairs=>{
  const [x,y,z]=upstairs?stop.deck:stop.street;
  const normal=upstairs?(index?[-dx,-dz]:[dx,dz]):[-dz,dx];
  const right=[normal[1],-normal[0]];
  const rotation=quaternion(0,Math.atan2(normal[0],normal[1]),0);
  const surface=(offset,along,level)=>[x+right[0]*offset+normal[0]*along,y+level,z+right[1]*offset+normal[1]*along];
  const side=upstairs?1.22:0;
  return [
   {kind:'box',position:surface(side,-.79,.84),rotation,scale:[.33,1.68,.16],color:'#475e62',glow:false},
   {kind:'sign',position:surface(side,-.687,1.43),rotation,scale:[.79,.35,1],color:'#fff',glow:false,image:sign(stop.label,upstairs?'下行 · 街面':'上行 · 32 米连桥')},
   {kind:'box',position:surface(side,-.68,1.02),rotation,scale:[.105,.115,.037],color:'#a5d8b2',glow:true}
  ];
 }));
}
