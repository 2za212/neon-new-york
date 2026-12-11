// The imported jian has its grip at the origin and its point along local -Y.
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=v=>{const t=clamp(v);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
// blade.glb is 1.21 m from pommel to tip. Its mid-blade is under 5.4 cm wide
// and nearly edge-on from above. Keep the imported point and give the steel a visible cross-section.
const steel=[1.43,1.09,2];
export const hasPracticePost=area=>['school','dojo','lab'].includes(area);
export const postZ=-3.48;

export function practiceContact(area,p,yaw){
 if(!hasPracticePost(area))return false;
 const dx=-p.x,dz=postZ-p.z,d=Math.hypot(dx,dz);
 return d<=2.12&&(d<.3||dx*Math.sin(yaw)+dz*Math.cos(yaw)>d*.7);
}

export function actionClip(action){
 const type=action.type;
 if(type==='sword'||type==='edge'){
  // Contact in the source slash clips is at 34% / 36% of their length.
  return type==='sword'?['slash-1',1.60*.34/action.at]:['slash-2',1.567*.36/action.at];
 }
 if(type==='divine')return ['skill-3',3.25/action.end];
 if(type==='bolt'||type==='storm')return ['skill-2',1.017/action.end];
 return ['Idle',1];
}

export function bladeAngles(action,time){
 const rest=[.83,-.61];
 if(!action||!['sword','edge'].includes(action.type))return rest;
 const {at,end}=action,thrust=action.type==='edge';
 const back=[thrust?.91:1.76,thrust?.40:.77],contact=[0,thrust?.04:.08],finish=[thrust?-.29:-1.30,thrust?-.12:-.41];
 const keys=[[0,rest],[at*.51,back],[at,contact],[at+(end-at)*.31,finish],[end,rest]];
 for(let i=1;i<keys.length;i++){
  const [a,from]=keys[i-1],[b,to]=keys[i];
  if(time<=b){const t=ease((time-a)/(b-a));return [mix(from[0],to[0],t),mix(from[1],to[1],t)];}
 }
 return rest;
}
function direction(yaw,elevation){
 return [Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)];
}
export function swordRenderer(r,{showHandWeapon=true}={}){
 const blade=showHandWeapon&&r.model('blade','#b4c5c3'),spine=showHandWeapon&&r.model('sphere','#758e97'),bevel=showHandWeapon&&r.model('sphere','#d3d4c1'),guard=showHandWeapon&&r.model('cube','#c69c61');
 const trail=r.model('cube','#accfc9',true),edge=r.model('cube','#80cac6',true);
 function stroke(id,from,to,width){
  const [x,y,z]=to.map((v,i)=>v-from[i]),length=Math.hypot(x,y,z);
  if(length<.025)return;
  const yaw=Math.atan2(x,z)/2,pitch=-Math.atan2(y,Math.hypot(x,z))/2;
  r.pose(id,to.map((v,i)=>(v+from[i])*.5),[Math.cos(yaw)*Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch),-Math.sin(yaw)*Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],[width,width*.64,length]);
 }
 return (origin,hand,bodyYaw,action,time,reach=0)=>{
  const swinging=action?.type==='sword'||action?.type==='edge';
  const face=swinging?action.yaw:bodyYaw;
  const grip=hand&&Math.hypot(...hand.map((v,i)=>v-origin[i]))<2.15?hand:[origin[0]+.30*Math.cos(face),origin[1]+.97,origin[2]-.30*Math.sin(face)];
  const [angle,elev]=bladeAngles(action,time),heading=face+angle,yaw=heading/2,pitch=-(Math.PI/2+elev)/2;
  const q=[Math.cos(yaw)*Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch),-Math.sin(yaw)*Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const along=direction(heading,elev),across=[Math.cos(heading),0,-Math.sin(heading)],normal=direction(heading,elev+Math.PI/2);
  const at=(distance,side=0,depth=0)=>grip.map((v,i)=>v+along[i]*distance+across[i]*side+normal[i]*depth);
  if(showHandWeapon){
   r.pose(blade,grip,q,steel);
   // The native sphere has radius one, while the cube used for the guard has unit diameter.
   r.pose(spine,at(.60),q,[.074,.53,.042]);
   r.pose(bevel,at(.60,.025,.016),q,[.0435,.515,.034]);
   r.pose(guard,at(.079),q,[.36,.078,.126]);
  }
  if(!swinging)return;
  const tip=(a,h)=>direction(face+a,h).map((v,i)=>grip[i]+v*1.16);
  if(time>=action.at*.56&&time<action.at+.092){
   const [previous,height]=bladeAngles(action,time-.038);
   stroke(trail,tip(previous,height),tip(angle,elev),.035);
  }
  if(reach&&action.type==='edge'&&time>=action.at&&time<action.at+.13){
   const length=reach-.75,t=clamp((time-action.at)/.13);
   const point=d=>[origin[0]+Math.sin(face)*d,origin[1]+.93,origin[2]+Math.cos(face)*d];
   stroke(edge,point(.75+t*length),point(reach),.074*(1-t));
  }
 };
}
