import {MathUtils, Matrix4, Quaternion, Vector3} from 'three';
import {cameraClearance} from './nyc-motor.js';
import {createElementalWaveVisuals, sampleWaveEdge} from './nyc-elemental-waves.js';
import {createWaveContact} from './nyc-wave-contact.js';
import {createBladeReleaseClock} from './nyc-blade-timing.js';

export const swordEnergy = {
  // Seconds in the source clips, at the outward cut of each individual swing.
  'rapier-skill-1': {element:'water',range:12,speed:15,width:2.90,sweepScale:1.24,releases:[.32177,.75038,1.24181],
    finisherArc:{start:.35,end:.77}},
  'rapier-skill-2': {element:'fire',range:9.5,speed:17,width:2.40,sweepScale:1.20,releases:[.25320,.74844,1.210,1.71414]},
};

// All seven posed cuts fit within 0.81 m forward and their returning edges
// cross the avatar within 0.69 m sideways. Leave room for hair and sleeves.
const casterFront = .90, casterHalfWidth = .80;

function positionClearance(clearance, feet) {
  clearance.front = feet.dot(clearance.aim) + casterFront;
  clearance.centerSide = feet.dot(clearance.side);
}

function releaseFrame(heading, feet, blade, width) {
  const aim = new Vector3(Math.sin(heading), 0, Math.cos(heading));
  const span = new Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const departure = aim.clone();
  let origin, bladeLength = width;
  if (blade?.tip && blade.base.distanceToSquared(blade.tip) > 1e-8) {
    origin = blade.base.clone().lerp(blade.tip, .5);
    span.subVectors(blade.tip, blade.base);
    bladeLength = span.length();
    span.divideScalar(bladeLength);
    // Follow the cutting edge's motion across the blade. Movement along the
    // metal itself cannot define the plane of a slash.
    departure.subVectors(blade.tip, blade.previousTip)
      .addScaledVector(new Vector3().subVectors(blade.base, blade.previousBase), .25);
    departure.addScaledVector(span, -departure.dot(span));
    if (departure.lengthSq() < 1e-10) {
      departure.copy(aim).addScaledVector(span, -aim.dot(span));
      if (departure.lengthSq() < 1e-10) departure.set(0, 1, 0);
    }
    departure.normalize();
  } else {
    origin = blade?.isVector3 ? blade.clone() : feet.clone().addScaledVector(aim, .45);
    if (!blade?.isVector3) origin.y += .9;
  }
  const normal = new Vector3().crossVectors(departure, span);
  const orientation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(span, normal, departure));
  const localAim = aim.clone().applyQuaternion(orientation.clone().invert());
  return {aim, localAim, orientation, origin, bladeLength};
}

// The water finisher spins through almost a full circle. Only the outward
// cut peels off the sword. Both ends narrow to a point on the physical blade.
function shapeFinisher(profile, interval) {
  const {start,end}=interval;
  const knots=[start,...profile.times.filter(t=>t>start && t<end),end];
  const source={...profile,reveal:1};
  const tips=[], bases=[], times=[];
  for (const t of knots) {
    const u=(t-start)/(end-start);
    const taper=MathUtils.smoothstep(Math.min(u/.34,(1-u)/.30),0,1);
    const tip=sampleWaveEdge(new Vector3(),source,t,0);
    const base=sampleWaveEdge(new Vector3(),source,t,0,1);
    const outer=base.clone().lerp(tip,.45+.55*taper);
    tips.push(outer);
    // A shallow lip under the leading edge keeps the water body readable
    // from the low chase camera. Its depth goes to zero at both tips.
    bases.push(outer.clone().lerp(base,.92*taper).addScaledVector(profile.up,-.16*taper));
    times.push(u);
  }
  Object.assign(profile,{tips,bases,times,interval});
}

