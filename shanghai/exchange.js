// Distances are measured at the feet. Gathering follows the target; planting fixes the entire line.
const fencing={spacing:1.93,walk:1.65,gather:.64,plant:.40,drive:.30,reach:1.85,tip:.67,radius:.36,rest:1.04};
const animal={spacing:2.85,walk:1.75,gather:.97,plant:.48,drive:.48,reach:3.15,tip:.56,radius:.51,rest:1.45};
const limit=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
export function createExchange(beast,position,side){
 const cfg=beast?animal:fencing;
 const e={x:position.x,z:position.z+side*(cfg.spacing+1.05),yaw:side<0?0:Math.PI,phase:'approach',time:0,duration:0,cycle:0,contact:false};
 let originX=0,originZ=0,dirX=0,dirZ=1,travel=0,previous=0;
 function enter(phase,duration){e.phase=phase;e.time=0;e.duration=duration;}
 function aim(p){e.yaw=Math.atan2(p.x-e.x,p.z-e.z);}
 function update(dt,p,invulnerable){
  e.time+=dt;
  if(e.phase==='approach'){
   aim(p);const d=Math.hypot(p.x-e.x,p.z-e.z);
   const step=limit(d-cfg.spacing,-dt*.9,dt*cfg.walk);
   e.x+=Math.sin(e.yaw)*step;e.z+=Math.cos(e.yaw)*step;
   if(d<=cfg.spacing+.10&&e.time>=.40){e.cycle++;enter('gather',cfg.gather+(e.cycle%2===0?.18:0));}
  }else if(e.phase==='gather'){
   aim(p);
   if(e.time>=e.duration){originX=e.x;originZ=e.z;dirX=Math.sin(e.yaw);dirZ=Math.cos(e.yaw);
    travel=limit(Math.hypot(p.x-e.x,p.z-e.z)+(beast?.55:-.31),.65,cfg.reach);
    previous=0;e.contact=false;e.damaged=false;enter('plant',cfg.plant);}
  }else if(e.phase==='plant'){
   if(e.time>=e.duration)enter('strike',cfg.drive);
  }else if(e.phase==='strike'){
   const u=limit(e.time/e.duration,0,1),next=travel*u*(2-u);
   e.x=originX+dirX*next;e.z=originZ+dirZ*next;
   const px=p.x-originX,pz=p.z-originZ;
   const nearest=limit(px*dirX+pz*dirZ,previous,next+cfg.tip);
   previous=next;
   if(!e.contact&&Math.hypot(px-dirX*nearest,pz-dirZ*nearest)<=cfg.radius){
    e.contact=true;if(!invulnerable){e.damaged=true;return 'hit';}
   }
   if(u===1){enter('recover',cfg.rest);return e.damaged?'recover-hit':'avoided';}
  }else if(e.phase==='recover'){
   if(e.time>=e.duration)enter('approach',0);
  }else if(e.phase==='stagger'){
   if(e.time>=e.duration)enter('recoil',.72);
  }else if(e.phase==='recoil'){
   const step=dt*(beast?.94:.6);e.x-=Math.sin(e.yaw)*step;e.z-=Math.cos(e.yaw)*step;
   if(e.time>=e.duration)enter('approach',0);
  }
  return null;
 }
 return {enemy:e,update,stagger(){enter('stagger',1.12);},recoil(){enter('recoil',.72);}};
}
