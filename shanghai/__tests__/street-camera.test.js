import {describe,it,expect} from 'vitest';
import {Vector3} from '../spatial.js';
import {followStreet,fromLanding,streetClearance} from '../street-camera.js';

const steps=(total,fn)=>{for(let i=0;i<total;i++)fn(i);};
function camera(clearance=streetClearance){
 const focus=new Vector3(),eye=new Vector3(),back=new Vector3();
 let state=null;
 return {
  focus,eye,seed(ready){state=ready;},
  frame(feet,yaw,pitch,dt=1/60){
   focus.set(feet[0],feet[1]+1.12,feet[2]);
   back.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.12,Math.cos(yaw)*Math.cos(pitch)).normalize();
   state=followStreet(state,focus,eye,back,3.8,feet[1],dt,false,clearance);
   return state;
  }
 };
}
function visible(cam,frame,point){
 const {focus,eye}=cam;
 expect(frame.tight).toBe(false);
 const span=Math.hypot(eye.x-point[0],eye.z-point[2]);
 const tilt=Math.atan2(eye.y-focus.y,span);
 for(const h of [0,1.62]){
  const measured=Math.atan2(eye.y-point[1]-h,span);
  expect(Math.abs(measured-tilt)).toBeLessThan(frame.fov*.5);
 }
}
describe('Shanghai pedestrian and landing camera',()=>{
 it('holds full-body framing near the school parapet, utility housing and loading bay',()=>{
  for(const [point,yaw,pitch] of [
   [[151,16.125,-238.5],-1.9,.16],
   [[290.005,41.5625,-261.616],-1.482,-.216],
   [[296.903,1/12,-266.281],-1.17,-.216],
   [[175.16,-1/12,-693.5],Math.PI,.16]
  ]){
   const cam=camera();
   const frame=cam.frame(point,yaw,pitch);
   const pivot=new Vector3(point[0],frame.height,point[2]);
   const direction=cam.eye.clone().sub(pivot).normalize();
   const end=pivot.clone().addScaledVector(direction,3.8);
   expect(frame.boom).toBeLessThanOrEqual(streetClearance(pivot,end,point[1],3.8)+.005);
   visible(cam,frame,point);
  }
 });
 it('retracts immediately, validates every intermediate orbit, and releases without a snap',()=>{
  const p=[0,0,0];
  let obstructed=false;
  const clear=(origin,end)=>obstructed&&Math.abs(end.x)<1?1.19:3.8;
  const cam=camera(clear);
  expect(cam.frame(p,0,.16).boom).toBe(3.8);
  obstructed=true;
  const first=cam.frame(p,0,.16);
  expect(first.boom).toBeLessThanOrEqual(1.19);
  expect(first.turn).toBeGreaterThan(0);
  expect(first.turn).toBeLessThan(.13);
  steps(43,()=>{
   const state=cam.frame(p,0,.16);
   expect(state.boom).toBeLessThanOrEqual(clear(null,{x:Math.sin(state.turn)*3.66}));
  });
  obstructed=false;
  const initial=cam.frame(p,0,.16).turn;
  expect(initial).toBeGreaterThan(.32);
  steps(100,()=>{
   const prev=cam.eye.clone();
   cam.frame(p,0,.16);
   expect(prev.distanceTo(cam.eye)).toBeLessThan(.19);
  });
  expect(cam.eye.x).toBeCloseTo(0,3);
 });
 it('follows deliberate mouse input immediately and damps the height of tread steps',()=>{
  const cam=camera(()=>3.8);
  cam.frame([0,0,0],0,.16);
  const state=cam.frame([0,.18,0],-1.53,.16);
  expect(Math.atan2(cam.eye.x,cam.eye.z)).toBeCloseTo(-1.53);
  expect(state.height).toBeGreaterThan(1.12);
  expect(state.height).toBeLessThan(1.17);
 });
 it('keeps the near plane clear of pavement when looking up at the skyline',()=>{
  const cam=camera(()=>3.8);
  cam.frame([0,0,0],0,-.40);
  expect(cam.eye.y).toBeGreaterThan(.25);
  visible(cam,cam.frame([0,0,0],0,-.40),[0,0,0]);
 });
 it('drops a blocked previous shoulder when the centre is safe but still narrow',()=>{
  const cam=camera((_,end)=>Math.abs(end.x)<.25?1.78:.12);
  const p=[0,0,0];
  cam.seed(fromLanding([2.1,2.2,2.7],p,0,.16));
  const state=cam.frame(p,0,.16);
  expect(state.tight).toBe(false);
  expect(state.turn).toBe(0);
  expect(state.boom).toBeCloseTo(1.78);
 });
 it('restores an airborne eye in the landing orbit without retaining a stale preflight boom',()=>{
  for(const hz of [30,60,120]){
   const cam=camera(()=>3.8);
   const seat=[237,27,-125],eye=[237.76,29.10,-123.18];
   cam.seed(fromLanding(eye,seat,0,.16));
   const first=cam.frame(seat,0,.16,1/hz);
   expect(cam.eye.distanceTo(new Vector3(...eye))).toBeLessThan(.39);
   visible(cam,first,seat);
   steps(hz*2,()=>cam.frame(seat,0,.16,1/hz));
   expect(cam.eye.distanceTo(new Vector3(seat[0],seat[1]+1.12,seat[2]))).toBeCloseTo(3.8,3);
   expect(cam.eye.x).toBeCloseTo(seat[0],3);
  }
 });
});
