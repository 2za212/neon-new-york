import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {createSpiritRitesEffects} from '../legacy/enemy-system/cave-spirit-rites-effects.js';

const layout={center:{x:33,z:-10},width:90,depth:75};
const seed={x:37,y:0,z:-15,radius:3.25};
const spark={key:1,stage:'hit',x:35,y:17,z:-64,from:{x:39}};
const clasp={stage:'broken',progress:.17,closure:.45,sparks:[spark],lastKey:1,pulseAge:.12};
const bloodTide={stage:'impact',absorbed:true,progress:.55,seed};
function fixture(){
  const scene=new T.Scene(),hand=new T.BoxGeometry();
  const fx=createSpiritRitesEffects(scene,scene,hand,layout);
  const batch=scene.getObjectByName('神念 · 碎玉');
  const draw=state=>fx.update({time:2,...state});
  const positions=()=>Array.from({length:batch.count},(_,i)=>{
    const m=new T.Matrix4();
    batch.getMatrixAt(i,m);
    expect(m.elements.every(Number.isFinite)).toBe(true);
    return new T.Vector3().setFromMatrixPosition(m);
  });
  return {scene,hand,fx,batch,draw,positions};
}

it('batches contact chips at the exact spark and ward, including on a relocated island',()=>{
  const {scene,hand,fx,batch,draw,positions}=fixture();
  try{
    draw({clasp});
    scene.traverse(o=>expect(o.isPoints).toBeFalsy());
    expect(batch.isInstancedMesh).toBe(true);
    expect(batch.count).toBe(20);
    expect(positions().filter(v=>v.distanceTo(spark)<3)).toHaveLength(8);
    draw({clasp:{...clasp,progress:.9,pulseAge:.8}});
    expect(batch.count).toBe(0);
    draw({bloodTide});
    expect(batch.count).toBe(12);
    for(const p of positions()){
      const d=Math.hypot(p.x-seed.x,p.z-seed.z);
      expect(d).toBeGreaterThan(seed.radius);
      expect(d).toBeLessThan(seed.radius+1.3);
    }
    draw({});
    expect(batch.visible).toBe(false);
    expect(batch.count).toBe(0);
  }finally{fx.dispose();hand.dispose();}
});

it('suppresses motion accents and releases the batch without destroying the shared hand',()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  try{
    const {scene,hand,fx,batch,draw}=fixture();
    const dispose=[batch,batch.geometry,batch.material,hand].map(o=>vi.spyOn(o,'dispose'));
    try{
      draw({clasp});expect(batch.visible).toBe(false);
      draw({bloodTide});expect(batch.visible).toBe(false);
      expect(scene.getObjectByName('金种 · 凝印护罩').visible).toBe(true);
    }finally{fx.dispose();}
    expect(dispose.map(spy=>spy.mock.calls.length)).toEqual([1,1,1,0]);
    expect(scene.children).toHaveLength(0);
    hand.dispose();
  }finally{vi.unstubAllGlobals();}
});
