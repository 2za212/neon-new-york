// Sweep range and timing use the same committed, finite path as contact.
// A player who already stepped out of the lane should never be told to jump.
export const sweepSeconds=.50;
// The fist drives through the middle of its path and brakes before the
// shoulder settles. Both the rail and its collider sample this function.
export const sweepTravel=t=>t*t*(3-2*t);
export const sweepTime=u=>.5-Math.sin(Math.asin(1-2*u)/3);
export function sweepCue(wrist,feet,grounded){
  if(!wrist?.sweep||wrist.stage!=='windup'&&wrist.stage!=='sweep')return null;
  const {from,to,radius}=wrist.sweep;
  const dx=to.x-from.x,dz=to.z-from.z;
  const length=Math.hypot(dx,dz);
  if(!length)return null;
  const moving=wrist.stage==='sweep';
  const clock=moving?wrist.progress:0,head=sweepTravel(clock);
  const closest=Math.max(head,Math.min(1,((feet.x-from.x)*dx+(feet.z-from.z)*dz)/(length*length)));
  if(wrist.spent||Math.hypot(feet.x-from.x-closest*dx,feet.z-from.z-closest*dz)>radius)return 'clear';
  if(!grounded)return 'over';
  const untilCentre=(moving?0:wrist.duration-wrist.age)+(sweepTime(closest)-clock)*sweepSeconds;
  return untilCentre<=.59?'jump':'brace';
}
