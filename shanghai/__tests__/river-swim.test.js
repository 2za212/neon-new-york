import {expect,it,vi} from 'vitest';
import {riverBanks,riverCurrent,riverDepth,waterLevel,waterRest} from '../river-channel.ts';
import {riverSwim} from '../river-swim.js';
import {Vector3} from '../spatial.js';

it('follows the river profile and slows near the shore',()=>{
 const x=140,[near,far]=riverBanks(x),center=(near+far)/2;
 expect(riverDepth(x,near-1)).toBeCloseTo(-1);
 expect(riverCurrent(x,center).x).toBeGreaterThan(1);
 expect(riverCurrent(x,center).z).toBeGreaterThan(0);
 expect(riverCurrent(x,near+.4).x).toBeLessThan(.6);
});

it('settles to the waterline, drifts downstream and climbs out over several frames',()=>{
 const water=(x,z)=>z>=0;
 const splash=vi.fn(),swim=riverSwim({water,ground:()=>-.15,blocked:()=>false,splash});
 const p=new Vector3(128,waterLevel,2),zero=new Vector3();
 for(let i=0;i<90;i++)swim.step(p,{x:0,z:0},0,0,1/60,zero);
 expect(p.y).toBeCloseTo(waterRest,1);
 expect(p.x).toBeGreaterThan(128.3);
 expect(splash).toHaveBeenCalled();
 let climbed=false,sawPartial=false;
 for(let i=0;i<160;i++){
  const state=swim.step(p,{x:0,z:-1},0,0,1/60,zero);
  if(p.y>waterRest+.2&&p.y<-.35)sawPartial=true;
  if(state?.landed){climbed=true;break;}
 }
 expect(sawPartial).toBe(true);
 expect(climbed).toBe(true);
 expect(p.y).toBeCloseTo(-.15);
});
