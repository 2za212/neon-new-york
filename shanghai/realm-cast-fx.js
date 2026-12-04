const TAU=Math.PI*2, clamp=t=>Math.max(0,Math.min(1,t));
const sigil=0, ribbon=1, star=2, sword=3;
const park=[0,-900,0], identity=[0,0,0,1], tiny=[.001,.001,.001];

// One pool for the entire arena. Casting uses the live AI clock and the aim locked at release.
export function realmCastFx(r){
 const pool=new Map();
 function finish(){for(const row of pool.values()){
  for(let i=row.used;i<row.visible;i++)r.pose(row.ids[i],park,identity,tiny);
  row.visible=row.used;row.used=0;
 }}
 function paint(tile,x,y,z,w,h,yaw=0,tilt=0,roll=0){
  if(w<.012||h<.012)return;
  let row=pool.get(tile);if(!row){row={ids:[],used:0,visible:0};pool.set(tile,row);}
  const i=row.used++,id=row.ids[i]??(row.ids[i]=r.spellPlane(tile));
  const a=Math.sin(yaw/2),b=Math.cos(yaw/2),c=Math.sin(tilt/2),d=Math.cos(tilt/2),u=Math.sin(roll/2),v=Math.cos(roll/2);
  r.pose(id,[x,y,z],[b*c*v+a*d*u,a*d*v-b*c*u,b*d*u-a*c*v,b*d*v+a*c*u],[w,h,1]);
 }
 function draw(battle,base,orbit){
  for(const e of battle.enemies){
   if(e.hp<=0||!e.rank||e.rank==='earth')continue;
   const tier=e.rank==='crown'?2:e.rank==='crystal'?1:0, slot=tier*4;
   const fire=e.fired,age=fire?battle.seconds-fire.at:Infinity;
   const casting=e.phase==='gather'||e.phase==='plant';
   const source=casting?e:fire;
   if(!source||(!casting&&age>1.02))continue;
   const ox=base[0]+source.x,oy=base[1],oz=base[2]+source.z,yaw=source.yaw;
   const sy=Math.sin(yaw),cy=Math.cos(yaw);
   const high=tier===2?1.86:e.kind==='spore'?.79:e.kind==='boss'?1.34:.96;
   const stamp=(motif,lx,ly,lz,w,h,angle=yaw,tilt=0,roll=0)=>paint(slot+motif,ox+cy*lx+sy*lz,oy+ly,oz-sy*lx+cy*lz,w,h,angle,tilt,roll);
   const line=(motif,ax,ay,az,bx,by,bz,width)=>{
    const dx=bx-ax,dy=by-ay,dz=bz-az,d=Math.hypot(dx,dz);
    stamp(motif,(ax+bx)/2,(ay+by)/2,(az+bz)/2,width,Math.hypot(d,dy),yaw+Math.atan2(dx,dz),Math.atan2(d,dy));
   };
   if(casting){
    const t=clamp(e.time/(e.duration||1)),lock=e.phase==='plant';
    if(!tier){stamp(star,0,high,.58,.32+t*.45,.32+t*.45,orbit);continue;}
    const radius=tier===2?3.65:1.68;
    const size=radius*(.32+.68*Math.sin(t*Math.PI/2));
    stamp(sigil,0,high,.64,size,size,yaw,0,battle.seconds*(tier===2?-.70:1.35));
    stamp(star,0,high,.7,(lock?.92:.42)+t*.36,(lock?.92:.42)+t*.36,orbit);
    const paths=tier===2?7:3;
    for(let j=0;j<paths;j++){
     const angle=j*TAU/paths+battle.seconds*(tier===2?.45:1.8);
     const x=Math.cos(angle)*size*.45,y=high+Math.sin(angle)*size*.38;
     line(ribbon,x,y,.38,0,high,.84,.10+t*.07);
     stamp(star,x,y,.4,.22+t*.18,.22+t*.18,orbit);
    }
    if(tier===2){stamp(sigil,0,.055,0,size*1.16,size*1.16,yaw,-Math.PI/2,battle.seconds*.52);}
    continue;
   }
   const round=e.kind==='armor'||fire.attack==='slam',sweep=fire.attack==='sweep';
   const radial=round||sweep;
   const reach=round?(e.kind==='armor'?2:3.5):sweep?3:e.kind==='machine'?5:e.kind==='spore'?1.25:e.kind==='boss'?3.4:2.25;
   const t=clamp(age/.39),tail=clamp((age-.31)/(.33+tier*.15)),energy=1-tail;
   if(energy<=0)continue;
   if(tier===2){
    const halo=(3.6+.85*t)*energy;
    stamp(sigil,0,2.12,-.30,halo,halo,yaw,0,-battle.seconds*.72);
    stamp(sigil,0,.065,0,halo*1.13,halo*1.13,yaw,-Math.PI/2,battle.seconds*.54);
   }
   if(radial){
    const wave=reach*2*(.18+.82*t);
    if(round)stamp(sigil,0,.075,0,wave,wave,yaw,-Math.PI/2);
    const count=tier===2?9:tier===1?6:3;
    for(let j=0;j<count;j++){
     const theta=round?TAU*j/count:(j/(count-1)-.5)*Math.PI;
     const x=Math.sin(theta)*wave*.48,z=Math.cos(theta)*wave*.48;
     stamp(tier===2?sword:star,x,.25+energy*.45,z,.36*energy,(tier===2?1.5:.7)*energy,orbit,0,Math.sin(theta)*.42);
    }
   }else{
    const end=reach*Math.min(1,.28+t*2.2),width=(tier===2?1.48:tier===1?.87:.24)*energy;
    line(ribbon,0,high,.45,0,.38,Math.max(.60,end),width);
    if(tier===1){
     // Two refracted filaments converge at the same point as the central discharge.
     for(const side of [-1,1])line(ribbon,side*.70,high+.27,.40,0,.38,end,width*.31);
     for(let j=0;j<3;j++){
      const z=end*(j+1)/4,dia=(.78-j*.13)*energy;
      stamp(sigil,0,high+(.38-high)*z/reach,z,dia,dia,yaw,0,t*(j+1));
     }
    }
    if(tier===2){
     for(let j=0;j<7;j++){
      const q=clamp((age-j*.034)/.29),a=(j-3)*.40;
      const ax=Math.sin(a)*1.78,ay=2.22+Math.cos(a)*1.60;
      const x=ax*(1-q),y=(1-q)*ay+q*.36,z=.24+q*(end-.24);
      stamp(sword,x,y,z,.52*energy,1.75*energy,yaw,.86,-a*.48);
      const trail=clamp(q-.34);
      line(ribbon,ax*(1-trail),ay*(1-trail)+.36*trail,.24+trail*(end-.24),x,y,z,.32*energy);
     }
    }
    const impact=tier===2?1.85:tier===1?1.22:.56;
    stamp(star,0,.40,end,impact*energy,impact*energy,orbit);
   }
   if(tier&&age>.19){
    const u=clamp((age-.19)/.74),count=tier===2?12:7;
    const end=radial?0:reach;
    for(let j=0;j<count;j++){
     const a=j*2.39996,radius=(.16+u*(tier===2?1.06:.6))*(.68+.1*(j%4));
     const x=Math.cos(a)*radius,z=end+Math.sin(a)*radius;
     const y=.25+(2.65+(j%4)*.54)*u-2.48*u*u,size=(.16+.07*(j%3))*(1-u);
     stamp(star,x,y,z,size,size*1.8,orbit,0,a);
    }
    if(tier===2)stamp(sigil,0,.06,end,(1+u)*energy*1.85,(1+u)*energy*1.85,yaw,-Math.PI/2);
   }
  }
  finish();
 }
 return {draw,clear:finish};
}
