const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));

const smooth=v=>v*v*(3-2*v);
export function opponentFigure(r,beast,combat=false){
 const sword=combat&&!beast?r.model('blade','#b4c5c3'):null;
 const parts=[];let index=0,baseX,baseY,baseZ,sy,cy,s,c;
 function box(x,y,z,w,h,d,color,lit=false,rx=0,ry=0,rz=0,rw=1){
  const id=parts[index]??(parts[index]=r.model('cube',color,lit));index++;
  r.pose(id,[baseX+c*x+s*z,baseY+y,baseZ-s*x+c*z],[cy*rx+sy*rz,cy*ry+sy*rw,cy*rz-sy*rx,cy*rw-sy*ry],[w,h,d]);
 }
 // Joint endpoints are local-space. Align the long axis of each voxel segment with the joint pair.
 function link(a,b,w,d,color,lit=false){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||.001;
  const rx=dz/len,rz=-dx/len,rw=1+dy/len,n=Math.hypot(rx,rz,rw);
  box((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,len,d,color,lit,n?rx/n:1,0,n?rz/n:0,n?rw/n:0);
 }
 return (x,y,z,yaw=0,action)=>{
  index=0;baseX=x;baseY=y;baseZ=z;sy=Math.sin(yaw/2);cy=Math.cos(yaw/2);s=Math.sin(yaw);c=Math.cos(yaw);
  const state=action?.phase,t=clamp((action?.time||0)/(action?.duration||1));
  const release=combat&&state==='plant'?smooth(clamp(1-((action.duration||1)-action.time)/.12)):0;
  const wind=state==='gather'?smooth(clamp(t/.8)):state==='plant'?1-release:state==='strike'&&!combat?1-smooth(clamp(t/.65)):0;
  const push=state==='plant'?release:state==='strike'?(combat?1:smooth(clamp(t/.58))):state==='recover'?1-smooth(clamp(t/.92)):0;
  const set=state==='plant'?smooth(clamp(t/.42))*(1-release):0;
  const step=state==='approach'?Math.sin((action?.time||0)*8):0;
  if(!beast){
   const hip=.84-.12*wind-.13*push,lean=.15*push-.09*wind;
   for(const side of [-1,1]){
    const footZ=side*(.21+.15*wind+.17*set+.24*push)+side*.08*step;
    const knee=[side*.135,.45-.08*wind,footZ+.07],foot=[side*.145,.14,footZ];
    link([side*.11,hip+.01,lean],knee,.17,.18,'#334953');link(knee,foot,.145,.15,'#557075');
    box(foot[0],.075,footZ+.05,.19,.14,.31,'#293942');
   }
   box(0,hip+.30,lean,.44,.57,.27,'#4b7882');box(.018,hip+.36,lean+.144,.35,.31,.052,'#b2c7be');
   box(.16,hip+.43,lean+.18,.07,.07,.024,'#d9ac73',true);
   box(0,hip+.74,lean+.028,.28,.29,.235,'#bd997d');box(0,hip+.89,lean,.30,.13,.26,'#383942');
   const wrist=[.27+.14*wind,hip+.27+.39*wind-.16*set+.12*push,lean+.22-.38*wind+.42*push];
   const elbow=[.32+.16*wind,hip+.17+.20*wind,lean+.07-.17*wind+.23*push];
   link([.21,hip+.51,lean],elbow,.16,.17,'#4b7882');link(elbow,wrist,.13,.14,'#d1c9ac');box(...wrist,.14,.14,.14,'#70584c');
   const rear=[-.32,hip+.16+.08*wind,lean-.18-.18*push];link([-.22,hip+.5,lean],rear,.15,.15,'#4b7882');box(...rear,.14,.15,.14,'#bd997d');
   const dy=.32+.49*wind-.64*set-.22*push,dz=.70-.53*wind+.44*set+.17*push,tip=[wrist[0],wrist[1]+dy,wrist[2]+dz];
   if(sword!==null){
    const pitch=-(Math.PI/2+Math.atan2(dy,dz))/2;
    r.pose(sword,[x+c*wrist[0]+s*wrist[2],y+wrist[1],z-s*wrist[0]+c*wrist[2]],
     [cy*Math.sin(pitch),sy*Math.cos(pitch),-sy*Math.sin(pitch),cy*Math.cos(pitch)],[.83,.83,.83]);
   }else{
    box(wrist[0],wrist[1]+.03,wrist[2]+.04,.24,.055,.09,'#d4a964');
    link(wrist,tip,.045,.052,'#d5eee4',true);box(...tip,.062,.066,.065,'#ffd69a',true);
   }
  }else{
   const flinch=state==='stagger'?1-.30*t:0;
   const low=.23*wind,up=.17*push,back=-.29*wind+.20*push,head=.67-low+up+.12*set-.18*flinch;
   box(0,.54-low*.65,back,.82,.60,1.28,'#486d77');
   box(0,.76-low*.65,back-.07,.63,.23,.96,'#648b87');
   for(let i=0;i<4;i++){const h=.19+.22*wind-i*.018;box(0,.86-low*.65+h*.45,back+.28-i*.24,.14,h,.17,'#87b9ad');box(0,.85-low*.65+h,back+.28-i*.24,.15,.04,.14,'#addfd3',true);}
   box(0,head,back+.67+.18*push,.7,.41,.62,'#577779');box(0,head-.17-.09*push,back+.95+.2*push,.56,.15,.42,'#9aa99a');
   for(const side of [-1,1]){
    box(side*.35,head+.045,back+.84+.18*push,.085,.086,.16,'#efbd7c',true);
    for(const front of [-1,1]){
     const tuck=front>0?flinch:0;
     const paw=[side*(.48+.15*wind+.15*set-.13*tuck),.095+.23*tuck,-.31*tuck+front*(.48+.15*wind)+front*.14*step+.29*push];
     link([side*.31,.47-low*.7,back+front*.32],paw,.22,.22,'#657d79');box(...paw,.24,.14,.31,'#9ca79b');if(front>0)box(paw[0],paw[1]+.075,paw[2]+.06,.15,.025,.15,'#8baa9b',true);
    }
   }
   link([0,.51-low*.65,back-.53],[0,.44+.37*wind,back-1.22],.33,.23,'#577776');
   link([0,.44+.37*wind,back-1.22],[.16*wind,.35+.63*wind,back-1.66],.16,.13,'#8cb5a8');
  }
 };
}
