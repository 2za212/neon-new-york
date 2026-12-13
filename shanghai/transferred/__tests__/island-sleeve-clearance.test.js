import {expect,it} from 'vitest';
import * as T from 'three';
import {drawSpiritCast} from '../legacy/enemy-system/island-spirit-cast.js';
import {wristMotion} from '../legacy/enemy-system/island-wrist-motion.js';

it('separates the fracture recoil from the return swing',()=>{
  const at=progress=>wristMotion({stage:'windup',progress,age:.95*progress});
  expect(at(.1)).toMatchObject({recoil:1,loaded:0,clench:0});
  expect(at(.25)).toMatchObject({recoil:0,loaded:0,clench:0});
  expect(at(1)).toMatchObject({recoil:0,loaded:1,clench:1});
});

it.each([-1,1])('clears the near field and folds the fingers inside the moving hit circle in direction %i',side=>{
  const from=new T.Vector3(0,.8,6.28),to=new T.Vector3(12*side,.8,6.28);
  const sweep={from,to,radius:2.3};
  const sockets={right:new T.Vector3(-18,3,-26)};
  for(let i=0;i<=10;i++){
    const progress=i/10,point=from.clone().lerp(to,progress);
    const wrist={stage:'sweep',progress,point,sweep,age:.5*progress,broken:true};
    let tips=0,farthest=0;
    drawSpiritCast({wrist,phase:'active',skill:'seal'},sockets,new T.Vector3(),false,{
      box(ink,x,y,z,w,rx,ry,rz,h,d){
        const distance=Math.hypot(x-point.x,z-point.z);
        if(ink==='dew'){
          tips++;
          expect(distance).toBeLessThan(sweep.radius);
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(1.8);
        }
        farthest=Math.max(farthest,distance+Math.hypot(w,h,d)/2);
      },
    });
    // No sleeve can trail outside the hit disk at any height.
    expect(farthest).toBeLessThan(sweep.radius);
    expect(tips).toBe(5);
  }
});

it('keeps the locked bronze seal wedges inside the boundary',()=>{
  const circle={kind:'seal',x:0,z:0,radius:2.1,status:'warn',locked:true,progress:.9};
  const inks=[];
  drawSpiritCast({phase:'windup',progress:0,circles:[circle]}, {},new T.Vector3(),false,{
    box(ink,x,y,z,w,rx,ry,rz,h){
      expect(Math.hypot(x,z)+w/2).toBeLessThan(circle.radius);
      expect(y+h/2).toBeLessThan(.26);
      inks.push(ink);
    },
  });
  expect(inks.filter(ink=>ink==='bronze')).toHaveLength(8);
  expect(inks).not.toContain('sun');
});
