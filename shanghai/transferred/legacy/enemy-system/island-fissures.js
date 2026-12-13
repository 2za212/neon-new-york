import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const ease=t=>Math.min(1,Math.max(0,t));
const {width,depth,center}=CAVE_LAYOUT.boss;
const onRock=(x,z)=>((x-center.x)/(.475*width))**2+((z-center.z)/(.475*depth))**2<1;

// Interrupted marks never reach this layer. Each strike breaks displaced
// slabs along individual fracture paths. Later casts leave earlier cuts intact.
export function createFissures(){
  const cuts=[];
  function fracture(time,e){
    const seal=e.kind==='seal';
    const paths=[],length=seal?6:4;
    const axis=e.x*1.21+e.z*.698+(time-e.age)*.68;
    for(let i=0;i<length;i++){
      const angle=axis+i*2*Math.PI/length;
      let x=e.x+Math.cos(angle)*e.radius*.55,z=e.z+Math.sin(angle)*e.radius*.55;
      for(let k=0;k<6;k++){
        const d=Math.sin(axis+i*15.1+3.77*k),u=Math.cos(13.79*i+k*9.37+axis);
        const a=angle+.54*d,dx=Math.cos(a),dz=Math.sin(a);
        const extent=(.86+.28*u)*(seal?1.36:1);
        const px=x+dx*extent*.5,pz=z+dz*extent*.5;
        if(!onRock(px,pz))break;
        paths.push({px,pz,extent,a,dx,dz,k,u,d});
        x+=dx*extent;z+=dz*extent;
      }
    }
    if(cuts.length===6)cuts.shift();
    cuts.push({key:e.key,born:time-e.age,paths,seal});
  }
  function draw(time,impacts,box,reduced){
    for(const e of impacts){
      if(e.age<.65&&!cuts.some(c=>c.key===e.key))fracture(time,e);
    }
    for(let i=cuts.length-1;i>=0;i--){
      const c=cuts[i],age=time-c.born;
      const sink=ease((age-(c.seal?19:14))/3);
      if(sink>=1||age<0){cuts.splice(i,1);continue;}
      for(const {px,pz,extent,a,dx,dz,k,u,d} of c.paths){
        const t=age-k*.051;
        if(t<=0)continue;
        const rise=ease(t/.1)*(1-sink),thickness=(.21-.026*k)*rise;
        const w=extent*1.13*rise;
        // Dark crevice with a short-lived exposed interior.
        box('rift',px,.014,pz,w,0,-a,0,.014,thickness);
        if(t<1.56){
          const light=(1-t/1.56)**2;
          box(t<.36?'ember':'bronze',px,.025,pz,w*.93,0,-a,0,.006,thickness*.5*light);
        }
        if(k===5||u<-.56||reduced&&k>2)continue;
        const side=d>0?1:-1;
        const heave=reduced?0:Math.sin(ease(t/.66)*Math.PI);
        const h=(.39+.18*u+.86*heave)*thickness;
        box(u>0?'slate':'ash',px-dz*thickness*side,.16*h,pz+dx*thickness*side,
          w*(.58+.12*d),side*(.16+.31*heave),-a,.11*u,h+.02,thickness*1.87);
      }
    }
  }
  return {draw,reset(){cuts.length=0;}};
}
