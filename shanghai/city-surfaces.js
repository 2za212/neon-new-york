import {overheadDisplay} from './arcade-clearance.ts';
import {profileColumn} from './urban-profiles.ts';
import field from './flight-clearance.json';
import {decodeHeightmap,streetHeight} from './city-ground.js';
import {onFreightDeck} from './freight-deck.js';
import {onRoof,roofSite} from './rooftop-site.js';
import {streetWall} from './street-walls.js';
import {schoolGateWall} from './school-gate.js';
import {cultivationSet} from './cultivation-set.js';
import {resolveStops} from './city-cultivation.js';
import {streetStructureBlocks} from './street-structures.js';
import {cameraClearance} from './motor.js';

import {riverDepth,waterLevel} from './river-channel.ts';
export {waterLevel} from './river-channel.ts';

export function isRiverWater(x,z){
 if(riverDepth(x,z)<0)return false;
 const floor=streetHeight(x,z);
 return floor===null||floor<=waterLevel+.12;
}
let high,low;

export function cityColumn(x,z){
 const i=Math.floor((x-field.x)/field.step),j=Math.floor((z-field.z)/field.step);
 if(i<0||j<0||i>=field.w||j>=field.h)return 0;
 high??=decodeHeightmap({...field,...field.hi});
 low??=decodeHeightmap({...field,...field.lo});
 const k=j*field.w+i;
 return profileColumn(x,z,(high[k]*256+low[k])/16);
}

export function flightColumn(x,z){return Math.max(cityColumn(x,z),overheadDisplay(x,z));}

export const cityBounds={minX:-2200,maxX:2200,minZ:-1350,maxZ:1550};
export function resolveCityStops(){
 return resolveStops(streetHeight,(x,z)=>streetWall(x,z)||streetStructureBlocks(x,z,streetHeight(x,z)??0));
}
const annexFloors=cultivationSet(()=>null).filter(piece=>piece.walkable).map(({position:[x,y,z],scale:[w,h,d]})=>({
 min:{x:x-w/2,y:y-h/2,z:z-d/2},max:{x:x+w/2,y:y+h/2,z:z+d/2}
}));
export const clearWalkableBoom=(focus,eye)=>cameraClearance(focus,eye,annexFloors,.16);

// The rooftop utility housing and mast from survey_2_-3, city-near/bank-29.glb.
// The coarse height raster omits this narrow housing. It is camera geometry only.
const surveyRoofObstacles=[
 {min:{x:286.36,y:38.60,z:-261.74},max:{x:287.89,y:42.70,z:-260.20}},
 {min:{x:286.86,y:42.55,z:-261.24},max:{x:287.39,y:47.71,z:-260.70}}
];

export function cityHeightBoomRatio(x,y,z,dx,dy,dz,padding=.72){
 const length=Math.hypot(dx,dz);
 if(length<.01)return 1;
 const padX=dx/length*padding,padZ=dz/length*padding;
 for(let i=1;i<=9;i++){
  const f=i/9,sampleX=x+dx*f,sampleZ=z+dz*f;
  // Taper the probe at the actor and cover the sides of the camera at roof edges.
  const pad=Math.min(1,i/3),u=padX*pad,v=padZ*pad;
  const ceiling=Math.max(cityColumn(sampleX,sampleZ),cityColumn(sampleX+u,sampleZ+v),
   cityColumn(sampleX+v,sampleZ-u),cityColumn(sampleX-v,sampleZ+u));
  if((ceiling>2.7&&ceiling+.65>y+dy*f)||(y+dy*f>3.1&&overheadDisplay(sampleX,sampleZ)+.48>y+dy*f))return (i-1)/9;
 }
 return 1;
}

export function clearCityBoom(focus,eye,footY){
 const dx=eye.x-focus.x,dy=eye.y-focus.y,dz=eye.z-focus.z;
 const distance=Math.hypot(dx,dy,dz);
 // A height field cannot distinguish space underneath an elevated deck.
 if(cityColumn(focus.x,focus.z)>focus.y)return distance;
 const elevated=footY>2.75;
 const heightLimit=distance*cityHeightBoomRatio(focus.x,focus.y,focus.z,dx,dy,dz,elevated?.72:.38);
 return elevated?Math.min(heightLimit,cameraClearance(focus,eye,surveyRoofObstacles)):heightLimit;
}

function annexSupport(x,z,limit){
 let floor=null;
 for(const {min,max} of annexFloors){
  if(x>=min.x&&x<=max.x&&z>=min.z&&z<=max.z&&max.y<=limit+.03)
   floor=Math.max(floor??-Infinity,max.y);
 }
 return floor;
}

