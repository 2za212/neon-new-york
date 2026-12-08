import {expect,it,vi} from 'vitest';
import {cityFlight} from '../city-flight.js';
import {cityColumn,citySupport} from '../city-surfaces.js';
import {streetHeight} from '../city-ground.js';
import {onRoof,roofSite} from '../rooftop-site.js';
import {Vector3} from '../spatial.js';

it('sweeps the fall into an ordinary roof and keeps the contact height',()=>{
 let roof;
 for(let x=162;x<189&&!roof;x+=.5)for(let z=-680;z<-661&&!roof;z+=.5){
  const top=cityColumn(x,z);
  if(!onRoof(x,z)&&top>6&&top<roofSite.deckY)roof={x,z,top};
 }
 expect(roof).toBeDefined();
 const {x,z,top}=roof,p=new Vector3(x,top+.5,z),land=vi.fn(()=>true);
 const render={wingMount:()=>1,wingJoint:()=>1,wingMesh:()=>1,wingFilm:()=>1,windRibbon:()=>1,
  spellPlane:()=>1,model:()=>1,showWings(){},turnWing(){},wingPoint:()=>[0,0,0],
  pose(){},actor(){},camera(){},blend(){},motion(){},flightMotion(){}};
 let yaw=0;
 const flight=cityFlight({r:render,position:()=>p,height:streetHeight,heading:()=>0,land,sound:()=>{},notice:()=>{},
  controls:{yaw:()=>yaw,turn:a=>{yaw=a;},pitch:()=>.16,cameraQ:()=>[0,0,0,1],sprinting:()=>false,braking:()=>false}});
 const axes={x:0,z:0};
 expect(flight.start()).toBe(true);
 for(let i=0;i<75;i++)flight.tick(1/60,axes);
 expect(flight.phase).toBe('flight');
 const atFold=p.y;
 expect(flight.descend()).toBe(true);
 for(let i=0;i<18;i++)flight.tick(1/60,axes);
 expect(p.y).toBeLessThan(atFold);
 expect(p.y).toBeGreaterThan(top+2);
 expect(land).not.toHaveBeenCalled();
 for(let i=0;i<140&&flight.flying;i++)flight.tick(1/60,axes);
 expect(flight.flying).toBe(false);
 expect(land).toHaveBeenCalledExactlyOnceWith(p,top);
 expect(p.y).toBe(top);
 expect(citySupport(x,z,top)).toBe(top);
 expect(citySupport(x,z,2)).toBeLessThan(top);
});

