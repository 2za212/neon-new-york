import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const {width,depth,center}=CAVE_LAYOUT.boss;
const inside=(x,z)=>((x-center.x)/(.47*width))**2+((z-center.z)/(.47*depth))**2<1;
const clamp=t=>Math.max(0,Math.min(1,t));

// The active wrist draws its own telegraph and two short-lived furrows.
// The darker stone underneath survives a retreat or a change of cast.
// Never use the decorative sleeve or the extrapolated end for contact.
export function createStoneWake(){
  let print=null,wake=null;
  function reset(){print=wake=null;}

  function plant(time,box,quiet){
    const {x,z,r,born}=print;
    const age=time-born;
    if(age<0||age>=7){print=null;return;}
    const keep=1-clamp((age-4.5)/2.5);
    // Leave broken shoulders of a depression at the heel and either side
    // of the hand. The fingers open toward the player, not a full ring.
    for(let j=0;j<17;j++){
      const angle=-3.87+j*.284,dx=Math.cos(angle),dz=Math.sin(angle);
      const grain=Math.sin(j*38.7),size=.66+.25*grain;
      const u=clamp((age-.04*(1+dz))/.43);
      if(!u)continue;
      const kick=quiet?0:4*u*(1-u);
      const offset=r*(.89+.049*grain)+.17*(quiet?1:u);
      const px=x+dx*offset,pz=z+dz*offset;
      if(!inside(px,pz))continue;
      const mass=keep*(quiet?1:clamp(u*6));
      const tilt=angle+.13*Math.cos(j*17);
      box('rift',px,.011,pz,.36*mass,0,-tilt,0,.011,.52*size*mass);
      const h=(.09+.085*size+.15*kick)*mass;
      box(grain>.5?'ash':'slate',px+dx*.086,.12*h,pz+dz*.086,.27*mass,
        0,-tilt,.24+.46*kick,h,.45*size*mass);
    }
  }

  function score(time,box,quiet){
    const {x,z,dx,dz,extent,last,angle,head}=wake;
    const rest=time-last;
    if(rest<0||rest>=8){wake=null;return;}
    const keep=1-clamp((rest-5)/3);
    // Stone wrenched from each groove heaves briefly at the *passing*
    // edge. The remnant is matte and lower than all active warnings.
    for(let i=0;i<24;i++){
      const along=extent*(i+.5)/24;
      if(along>head)break;
      const lag=head-along;
      const lift=clamp(lag/3.3+rest/.19);
      const jump=quiet?0:4*lift*(1-lift);
      const settle=keep*clamp(lag/.9+rest/.3);
      const cx=x+along*dx,cz=z+along*dz;
      for(let sign=-1;sign<=1;sign+=2){
        const seed=Math.sin(i*13.7+sign*1.8);
        const off=sign*(.74+.12*seed);
        const px=cx+dz*off,pz=cz-dx*off;
        if(!inside(px,pz))continue;
        const yaw=angle+.14*seed;
        if(settle>.03&&seed>-.9){
          box('rift',px,.011,pz,(.13+.033*seed)*settle,0,yaw,0,.012,
            Math.min(.54,2*lag+.01)*(.89+.15*seed)*settle);
        }
        if(quiet&&i%4!==0||seed<-.48)continue;
        const slide=sign*(.42+.31*lift+.13*seed);
        const bx=px+dz*slide,bz=pz-dx*slide;
        if(!inside(bx,bz))continue;
        const h=(.081+.045*seed)*keep;
        box(seed>.62?'ash':'slate',bx,.23*h+jump*(.12+.14*seed),bz,
          (.16+.08*seed)*keep,jump*.93,yaw+seed*.42,.16*sign,h,(.29-.13*seed)*keep);
      }
    }
  }

  function draw(time,impacts,wrist,box,quiet){
    for(const m of impacts){
      if(m.kind==='seal'&&m.age>=0&&m.age<.65&&print?.key!==m.key){
        print={key:m.key,x:m.x,z:m.z,r:m.radius,born:time-m.age};
      }
    }
    if(print)plant(time,box,quiet);
    const sweep=wrist?.sweep,stage=wrist?.stage;
    if(sweep&&(stage==='sweep'||stage==='recover')){
      const {from,to}=sweep;
      const x=to.x-from.x,z=to.z-from.z,extent=Math.hypot(x,z);
      if(extent>0){
        if(!wake||wake.key!==wrist.key){
          wake={key:wrist.key,x:from.x,z:from.z,extent,dx:x/extent,dz:z/extent,
            angle:Math.atan2(x,z),head:0,last:time};
        }
        const travel=stage==='recover'?extent:(wrist.point.x-from.x)*wake.dx+(wrist.point.z-from.z)*wake.dz;
        wake.head=stage==='recover'?extent:Math.max(0,Math.min(extent,travel));
        wake.last=stage==='recover'?time-(wrist.age??0):time;
      }
    }
    if(wake)score(time,box,quiet);
  }
  return {reset,draw};
}
