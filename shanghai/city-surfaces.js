import field from './flight-clearance.json';
import {decodeHeightmap,streetHeight} from './city-ground.js';
import {onFreightDeck} from './freight-deck.js';
import {onRoof,roofSite} from './rooftop-site.js';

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

export function citySupport(x,z,limit=Infinity){
 let floor=streetHeight(x,z)??waterLevel;
 if(floor>limit+.03)floor=waterLevel;
 if(roofSite.deckY<=limit+.03&&onRoof(x,z))floor=Math.max(floor,roofSite.deckY);
 if(32<=limit+.03&&onFreightDeck(x,z))floor=Math.max(floor,32);
 // The authored terrace covers the old rooftop plant and its small height spikes.
 const top=cityColumn(x,z);
 if(top>=2.75&&top<=limit+.03&&(!onRoof(x,z)||top>roofSite.deckY+.4))floor=Math.max(floor,top);
 return floor;
}
