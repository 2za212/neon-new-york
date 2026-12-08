import {quaternion,MathUtils} from './spatial.js';
import {rifts} from './secret-realms.js';

const flat=[-Math.SQRT1_2,0,0,Math.SQRT1_2],neutral=[0,0,0,1];
const parked=[0,-900,0];
const hidePart=(r,id)=>r.pose(id,parked,neutral,[.001,.001,.001]);

export function spiritWave(r,height){
 let parts,contact=null;
 function hideWave(){if(parts)for(const part of [parts.floor,parts.front,parts.burst,...parts.sparks])hidePart(r,part);}
 return {
  update(origin,radius,age,surfaceOrigin=origin){
   parts??={
    floor:r.spellPlane(13),front:r.spellCylinder(14),burst:r.spellPlane(6),
    sparks:Array.from({length:12},()=>r.spellPlane(17))
   };
   const reach=Math.max(.2,radius),[x,y,z]=origin;
   const strength=.82+.18*Math.min(1,age/.25);
   contact={origin:surfaceOrigin,radius,strength,tail:0};
   r.lightSpiritSurfaces(surfaceOrigin,radius,strength);
   const diameter=reach*2/.86,rise=.8+Math.min(reach*.15,5);
   r.pose(parts.floor,[x,y+.31,z],flat,[diameter,diameter,1]);
   r.pose(parts.front,[x,y+rise*.23,z],quaternion(0,age*.30,0),[reach,rise,reach]);
   const flash=.2+3.2*Math.sin(Math.min(1,age/.46)*Math.PI);
   r.pose(parts.burst,[x,y+.27,z],flat,[flash,flash,1]);
   parts.sparks.forEach((part,i)=>{
    const bearing=i*Math.PI/6+age*.11,drift=(age*1.9+i*.37)%1;
    const trail=Math.max(.2,reach-drift*Math.min(10,reach*.32));
    const size=.22+.72*Math.sin(Math.PI*drift);
    const px=x+Math.sin(bearing)*trail,pz=z+Math.cos(bearing)*trail;
    const floor=height(px,pz);
    const dustBase=floor!==null&&Math.abs(floor-y)<3?floor:y;
    r.pose(part,[px,dustBase+.16+drift*rise*.55,pz],neutral,[size,size,1]);
   });
  },
  finish(){hideWave();},
  decay(dt){
   if(!contact)return;
   contact.tail+=dt;
   const strength=contact.strength*(1-MathUtils.smoothstep(contact.tail,0,.65));
   r.lightSpiritSurfaces(contact.origin,contact.radius,strength);
   if(strength===0)contact=null;
  },
  clear(){
   hideWave();
   if(contact){r.lightSpiritSurfaces(contact.origin,contact.radius,0);contact=null;}
  }
 };
}

export function entranceMarkers(r,height){
 const visible=new Map(),reveals=new Map();
 function hide(id){
  const marker=visible.get(id);
  if(!marker?.shown)return;
  for(const part of marker.parts)hidePart(r,part);
  marker.shown=false;
 }
 function update(known,x,z){
  const now=performance.now();
  for(const rift of rifts){
   const dx=x-rift.x,dz=z-rift.z;
   if(!known?.[rift.id]||dx*dx+dz*dz>110**2){hide(rift.id);continue;}
   let marker=visible.get(rift.id);
   if(!marker){
    const parts=[r.model('ring','#7bd6bc',true),r.spellPlane(0),r.worldLabel(rift.name),r.spellPlane(18),r.spellPlane(13)];
    marker={parts,shown:false,live:false};visible.set(rift.id,marker);
   }
   const yaw=Math.round(Math.atan2(dx,dz)*12)/12,ground=height(rift.x,rift.z)??0;
   const nearby=Math.hypot(dx,dz)<12;
   const labelY=nearby?2.95:4.75;
   if(!marker.shown||marker.yaw!==yaw||marker.labelY!==labelY){
    const q=quaternion(0,yaw,0);
    const p=[rift.x,ground+1.35,rift.z];
    r.pose(marker.parts[0],p,q,[.92,1.3,.8]);r.pose(marker.parts[1],p,q,[1.8,2.6,1]);
    const labelWidth=nearby?1.85:2.55;
    r.pose(marker.parts[2],[rift.x+Math.sin(yaw)*.25,ground+labelY,rift.z+Math.cos(yaw)*.25],
     q,[labelWidth,labelWidth*.28,1]);
    r.pose(marker.parts[3],[rift.x,ground+4,rift.z],q,[1.66,7.8,1]);
    marker.shown=true;marker.yaw=yaw;marker.labelY=labelY;
   }
   const elapsed=(now-(reveals.get(rift.id)??-Infinity))/1000;
   if(elapsed<1.35){
    const size=1.3+4.6*MathUtils.smoothstep(elapsed,0,1.35);
    r.pose(marker.parts[4],[rift.x,ground+.24,rift.z],flat,[size,size,1]);
    marker.live=true;
   }else if(marker.live){hidePart(r,marker.parts[4]);marker.live=false;}
  }
 }
 return {update,reveal(id){reveals.set(id,performance.now());},clear(){for(const id of visible.keys())hide(id);}};
}
