import * as T from 'three';
import {it,expect} from 'vitest';
import {Duel} from '../eclipse/duel.ts';
import {makeGuardian} from '../eclipse/guardian.ts';
import {makeHero} from '../eclipse/hero.ts';

it('keeps a forward dodge visible through the descending palm without moving the gameplay root',()=>{
  const scene=new T.Scene(),map=new T.Texture(),guard=makeGuardian(scene,map,map);
  const idx=scene.children.length,hero=makeHero(scene,map),feet=scene.children[idx];
  const cam=new T.PerspectiveCamera(52.25,16/9,.09,322);
  const d=new Duel();d.start();
  let count=0;
  for(let i=0;i<225;i++){
    const t=i/60;
    if(i===121)d.press('dash');
    d.update(1/60,{x:0,z:i===121?-1:0,held:false});
    cam.position.set(-.14,3.24-.059*(d.z-4),15.41+.82*(d.z-4));
    cam.lookAt(-.14*.38,cam.position.y+.63,-20);cam.updateMatrixWorld();
    guard(t,d,0);
    const x=d.x,z=d.z;
    if(!hero(t,d,cam))continue;
    count++;
    expect([d.x,d.z]).toEqual([x,z]);
    const world=new T.Vector3(x,.035+.083*Math.abs(Math.sin(d.stride))*clampSpeed(d)+.11*Math.min(1,d.dash*7),z);
    for(const y of [.55,1.41]){
      const target=feet.position.clone();target.y+=y*feet.scale.y;
      const actual=target.clone().project(cam);
      const expected=world.clone().add(new T.Vector3(0,y,0)).project(cam);
      expect(actual.x).toBeCloseTo(expected.x,6);expect(actual.y).toBeCloseTo(expected.y,6);
      const dir=target.sub(cam.position);
      const ray=new T.Raycaster(cam.position,dir.clone().normalize(),0,dir.length());
      expect(ray.intersectObjects(scene.children.filter(c=>c.userData.occludesHero),true)).toHaveLength(0);
    }
  }
  expect(count).toBeGreaterThan(1);expect(d.life).toBe(100);expect(d.perfects).toBe(1);
});
function clampSpeed(d:Duel){return Math.min(1,Math.hypot(d.vx,d.vz)/7);}
