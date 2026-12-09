import {expect,it,vi} from 'vitest';
import {cityFlight} from '../city-flight.js';
import {cityBounds,cityColumn,cityPassage,citySupport,clearWalkableBoom,isRiverWater,nearbyCitySeat,waterLevel} from '../city-surfaces.js';
import {streetHeight} from '../city-ground.js';
import {createMotor} from '../motor.js';
import {onRoof,roofSite} from '../rooftop-site.js';
import {Vector3} from '../spatial.js';
import {venueWalk} from '../venue-walk.js';

it('recovers a dry unsurveyed seam onto neighboring real pavement',()=>{
 const x=170.16,z=-689.39;
 expect(streetHeight(x,z)).toBeNull();
 expect(isRiverWater(x,z)).toBe(false);
 expect(citySupport(x,z,waterLevel)).toBeNull();
 const [safeX,y,safeZ]=nearbyCitySeat(x,z,waterLevel);
 expect(Math.hypot(safeX-x,safeZ-z)).toBeLessThan(1);
 expect(y).toBe(streetHeight(safeX,safeZ));
 expect(cityPassage(safeX,safeZ,y)).toBe(true);
});

it('allows the actual viaduct treads to support walking up and down above the river',()=>{
 const x=140.06,z=198,y=citySupport(x,z);
 expect(isRiverWater(x,z)).toBe(true);
 const player=createMotor({bounds:cityBounds,ground:(a,b,limit)=>citySupport(a,b,limit)??-20,
  isPlayable:(a,b,r,foot)=>cityPassage(a,b,foot)},new Vector3(x,y,z),1.35);
 for(let i=0;i<530;i++)player.update(1/60,{moveX:1,moveZ:0},0);
 expect(player.position.x).toBeGreaterThan(151.6);
 expect(player.position.y).toBeCloseTo(8,2);
 for(let i=0;i<476;i++)player.update(1/60,{moveX:-1,moveZ:0},0);
 expect(player.position.x).toBeLessThan(141.75);
 expect(player.position.y).toBeGreaterThan(1);
 expect(player.position.y).toBeLessThan(2.6);
});

it('keeps the downhill camera in front of the viaduct treads',()=>{
 const x=141.126,z=198,y=citySupport(x,z)+1.12;
 const target=new Vector3(x,y,z),towardSteps=new Vector3(x+3.65,y+1.04,z);
 const clear=clearWalkableBoom(target,towardSteps);
 expect(clear).toBeGreaterThan(.67);
 expect(clear).toBeLessThan(target.distanceTo(towardSteps)-.08);
 const away=new Vector3(x-3.65,y+1.04,z);
 expect(clearWalkableBoom(target,away)).toBeCloseTo(target.distanceTo(away));
});

it('stops venue walking and body steps at the visible school bench',()=>{
 const {motor,base}=venueWalk('school',null,0,5);
 motor.position.set(base[0]+4.8,base[1],2.6);
 for(let i=0;i<45;i++)motor.update(1/60,{moveX:1,moveZ:0},0);
 expect(motor.position.x-base[0]).toBeGreaterThan(5.1);
 expect(motor.position.x-base[0]).toBeLessThan(5.4);
 motor.update(0,{actionMove:{x:1.5,z:0,heading:Math.PI/2}},0);
 expect(motor.position.x-base[0]).toBeLessThan(5.4);
});

it('keeps the residence pavement solid beside a raised edge and repairs a buried start',()=>{
 const z=-687.08,x=180.43;
 const floor=streetHeight(x,z);
 expect(streetHeight(181,z)).toBeGreaterThan(floor+.75);
 expect(citySupport(x,z,waterLevel)).toBe(floor);
 const player=createMotor({ground:citySupport,bounds:{minX:178,maxX:183,minZ:-689,maxZ:-685}},
  new Vector3(x,waterLevel,z),1.35);
 expect(player.position.y).toBe(floor);
 for(let frame=0;frame<60;frame++)player.update(1/60,{moveX:1,moveZ:0,sprint:true},0);
 expect(player.position.x).toBeGreaterThan(x+.2);
 expect(player.position.x).toBeLessThan(180.75);
 expect(player.position.y).toBe(floor);
});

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

it('keeps the hovering camera clear of the adjacent workshop roof edge',()=>{
 const yaw=-.15;
 const p=new Vector3(937.9,.25,1116.31);
 const render={cameraPosition:[p.x-.57,p.y+2.2,p.z+3.76],
  wingMount:()=>1,wingJoint:()=>1,wingMesh:()=>1,wingFilm:()=>1,windRibbon:()=>1,
  spellPlane:()=>1,model:()=>1,showWings(){},turnWing(){},wingPoint:()=>[0,0,0],
  pose(){},actor(){},camera:vi.fn(),blend(){},motion(){},flightMotion(){}};
 const flight=cityFlight({r:render,position:()=>p,height:streetHeight,heading:()=>Math.PI+yaw,
  land:()=>true,sound:()=>{},notice:()=>{},controls:{yaw:()=>yaw,turn(){},pitch:()=>.16,
   cameraQ:()=>[0,0,0,1],sprinting:()=>false,braking:()=>false}});
 expect(flight.start()).toBe(true);
 for(let i=0;i<150;i++)flight.tick(1/60,{x:0,z:0});
 expect(flight.phase).toBe('flight');
 const [x,y,z]=render.camera.mock.lastCall[0];
 expect(Math.hypot(x-p.x,z-p.z)).toBeLessThan(6.7);
 expect(Math.hypot(x-p.x,z-p.z)).toBeGreaterThan(5);
 expect(y).toBeGreaterThan(10);
 expect(p.y).toBeCloseTo(8.65);
});