export function citySupport(x,z,limit=Infinity){
 // Dry gaps in the survey have no surface. Real streets support the feet
 // even when the incoming position came from a save below grade.
 let floor=isRiverWater(x,z)?waterLevel:streetHeight(x,z);
 const annex=annexSupport(x,z,limit);
 if(annex!==null)floor=Math.max(floor??-Infinity,annex);
 if(roofSite.deckY<=limit+.03&&onRoof(x,z))floor=Math.max(floor??-Infinity,roofSite.deckY);
 if(32<=limit+.03&&onFreightDeck(x,z))floor=Math.max(floor??-Infinity,32);
 // The authored terrace covers the old rooftop plant and its small height spikes.
 const top=cityColumn(x,z);
 if(top>=2.75&&top<=limit+.03&&(!onRoof(x,z)||top>roofSite.deckY+.4))floor=Math.max(floor??-Infinity,top);
 return floor;
}

export function cityPassage(x,z,foot){
 if(streetStructureBlocks(x,z,foot))return false;
 if(Math.abs(foot-roofSite.deckY)<.05&&onRoof(x,z)||Math.abs(foot-32)<.05&&onFreightDeck(x,z))return true;
 const annex=annexSupport(x,z,foot);
 if(annex!==null&&Math.abs(foot-annex)<.05)return true;
 if(foot>2.75)return cityColumn(x,z)<=foot+.05&&citySupport(x,z,foot)!==null;
 const ground=streetHeight(x,z);
 if(ground===null)return isRiverWater(x,z);
 return ground>.65||ground<-.42||(!streetWall(x,z)&&!schoolGateWall(x,z));
}

const directions=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
function nearbySeat(x,z,seat){
 const current=seat(x,z);
 if(current)return current;
 for(let distance=.25;distance<=3;distance+=.25)for(const [dx,dz] of directions){
  const option=seat(x+dx*distance,z+dz*distance);
  if(option)return option;
 }
 return null;
}

function citySeat(x,z,limit,allowWater){
 if(x<cityBounds.minX+.32||x>cityBounds.maxX-.32||z<cityBounds.minZ+.32||z>cityBounds.maxZ-.32)return null;
 const floor=citySupport(x,z,limit);
 if(floor!==null&&floor<=waterLevel+.12&&!allowWater&&isRiverWater(x,z))return null;
 return floor!==null&&cityPassage(x,z,floor)?[x,floor,z]:null;
}

export function nearbyCitySeat(x,z,limit,allowWater=isRiverWater(x,z)){
 return nearbySeat(x,z,(a,b)=>citySeat(a,b,limit,allowWater));
}

// The flight height raster stores the highest geometry in each 1.5 m cell.
// A single raised strip can represent a railing or facade trim. Require a
// contiguous footprint before treating that kind of surveyed roof as ground.
export function hasLandingFootprint(x,z,floor){
 if(floor<=2.75||floor===roofSite.deckY&&onRoof(x,z)||
    floor===32&&onFreightDeck(x,z)||annexSupport(x,z,floor)===floor)return true;
 for(let i=0;i<directions.length;i+=2){
  const [dx,dz]=directions[i];
  if(Math.abs(cityColumn(x+dx*.84,z+dz*.84)-floor)>.18)return false;
 }
 return true;
}

function clearLandingApproach(x,z,a,b,altitude){
 const count=Math.ceil(Math.hypot(x-a,z-b)/.24);
 for(let i=1;i<=count;i++){
  const t=i/count;
  if(flightColumn(x+(a-x)*t,z+(b-z)*t)>altitude+.04)return false;
 }
 return true;
}

export function nearbyLandingSeat(x,z,altitude){
 const allowWater=isRiverWater(x,z);
 return nearbySeat(x,z,(a,b)=>{
  const seat=citySeat(a,b,altitude,allowWater);
  if(!seat||overheadDisplay(a,b)>Math.max(0,seat[1]+.06)||!hasLandingFootprint(a,b,seat[1])||cityColumn(a,b)>altitude+.04||
     !clearLandingApproach(x,z,a,b,altitude))return null;
  return seat;
 });
}

export function restoreCitySeat(x,z,limit){
 const present=citySeat(x,z,limit,isRiverWater(x,z));
 if(present&&hasLandingFootprint(x,z,present[1]))return present;
 if(limit>2.75)return nearbyLandingSeat(x,z,limit);
 return nearbyCitySeat(x,z,limit);
}
