import {clamp,quaternion,MathUtils} from './spatial.js';
import {flightWingMotion} from './flight-wing-motion.js';
import {flightWindField} from './flight-wind-field.js';

const identity=[0,0,0,1];
const hidden=[0,-900,0];

function alongFlight(yaw,pitch){
 const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2);
 const angle=(Math.PI/2-pitch)*.5,sx=Math.sin(angle),cx=Math.cos(angle);
 return [cy*sx,sy*cx,-sy*sx,cy*cx];
}

export function flightEffects(r,orient){
 const wings=flightWingMotion(r),wind=flightWindField(r,orient);
 let storm,coreVisible=false,trailVisible=false,shockVisible=false,dust,contact;
 const park=id=>r.pose(id,hidden,identity,[.001,.001,.001]);
 function initStorm(){
  return {
   core:r.spellPlane(15),fins:[r.spellPlane(21),r.spellPlane(21)],
   shock:r.spellPlane(22),
   branches:Array.from({length:3},()=>[r.spellPlane(16),r.spellPlane(16)])
  };
 }
 function clearCore(){
  if(!coreVisible)return;
  park(storm.core);storm.fins.forEach(park);coreVisible=false;
 }
 function clearTrail(){
  if(!trailVisible)return;
  for(const branch of storm.branches)branch.forEach(park);
  trailVisible=false;
 }
 function clearShock(){
  if(!shockVisible)return;
  park(storm.shock);shockVisible=false;
 }
 function drawCore(p,yaw,phase,age,t,pitch){
  coreVisible=true;
  const charge=phase==='charge',gather=clamp(age/.25,0,1);
  const thickness=charge?1.7-gather*.84:1.28;
  const y=p.y+1.02;
  r.pose(storm.core,[p.x,y,p.z],quaternion(-pitch,yaw,0),[thickness,thickness,1]);
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  storm.fins.forEach((id,i)=>{
   const side=i===0?-1:1;
   // On charge, the two strands spiral inward. In motion they stretch lengthwise.
   const twist=charge?side*(.44+gather*.35):side*.10;
   const apart=charge?(1-gather)*.69:.25;
   const back=charge?.25:1.32;
   const roll=charge?.23*Math.sin(t*24+i*2):0;
   r.pose(id,[p.x+cos*apart*side-sin*back,y+roll-Math.sin(pitch)*back,p.z-sin*apart*side-cos*back],
    alongFlight(yaw+twist,pitch),[charge?.47:.52,charge?2.15-gather*.74:4.2,1]);
  });
 }
 function drawTrail(trail,t){
  const {start,end}=trail;
  const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z;
  const length=Math.hypot(x,y,z),yaw=Math.atan2(x,z),pitch=Math.atan2(y,Math.hypot(x,z));
  const age=t-trail.time,fade=1-MathUtils.smoothstep(age,0,.42);
  if(length>.45&&fade>0){
   trailVisible=true;
   const flat=alongFlight(yaw,pitch),vertical=quaternion(-pitch,yaw-Math.PI/2,-Math.PI/2);
   storm.branches.forEach(([light,echo],i)=>{
    const f=(i+.5)/3;
    const center=[start.x+x*f,start.y+(end.y-start.y)*f+1.02,start.z+z*f];
    const width=(.88+i*.26)*fade;
    r.pose(light,center,flat,[width,length*.39,1]);
    r.pose(echo,[center[0],center[1]-.16,center[2]],vertical,[width*.71,length*.39,1]);
   });
  }else clearTrail();
  const blast=t-trail.started;
  if(blast<.28){
   shockVisible=true;
   const progress=blast/.28;
   const size=1.25+4.1*Math.sqrt(progress)-1.35*progress**4;
   r.pose(storm.shock,[start.x,start.y+1.02,start.z],quaternion(0,yaw,0),[size,size,1]);
  }else clearShock();
 }
 function impact(p,strength,wet){
  dust??=Array.from({length:r.reducedEffects?5:10},(_,i)=>r.model('cube',i%2?'#a4aaa1':'#857d69'));
  contact={x:p.x,y:p.y,z:p.z,strength,wet};
  touchdown(0);
 }
 function touchdown(age){
  if(!contact)return;
  const {x,y,z,strength,wet}=contact;
  dust.forEach((id,i)=>{
   const angle=i*2.399,life=.19+(i%4)*.065+strength*.055;
   if(age>=life){park(id);return;}
   const t=age/life,reach=.12+(1-Math.exp(-4*t))*(.32+strength*.82)*(1-i%3*.17);
   const lift=Math.max(0,(1.3+strength*2.6)*age-8*age*age);
   const size=(.045+i%3*.018)*(1-t);
   r.pose(id,[x+Math.sin(angle)*reach,y+.025+lift*(wet?.58:.27+i%3*.15),z+Math.cos(angle)*reach],
    quaternion(t*2,angle,t*1.2),[size,wet?size*.65:size,size]);
  });
 }
 function draw(p,yaw,spread,phase,age,t,dt,speed,trail,bank,lean,opening,pitch,vertical){
  const downstroke=wings.draw(spread,phase,t,dt,speed,bank,lean,opening,yaw,pitch,vertical);
  wind.draw(p,yaw,phase,t,speed,pitch,bank,vertical,downstroke);
  const striking=phase==='charge'||phase==='dash';
  if(striking){
   storm??=initStorm();
   drawCore(p,yaw,phase,age,t,pitch);
  }else clearCore();
  if(trail&&storm)drawTrail(trail,t);
  else{clearTrail();clearShock();}
 }
 return {prepare(){wings.prepare();wind.prepare();},draw,impact,touchdown,clear(){wings.clear();wind.clear();clearCore();clearTrail();clearShock();if(contact){dust.forEach(park);contact=null;}}};
}
