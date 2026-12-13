// Quick casts inherit the camera bearing instead of the previous running
// direction. Keep a nearby opponent in the lane ahead of the distant body.
// A dispellable flame also has a timed response, like the seal's cuff.
export function islandCastFocus(state,targets,from,heading,range,width,step=0){
  if(!state?.origin||!state.hp||state.phase==='forming')return null;
  const sin=Math.sin(heading),cos=Math.cos(heading);
  let near=null,ember=null,nearGap=Infinity,emberGap=Infinity;
  for(const enemy of targets){
    if(!enemy.hp||enemy.counterable)continue;
    const p=enemy.actor.position,r=enemy.hitRadius??0;
    const dx=p.x-from.x,dz=p.z-from.z,d=Math.hypot(dx,dz);
    if(Math.abs(p.y-from.y)>1.05||d>range+r+step)continue;
    const along=dx*sin+dz*cos;
    const inView=along>.5*d||(along>=0&&Math.abs(dx*cos-dz*sin)<=width+r);
    if(state.targets?.some(t=>t.key===enemy.id&&t.id==='ember')){
      if((state.surge?.target?.key===enemy.id||inView)&&d<emberGap){
        emberGap=d;ember=enemy;
      }
    }else if(inView&&d<nearGap&&d<=range+r){
      nearGap=d;near=enemy;
    }
  }
  const target=nearGap<=emberGap?near:ember;
  const point=target?.actor.position??state.origin;
  const dx=point.x-from.x,dz=point.z-from.z;
  return {heading:Math.hypot(dx,dz)>.01?Math.atan2(dx,dz):heading,target,point,
    kind:!target?'heart':target===ember?'ember':'enemy',key:target?.id??null};
}

// Advance through the planted part of the original clip and settle on
// release. Take a difference of samples to avoid a frame-rate-dependent drift.
export function castStride(role,phase,markers){
  let end=0;
  if(markers){
    for(const [start] of markers){
      const t=Math.min(1,Math.max(0,(phase-start+.105)/.115));
      end+=t*t*(3-2*t);
    }
    return end/markers.length;
  }
  const plant=Math.min(1,Math.max(0,(phase-.17)/.39));
  const recoil=Math.min(1,Math.max(0,(phase-.595)/.23));
  return plant*plant*(3-2*plant)-(role==='skill-1'?.18:.64)*recoil*recoil*(3-2*recoil);
}
