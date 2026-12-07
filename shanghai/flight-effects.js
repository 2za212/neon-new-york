import {quaternion} from './spatial.js';
import {flightWingMotion} from './flight-wing-motion.js';

const identity=[0,0,0,1];
const hidden=[0,-900,0];

export function flightEffects(r){
 const wings=flightWingMotion(r);
 let orb,bolts,ring,orbActive=false,trailActive=false;
 const park=id=>r.pose(id,hidden,identity,[.001,.001,.001]);
 function clearStorm(){
  if(orbActive){park(orb);orbActive=false;}
  if(trailActive){park(ring);bolts.forEach(park);trailActive=false;}
 }
 function draw(p,yaw,spread,phase,age,t,dt,speed,trail,bank){
  wings.draw(yaw,spread,phase,t,dt,speed,bank);
  const dash=phase==='dash';
  if((phase==='charge'||dash)&&orb===undefined){
   orb=r.spellPlane(15);
   bolts=[r.spellPlane(16),r.spellPlane(16)];
   ring=r.spellPlane(13);
  }
  if(phase==='charge'||dash){
   orbActive=true;
   const size=dash?3.7:1.3+age*7;
   r.pose(orb,[p.x,p.y+1.05,p.z],quaternion(0,yaw,0),[size,size,1]);
  }else if(orbActive){park(orb);orbActive=false;}

  if(trail&&t-trail.time<.38){
   trailActive=true;
   const {start,end}=trail;
   const x=end.x-start.x,z=end.z-start.z,len=Math.hypot(x,z),angle=Math.atan2(x,z);
   const center=[start.x+x*.5,end.y+1.03,start.z+z*.5];
   const width=(3.85+.48*Math.sin(t*38))*Math.max(.01,1-(t-trail.time)/.38);
   const sy=Math.sin(angle/2)*Math.SQRT1_2,cy=Math.cos(angle/2)*Math.SQRT1_2;
   r.pose(bolts[0],center,[cy,sy,-sy,cy],[width,Math.max(.02,len),1]);
   r.pose(bolts[1],center,quaternion(0,angle-Math.PI/2,-Math.PI/2),[width,Math.max(.02,len),1]);
   const pulse=(2+Math.min(len*.28,10))*Math.max(.01,1-(t-trail.time)/.38);
   r.pose(ring,[start.x,end.y+1.05,start.z],quaternion(0,angle,0),[pulse,pulse,1]);
  }else if(trailActive){park(ring);bolts.forEach(park);trailActive=false;}
 }
 return {draw,clear(){wings.clear();clearStorm();}};
}
