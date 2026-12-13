import * as T from 'three';
import {it,expect} from 'vitest';
import {createStoneWake} from '../legacy/enemy-system/island-stone-wake.js';
import {createIslandHorizon} from '../legacy/enemy-system/island-horizon.js';

function fixture(){
  const wake=createStoneWake();
  const draw=(time,{impacts=[],wrist=null,quiet=false}={})=>{
    const cells=[];
    wake.draw(time,impacts,wrist,(...args)=>cells.push(args),quiet);
    return cells;
  };
  return {wake,draw};
}

const from={x:1,z:2},to={x:13,z:2},sweep={from,to,radius:2.3};
const w={key:'wrist/4',stage:'sweep',sweep,point:{x:7,z:2},age:.25,progress:.5};
it('leaves an impression at contact only and restores clean stone on retry',()=>{
  const {draw,wake}=fixture();
  const impact={kind:'seal',key:'seal/0',x:0,z:0,radius:2.1,age:.18};
  expect(draw(.2,{wrist:{...w,stage:'windup'}})).toEqual([]);
  expect(draw(.5,{impacts:[{...impact,kind:'pillar'}]})).toEqual([]);
  const result=draw(1,{impacts:[impact]});
  expect(result.length).toBeGreaterThan(12);
  expect(draw(1,{impacts:[impact]})).toEqual(result);
  expect(draw(4).length).toBeGreaterThan(0);
  expect(draw(9)).toEqual([]);
  draw(10,{impacts:[impact]});
  wake.reset();
  expect(draw(11)).toEqual([]);
});

it('does not predict the rest of a sweep and keeps rubble below the live cuff',()=>{
  const {draw}=fixture();
  const dynamic=draw(1,{wrist:w});
  const quiet=draw(1,{wrist:w,quiet:true});
  expect(dynamic.length).toBeGreaterThan(quiet.length);
  expect(dynamic.every(([ink,x,y,z])=>['rift','ash','slate'].includes(ink)&&x<=7&&x>=1&&
    Math.abs(z-2)<2.3&&y<.32)).toBe(true);
  expect(quiet.every(([,x,y])=>x<=7&&y<.04)).toBe(true);
  // An interruption does not magically mark the untravelled half.
  expect(draw(2).every(([,x])=>x<=7)).toBe(true);
  draw(2.3,{wrist:{...w,stage:'recover',point:to,age:.3}});
  expect(draw(5).some(([,x])=>x>12)).toBe(true);
  expect(draw(10.4)).toEqual([]);
});

it('clips a sweep at the island perimeter and avoids floating rocks over the void',()=>{
  const {draw}=fixture();
  const edge={...w,point:{x:50,z:0},sweep:{from:{x:38,z:0},to:{x:50,z:0}}};
  const rock=draw(1,{wrist:edge});
  expect(rock.length).toBeGreaterThan(2);
  expect(rock.every(([,x])=>x<42.3)).toBe(true);
});

it('delays the impact gust until it reaches the rim and keeps the mountain batch static',()=>{
  const root=new T.Group(),scene=new T.Scene();
  const h=createIslandHorizon(scene,root,()=>null);
  const fixed=root.getObjectByName('云外山门 · 悬峰与楼阁'),version=fixed.instanceMatrix.version;
  const drops=root.getObjectByName('飞瀑流光');
  function at(time,state={},quiet=false){
    h.draw(time,{time,...state},quiet,0);
    return drops.instanceMatrix.array.slice();
  }
  const first=at(1),baseline=at(1.64),after=at(5);
  const hit={impacts:[{kind:'seal',key:'seal/4',x:0,z:0,age:0}]};
  expect(at(1,hit)).toEqual(first);
  expect(at(1.64)).not.toEqual(baseline);
  expect(at(5)).toEqual(after);
  expect(at(1,hit,true)).toEqual(at(1.64,{},true));
  expect(fixed.instanceMatrix.version).toBe(version);
  h.dispose();
});
