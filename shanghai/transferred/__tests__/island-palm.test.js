import * as T from 'three';
import {it,expect} from 'vitest';
import {sealPose,drawSpiritCast} from '../legacy/enemy-system/island-spirit-cast.js';

const mark={kind:'seal',x:1,z:8,locked:true,status:'warn',radius:2.1,progress:.93};
const arm={right:new T.Vector3(-14,32,-41),core:new T.Vector3(0,15,-51)};
function capture(phase,progress,elapsed,marker=mark){
  const s={phase,progress,elapsed,time:1.56,circles:[marker]};
  const cells=[];
  drawSpiritCast(s,arm,new T.Vector3(),false,{
    box(ink,x,y,z,w,rx=0,ry=0,rz=0,h=w,d=w){
      cells.push({ink,p:new T.Vector3(x,y,z),q:new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),w,h,d});
    },
    glowAt(){},
  });
  return cells;
}
it('keeps the whole carving aloft while the ground mark has already locked',()=>{
  const held=sealPose({phase:'windup',progress:.87,elapsed:1.51},mark);
  expect(held.fall).toBe(0);
  expect(held.y).toBeGreaterThan(4);
  const end=sealPose({phase:'windup',progress:1,elapsed:1.63},mark);
  expect(end).toEqual(sealPose({phase:'active',progress:0,elapsed:0},mark));
  expect(sealPose({phase:'active',progress:.32,elapsed:.22},mark)).toMatchObject({
    x:mark.x,z:mark.z,roll:0,yaw:0,scale:1,fall:1,
  });
});
it('projects five distinct fingertip planes and twists the thumb around the heel',()=>{
  const held=capture('windup',.94,1.52);
  const tips=held.filter(c=>c.ink==='dew');
  expect(held.some(c=>c.ink==='mint'||c.ink==='jade')).toBe(false);
  expect(tips).toHaveLength(5);
  // The right palm faces the player. Its thumb and thenar pad sit on
  // screen right. The ground print uses this same handedness.
  expect(tips[4].p.x).toBeGreaterThan(tips[0].p.x);
  expect(tips[4].q.angleTo(tips[1].q)).toBeGreaterThan(.5);
  for(let i=0;i<4;i++)expect(tips[i].p.distanceTo(tips[(i+1)%4].p)).toBeGreaterThan(.5);
  expect(held.some(c=>c.p.distanceTo(arm.right)<5)).toBe(true);
  // The longer fingers span the upper part of the view. Keep the entire
  // volume in the local third of the gap, never a limb back to the avatar.
  const gap=mark.z-arm.right.z;
  expect(held.every(c=>c.p.distanceTo(arm.right)<1.7||c.p.z>mark.z-gap*.25)).toBe(true);
  expect(sealPose({phase:'windup',progress:.94},mark).scale).toBeGreaterThan(2.5);
  expect(Math.max(...tips.map(c=>c.p.y))).toBeGreaterThan(8);
});
it('keeps all joint transforms finite during the drop and the disintegration',()=>{
  for(let i=0;i<22;i++){
    const t=i/50;
    const marker=t<.22?mark:{...mark,status:'impact',progress:(t-.22)/.57};
    const cells=capture('active',t/.75,t,marker);
    expect(cells.every(c=>[...c.p,...c.q,c.w,c.h,c.d].every(Number.isFinite))).toBe(true);
    for(const ink of new Set(cells.map(c=>c.ink)))expect(cells.filter(c=>c.ink===ink).length).toBeLessThan(512);
  }
});
