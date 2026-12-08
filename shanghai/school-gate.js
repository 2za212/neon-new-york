import {SITES} from './city-cultivation.js';

const {x,z}=SITES.school;
const columns=[-2.2,2.2];
const identity=[0,0,0,1];

export function schoolGateWall(px,pz){
 return Math.abs(pz-z)<.5&&columns.some(offset=>Math.abs(px-x-offset)<.5);
}
export function schoolGate(sign){
 const parts=[];
 function box(dx,y,dz,w,h,d,color,glow=false){
  parts.push({kind:'box',position:[x+dx,y,z+dz],rotation:identity,scale:[w,h,d],color,glow});
 }
 const stone='#a39c87',base='#5a6263',brick='#785950',joint='#634a42',iron='#3b514e';
 for(const offset of columns){
  box(offset,.14,0,.96,.28,.96,base);
  box(offset,.34,0,.84,.14,.84,stone);
  box(offset,1.58,0,.74,2.35,.74,brick);
  for(let course=0;course<10;course++){
   const y=.53+course*.22;
   box(offset,y,0,.76,.035,.76,joint);
   for(const side of [-1,1]){
    box(offset+side*.20,y+.11,.382,.35,.185,.077,(course+side)%3===0?'#8f6c58':brick);
   }
  }
  box(offset,2.77,0,.82,.13,.82,base);
  box(offset,2.89,0,.91,.13,.91,stone);
  box(offset,3.01,0,.96,.13,.96,iron);
  // The two gate leaves rest against the jambs, leaving the centre of the approach open.
  for(const dz of [-.34,-.61,-.88,-1.15,-1.42])box(offset,1.1,dz,.065,2.12,.065,iron);
  for(const y of [.38,1.85])box(offset,y,-.89,.09,.095,1.38,base);
 }
 // A projecting tiled canopy frames the opening ahead of the neighbouring storefronts.
 box(0,3.11,.16,5.33,.28,1.05,iron);
 box(0,3.69,.26,5.60,.25,1.47,base);
 box(0,3.88,.18,5.27,.19,1.32,iron);
 box(0,4.01,.09,4.95,.10,1.08,stone);
 for(let i=0;i<14;i++)box((i-6.5)*.35,3.974,.63,.31,.12,.18,i%2?'#52615f':'#435450');
 box(0,3.39,.79,4.59,.76,.40,base);
 box(0,3.39,1.01,4.36,.68,.06,'#365450');
 parts.push({kind:'sign',image:sign('市立七街中学','体育馆 · 学生入口',1088),position:[x,3.39,z+1.044],rotation:identity,scale:[4.27,.64,1],color:'#ffffff'});
 for(const offset of [-1.56,1.56]){
  box(offset,3.00,.56,.33,.095,.23,iron);
  box(offset,2.93,.58,.25,.06,.16,'#f4d2a1',true);
 }
 box(0,4.22,.15,.62,.35,.53,base);
 box(0,4.18,.43,.37,.35,.09,stone);
 box(0,4.24,.49,.023,.15,.018,iron);
 box(.047,4.19,.493,.11,.023,.019,iron);
 // A tiled apron continues from the public pavement through the gate.
 for(let row=0;row<5;row++){
  for(let col=0;col<7;col++){
   box((col-3)*.45,.02,.32+row*.38,.432,.04,.36,
       col===0||col===6?'#a09982':(row+col)%3===0?'#727a73':'#636e69');
  }
 }
 return parts;
}
