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
 return (high[k]*256+low[k])/16;
}

export const cityBounds={minX:-2200,maxX:2200,minZ:-1350,maxZ:1550};
export function resolveCityStops(){
 return resolveStops(streetHeight,(x,z)=>streetWall(x,z)||streetStructureBlocks(x,z,streetHeight(x,z)??0));
}
const annexFloors=cultivationSet(()=>null).filter(piece=>piece.walkable).map(({position:[x,y,z],scale:[w,h,d]})=>({
 min:{x:x-w/2,y:y-h/2,z:z-d/2},max:{x:x+w/2,y:y+h/2,z:z+d/2}
}));
export const clearWalkableBoom=(focus,eye)=>cameraClearance(focus,eye,annexFloors,.16);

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
export function nearbyCitySeat(x,z,limit,allowWater=isRiverWater(x,z)){
 function seat(a,b){
  if(a<cityBounds.minX+.32||a>cityBounds.maxX-.32||b<cityBounds.minZ+.32||b>cityBounds.maxZ-.32)return null;
  const floor=citySupport(a,b,limit);
  if(floor!==null&&floor<=waterLevel+.12&&!allowWater&&isRiverWater(a,b))return null;
  return floor!==null&&cityPassage(a,b,floor)?[a,floor,b]:null;
 }
 const current=seat(x,z);
 if(current)return current;
 for(let distance=.25;distance<=3;distance+=.25)for(const [dx,dz] of directions){
  const option=seat(x+dx*distance,z+dz*distance);
  if(option)return option;
 }
 return null;
}
