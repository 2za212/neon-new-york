import {createMotor} from './motor.js';
import {Vector3} from './spatial.js';
import {PLACES,cultivationSet} from './cultivation-set.js';
import {hallX,schoolCourtPosts,sportsHall} from './prologue-set.js';
import {cityBounds,cityPassage,citySupport,waterLevel} from './city-surfaces.js';

const hall=sportsHall(()=>null);
const annex=cultivationSet(()=>null);
const courtPosts=schoolCourtPosts.map(([x,z])=>({kind:'box',position:[hallX+x,.54,z],scale:[.50,1.08,.48]}));
const roomExtents={
 school:{width:9,south:-10.6,north:12},
 dojo:{width:11.65,south:-12.2,north:13},
 lab:{width:11.65,south:-12.2,north:13},
};

function collidersIn(parts,[ox,oy,oz],bounds){
 const colliders=[];
 for(const p of parts){
  if(p.kind!=='box')continue;
  const [x,y,z]=p.position,[w,h,d]=p.scale;
  if(x+w/2<=bounds.minX||x-w/2>=bounds.maxX||z+d/2<=bounds.minZ||z-d/2>=bounds.maxZ||
    y+h/2<=oy+.15||y-h/2>=oy+1.7||w<.075||d<.075)continue;
  colliders.push({min:new Vector3(x-w/2,y-h/2,z-d/2),max:new Vector3(x+w/2,y+h/2,z+d/2)});
 }
 return colliders;
}

export function venueWalk(area,site,islandSite,depth){
 const indoors=roomExtents[area];
 const field=!indoors&&site&&site.id!=='island';
 const place=PLACES[area].base;
 if(field){
  const spawn=new Vector3(...site.arrival),base=[spawn.x,spawn.y,spawn.z-depth];
  const ground=(x,z,limit)=>citySupport(x,z,limit);
  const isPlayable=(x,z,radius,foot)=>{
   const floor=ground(x,z,foot+.36);
   return floor!==null&&floor>waterLevel+.15&&cityPassage(x,z,foot);
  };
  const motor=createMotor({ground:(x,z,limit)=>ground(x,z,limit)??-20,isPlayable,bounds:cityBounds},spawn,3.4);
  motor.reset(site.yaw+Math.PI);
  return {motor,base,colliders:[],field:true,orbit:site.yaw,heading:site.yaw+Math.PI,ground};
 }
 const base=area==='island'?[place[0]+(islandSite?35:0),place[1],place[2]-(islandSite===2?35:0)]:place;
 const [x,y,z]=base,{width,south,north}=indoors||{width:12,south:-12.9,north:13};
 const bounds={minX:x-width,maxX:x+width,minZ:z+south,maxZ:z+north};
 const colliders=collidersIn(area==='school'?[...hall,...courtPosts]:annex,base,bounds);
 const ground=()=>y,isPlayable=(a,b,r)=>a>=bounds.minX+r&&a<=bounds.maxX-r&&b>=bounds.minZ+r&&b<=bounds.maxZ-r;
 const motor=createMotor({ground,isPlayable,bounds,colliders},new Vector3(x,y,z+depth),3.4);
 return {motor,base,colliders,field:false,orbit:0,heading:Math.PI,ground};
}
