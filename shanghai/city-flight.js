import field from './flight-clearance.json';
import {decodeHeightmap} from './city-ground.js';
import {onRoof,roofSite} from './rooftop-site.js';
import {schoolGateWall} from './school-gate.js';
import {streetWall} from './street-walls.js';
import {Vector3,clamp,MathUtils} from './spatial.js';
import {flightEffects} from './flight-effects.js';

let heights;
function overhead(x,z){
 const i=Math.floor((x-field.x)/field.step),j=Math.floor((z-field.z)/field.step);
 if(i<0||j<0||i>=field.w||j>=field.h)return Infinity;
 heights??=decodeHeightmap(field);
 return heights[j*field.w+i];
}

export function cityFlight({r,position,height,controls,land,sound,notice}){
 const effects=flightEffects(r),velocity=new Vector3();
 let phase='',age=0,clock=0,bearing=0,bank=0,lastBoost=null,takeoffY=0,landingY=0;
 let headingLocked=0,pace=0,cameraDistance=4;
 const enter=next=>{phase=next;age=0;};
 const inAir=()=>phase==='flight'||phase==='charge'||phase==='dash';
 const angleDelta=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

 function start(){
  const p=position();
  if(overhead(p.x,p.z)>p.y+2.8){notice('上方有遮挡');return false;}
  velocity.set(0,0,0);takeoffY=p.y;lastBoost=null;cameraDistance=4;bank=pace=0;
  bearing=controls.yaw()+Math.PI;
  enter('launch');sound('wing');
  return true;
 }
 function descend(){
  if(phase!=='flight')return;
  const p=position(),roof=onRoof(p.x,p.z)&&p.y>=roofSite.deckY-.1;
  const floor=roof?roofSite.deckY:height(p.x,p.z);
  if(floor===null||(!roof&&(floor<-.55||overhead(p.x,p.z)>floor+2.7||streetWall(p.x,p.z)||schoolGateWall(p.x,p.z)))){
   notice('移到开阔处再降落');return;
  }
  landingY=floor;
  velocity.set(0,0,0);enter('land');
 }
 function boost(){
  if(phase!=='flight')return;
  headingLocked=controls.yaw()+Math.PI;
  enter('charge');sound('charge');
 }
 function sweep(p,dx,dz,y){
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.72));
  for(let step=0;step<count;step++){
   const x=clamp(p.x+dx/count,-2199,2199),z=clamp(p.z+dz/count,-1349,1549);
   const ceiling=overhead(x,z);
   if(ceiling>2.7&&ceiling+1.8>y)return false;
   p.x=x;p.z=z;
  }
  return true;
 }
 function tick(dt,axes,vertical){
  if(!phase)return false;
  clock+=dt;age+=dt;
  const p=position(),yaw=controls.yaw();
  if(phase==='launch'){
   p.y=takeoffY+8.4*MathUtils.smoothstep(age,.12,1);
   if(age>=1)enter('flight');
  }else if(phase==='land'){
   p.y=Math.max(landingY,p.y-(8+Math.min(24,(p.y-landingY)*.8))*dt);
   if(p.y<=landingY+.001){
    if(land(p,landingY))clear();
    else enter('flight');
    return !!phase;
   }
  }else{
   if(phase==='charge'&&age>=.28){
    enter('dash');lastBoost={start:p.clone(),end:p.clone(),time:clock};sound('thunder');
   }
   const forward=phase==='dash'?headingLocked:yaw+Math.PI;
   const [sin,cos]=[Math.sin(forward),Math.cos(forward)];
   const drive=phase==='dash'?1:phase==='charge'?0:-axes.z;
   const side=phase==='flight'?-axes.x:0;
   const speed=phase==='dash'?125:22;
   const blend=1-Math.exp(-dt*(phase==='dash'?24:5));
   const scale=speed/Math.max(1,Math.hypot(drive,side));
   velocity.x+=(scale*(sin*drive+cos*side)-velocity.x)*blend;
   velocity.z+=(scale*(cos*drive-sin*side)-velocity.z)*blend;
   if(phase==='flight'&&vertical){
    const block=overhead(p.x,p.z);
    const lower=Math.max((height(p.x,p.z)??0)+2.6,block>2.7?block+1.8:0);
    p.y=clamp(p.y+vertical*17*dt,Math.min(p.y,lower),274);
   }
   if(!sweep(p,velocity.x*dt,velocity.z*dt,p.y)){
    velocity.set(0,0,0);
    if(phase==='dash')enter('flight');
   }
   if(phase==='dash'){lastBoost.end.copy(p);lastBoost.time=clock;}
   pace=Math.hypot(velocity.x,velocity.z);
   const goal=pace>.3?Math.atan2(velocity.x,velocity.z):forward;
   bearing+=angleDelta(bearing,goal)*(1-Math.exp(-dt*9));
   bank+=(-side*.43-bank)*(1-Math.exp(-dt*7));
   if(phase==='dash'&&age>.53)enter('flight');
  }
  const dash=phase==='dash',lean=phase==='launch'?-.14:Math.min(.66,pace*.025);
  const wings=phase==='launch'?MathUtils.smoothstep(age,0,.42):
   phase==='land'?clamp((p.y-landingY)/4,0,1):phase==='charge'?Math.max(.15,1-age*3):dash?.12:1;
  r.motion('Jump',false,1);
  r.actor(p.toArray(),bearing,!dash,lean,bank);
  effects.draw(p,bearing,bank,lean,wings,phase,age,clock,pace,lastBoost);
  const targetDistance=phase==='launch'?4.7+age*3.5:dash?12.2:8.4;
  cameraDistance+=(targetDistance-cameraDistance)*(1-Math.exp(-dt*6));
  const el=phase==='launch'?.37:.27;
  r.camera([p.x+Math.sin(yaw)*cameraDistance,p.y+1.1+Math.sin(el)*cameraDistance,p.z+Math.cos(yaw)*cameraDistance],
   controls.cameraQ(yaw,el),controls.aspect,Math.PI/3+(dash?.26:0));
  r.blend(dt);
  return true;
 }
 function clear(){
  if(!phase)return;
  phase='';effects.clear();velocity.set(0,0,0);
 }
 return {start,descend,boost,tick,clear,get phase(){return phase;},get flying(){return !!phase;},get canBoost(){return inAir();}};
}
