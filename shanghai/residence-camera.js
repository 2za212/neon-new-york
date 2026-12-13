import home from './home.json';
import {cameraClearance} from './motor.js';
import {Vector3,clamp} from './spatial.js';

const turns=[0,.55,-.55,1.05,-1.05,Math.PI/2,-Math.PI/2,2.20,-2.20,Math.PI];
const comfortable=1.48;
const cameraOnly=home.filter(p=>!p.solid&&(
 p.scale[0]>2&&p.scale[2]>7&&p.position[1]>5.8 ||
 p.position[2]===5.65&&p.scale[1]>3 ||
 p.position[0]===7.8&&p.scale[0]>1.2&&p.scale[2]<.31&&p.scale[1]>.08
)).map(p=>{
 const [x,y,z]=p.position,[w,h,d]=p.scale;
 return {min:new Vector3(x-w/2,y-h/2,z-d/2),max:new Vector3(x+w/2,y+h/2,z+d/2)};
});

// The stair enclosure is rendered on one side of the outside door only.
function inResidence(eye){
 if(eye.x< -5.81||eye.x>8.39||eye.y<.11||eye.y>5.82)return false;
 if(eye.x<5.89)return eye.y>3.13&&eye.z>=-4.61&&eye.z<=4.62;
 return eye.z>=-2.52&&eye.z<=5.42;
}

function looksOutside(eye,focus){
 const depth=focus.z-eye.z;
 if(focus.z<4.65||depth<=.001)return false;
 const toDoor=(5.60-focus.z)/depth;
 const x=focus.x+(focus.x-eye.x)*toDoor;
 const y=focus.y+(focus.y-eye.y)*toDoor;
 return x>7.20&&x<8.23&&y>=0&&y<2.10;
}

export function createResidenceCamera(colliders){
 const obstacles=[...colliders,...cameraOnly];
 let previous=null,previousFoot=null,lastTurn=0;
 function candidate(focus,yaw,pitch,distance){
  const direction=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  const desired=focus.clone().addScaledVector(direction,distance);
  const clearance=cameraClearance(focus,desired,obstacles,.085);
  for(let length=clearance;length>=.35;length-=.12){
   const eye=focus.clone().addScaledVector(direction,length);
   if(inResidence(eye))return {eye,length};
  }
 }
 return (feet,back,distance,dt)=>{
  if(previousFoot&&previousFoot.distanceTo(feet)>1.9){previous=null;lastTurn=0;}
  previousFoot=feet.clone();
  const stair=feet.x>=6.08;
  const focus=feet.clone().add(new Vector3(0,stair?1.03:1.11,0));
  const yaw=Math.atan2(back.x,back.z),pitch=Math.atan2(back.y,Math.hypot(back.x,back.z));
  const userPitch=clamp(pitch,stair?.24:-.24,stair?.62:.70);
  let best=candidate(focus,yaw,userPitch,distance),bestTurn=0;
  if(!best||best.length<comfortable||looksOutside(best.eye,focus)){
   let score=best?Math.min(best.length,1.88)-(looksOutside(best.eye,focus)?.52:0):0;
   const fallbackPitch=stair?clamp(userPitch+.13,.41,.65):Math.max(.24,userPitch);
   for(const turn of turns){
    const fit=candidate(focus,yaw+turn,fallbackPitch,distance);
    if(!fit)continue;
    const turnCost=.15*Math.abs(turn)+.08*Math.abs(Math.sin((turn-lastTurn)/2));
    const value=Math.min(fit.length,1.88)-turnCost-(looksOutside(fit.eye,focus)?.52:0);
    if(value<=score)continue;
    best=fit;bestTurn=turn;score=value;
   }
  }
  if(!best){
   // At a tight threshold aim from the interior side and test a lower chest
   // target independently from the padded head-height sweep.
   focus.y=feet.y+.83;
   for(const turn of turns){
    const fit=candidate(focus,yaw+turn,.48,distance);
    if(fit&&(!best||fit.length>best.length)){best=fit;bestTurn=turn;}
   }
  }
  let eye=best?.eye??focus.clone().add(new Vector3(0,.22,-.36));
  if(previous){
   const eased=previous.clone().lerp(eye,1-Math.exp(-dt*13));
   const length=eased.distanceTo(focus);
   if(length>=Math.min(1.20,eye.distanceTo(focus))&&inResidence(eased)&&
      cameraClearance(focus,eased,obstacles,.085)>=length-.005)eye=eased;
  }
  previous=eye.clone();lastTurn=bestTurn;
  const backY=eye.y-focus.y;
  const horizontal=Math.hypot(eye.x-focus.x,eye.z-focus.z);
  const range=Math.hypot(horizontal,backY);
  const viewAngle=height=>{
   const offset=feet.y+height-focus.y;
   return Math.atan2(Math.abs(offset)*horizontal,range*range-offset*backY);
  };
  // Fit the full vertical silhouette, including the nearer end when pitched.
  const wantedFov=2*Math.max(viewAngle(.02),viewAngle(1.56))+.06;
  const fov=clamp(Math.ceil(wantedFov*40)/40,Math.PI/3,Math.PI*.46);
  return {eye,focus,fov};
 };
}
