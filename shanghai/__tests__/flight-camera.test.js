import {it,expect,vi} from 'vitest';
import {Vector3} from '../spatial.js';
import {cityFlight} from '../city-flight.js';
import {fromLanding,followStreet} from '../street-camera.js';
import {streetHeight} from '../city-ground.js';

const idle={x:0,z:0};
function pilot(feet,yaw,pitch=.16){
 const p=new Vector3(...feet),frames=[];
 const direction=()=>new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.12,Math.cos(yaw)*Math.cos(pitch)).normalize();
 const eye=new Vector3(p.x,p.y+1.12,p.z);
 followStreet(null,eye.clone(),eye,direction(),3.8,p.y,0);
 const render={
  cameraPosition:eye.toArray(),
  wingMount:()=>1,wingJoint:()=>1,wingMesh:vi.fn(),wingFilm:()=>1,windRibbon:()=>1,
  spellPlane:()=>1,model:()=>1,showWings(){},turnWing(){},wingPoint:()=>[0,0,0],
  pose(){},actor(pos,angle,visible){frames.at(-1).visible=visible;},
  camera(point,angles,aspect,fov,phase){
   render.cameraPosition=point;
   frames.push({point,angles,fov,phase,at:p.clone(),relative:new Vector3(...point).sub(p)});
  },
  blend(){},motion(){},flightMotion(){}
 };
 const flight=cityFlight({r:render,position:()=>p,height:streetHeight,heading:()=>Math.PI+yaw,
  land:()=>true,sound:()=>{},notice:()=>{},controls:{yaw:()=>yaw,turn:x=>{yaw=x;},pitch:()=>pitch,
   cameraQ:(...a)=>a,sprinting:()=>true,braking:()=>false}});
 function touchdown(dt){
  const state=fromLanding(render.cameraPosition,p.toArray(),yaw,pitch);
  const next=new Vector3();
  const follow=followStreet(state,new Vector3(p.x,p.y+1.12,p.z),next,direction(),3.8,p.y,dt);
  return {point:next,follow};
 }
 return {flight,p,frames,touchdown,render,eye,turn:amount=>{yaw+=amount;}};
}

it.each([30,60,120])('keeps a stable handoff from hover to the school rooftop at %i Hz',hz=>{
 const {flight,p,frames,touchdown,eye,render}=pilot([151,16.125,-238.5],-1.9);
 expect(flight.start()).toBe(true);
 const dt=1/hz;
 for(let i=0;i<2*hz;i++)flight.tick(dt,idle);
 expect(flight.descend()).toBe(true);
 for(let i=0;i<4*hz&&flight.flying;i++)flight.tick(dt,idle);
 const handoff=touchdown(dt);
 const first=new Vector3(...frames[0].point).distanceTo(eye);
 const last=handoff.point.distanceTo(new Vector3(...frames.at(-1).point));
 const maxDelta=Math.max(...frames.slice(1).map((f,i)=>f.relative.distanceTo(frames[i].relative)));
 const hidden=frames.filter(f=>!f.visible).length;
 expect(first).toBeLessThan(.05);
 expect(last).toBeLessThan(.01);
 expect(maxDelta).toBeLessThan(.44);
 expect(hidden).toBe(0);
 expect(handoff.follow.boom).toBeCloseTo(3.8,2);
 expect(flight.flying).toBe(false);
 expect(p.y).toBeCloseTo(16.125);
 expect(handoff.follow.tight).toBe(false);
 expect(render.wingMesh).toHaveBeenCalledTimes(13);
});

it('limits horizon banking and preserves a wide, steady horizon through an aerial turn',()=>{
 const {flight,frames,turn}=pilot([151,120,-418],0);
 expect(flight.start()).toBe(true);
 for(let i=0;i<200;i++)flight.tick(1/60,{x:0,z:-1});
 turn(-1.36);
 for(let i=0;i<105;i++)flight.tick(1/60,{x:0,z:-1});
 const rolls=frames.map(f=>Math.abs(f.angles[2]));
 const fovs=frames.map(f=>f.fov);
 expect(Math.max(...rolls)).toBeLessThan(.10);
 expect(Math.max(...fovs)).toBeLessThan(1.20);
 expect(Math.max(...fovs)).toBeGreaterThan(1.14);
 expect(frames.at(-1).angles[0]).toBeCloseTo(-1.36,2);
 expect(frames.every(f=>f.visible)).toBe(true);
});
