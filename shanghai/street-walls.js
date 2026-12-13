import field from './street-walls.json';
import {gardenObstacle} from './lane-gardens.ts';
import shopfronts from './shopfront-repairs.json';
import {doorwayWall} from './city-ground.js';
const data=atob(field.bits),stride=field.width/8;
export function streetWall(x,z){
 if(gardenObstacle(x,z,true))return true;
 for(const {x:cx,z:cz,nx,nz,width,depth} of shopfronts){
  const dx=x-cx,dz=z-cz;
  const across=dx*nz-dz*nx,outward=dx*nx+dz*nz;
  if(Math.abs(across)<(width+.34)/2&&outward>0&&outward<depth)return true;
 }
 const i=Math.round((x-field.x)/field.step),j=Math.round((z-field.z)/field.step);
 if(i<0||j<0||i>=field.width||j>=field.height)return false;
 return (data.charCodeAt(j*stride+(i>>3))&(1<<(i&7)))!==0;
}
export function clearStreetBoom(focus,desired,includeDoorways=false){
 const dx=desired.x-focus.x,dz=desired.z-focus.z,distance=Math.hypot(dx,dz);
 if(focus.y>2.6||distance<.1)return 1;
 const count=Math.ceil(distance/.14);
 for(let i=1;i<=count;i++){
  const x=focus.x+dx*i/count,z=focus.z+dz*i/count;
  if(streetWall(x,z)||includeDoorways&&doorwayWall(x,z))return Math.max(0,i-2)/count;
 }
 return 1;
}
