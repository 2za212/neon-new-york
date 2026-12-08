import {riverCurrent,waterLevel,waterRest} from './river-channel.ts';
import {clamp} from './spatial.js';

export function riverSwim({water,ground,blocked,splash}){
 let active=false,age=0,vx=0,vz=0,vy=0,facing=0,stroke=0,climb=null;
 function reset(){active=false;age=vx=vz=vy=stroke=0;climb=null;}
 function climbStep(p,dt){
  climb.age+=dt;
  const t=Math.min(1,climb.age/.48),f=t*t*(3-2*t);
  const {start,x,y,z}=climb;
  p.set(start[0]+(x-start[0])*f,start[1]+(y-start[1])*f,start[2]+(z-start[2])*f);
  if(t===1){reset();return {landed:true,heading:facing};}
  return {landed:false,heading:facing,pose:.48+.16*Math.sin(t*Math.PI),lean:.46*(1-t)};
 }
 function step(p,axes,yaw,heading,dt,motorVelocity){
  if(climb)return climbStep(p,dt);
  if(!water(p.x,p.z)||p.y>waterLevel+.15){reset();return null;}
  if(!active){
   active=true;facing=heading;vx=motorVelocity.x;vz=motorVelocity.z;
   if(p.y>waterRest+.35)splash(p,.48);
  }
  age+=dt;
  const length=Math.max(1,Math.hypot(axes.x,axes.z)),strength=Math.min(1,Math.hypot(axes.x,axes.z));
  const current=riverCurrent(p.x,p.z),sin=Math.sin(yaw),cos=Math.cos(yaw),speed=2.25/length;
  const drag=1-Math.exp(-dt*4.7);
  vx+=(current.x+(cos*axes.x+sin*axes.z)*speed-vx)*drag;
  vz+=(current.z+(-sin*axes.x+cos*axes.z)*speed-vz)*drag;
  function advance(x,z){
   if(blocked(x,z))return false;
   if(water(x,z)){p.x=x;p.z=z;return true;}
   const floor=ground(x,z);
   if(strength<.15||floor===null||floor>waterLevel+1.15)return false;
   const heading=Math.atan2(x-p.x,z-p.z);
   const exitX=x+Math.sin(heading)*.40,exitZ=z+Math.cos(heading)*.40;
   const exitFloor=ground(exitX,exitZ);
   const stepUp=exitFloor!==null&&exitFloor<=waterLevel+1.15&&!water(exitX,exitZ)&&!blocked(exitX,exitZ);
   climb={age:0,start:p.toArray(),x:stepUp?exitX:x,y:stepUp?exitFloor:floor,z:stepUp?exitZ:z};
   return true;
  }
  if(!advance(p.x+vx*dt,p.z))vx=0;
  if(!climb&&!advance(p.x,p.z+vz*dt))vz=0;
  if(strength>.1&&Math.hypot(vx-current.x,vz-current.z)>.15){
   const forward=Math.atan2(vx-current.x,vz-current.z);
   const turn=Math.atan2(Math.sin(forward-facing),Math.cos(forward-facing));
   facing+=turn*(1-Math.exp(-dt*8));
  }
  if(climb){splash(p,.22);return climbStep(p,dt);}
  const target=waterRest+Math.sin(age*(2.6+strength*1.8))*.044;
  vy+=((target-p.y)*28-vy*8.6)*dt;
  p.y=clamp(p.y+vy*dt,waterRest-.15,waterLevel);
  if(strength>.16&&(stroke-=dt)<=0){stroke=.47;splash(p,.16+strength*.23);}
  return {landed:false,heading:facing,pose:.40+(.11+.17*strength)*Math.sin(age*5.4),lean:.30+.56*strength};
 }
 return {step,reset};
}
