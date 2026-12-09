import {cityColumn as overhead,citySupport,cityPassage,nearbyCitySeat,waterLevel,isRiverWater} from './city-surfaces.js';
import {Vector3,clamp,MathUtils} from './spatial.js';
import {flightEffects} from './flight-effects.js';

const launchDuration=1.15,foldDuration=.43,touchdownDuration=.42;
const gravity=18;

export function cityFlight({r,position,height,heading,controls,land,sound,notice,waterSplash}){
 const effects=flightEffects(r,controls.cameraQ),velocity=new Vector3();
 effects.prepare();
 let phase='',age=0,clock=0,bearing=0,bank=0,lastBoost=null,takeoffY=0,impact=0,foldFrom=1,waterImpact=false;
 let landingCorrection=null;
 let headingLocked=0,pitchLocked=0,pitch=0,pace=0,lean=0,posture=0;
 const camera={yaw:0,elevation:.30,distance:4,boom:1,fov:Math.PI/3,roll:0};
 const cameraMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:1;
 const smooth=(value,target,dt,response)=>value+(target-value)*(1-Math.exp(-dt*response));
 const enter=next=>{phase=next;age=0;};
 const inAir=()=>phase==='flight'||phase==='charge'||phase==='dash';
 const angleDelta=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
 const aimPitch=()=>clamp(.16-controls.pitch(),-.62,.52);

 function start(){
  const p=position();
  if(overhead(p.x,p.z)>p.y+2.8){notice('上方有遮挡');return false;}
  velocity.set(0,0,0);takeoffY=p.y;lastBoost=null;clock=bank=pitch=pace=lean=posture=0;
  const eye=r.cameraPosition;
  const dx=eye?eye[0]-p.x:0,dz=eye?eye[2]-p.z:0,dy=eye?eye[1]-p.y-1.02:0;
  const distance=Math.hypot(dx,dz);
  const yaw=distance>.02?Math.atan2(dx,dz):controls.yaw();
  Object.assign(camera,{yaw,elevation:eye?Math.atan2(dy,Math.max(.05,distance)):.16,
   distance:eye?Math.max(.05,distance):3.8,boom:1,fov:Math.PI/3,roll:0});
  bearing=heading();
  controls.turn(bearing-Math.PI);
  enter('launch');sound('wing');
  return true;
 }
 function descend(){
  if(!['launch','flight','charge','dash'].includes(phase))return false;
  const p=position(),floor=citySupport(p.x,p.z,p.y);
  if(floor===null||!cityPassage(p.x,p.z,floor)){
   const seat=nearbyCitySeat(p.x,p.z,p.y);
   if(!seat||seat[1]>p.y+.04||overhead(seat[0],seat[2])>p.y+.04){
    notice('下方没有可落脚的位置，移到开阔处再收翼');
    return false;
   }
   landingCorrection={startX:p.x,startZ:p.z,x:seat[0],z:seat[2]};
   velocity.set(0,0,0);
  }
  if(phase==='launch'){
   const t=clamp((age-.16)/(launchDuration-.16),0,1);
   velocity.y+=8.4*6*t*(1-t)/(launchDuration-.16);
  }
  foldFrom=phase==='launch'?MathUtils.smoothstep(age,.03,.54):phase==='charge'?Math.max(.15,1-age*3):phase==='dash'?.12:1;
  enter('land');
  return true;
 }

 function fall(p,dt,axes,yaw){
  if(landingCorrection){
   const {startX,startZ,x,z}=landingCorrection,t=clamp(age/.28,0,1),eased=t*t*(3-2*t);
   p.x=startX+(x-startX)*eased;
   p.z=startZ+(z-startZ)*eased;
   if(t<1)return;
   landingCorrection=null;
  }
  const count=Math.max(1,Math.ceil(dt*Math.max(60,Math.hypot(velocity.x,velocity.z)*5)));
  const step=dt/count;
  for(let i=0;i<count;i++){
   const oldY=p.y;
   const steer=3.6;
   const drag=Math.exp(-step*1.85);
   velocity.x=velocity.x*drag+(Math.cos(yaw)*axes.x+Math.sin(yaw)*axes.z)*steer*step;
   velocity.z=velocity.z*drag+(-Math.sin(yaw)*axes.x+Math.cos(yaw)*axes.z)*steer*step;
   velocity.y=Math.max(-26,velocity.y-gravity*step);
   const x=clamp(p.x+velocity.x*step,-2199,2199),z=clamp(p.z+velocity.z*step,-1349,1549);
   // Block the entering side of a building while letting the other axis slide.
   const pass=(a,b)=>{
    const support=citySupport(a,b,oldY);
    if(support===null||support>oldY+.04||!cityPassage(a,b,support))return false;
    const top=overhead(a,b);
    return top<=Math.max(2.75,oldY+.04)||top===overhead(p.x,p.z);
   };
   if(pass(x,p.z))p.x=x;else velocity.x=0;
   if(pass(p.x,z))p.z=z;else velocity.z=0;
   p.y=Math.min(274,oldY+velocity.y*step);
   const floor=citySupport(p.x,p.z,oldY);
   if(floor!==null&&velocity.y<=0&&p.y<=floor){
    p.y=floor;impact=clamp(-velocity.y/21,.12,1);
    velocity.set(0,0,0);pace=0;
    waterImpact=floor<=waterLevel+.12&&isRiverWater(p.x,p.z);
    if(waterImpact)waterSplash?.(p,impact);
    else effects.impact(p,impact);
    sound(waterImpact?'waterLand':'land');
    enter('impact');
    break;
   }
  }
  pace=Math.hypot(velocity.x,velocity.z);
  if(pace>.7)bearing+=angleDelta(bearing,Math.atan2(velocity.x,velocity.z))*(1-Math.exp(-dt*5));
 }
 function boost(){
  if(phase!=='flight')return;
  headingLocked=controls.yaw()+Math.PI;pitchLocked=clamp(pitch,-.30,.30);
  enter('charge');sound('charge');
 }
 function sweep(p,dx,dz,previousY){
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.72));
  for(let step=0;step<count;step++){
   const x=clamp(p.x+dx/count,-2199,2199),z=clamp(p.z+dz/count,-1349,1549);
   const ceiling=overhead(x,z);
   if(ceiling>2.7&&ceiling+1.8>p.y){
    if(previousY<=p.y||ceiling+1.8>previousY)return false;
    p.y=previousY;
   }
   p.x=x;p.z=z;
  }
  return true;
 }
 function airMove(p,dt,axes,yaw,steering,launchThrust=0){
  if(phase==='charge'&&age>=.25){
   enter('dash');lastBoost={start:p.clone(),end:p.clone(),time:clock,started:clock};sound('thunder');
  }
  const dash=phase==='dash',flying=phase==='flight';
  const forward=dash?headingLocked:yaw+Math.PI;
  const brake=flying||phase==='launch'?clamp(Math.max(axes.z,Number(controls.braking())),0,1):0;
  const throttle=dash?1:brake>0?0:clamp(-axes.z,0,1)*(flying?1:launchThrust);
  const fast=controls.sprinting()&&throttle>0;
  const speed=dash?134:fast?46:28;
  const thrust=speed*throttle;
  const incline=dash?pitchLocked:pitch;
  const horizontal=thrust*Math.cos(incline);
  const wantedX=Math.sin(forward)*horizontal,wantedZ=Math.cos(forward)*horizontal;
  const wantedY=thrust*Math.sin(incline);
  const stopping=throttle===0;
  const response=dash?21:phase==='charge'?6:brake>0?10.8+brake*2.45:stopping?10.8:4.8;
  velocity.x=smooth(velocity.x,wantedX,dt,response);
  velocity.z=smooth(velocity.z,wantedZ,dt,response);
  if(stopping&&Math.hypot(velocity.x,velocity.z)<.26){velocity.x=velocity.z=0;}

  velocity.y=smooth(velocity.y,wantedY,dt,stopping||dash?response:7.6);
  if(stopping&&Math.abs(velocity.y)<.05)velocity.y=0;
  const heightBefore=p.y;
  if(Math.abs(velocity.y)>.05){
   const block=overhead(p.x,p.z);
   const lower=Math.max((height(p.x,p.z)??0)+2.6,block>2.7?block+1.8:0);
   const requested=p.y+velocity.y*dt;
   p.y=clamp(requested,Math.min(p.y,lower),274);
   if(p.y!==requested)velocity.y=0;
  }
  const descentY=p.y;
  if(!sweep(p,velocity.x*dt,velocity.z*dt,heightBefore)){
   velocity.x=velocity.z=0;
   if(velocity.y<0)velocity.y=0;
   if(dash)enter('flight');
  }
  // A descent into the edge of a roof levels off before the body hits it.
  if(p.y>descentY)velocity.y=0;
  pace=Math.hypot(velocity.x,velocity.z);
  const goal=pace>.6?Math.atan2(velocity.x,velocity.z):forward;
  const turn=angleDelta(bearing,goal),rate=dash?17:5.6;
  bearing+=turn*(1-Math.exp(-dt*rate));
  const bankTarget=clamp(-turn*1.03+steering*.38,-.61,.61)*clamp(pace/9,.16,1);
  bank=smooth(bank,bankTarget,dt,5.6);
  if(phase==='dash'){
   lastBoost.end.copy(p);lastBoost.time=clock;
   if(age>.54){
    const carry=Math.min(1,55/Math.max(1,pace));
    velocity.multiplyScalar(carry);pace*=carry;
    enter('flight');
   }
  }
 }
 function cameraClearance(p,dx,dy,dz){
  const length=Math.hypot(dx,dz);
  if(length<.01)return 1;
  const padX=dx/length*.72,padZ=dz/length*.72;
  for(let i=1;i<=9;i++){
   const f=i/9,x=p.x+dx*f,z=p.z+dz*f;
   // The camera has width at a roof edge even if its centre is in the next
   // clear grid cell. Taper the clearance radius where the boom meets the actor.
   const pad=Math.min(1,i/3),u=padX*pad,v=padZ*pad;
   const ceiling=Math.max(overhead(x,z),overhead(x+u,z+v),overhead(x+v,z-u),overhead(x-v,z+u));
   if(ceiling>2.7&&ceiling+.65>p.y+1.02+dy*f)return Math.max(.17,(i-1)/9);
  }
  return 1;
 }
 function followCamera(p,yaw,dt,opening){
  const dash=phase==='dash',launch=phase==='launch',charge=phase==='charge';
  const gain=MathUtils.smoothstep(pace,3,46);
  const burst=dash?Math.exp(-age*5.7):0;
  const contact=phase==='impact'?impact*Math.sin(Math.PI*clamp(age/.30,0,1))*Math.exp(-age*4):0;
  const landing=phase==='land'?MathUtils.smoothstep(age,0,foldDuration):phase==='impact'?1:0;
  const kick=cameraMotion*(burst+.23*(launch?Math.exp(-((age-.53)**2)*49):0));
  const gather=charge?MathUtils.smoothstep(age,0,.23):0;
  camera.yaw+=angleDelta(camera.yaw,yaw)*(1-Math.exp(-dt*(dash?6.8:7.6)));
  const eyePitch=clamp(controls.pitch()-.16,-.30,.56);
  const cruise=.24+eyePitch+.10*clamp(-velocity.y/15,-1,1);
  const elevation=cruise+opening*(.36-cruise)+landing*(.20-cruise);
  camera.elevation=smooth(camera.elevation,elevation,dt,7.9);
  const distance=dash?13.4:7.05+4.1*gain-gather*1.7*cameraMotion-opening*2.45-landing*3.25;
  camera.distance=smooth(camera.distance,distance,dt,dash?11:charge?12:5.8);
  const targetFov=Math.PI/3+cameraMotion*(gain*.21+(dash?.27:0)-gather*.12);
  camera.fov=smooth(camera.fov,targetFov,dt,dash?13:9);
  camera.roll=smooth(camera.roll,cameraMotion*bank*(dash?.13:.40),dt,7.4);
  const sy=Math.sin(camera.yaw),cy=Math.cos(camera.yaw),el=camera.elevation;
  const reach=camera.distance+kick*.92,dx=sy*reach,dz=cy*reach,dy=Math.tan(el)*reach;
  const clearance=cameraClearance(p,dx,dy,dz);
  camera.boom=Math.min(clearance,smooth(camera.boom,clearance,dt,5));
  const boom=camera.boom;
  const look=Math.min(.079,3.15/Math.max(1,pace))*clamp((boom-.45)*2,0,1);
  const ex=dx*boom,ez=dz*boom,ey=(dy-kick*.32-contact*.36*cameraMotion)*boom;
  const vx=ex-velocity.x*look,vz=ez-velocity.z*look,vy=ey-velocity.y*look*.42;
  r.camera([p.x+ex,p.y+1.02+ey,p.z+ez],
   controls.cameraQ(Math.atan2(vx,vz),Math.atan2(vy,Math.hypot(vx,vz)),camera.roll),
   controls.aspect,Math.round(camera.fov*160)/160,phase,pace,clock<3.2);
 }
 function tick(dt,axes){
  if(!phase)return false;
  clock+=dt;age+=dt;
  const p=position();
  const opening=phase==='launch'?1-MathUtils.smoothstep(age,.65,launchDuration):0;
  const steering=phase==='flight'?clamp(axes.x,-1,1):0;
  const yaw=controls.yaw()-steering*dt*(1.76-.38*clamp(pace/46,0,1));
  if(steering)controls.turn(yaw);
  if(phase==='flight')pitch=smooth(pitch,aimPitch(),dt,7.8);
  if(phase==='launch'){
   p.y=takeoffY+8.4*MathUtils.smoothstep(age,.16,launchDuration);
   if(opening<1)airMove(p,dt,axes,yaw,0,1-opening);
   else bearing+=angleDelta(bearing,yaw+Math.PI)*(1-Math.exp(-dt*5.6));
   if(age>=launchDuration)enter('flight');
  }else if(phase==='land'){
   fall(p,dt,axes,yaw);
  }else if(phase==='impact'){
   effects.touchdown(age);
   if(age>=(waterImpact?.14:touchdownDuration)&&land(p,p.y)) {clear();return false;}
  }else airMove(p,dt,axes,yaw,steering);
  const dash=phase==='dash',launch=phase==='launch';
  const glide=MathUtils.smoothstep(pace,2,29);
  const cruisePitch=clamp(.39+glide*.84-pitch*(.48+.39*glide),.14,1.53);
  const compress=phase==='impact'?Math.sin(Math.PI*clamp(age/.32,0,1))*impact:0;
  const pitchTarget=phase==='land'?-.04:phase==='impact'?compress*.58:cruisePitch+opening*(-.24-cruisePitch);
  lean=smooth(lean,pitchTarget,dt,6.8);
  if(phase==='land'||phase==='impact')bank=smooth(bank,0,dt,7);
  const wings=launch?MathUtils.smoothstep(age,.03,.54):
   phase==='land'?foldFrom*(1-MathUtils.smoothstep(age,0,foldDuration)):phase==='impact'?0:phase==='charge'?Math.max(.15,1-age*3):dash?.12:1;
  const bob=phase==='flight'?Math.sin(clock*4.3)*.095*(1-clamp(pace/22,0,1))*MathUtils.smoothstep(age,0,.29):0;
  const body=p.clone(),hips=.64;
  const across=hips*Math.sin(bank),along=hips*Math.cos(bank)*Math.sin(lean);
  body.x+=across*Math.cos(bearing)-along*Math.sin(bearing);
  body.y+=bob+hips*(1-Math.cos(bank)*Math.cos(lean))-compress*.16;
  body.z-=across*Math.sin(bearing)+along*Math.cos(bearing);
  posture=smooth(posture,phase==='land'||phase==='impact'?0:glide,dt,5.5);
  if(launch&&age<.30)r.motion('Jump');
  else if(phase==='impact')r.motion('Idle');
  else r.flightMotion(posture);
  r.actor(body.toArray(),bearing,!dash,lean,bank);
  effects.draw(p,bearing,wings,phase,age,clock,dt,pace,lastBoost,bank,lean,opening,phase==='charge'||dash?pitchLocked:pitch,velocity.y);
  followCamera(p,yaw,dt,opening);
  r.blend(dt);
  return true;
 }
 function clear(){
  if(!phase)return;
  phase='';landingCorrection=null;effects.clear();velocity.set(0,0,0);
 }
 return {start,descend,boost,tick,clear,get phase(){return phase;},get heading(){return bearing;},get flying(){return !!phase;},get canBoost(){return inAir();},get canDescend(){return !['','land','impact'].includes(phase);}};
}
