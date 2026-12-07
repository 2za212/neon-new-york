import survey from './walk-grid.json';
import doorsteps from './city-doorsteps.json';
function decode(t){
 if(typeof Uint8Array.fromBase64==='function')return {...t,bytes:Uint8Array.fromBase64(t.data)};
 const raw=atob(t.data),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return {...t,bytes};
}
const local=doorsteps.map(decode),tiles=survey.tiles.map(decode);
// Index the doorstep rasters in their original priority order, including half-sample borders.
const blocks=new Map(),empty=[];
for(const t of local){
 const half=t.step/2;
 for(let x=Math.floor((t.x-half)/128);x<=Math.floor((t.x+(t.w-.5)*t.step)/128);x++){
  for(let z=Math.floor((t.z-half)/128);z<=Math.floor((t.z+(t.h-.5)*t.step)/128);z++){
   const key=x+','+z;
   if(!blocks.has(key))blocks.set(key,[]);
   blocks.get(key).push(t);
  }
 }
}
let lastX,lastZ,nearby=empty;
function sample(t,x,z){const i=Math.round((x-t.x)/t.step),j=Math.round((z-t.z)/t.step);return i<0||j<0||i>=t.w||j>=t.h?undefined:t.bytes[j*t.w+i];}
export function streetHeight(x,z){
 // The camp is an authored platform added after the original city ground survey.
 if(x>=-1111.8&&x<=-1088.2&&z>=244.6&&z<=261.8)return 1;
 const ix=Math.floor(x/128),iz=Math.floor(z/128);
 if(ix!==lastX||iz!==lastZ){lastX=ix;lastZ=iz;nearby=blocks.get(ix+','+iz)||empty;}
 for(const t of nearby){const v=sample(t,x,z);if(v===254)return null;if(v!==undefined&&v!==255)return v/12-2;}
 for(const t of tiles){const v=sample(t,x,z);if(v!==undefined)return v===255?null:v/12-2;}
 return null;
}