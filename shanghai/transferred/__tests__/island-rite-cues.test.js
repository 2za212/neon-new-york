import {it,expect} from 'vitest';
import {spiritCue} from '../legacy/enemy-system/arena-ui.js';

const slots=(...ids)=>ids.map(art=>({dataset:{art}}));
const water={rapier:true,pursuit:true};
it('only cues a jump in the live window and only recommends a reachable, available form',()=>{
  const bars=slots('rift','form-2','form-1'),wave={index:2,total:3,stage:'wave',inRange:true,jumpNow:true};
  const cue=(params,view={},touch=false)=>spiritCue({surge:{...wave,...params}},view,bars,touch);
  expect(cue({})).toContain('空格起跳');
  expect(cue({},{grounded:false})).not.toContain('起跳');
  expect(cue({inRange:false})).not.toContain('起跳');
  expect(cue({stage:'punish'},{emberQ:true})).toContain('R 击碎');
  expect(cue({stage:'punish'},{emberE:true,energy:15})).toContain('靠近');
  expect(cue({stage:'punish'},{emberE:true,energy:20,cooldown:1})).toContain('靠近');
  expect(cue({stage:'punish'},{emberE:true,rapier:true},true)).toContain('火剑气');
  expect(spiritCue({opening:{reason:'ember'}},water,bars,false)).toContain('Q 追击');
});
const tide={bloodTide:{stage:'rising',absorbed:true,primed:true}};
const clasp={clasp:{stage:'closing',sparks:[{stage:'hit'},{stage:'ground'}],total:2,linkTarget:{key:'two'}}};

it('follows the equipped form key, falls back to walking, and avoids keyboard labels on touch',()=>{
  const switched=slots('rift','thunder','form-1');
  expect(spiritCue(tide,water,switched,false)).toContain('R 借潮');
  expect(spiritCue(tide,water,switched,true)).toContain('水剑气');
  expect(spiritCue(tide,water,[],false)).toContain('可离环');
  expect(spiritCue(clasp,water,switched,false)).toContain('R 引燃');
  expect(spiritCue(clasp,water,[],false)).toContain('靠近');
  expect(spiritCue({...clasp,opening:{reason:'clasp'}},water,switched,false)).toContain('Q 追击');
});

it('distinguishes the fourth strike and never requests another shot in flight',()=>{
  const bars=slots('form-1','form-2','rift');
  expect(spiritCue({bloodTide:{...tide.bloodTide,countered:true,returnImpactAge:0}},water,bars,false)).toContain('浪退后追击');
  const receding={bloodTide:{countered:true,returnImpactAge:.86,opensIn:.28}};
  expect(spiritCue(receding,{tideFollow:true},bars,false)).toContain('R 追击心口');
  expect(spiritCue(receding,{tideFollow:true},bars,true)).toContain('瞬斩');
  expect(spiritCue(receding,{tideFollow:true},[],false)).not.toContain('追击心口');
  expect(spiritCue({clasp:{...clasp.clasp,linkTarget:null},arts:[{sparkKey:'two'}]},water,bars,false)).toContain('引火入阵');
  const circle={key:'1/3/pillar/3',kind:'pillar',status:'warn',x:5,z:0,radius:3};
  expect(spiritCue({circles:[circle]},{position:{x:4,z:0}},bars,false)).toContain('余震');
});
