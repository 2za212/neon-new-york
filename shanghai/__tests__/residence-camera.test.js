import {describe,expect,it} from 'vitest';
import {createResidenceCamera} from '../residence-camera.js';
import {cameraClearance} from '../motor.js';
import {Vector3} from '../spatial.js';
import home from '../home.json';

const outsideWall=home.find(p=>p.solid&&p.position[2]===5.65);
const jambs=[[6.61,1.19],[8.41,.35]].map(([x,w])=>({...outsideWall,position:[x,1.04,5.65],scale:[w,2.08,.13]}));
const solids=[...home.filter(p=>p.solid&&p!==outsideWall),...jambs].map(({position,scale})=>({
 min:new Vector3(...position.map((value,i)=>value-scale[i]/2)),
 max:new Vector3(...position.map((value,i)=>value+scale[i]/2)),
}));

function behind(yaw,pitch){
 return new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.12,Math.cos(yaw)*Math.cos(pitch)).normalize();
}
function expectThirdPerson(frame,feet){
 const distance=frame.eye.distanceTo(frame.focus);
 expect(distance).toBeGreaterThan(1.05);
 const forward=frame.focus.clone().sub(frame.eye).normalize();
 const right=forward.clone().cross(new Vector3(0,1,0)).normalize();
 const up=right.cross(forward).normalize();
 const vertical=Math.tan(frame.fov/2);
 for(const height of [.02,1.56]){
  const point=feet.clone().add(new Vector3(0,height,0)).sub(frame.eye);
  const depth=forward.dot(point);
  expect(depth).toBeGreaterThan(.2);
  expect(Math.abs(up.dot(point))/depth).toBeLessThan(vertical);
 }
 expect(frame.eye.z).toBeLessThan(5.44);
 expect(frame.eye.y).toBeLessThan(5.83);
 expect(cameraClearance(frame.focus,frame.eye,solids,.085)).toBeGreaterThanOrEqual(distance-.005);
}

describe('residence camera',()=>{
 it.each([
  ['bedroom',[-3.1,3.06,-2.23]],
  ['stair head',[7.76,3.06,-.96]],
  ['lower stair',[7.79,.68,3.02]],
  ['door opening',[7.78,0,5.39]],
  ['left jamb',[7.49,0,5.38]],
  ['right jamb',[8.04,0,5.34]]
 ])('keeps a clear third-person frame at the %s',(_name,position)=>{
  const feet=new Vector3(...position);
  for(let yaw=0;yaw<2*Math.PI;yaw+=Math.PI/16)
   for(const pitch of [-.40,.16,.48,.92]){
    const fit=createResidenceCamera(solids);
    expectThirdPerson(fit(feet,behind(yaw,pitch),2.45,1/60),feet);
   }
 });
 it('keeps the camera inside while following a descent and turning into the exit',()=>{
  const fit=createResidenceCamera(solids);
  for(let i=0;i<=90;i++){
   const z=-.90+i*6.29/90;
   const y=z>=4.32?0:3.06*(1-(Math.floor((z+.9)/.29)+1)/18);
   const feet=new Vector3(7.78,y,z);
   expectThirdPerson(fit(feet,behind(1.2*(1-i/90),.16),2.45,1/60),feet);
  }
 });
});
