import * as T from 'three';
import {expect,it} from 'vitest';
import {createCaveSpiritEffects} from '../legacy/enemy-system/cave-spirit-effects.js';
import {createRiteStrokes,emberSize} from '../legacy/enemy-system/island-rite-strokes.js';
import {spiritCue} from '../legacy/enemy-system/arena-ui.js';

const player={x:0,y:0,z:0};
const fires=[4,-5,6,-7].map((x,i)=>({x,y:.86,z:1,key:'fire'+i,order:i+1,
  stage:i?'charging':'exposed',shielded:i!==0,progress:i===1?.6:0}));
const surge={stage:'charge',index:2,total:4,target:fires[0],fireKey:fires[1].key,point:fires[1],eta:.86,inRange:true};

it('offers the early interrupt on the resolved key and hands the cue back to the jump',()=>{
  const arts=['rift','form-2','form-1'].map(art=>({dataset:{art}}));
  const cue=(wave,view,touch=false)=>spiritCue({surge:{...surge,...wave}},view,arts,touch);
  expect(cue({},{emberQ:true})).toContain('R 碎火断浪');
  expect(cue({},{emberE:true,rapier:true},true)).toContain('火剑气');
  expect(cue({},{emberE:true,energy:12})).not.toContain('断浪');
  expect(cue({eta:.22,jumpNow:true},{emberQ:true})).toContain('空格起跳');
  expect(cue({eta:.12},{emberQ:true})).not.toContain('断浪');
  expect(cue({},{emberQ:true,grounded:false})).toContain('落地接');
});

it('points at the exposed core while the next source builds up, preserving room for every fire',()=>{
  const root=new T.Group(),fx=createRiteStrokes(root,{});
  fx.update({fires,surge,time:1,player});
  const guide=root.getObjectByName('神念 · 追种与凝印');
  expect(guide.count).toBeLessThan(guide.instanceMatrix.count);
  const m=new T.Matrix4(),p=new T.Vector3();
  for(let i=0;i<guide.count;i++){
    guide.getMatrixAt(i,m);
    expect(m.elements.every(Number.isFinite)).toBe(true);
    if(i<12)expect(p.setFromMatrixPosition(m).x).toBeGreaterThan(2);
  }
  expect(emberSize(fires[0],surge,fires[0])).toBeLessThan(emberSize(fires[0],surge,player));
  fx.update({time:2,player});
  expect(guide.visible).toBe(false);
});

it('keeps the aura smaller than the jade cage and extinguishes it at wave release',()=>{
  const scene=new T.Scene(),fx=createCaveSpiritEffects(scene);
  try{
    const draw=fire=>fx.update(.016,{fires:[fire],surge,time:1,player,phase:'active'});
    draw(fires[1]);
    const gas=scene.getObjectByName('涤魂潮 · 蕴气');
    expect(gas.visible).toBe(true);
    expect(gas.scale.x).toBeLessThan(.45);
    draw(fires[0]);expect(gas.visible).toBe(false);
  }finally{fx.dispose();}
});