function makeSweepProfile(blade, frame, feet, spec) {
  if (!blade?.trace || blade.trace.length < 2 || blade.traceBases?.length !== blade.trace.length) return null;
  const authoredTrail = blade.trailTips?.length === blade.trace.length &&
    blade.trailBases?.length === blade.trace.length && blade.trailEnd > blade.trailStart;
  const outer = authoredTrail ? blade.trailTips : blade.trace;
  const inner = authoredTrail ? blade.trailBases : blade.traceBases;
  const {origin, orientation, aim, bladeLength} = frame;
  const inverse = orientation.clone().invert();
  // Enlarge every section about the same tip position once. Revealing a new
  // section never translates, scales, or rotates the stroke already drawn.
  const pivot = blade.trailPivot ?? blade.tip;
  const toLocal = p => p.clone().sub(pivot).multiplyScalar(spec.sweepScale)
    .add(pivot).sub(origin).applyQuaternion(inverse);
  const tips = outer.map(toLocal), bases = inner.map(toLocal);
  const up = new Vector3(0,1,0).applyQuaternion(inverse);
  const profile = {tips, bases, times: blade.traceTimes, phase: blade.tracePhase, bladeLength, up,
    localAim:frame.localAim, rangeFromOrigin:spec.range+feet.clone().sub(origin).dot(aim)};
  if (authoredTrail) {
    const side = new Vector3(aim.z, 0, -aim.x);
    const clearance = {aim, side, halfWidth: casterHalfWidth};
    positionClearance(clearance, feet);
    Object.assign(profile, {authoredTrail, reveal: blade.tracePhase, clearance,
      localSide: side.clone().applyQuaternion(inverse), trailDuration: blade.trailEnd - blade.trailStart});
    const finisherTime=spec.releases.at(-1);
    if (spec.finisherArc && profile.times && blade.trailStart<=finisherTime && finisherTime<=blade.trailEnd)
      shapeFinisher(profile,spec.finisherArc);
  }
  return profile;
}

