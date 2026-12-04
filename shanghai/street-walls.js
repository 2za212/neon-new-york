import field from './street-walls.json';
const data=atob(field.bits),stride=field.width/8;
export function streetWall(x,z){
 const i=Math.round((x-field.x)/field.step),j=Math.round((z-field.z)/field.step);
 if(i<0||j<0||i>=field.width||j>=field.height)return false;
 return (data.charCodeAt(j*stride+(i>>3))&(1<<(i&7)))!==0;
}
export function clearStreetBoom(focus,desired){
 const dx=desired.x-focus.x,dz=desired.z-focus.z,distance=Math.hypot(dx,dz);
 if(focus.y>2.6||distance<.1)return 1;
 const count=Math.ceil(distance/.14);
 for(let i=1;i<=count;i++){
  if(streetWall(focus.x+dx*i/count,focus.z+dz*i/count))return Math.max(0,i-2)/count;
 }
 return 1;
}