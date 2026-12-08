import {quaternion,MathUtils} from './spatial.js';
import {rifts} from './secret-realms.js';
import {onRoof,roofSite} from './rooftop-site.js';

const flat=[-Math.SQRT1_2,0,0,Math.SQRT1_2],neutral=[0,0,0,1];
const parked=[0,-900,0];
const hidePart=(r,id)=>r.pose(id,parked,neutral,[.001,.001,.001]);

export function spiritWave(r,height){
 const rim=r.spellPlane(14),airRim=r.spellPlane(27),flash=r.spellBlock(17);
 const shards=Array.from({length:36},(_,i)=>{
  const angle=i*Math.PI*(3-Math.sqrt(5));
  return {id:r.spellBlock(17),x:Math.cos(angle),z:Math.sin(angle),delay:(i*7%13)/13};
 });
 let contact=null,visibleBlocks=0,lastStep=-1,airVisible=false;
 const cell=.80;
 const snap=value=>(Math.floor(value/cell)+.5)*cell;
 function hideWave(){
  for(const id of [rim,airRim,flash])hidePart(r,id);
  for(let i=0;i<visibleBlocks;i++)hidePart(r,shards[i].id);
  visibleBlocks=0;lastStep=-1;airVisible=false;
 }
 return {
  update(origin,radius,age,surfaceOrigin=origin){
   const reach=Math.max(.2,radius),[x,y,z]=origin;
   const strength=.68+.32*Math.min(1,age/.30);
   contact={origin:surfaceOrigin,radius,age,strength,tail:0};
   r.lightSpiritSurfaces(surfaceOrigin,radius,strength,age);
   const diameter=reach*2/.86;
   r.pose(rim,[x,surfaceOrigin[1]+.15,z],flat,[diameter,diameter,1]);
   if(surfaceOrigin!==origin&&Math.abs(y-surfaceOrigin[1])>2.5){
    r.pose(airRim,[x,y+.16,z],flat,[diameter,diameter,1]);
    airVisible=true;
   }else if(airVisible){hidePart(r,airRim);airVisible=false;}
   const spark=1-MathUtils.smoothstep(age,.04,.47);
   const width=.38+.92*age;
   r.pose(flash,[snap(x),y+.45,snap(z)],neutral,[width*spark+.001,.39*spark+.001,width*spark+.001]);
   // Move on the city grid at a discrete cadence, while the surface glow advances every frame.
   const step=Math.floor(age*25);
   if(step===lastStep)return;
   lastStep=step;
   const count=Math.min(r.reducedEffects?18:shards.length,Math.floor(reach*3.35));
   const used=new Set();
   for(let i=0;i<count;i++){
    const shard=shards[i],distance=Math.max(0,reach-.5-shard.delay*Math.min(4,reach*.3));
    const px=snap(x+shard.x*distance),pz=snap(z+shard.z*distance);
    const key=px+','+pz;
    if(used.has(key)){hidePart(r,shard.id);continue;}
    used.add(key);
    const floor=height(px,pz);
    const support=onRoof(px,pz)&&y>=roofSite.deckY-.5?roofSite.deckY:floor??surfaceOrigin[1];
    const lift=((step+i*3)%4)*.17;
    const width=(.24+shard.delay*.35)*MathUtils.smoothstep(age,0,.34);
    r.pose(shard.id,[px,support+lift+.27,pz],neutral,[width+.001,width*(.55+lift)+.001,width+.001]);
   }
   for(let i=count;i<visibleBlocks;i++)hidePart(r,shards[i].id);
   visibleBlocks=count;
  },
  finish(){hideWave();},
  decay(dt){
   if(!contact)return;
   contact.tail+=dt;
   const strength=contact.strength*(1-MathUtils.smoothstep(contact.tail,0,.82));
   r.lightSpiritSurfaces(contact.origin,contact.radius,strength,contact.age+contact.tail);
   if(strength===0)contact=null;
  },
  clear(){
   hideWave();
   if(contact){r.lightSpiritSurfaces(contact.origin,contact.radius,0,0);contact=null;}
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
    const parts=[r.model('ring','#7bd6bc',true),r.spellPlane(29),r.worldLabel(rift.name),r.spellPlane(30),r.spellPlane(14)];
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