// Each projectile owns the same contact set as its particular blade swing.
export function createSwordProjectiles({scene,world,targets,hit,onRelease,casterPosition,directBlade}){
  const waves=[];
  const next=new Vector3();
  const laneStart=new Vector3(),body=new Vector3(),point=new Vector3(),side=new Vector3();
  const contact=createWaveContact();
  let visuals;
  function obstructed(from,to,padding){
    const distance=from.distanceTo(to);
    return distance>.001&&cameraClearance(from,to,world.colliders,padding)<distance-.001;
  }
  function clear(){
    waves.length=0;
    visuals?.clear();
  }
  function cancelDrawing(){
    for(let i=waves.length-1;i>=0;i--){
      if(waves[i].profile?.reveal < 1){
        visuals.release(waves[i].handle);
        waves.splice(i,1);
      }
    }
  }
  function launch(skill,heading,feet,blade,touched,damage,firstStep,showRelease=false,playbackRate=1,finisher=false,series){
    const spec=swordEnergy[skill];
    const frame=releaseFrame(heading,feet,blade,spec.width);
    const {origin,orientation,bladeLength}=frame;
    body.copy(feet).y+=.9;
    if(obstructed(body,origin,.04))return false;
    const profile=makeSweepProfile(blade,frame,feet,spec);
    visuals??=createElementalWaveVisuals(scene);
    const handle=visuals.spawn({element:spec.element,finisher,position:origin,orientation,bladeLength,width:spec.width,profile});
    const clock=showRelease?createBladeReleaseClock(firstStep):null;
    const wave={...frame,profile,spec,skill,heading,finisher,series,position:origin.clone(),touched,damage,handle,
      travel:0,limit:spec.range,farPlane:origin.dot(frame.aim)+spec.range,firstStep,clock};
    if(profile){
      wave.farPlane=feet.dot(frame.aim)+spec.range;
      // Retire only after the back of the arc and its fading wake reach range.
      // The front may have passed that plane while the low edge is still in play.
      let rear=Infinity;
      for(const rail of [profile.tips,profile.bases])for(const p of rail)rear=Math.min(rear,p.dot(frame.localAim));
      wave.limit=profile.rangeFromOrigin-rear+.8;
    }
    if(profile?.authoredTrail)wave.drawDuration=profile.trailDuration/playbackRate;
    if(!(profile?.reveal < 1)){
      onRelease?.({element:spec.element,heading});
      if(directBlade?.(wave)){visuals.release(wave.handle);return true;}
    }
    waves.push(wave);
    return true;
  }
  function update(dt){
    if(!(dt>0)||!waves.length)return;
    for(let i=waves.length-1;i>=0;i--){
      const wave=waves[i],{spec,origin,position,orientation,aim}=wave;
      const clearance=wave.profile?.clearance;
      if(clearance && casterPosition)positionClearance(clearance,casterPosition);
      let elapsed=(wave.firstStep??dt)+(wave.clock?.advance(dt)??0);
      if(wave.clock?.done)wave.clock=null;
      wave.firstStep=null;
      // Until the authored trail closes, draw in place on its actual animation
      // clock. On a frame crossing its end, only the remaining time is flight time.
      if(wave.profile?.reveal < 1){
        const drawLeft=(1-wave.profile.reveal)*wave.drawDuration;
        if(elapsed >= drawLeft){
          wave.profile.reveal=1;
          elapsed-=drawLeft;
          onRelease?.({element:spec.element,heading:wave.heading});
          if(directBlade?.(wave)){visuals.release(wave.handle);waves.splice(i,1);continue;}
        }else{
          wave.profile.reveal+=elapsed/wave.drawDuration;
          elapsed=0;
        }
      }
      const end=Math.min(wave.limit,wave.travel+elapsed*spec.speed);
      let blocked=false;
      while(wave.travel<end){
        // A completed authored blade is rigid; its complete swept surface over
        // this time step is a straight extrusion in the character's facing.
        const opening=wave.limit*.16;
        let distance=!wave.profile?.authoredTrail && wave.travel<opening ? Math.min(end,wave.travel+.20,opening) : end;
        next.copy(origin).addScaledVector(aim,distance);
        const length=position.distanceTo(next);
        const wallDistance=cameraClearance(position,next,world.colliders,.055);
        blocked=wallDistance<length-.001;
        if(blocked){
          distance=wave.travel+(distance-wave.travel)*wallDistance/length;
          next.copy(origin).addScaledVector(aim,distance);
        }
        contact.prepare(position,orientation,wave.travel/wave.limit,next,orientation,distance/wave.limit,
          spec.element,wave.bladeLength,spec.width,wave.profile,clearance);
        for(const target of targets){
          if(!target.hp||wave.touched.has(target))continue;
          const at=target.actor.position;
          if(at.dot(wave.aim)>wave.farPlane+(target.hitRadius??0)+.00001)continue;
          // A wide edge can touch the same target on both sides of a corner.
          // Keep looking across the contact surface until a clear lane is found.
          const visible=contact.pointFor(target,point,p=>{
            if(wave.profile && p.dot(aim)>wave.farPlane+.00001)return false;
            side.set(1,0,0).applyQuaternion(orientation);
            const lateral=side.dot(laneStart.subVectors(p,next));
            laneStart.copy(origin).addScaledVector(side,lateral);
            body.set(at.x,p.y,at.z);
            return !obstructed(origin,p,.025)&&!obstructed(laneStart,p,.025)&&
              !obstructed(next,p,.025)&&!obstructed(p,body,.025);
          });
          if(!visible)continue;
          wave.touched.add(target);
          hit(target,wave.damage,{skill:wave.skill,element:spec.element,source:origin,heading:wave.heading});
        }
        position.copy(next);wave.travel=distance;
        if(blocked)break;
      }
      if(blocked||wave.travel>=wave.limit){
        visuals.release(wave.handle);waves.splice(i,1);
      }else visuals.move(wave.handle,position,wave.travel/wave.limit,orientation,wave.localAim,wave.travel);
    }
    // Sample spray only after the new travel distance has unfolded the wake.
    visuals.update(dt);
  }
  return {launch,update,clear,cancelDrawing};
}
