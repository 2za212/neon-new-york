import {enemyFigure} from './cultivation-figures.js';

// Coordinates are shared by the visible release handle, input range and guidance.
export const sideGate={x:-3.4,z:-.5,reach:1.45,seconds:1.4};
const facing=[0,0,0,1];
const clamp=value=>Math.max(0,Math.min(1,value));

function dockWorker(renderer,jacket){
 const pieces=[];
 function part(x,y,z,w,h,d,color,leg=0){
  pieces.push({id:renderer.model('cube',color),x,y,z,size:[w,h,d],leg});
 }
 for(const side of [-1,1]){
  part(side*.13,.41,0,.19,.62,.2,'#374953',side);
  part(side*.13,.11,.03,.22,.18,.3,'#29343b',side);
  part(side*.27,.99,.03,.16,.52,.19,jacket);
  part(side*.27,.74,.04,.14,.11,.16,'#ba9074');
 }
 part(0,1.07,0,.47,.65,.28,jacket);
 part(0,1.05,0,.49,.055,.3,'#e0d4a1');
 part(0,1.49,0,.29,.27,.24,'#c39a79');
 part(0,1.65,0,.34,.15,.3,'#d6a849');
 part(0,1.59,.04,.39,.045,.34,'#e2b758');
 return (x,y,z,yaw,stride)=>{
  const c=Math.cos(yaw),s=Math.sin(yaw),q=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];
  for(const part of pieces){
   const dz=part.z+stride*part.leg*.19;
   renderer.pose(part.id,[x+c*part.x+s*dz,y+part.y+Math.max(0,stride*part.leg)*.055,z-s*part.x+c*dz],q,part.size);
  }
 };
}

export function cargoWatch(r){
 const post=r.model('cube','#4b6268'),hinge=r.model('cube','#697a78'),arm=r.model('cube','#dfa446');
 const hazard=r.model('cube','#dc7142',true),open=r.model('cube','#70d5ad',true),handle=r.model('cube','#c0d8c9');
 const workers=[dockWorker(r,'#c37645'),dockWorker(r,'#477b82')];
 const animals=[enemyFigure(r,'rat'),enemyFigure(r,'rat')];
 const lintel=r.model('cube','#98764e'),doorPosts=[r.model('cube','#697a78'),r.model('cube','#697a78')];
 return function draw(base,{clock,hold,releaseAge,eastExit,preview,selected}){
  const [bx,y,bz]=base,x=bx+sideGate.x,z=bz+sideGate.z;
  const raised=eastExit?0:releaseAge===null?hold/sideGate.seconds*.22:clamp(.22+releaseAge*2.4);
  const angle=raised*1.48;
  r.pose(post,[x,y+.59,z],facing,[.3,1.18,.33]);
  r.pose(hinge,[x,y+1.08,z+.04],facing,[.41,.3,.25]);
  r.pose(arm,[x-1.25*Math.cos(angle),y+1.08+1.25*Math.sin(angle),z],[0,0,-Math.sin(angle/2),Math.cos(angle/2)],[2.55,.14,.14]);
  r.pose(handle,[x+.16,y+.86,z+.22],facing,[.19,.35,.11]);
  const light=releaseAge===null||eastExit?hazard:open;
  const size=selected?.19+.04*Math.sin(clock*5):.17;
  r.pose(light,[x,y+1.32,z],facing,[size,.16,size]);
  r.pose(lintel,[bx+.2,y+2.9,bz-5.8],facing,[5.3,.19,.25]);
  for(let i=0;i<2;i++)r.pose(doorPosts[i],[bx+.2+(i-.5)*5.1,y+1.45,bz-5.8],facing,[.2,2.9,.22]);
  for(let i=0;i<workers.length;i++){
   const progress=releaseAge===null?0:clamp((releaseAge-i*.55)/2.1);
   const wx=bx-4.25-i*.65+progress*(eastExit?4.8:-.75),wz=z-1.65-i*.6+progress*(eastExit?-4.5:4.6);
   workers[i](wx,y,wz,progress===0?.35:progress===1?1.6:eastExit?2.32:-.16,
    progress>0&&progress<1?Math.sin(progress*24):0);
   // These two animals occupy the first encounter's real spawn points.
   if(preview)animals[i](bx+(i-.5)*3.2,y,bz-3-i*1.6,Math.sin(clock*.8+i)*.18,
    {phase:'approach',time:clock,age:clock});
  }
 };
}
