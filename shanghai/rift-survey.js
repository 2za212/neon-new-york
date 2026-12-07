import {rifts,scanHalfAngle,scanRadius} from './secret-realms.js';

// A snapshot of the same bearings used by discovery. Up is the character's forward direction.
export function drawSurvey(canvas,hits){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,r=h-36,x=w/2,y=h-17;
 ctx.fillStyle='#172b2c';ctx.fillRect(0,0,w,h);
 ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,-Math.PI/2-scanHalfAngle,-Math.PI/2+scanHalfAngle);ctx.closePath();
 ctx.fillStyle='#284944';ctx.fill();ctx.strokeStyle='#8caa93';ctx.lineWidth=2;ctx.stroke();
 ctx.strokeStyle='#638278';ctx.setLineDash([4,6]);
 for(const f of [.25,.5,.75]){ctx.beginPath();ctx.arc(x,y,r*f,-Math.PI/2-scanHalfAngle,-Math.PI/2+scanHalfAngle);ctx.stroke();}
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-r);ctx.stroke();ctx.setLineDash([]);
 ctx.font='15px sans-serif';ctx.fillStyle='#dccda7';ctx.fillText('100 米',x+8,19);
 hits.forEach(({distance,angle},i)=>{
  const d=distance*r/scanRadius,px=x+Math.sin(angle)*d,py=y-Math.cos(angle)*d;
  ctx.beginPath();ctx.arc(px,py,6,0,Math.PI*2);ctx.fillStyle='#f3c97d';ctx.fill();
  ctx.fillStyle='#fff0c8';ctx.fillText(String(i+1),px+8,py-4);
 });
 ctx.fillStyle='#fff0c8';ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x-4,y+4);ctx.lineTo(x+4,y+4);ctx.fill();
}

export function entranceMarkers(r,height){
 const visible=new Map();
 function hide(id){
  const marker=visible.get(id);
  if(!marker?.shown)return;
  for(const part of marker.parts)r.pose(part,[0,-900,0],[0,0,0,1],[.001,.001,.001]);
  marker.shown=false;
 }
 function update(known,x,z){
  for(const rift of rifts){
   const dx=x-rift.x,dz=z-rift.z;
   if(!known?.[rift.id]||dx*dx+dz*dz>110*110){hide(rift.id);continue;}
   let marker=visible.get(rift.id);
   if(!marker){marker={parts:[r.model('ring','#7bd6bc',true),r.spellPlane(0)],shown:false};visible.set(rift.id,marker);}
   const yaw=Math.round(Math.atan2(dx,dz)*8)/8;
   if(marker.shown&&marker.yaw===yaw)continue;
   const q=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],p=[rift.x,height(rift.x,rift.z)+1.35,rift.z];
   r.pose(marker.parts[0],p,q,[.92,1.3,.8]);r.pose(marker.parts[1],p,q,[1.8,2.6,1]);
   marker.shown=true;marker.yaw=yaw;
  }
 }
 return {update,clear(){for(const id of visible.keys())hide(id);}};
}
