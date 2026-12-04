import survey from './walk-grid.json';
import doorsteps from './city-doorsteps.json';
const decode=t=>({...t,bytes:Uint8Array.from(atob(t.data),c=>c.charCodeAt(0))});
const local=doorsteps.map(decode),tiles=survey.tiles.map(decode);
function sample(t,x,z){const i=Math.round((x-t.x)/t.step),j=Math.round((z-t.z)/t.step);return i<0||j<0||i>=t.w||j>=t.h?undefined:t.bytes[j*t.w+i];}
export function streetHeight(x,z){
 // The camp is an authored platform added after the original city ground survey.
 if(x>=-1111.8&&x<=-1088.2&&z>=244.6&&z<=261.8)return 1;
 for(const t of local){const v=sample(t,x,z);if(v===254)return null;if(v!==undefined&&v!==255)return v/12-2;}
 for(const t of tiles){const v=sample(t,x,z);if(v!==undefined)return v===255?null:v/12-2;}
 return null;
}