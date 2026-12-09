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
// The upper platforms open toward the bridge. Keep the follow camera in
// front of the shaft's rear cladding when the player faces down the bridge.
export function freightCameraBoom(position,direction,desired){
 if(position.y<30.6||position.y>32.65)return desired;
 for(let i=0;i<landings.length;i++){
  const [x,,z]=landings[i].deck,relX=position.x-x,relZ=position.z-z;
  const side=i===0?-1:1;
  const outward=(relX*dx+relZ*dz)*side;
  const cameraOutward=(direction.x*dx+direction.z*dz)*side;
  const across=relX*dz-relZ*dx;
  if(Math.abs(across)>1.80||outward< -3.25||outward> .92||cameraOutward< .25)continue;
  return Math.min(desired,Math.max(.71,(.82-outward)/cameraOutward));
 }
 return desired;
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

export function freightLifts(r){
 const pads=landings.map(()=>r.model('cube','#526368'));
 let active=null,armed=true,carLevels=[false,false];
 const identity=[0,0,0,1];
 function pose(i,p){
  r.pose(pads[i],[p[0],p[1]-.13,p[2]],identity,[2.27,.24,2.27]);
 }
 function ready(){
  landings.forEach((stop,i)=>pose(i,carLevels[i]?stop.deck:stop.street));
 }
 function tick(p,upstairs,dt,canBoard){
  if(!active){
   const i=landings.findIndex(stop=>{
    const [x,y,z]=upstairs?stop.deck:stop.street;
    return Math.abs(p.y-y)<.36&&Math.abs(p.x-x)<.84&&Math.abs(p.z-z)<.84;
   });
   if(i<0){armed=true;return null;}
   if(!armed||!canBoard)return null;
   const stop=landings[i],from=upstairs?stop.deck:stop.street,to=upstairs?stop.street:stop.deck;
   active={i,age:0,from,to,upstairs,calling:carLevels[i]!==upstairs,x:p.x-from[0],y:p.y,z:p.z-from[2]};
   armed=false;
  }
  const {i,from,to,x,y,z,calling}=active;
  active.age+=dt;
  const t=Math.min(1,active.age/(calling?4.4:5.8)),f=t*t*(3-2*t);
  const seat=from.map((v,j)=>v+(to[j]-v)*(calling?1-f:f));
  pose(i,seat);
  if(calling){
   if(t===1){active.calling=false;active.age=0;}
   return {moving:true};
  }
  p.set(seat[0]+x,seat[1]+(y-from[1])*(1-f),seat[2]+z);
  if(t<1)return {moving:true};
  const upper=!active.upstairs;carLevels[i]=upper;active=null;
  return {moving:false,upstairs:upper};
 }
 return {ready,tick,get moving(){return !!active;},reset(){active=null;armed=false;ready();}};
}
