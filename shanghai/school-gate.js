import {SITES} from './city-cultivation.js';

const {x,z}=SITES.school;
const columns=[-2.2,2.2];
const identity=[0,0,0,1];

export function schoolGateWall(px,pz){
 return Math.abs(pz-z)<.5&&columns.some(offset=>Math.abs(px-x-offset)<.5);
}
export function schoolGate(sign){
 const parts=[];
 function box(dx,y,dz,w,h,d,color){
  parts.push({kind:'box',position:[x+dx,y,z+dz],rotation:identity,scale:[w,h,d],color});
 }
 for(const offset of columns){
  box(offset,.16,0,.91,.32,.91,'#777b72');
  box(offset,1.48,0,.76,2.36,.76,'#967d68');
  box(offset,2.72,0,.96,.16,.96,'#c3b99c');
  for(const y of [.68,1.22,1.76,2.30])box(offset,y,0,.77,.04,.77,'#ae9983');
  // Open iron leaves fold back into the entrance between the two buildings.
  for(const dz of [-.34,-.61,-.88,-1.15,-1.42])box(offset,1.1,dz,.065,2.12,.065,'#425856');
  for(const y of [.38,1.85])box(offset,y,-.89,.09,.095,1.38,'#526767');
 }
 box(0,2.93,0,5.32,.5,.43,'#48615a');
 box(0,3.49,0,3.97,.11,.59,'#b5b69d');
 box(0,3.02,.03,3.85,.88,.46,'#365450');
 parts.push({kind:'sign',image:sign('七街中学','体育馆 · 学生入口'),position:[x,3.02,z+.27],rotation:identity,scale:[3.8,.89,1],color:'#ffffff'});
 return parts;
}
