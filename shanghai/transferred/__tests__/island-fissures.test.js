import {it,expect} from 'vitest';
import {createFissures} from '../legacy/enemy-system/island-fissures.js';
import {sealPose,drawSpiritCast} from '../legacy/enemy-system/island-spirit-cast.js';
import * as T from 'three';

it('fractures after impact, keeps the scar across the following star strikes, and restores the island on retry',()=>{
  const terrain=createFissures();
  const mark={key:'a',x:1,z:7,kind:'pillar',radius:2.6,age:.15};
  function draw(t,impacts=[]){
    const cuts=[];
    terrain.draw(t,impacts,(...args)=>cuts.push(args),false);
    return cuts;
  }
  expect(draw(.9)).toHaveLength(0);
  const hit=draw(1,[mark]);
  expect(hit.length).toBeGreaterThan(10);
  expect(draw(1,[mark])).toEqual(hit);
  const cold=draw(5);
  expect(cold.some(c=>c[0]==='rift')).toBe(true);
  expect(cold.some(c=>['ember','bronze'].includes(c[0]))).toBe(false);
  expect(draw(6,[{...mark,key:'b',x:-3}]).length).toBeGreaterThan(cold.length);
  expect(draw(28)).toHaveLength(0);
  terrain.reset();expect(draw(1,[mark])).toEqual(hit);
  terrain.reset();expect(draw(2)).toHaveLength(0);
});
it('keeps the wrist on the caster side and the palm descending through every frame of the locked drop',()=>{
  const mark={locked:true,status:'warn',z:8,radius:2.1};
  const locked=Array.from({length:23},(_,i)=>sealPose({elapsed:i*.01},mark));
  expect(locked[0]).toEqual(sealPose({progress:1},{...mark,locked:false}));
  for(let i=1;i<locked.length;i++){
    expect(locked[i].y).toBeLessThan(locked[i-1].y);
    expect(locked[i].z).toBeGreaterThan(locked[i-1].z);
    expect(locked[i].angle).toBeGreaterThan(locked[i-1].angle);
  }
  expect(locked.at(-1)).toMatchObject({y:.26,z:8,angle:Math.PI/2});
});
it('lights the four lock ticks only for incoming pearls with a live parry target',()=>{
  const orb={key:'a',stage:'flying',index:1,x:0,y:1,z:1,launchIn:-1,from:{x:0,y:9,z:-21},to:{x:0,y:.6,z:6}};
  function draw(targets){
    const ticks=[];
    drawSpiritCast({orbs:[orb],targets,time:3},{core:new T.Vector3()},new T.Vector3(),false,{
      box:(color,x,y,z,w)=>{if(color==='sun'&&w===.26)ticks.push([x,y,z]);},glowAt(){}
    });
    return ticks;
  }
  expect(draw([])).toHaveLength(0);
  expect(draw([orb])).toHaveLength(4);
});
