import {Vector3,clamp,MathUtils} from './spatial.js';
import {clearCityBoom,clearWalkableBoom} from './city-surfaces.js';
import {clearStreetBoom} from './street-walls.js';

const baseFov=Math.PI/3;
const turns=[.34,.66,1.02,1.32];
const settle=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-dt*rate));
const centred=(x)=>Math.abs(x)<.001?0:x;
const fresh=()=>({height:null,boom:null,turn:0,raise:0,safeTurn:0,safeRaise:0,side:0,clearTime:0,fov:baseFov,tight:false});

export function streetClearance(focus,desired,footY,length){
 return Math.min(length*clearStreetBoom(focus,desired),clearWalkableBoom(focus,desired),clearCityBoom(focus,desired,footY));
}

// The previous street camera can be several districts away after a flight.
// Seed from the last submitted eye in the local orbit of the new landing.
export function fromLanding(eye,seat,yaw,pitch){
 if(!eye)return null;
 const x=eye[0]-seat[0],y=eye[1]-seat[1]-1.12,z=eye[2]-seat[2];
 const reach=Math.hypot(x,z),boom=Math.hypot(reach,y);
 if(reach<.02||boom>7)return null;
 const delta=Math.atan2(x,z)-yaw;
 const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
 const raise=Math.atan2(y,reach)-Math.atan2(Math.sin(pitch)+.12,Math.cos(pitch));
 return {...fresh(),height:seat[1]+1.12,boom,turn,raise,safeTurn:turn,safeRaise:raise,side:Math.abs(turn)>.05?Math.sign(turn):0};
}

// The control yaw remains untouched. Only the camera's obstacle correction
// is damped, so mouse drags still respond in the same frame.
export function followStreet(previous,focus,eye,back,distance,footY,dt,freight=false,clearance=streetClearance){
 const s=previous??fresh();
 const y=focus.y;
 s.height=s.height===null||Math.abs(y-s.height)>1?y:settle(s.height,y,12,dt);
 focus.y=s.height;
 const pitch=Math.asin(clamp(back.y,-1,1)),yaw=Math.atan2(back.x,back.z);
 // At maximum upward aim the former eye was only five centimetres above
 // grade. Keep the bottom of the near plane above curbs and the floor.
 const lowest=Math.asin(clamp((footY+.27-s.height)/distance,-.53,.48));
 const probe=new Vector3();
 function room(turn,raise){
  const el=clamp(pitch+raise,lowest,1.19),span=distance*Math.cos(el);
  probe.set(focus.x+Math.sin(yaw+turn)*span,focus.y+distance*Math.sin(el),focus.z+Math.cos(yaw+turn)*span);
  return clearance(focus,probe,footY,distance);
 }
 let available=room(0,0),targetTurn=0,targetRaise=0;
 if(freight){
  s.side=s.turn=s.raise=s.safeTurn=s.safeRaise=s.clearTime=0;
 }else{
  // Avoid alternating shoulders as consecutive heightmap samples cross
  // a parapet. Release after sustained room down the middle.
  const engaged=!!(s.side||s.raise);
  const newGroundView=!previous&&footY<=2.75;
  s.clearTime=available>2.02?s.clearTime+dt:0;
  if(engaged&&s.clearTime<.115&&room(s.safeTurn,s.safeRaise)>2.34){
   // The last safe shoulder may be a better seat than any quantized
   // candidate, especially when a landing ends beside a narrow parapet.
   targetTurn=s.safeTurn;targetRaise=s.safeRaise;
  // A fresh return from eye level has no retained shoulder. Search before
  // the boom falls below full-body framing, including coarse 4/9 samples.
  }else if(available<(newGroundView?2.24:1.59)||engaged&&s.clearTime<.115){
   let best=Math.min(2.34,available);
   const candidate=(turn,raise)=>{
    const roomHere=room(turn,raise);
    const swap=s.side&&turn*s.side<0?.36:0;
    const score=Math.min(2.34,roomHere)-.25*Math.abs(turn)-.39*raise-swap;
    if(score<=best+.045)return;
    best=score;targetTurn=turn;targetRaise=raise;
   };
   // Looking slightly down over a low obstacle is less disruptive than
   // rotating the world. High walls need a side route instead.
   if(pitch<.81){
    candidate(0,.23);if(best<2.14)candidate(0,.45);
   }
   for(const a of turns){
    if(best>(newGroundView?2.18:2.08))break;
    const first=a*(s.side||1);
    candidate(first,0);candidate(-first,0);
   }
   if(targetTurn)s.side=Math.sign(targetTurn);
   if(!targetTurn&&!targetRaise)room(0,0);
  }else s.side=0;
  s.safeTurn=targetTurn;s.safeRaise=targetRaise;
  if(s.turn||s.raise||targetTurn||targetRaise){
   const speed=targetTurn||targetRaise?16:7.5;
   s.turn=centred(previous?settle(s.turn,targetTurn,speed,dt):targetTurn);
   s.raise=centred(previous?settle(s.raise,targetRaise,speed,dt):targetRaise);
   available=room(s.turn,s.raise);
   // On a blind corner it is unsafe to ease an eye through a solid.
   // A verified shoulder is preferable to clipping into the head.
   if(available<.82&&(targetTurn!==s.turn||targetRaise!==s.raise)){
    const alternate=room(targetTurn,targetRaise);
    if(alternate>available+.28){
     s.turn=targetTurn;s.raise=targetRaise;available=alternate;
    }else room(s.turn,s.raise);
   }
  }
 }
 const limit=clamp(available,.05,distance);
 s.boom=s.boom===null?limit:Math.min(limit,settle(s.boom,limit,5.8,dt));
 eye.copy(focus).lerp(probe,s.boom/distance);
 s.tight=s.boom<(s.tight?.84:.67);
 if(!freight&&!s.tight){
  // Pivot the optical axis, not the eye, toward the midpoint of the
  // projected feet and hair. In open streets leave room above for signs.
  const span=Math.hypot(eye.x-focus.x,eye.z-focus.z);
  const head=Math.atan2(eye.y-footY-1.69,span),feet=Math.atan2(eye.y-footY+.055,span);
  const tight=1-MathUtils.smoothstep(s.boom,1.70,2.78);
  const angle=Math.atan2(eye.y-s.height-.085*(1-tight),span);
  const aim=angle+((head+feet)*.5-angle)*tight;
  focus.y=eye.y-Math.tan(aim)*span;
  const required=clamp(2*Math.max(aim-head,feet-aim)+.10,baseFov,1.43);
  s.fov=Math.max(required,settle(s.fov,required,7,dt));
  if(s.fov-baseFov<.001)s.fov=baseFov;
 }else s.fov=baseFov;
 return s;
}
