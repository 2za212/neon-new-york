import {quaternion} from './spatial.js';

// Wall measured on the seven-street service lane. Positive local X follows the wall towards the corner.
export function serviceFront(){
 const parts=[],angle=Math.atan2(-.9885,-.1514),cs=Math.cos(angle),sn=Math.sin(angle);
 function part(kind,x,y,z,w,h,d,color,image,glow=false){
  parts.push({kind,position:[57.346+x*cs+z*sn,y,-131.130-x*sn+z*cs],scale:[w,h,d],rotation:quaternion(0,angle,0),color,glow,image});
 }
 function box(x,y,z,w,h,d,color,glow=false){part('box',x,y,z,w,h,d,color,undefined,glow);}
 function plaque(x,y,z,w,h,title,sub,bg,ink){
  const c=document.createElement('canvas');c.width=384;c.height=112;
  const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,384,112);g.fillStyle=ink;g.fillRect(9,10,4,92);
  g.font='bold 49px Microsoft YaHei';g.fillText(title,27,59);g.font='23px Microsoft YaHei';g.fillText(sub,29,93);
  part('sign',x,y,z,w,h,1,'#ffffff',c);
 }
 // A closed cold-store at the edge of the operating market.
 box(-2.35,1.18,.083,2.67,2.32,.14,'#455757');
 for(let k=0;k<16;k++)box(-2.35,.14+k*.135,.169,2.48,.056,.045,k%4?'#707c78':'#627371');
 for(const x of [-3.67,-1.03])box(x,1.16,.18,.115,2.3,.16,'#465453');
 box(-2.35,2.48,.24,2.91,.24,.42,'#516562');
 box(-2.35,2.40,.34,1.72,.032,.10,'#ffcf98',true);
 plaque(-2.32,2.86,.13,2.53,.55,'七街鲜货','冷链收货  /  RECEIVING','#243432','#d4bf98');
 box(-.06,1.55,.11,1.35,1.18,.18,'#54635f');
 box(-.06,1.58,.215,1.16,.93,.045,'#263e43');
 box(-.12,1.38,.25,1.0,.055,.042,'#778984');
 box(-.05,.98,.24,1.54,.095,.43,'#79877d');
 plaque(-.12,1.76,.254,.83,.29,'夜间交接','22:00 — 05:00','#30403e','#e0ad77');
 box(1.38,1.80,.12,.77,1.23,.15,'#314549');
 plaque(1.38,1.92,.213,.68,.50,'滨江  →','沿巷口转出','#314949','#acc8bd');
 for(let k=0;k<5;k++)box(1.38,1.49+k*.052,.213,.46,.022,.028,'#768680');
 box(-4.32,1.52,.11,.085,2.97,.13,'#71807c');
 for(const h of [.43,1.60,2.63])box(-4.32,h,.17,.17,.067,.085,'#384643');
 // Cold room evaporator, condensate pipe, hangers and folded hand truck.
 box(-4.76,2.13,.20,1.01,.82,.34,'#526768');
 for(let i=0;i<8;i++)box(-4.76,1.84+i*.084,.39,.81,.033,.05,'#91a098');
 for(const x of [-5.14,-4.38])box(x,1.65,.18,.09,.11,.28,'#b09979');
 box(-5.08,.88,.17,.065,1.55,.09,'#8a8170');
 box(.69,.70,.24,.059,1.34,.083,'#929f93');box(1.08,.70,.24,.059,1.34,.083,'#929f93');
 for(const y of [.33,.88,1.32])box(.885,y,.241,.45,.055,.077,'#798c83');
 box(.885,.15,.34,.53,.062,.31,'#a58b67');
 for(const x of [.65,1.12])box(x,.113,.32,.12,.17,.14,'#37484c');
 return parts;
}
// Mark the actual feeder-road crossing. Heights are sampled from the carriageway and both curbs.
export function feederCrossing(){
 const pieces=[],angle=-Math.atan2(.051,1.999),cs=Math.cos(angle),sn=Math.sin(angle);
 function paint(x,y,z,w,d,color,glow=false){
  pieces.push({kind:'box',position:[4.843+x*cs+z*sn,y,59.811-x*sn+z*cs],scale:[w,.012,d],rotation:quaternion(0,angle,0),color,glow});
 }
 for(let i=-5;i<=5;i++)paint(0,-.106,i*.87,3.06,.42,'#92aaa9');
 for(const side of [-1,1]){
  paint(0,.016,side*6.8,3.26,.31,'#8a7659');
  for(let i=-4;i<=4;i++)paint(i*.34,.031,side*6.8,.15,.11,'#c6a771');
  for(let i=-3;i<=3;i++)paint(side*1.87,-.103,i*1.26,.095,.19,'#b1a079',true);
 }
 return pieces;
}
