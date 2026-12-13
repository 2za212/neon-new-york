// The height raster contains rooftop housings, elevated rail and overhanging
// displays. Use the same samples as the final sweep. This is a brake, never
// permission to cross a building or force a change of altitude.
export function limitApproach(position,velocity,dt,top){
 const speed=Math.hypot(velocity.x,velocity.z);
 if(speed<.05)return;
 const x=velocity.x/speed,z=velocity.z/speed;
 const margin=1.75,run=Math.min(8.8,Math.max(1.4,speed*.174));
 const distance=margin+Math.max(run,speed*dt+.28);
 const n=Math.ceil(distance/.58);
 for(let i=1;i<=n;i++){
  const d=i*distance/n;
  const h=top(position.x+x*d,position.z+z*d);
  if(h<=2.7||h+1.8<=position.y)continue;
  // Allow diagonal inputs to glide along the free axis, without inventing
  // any lateral speed on a head-on approach.
  const room=Math.max(0,d-margin);
  const factor=Math.min(1,room/run,room/Math.max(.0001,speed*dt));
  if(factor>=1)return;
  const probe=margin+Math.max(1.2,speed*dt);
  const clear=h=>h<=2.7||h+1.8<=position.y;
  const alongX=Math.abs(x)>.15&&clear(top(position.x+Math.sign(x)*probe,position.z));
  const alongZ=Math.abs(z)>.15&&clear(top(position.x,position.z+Math.sign(z)*probe));
  const slideX=alongX&&(!alongZ||Math.abs(x)>Math.abs(z));
  if(!slideX)velocity.x*=factor;
  if(slideX||!alongZ)velocity.z*=factor;
  return;
 }
}

export function wingRoom(p,yaw,top){
 const dx=Math.cos(yaw),dz=-Math.sin(yaw);
 for(let k=1;k<=3;k++){
  const span=.45+.79*k;
  const h=Math.max(top(p.x+dx*span,p.z+dz*span),top(p.x-dx*span,p.z-dz*span));
  if(h>2.7&&h+.92>p.y)return [1,.06,.37,.73][k];
 }
 return 1;
}
