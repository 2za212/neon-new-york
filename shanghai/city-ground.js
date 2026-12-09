import survey from './walk-grid.json';
import doorsteps from './city-doorsteps.json';
function fromBase64(data){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(data);
 return Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}
export function decodeHeightmap(tile){
 if(!tile.runs)return fromBase64(tile.data);
 const pairs=fromBase64(tile.runs),bytes=new Uint8Array(tile.w*tile.h);
 let offset=0;
 for(let i=0;i<pairs.length;i+=2){
  const end=offset+pairs[i]+1;
  bytes.fill(pairs[i+1],offset,end);offset=end;
 }
 return bytes;
}
const local=doorsteps,tiles=survey.tiles;
const samples=new WeakMap();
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
function sample(t,x,z){
 const i=Math.round((x-t.x)/t.step),j=Math.round((z-t.z)/t.step);
 if(i<0||j<0||i>=t.w||j>=t.h)return undefined;
 let bytes=samples.get(t);
 if(!bytes){bytes=decodeHeightmap(t);samples.set(t,bytes);}
 return bytes[j*t.w+i];
}
function doorwaySample(x,z){
 const ix=Math.floor(x/128),iz=Math.floor(z/128);
 if(ix!==lastX||iz!==lastZ){lastX=ix;lastZ=iz;nearby=blocks.get(ix+','+iz)||empty;}
 for(const t of nearby){const v=sample(t,x,z);if(v!==undefined&&v!==255)return v;}
}
export const doorwayWall=(x,z)=>doorwaySample(x,z)===254;
export function streetHeight(x,z){
 // The camp is an authored platform added after the original city ground survey.
 if(x>=-1111.8&&x<=-1088.2&&z>=244.6&&z<=261.8)return 1;
 const localValue=doorwaySample(x,z);
 if(localValue!==undefined)return localValue===254?null:localValue/12-2;
 for(const t of tiles){const v=sample(t,x,z);if(v!==undefined)return v===255?null:v/12-2;}
 return null;
}
