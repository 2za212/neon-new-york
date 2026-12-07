import {rifts} from './secret-realms.js';

export function spiritWave(r){
 const flat=[-Math.SQRT1_2,0,0,Math.SQRT1_2],neutral=[0,0,0,1];
 let wave,flash,flashVisible=false;
 const park=id=>r.pose(id,[0,-900,0],neutral,[.001,.001,.001]);
 return {
  update(origin,radius,age){
   wave??=r.spellPlane(13);
   const diameter=Math.max(.25,radius)*2/.86;
   r.pose(wave,[origin[0],origin[1]+.34,origin[2]],flat,[diameter,diameter,1]);
   if(age<.36){
    flash??=r.spellPlane(6);flashVisible=true;
    const size=.5+age*7;
    r.pose(flash,[origin[0],origin[1]+.38,origin[2]],flat,[size,size,1]);
   }else if(flashVisible){park(flash);flashVisible=false;}
  },
  clear(){
   if(wave!==undefined)park(wave);
   if(flashVisible){park(flash);flashVisible=false;}
  }
 };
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
