import {quaternion,clamp} from './spatial.js';

const identity=[0,0,0,1];
const hidden=[0,-900,0];
const colors=['#26363e','#527d78','#c4aa65'];
const box=(position,scale,yaw=0)=>({kind:'box',position,scale,rotation:quaternion(0,yaw,0),color:''});

function wingMeshes(r,side){
 const layers=[[],[],[]];
 for(let i=0;i<10;i++){
  const t=i/9;
  const x=(.16+2.65*t)*side,z=-.04-.82*t*t;
  const length=1.03+1.37*t,yaw=Math.atan2(side*(.24+.53*t),-1);
  const width=.29-.105*t;
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  layers[0].push(box([x+dx*length*.48,0,z+dz*length*.48],[width,.11,length],yaw));
  layers[1].push(box([x+dx*length*.29,.07,z+dz*length*.29],[width*.88,.058,length*.60],yaw));
  if(i%2===0||i===9)layers[2].push(box([x+dx*length*.12,.099,z+dz*length*.12],[width*.35,.026,length*.39],yaw));
 }
 return layers.map((layer,i)=>r.bodyMesh(layer,colors[i],i===2));
}

export function flightEffects(r){
 let wings,sparks,orb,bolts,ring;
 let sparkActive=false,orbActive=false,trailActive=false;
 const park=id=>r.pose(id,hidden,identity,[.001,.001,.001]);
 function init(){
  wings=[wingMeshes(r,-1),wingMeshes(r,1)];
  sparks=Array.from({length:8},()=>r.spellPlane(17));
  orb=r.spellPlane(15);
  bolts=[r.spellPlane(16),r.spellPlane(16)];
  ring=r.spellPlane(13);
 }
 function clearStorm(){
  if(orbActive){park(orb);orbActive=false;}
  if(trailActive){park(ring);bolts.forEach(park);trailActive=false;}
 }
 function draw(p,yaw,bank,lean,spread,phase,age,t,speed,trail){
  if(!wings)init();
  const sin=Math.sin(yaw),cos=Math.cos(yaw),dash=phase==='dash';
  const span=.5+.5*spread;
  const flap=Math.sin(t*(phase==='launch'?13:5.8))*(.095+(1-spread)*.23);
  for(let i=0;i<2;i++){
   const side=i*2-1,hip=.27*side;
   const fold=(1-spread)*1.2;
   const root=[p.x+hip*cos-.29*sin,p.y+1.10-hip*bank,p.z-hip*sin-.29*cos];
   const q=quaternion(lean*.65,yaw+side*fold,bank+side*(.17+flap+fold*.72));
   for(const part of wings[i]){
    if(dash)park(part);
    else r.pose(part,root,q,[span,span,span]);
   }
  }
  if(speed>3&&!dash&&phase==='flight'){
   sparkActive=true;
   sparks.forEach((id,i)=>{
    const f=(t*2+i*.25)%1,side=i<4?-1:1;
    const dx=side*(2.8+f*.4),dz=-1.7-f*4.5;
    const size=.46*(1-f)+.08;
    r.pose(id,[p.x+dx*cos+dz*sin,p.y+1.25+Math.sin(i*3)*.24-f*.7,p.z-dx*sin+dz*cos],
     quaternion(0,yaw,0),[size,size,1]);
   });
  }else if(sparkActive){sparks.forEach(park);sparkActive=false;}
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
 return {draw,clear(){if(!wings)return;wings.flat().forEach(park);if(sparkActive)sparks.forEach(park);sparkActive=false;clearStorm();}};
}
