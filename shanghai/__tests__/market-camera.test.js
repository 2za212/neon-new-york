import {it,expect} from 'vitest';
import {Vector3} from '../spatial.js';
import {marketStop} from '../first-access.ts';
import {followStreet} from '../street-camera.js';
import {streetWall} from '../street-walls.js';
import {streetHeight} from '../city-ground.js';

it('keeps a clear, full-length following camera along the Seven Street walking route',()=>{
 const {yaw}=marketStop;

 const pitch=-.162, back=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.12,Math.cos(yaw)*Math.cos(pitch)).normalize();
 let frame=null,least=4,wall=0;
 for(let i=0;i<=1080;i++){
  const x=marketStop.x-Math.sin(yaw)*i/45,z=marketStop.z-Math.cos(yaw)*i/45;
  if(streetWall(x,z)||streetHeight(x,z)!==0)wall++;
  const focus=new Vector3(x,1.12,z),eye=focus.clone();
  frame=followStreet(frame,focus,eye,back,3.8,0,1/60);
  const switched=followStreet(null,new Vector3(x,1.12,z),eye,back,3.8,0,1/60);
  least=Math.min(frame.boom,switched.boom,least);
 }
 expect(wall).toBe(0);
 expect(least).toBeGreaterThan(2.5);
});
