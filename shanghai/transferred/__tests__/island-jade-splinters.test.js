import * as T from 'three';
import {expect,it} from 'vitest';
import {createIslandFracture} from '../legacy/enemy-system/island-fracture.js';

function contact(kind,angle=0,amount=16){
  const root=new T.Group(),core=new T.Vector3(0,16,-47);
  const fx=createIslandFracture(root,null,{glow:()=>new T.Object3D(),show(){}});
  const orientation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle);
  const shot={type:kind,key:'one',from:{x:0,y:16,z:8},orientation,hit:true};
  const state={hitSerial:1,lastBossHit:{kind,at:0,amount,key:shot.key},arts:[shot],orbs:[],targets:[]};
  return (time,reduced=false)=>{
    fx.draw(time,{...state,time},{core},shot.from,reduced);
    const cells=[];
    for(const mesh of root.children){
      const ink=mesh.name.split(' · ').at(-1);
      for(let i=0;i<mesh.count;i++){
        const matrix=new T.Matrix4();
        mesh.getMatrixAt(i,matrix);
        const {x,y,z}=new T.Vector3().setFromMatrixPosition(matrix).sub(core);
        const scale=new T.Vector3().setFromMatrixScale(matrix);
        cells.push({ink,x,y,z,scale});
      }
    }
    return cells;
  };
}

const span=(cells,axis)=>Math.max(...cells.map(c=>c[axis]))-Math.min(...cells.map(c=>c[axis]));

it('peels from the struck face in the plane of the actual blade, then falls',()=>{
  const horizontal=contact('water'),vertical=contact('water',Math.PI/2);
  const first=horizontal(0);
  expect(first.length).toBeGreaterThan(0);
  expect(first.every(c=>c.z>1.7&&Math.hypot(c.x,c.y)<1.2)).toBe(true);
  const a=horizontal(.15),b=vertical(.15);
  expect(span(a,'x')).toBeGreaterThan(span(a,'y')*3);
  expect(span(b,'y')).toBeGreaterThan(span(b,'x')*3);
  const falling=horizontal(.48);
  expect(falling.length).toBeGreaterThan(0);
  expect(Math.max(...falling.map(c=>c.y))).toBeLessThan(-1);
  expect(horizontal(.91)).toHaveLength(0);
});

it.each([['water','ice'],['fire','red'],['frost','ice'],['lightning','white']])(
  'keeps %s as an accent on thin jade, with at most one gold inclusion',(kind,accent)=>{
    const draw=contact(kind),cells=draw(.13);
    const inks=cells.map(c=>c.ink);
    expect(inks).toEqual(expect.arrayContaining(['ink','jade','mint',accent]));
    expect(inks.filter(i=>i===accent).length).toBeLessThan(cells.length*.1);
    expect(inks.filter(i=>i==='amber').length).toBeLessThanOrEqual(1);
    expect(cells.every(c=>['ink','jade','green','mint','amber',accent].includes(c.ink))).toBe(true);
    expect(cells.every(c=>c.scale.x<.6&&c.scale.z<.24)).toBe(true);
    const reduced=draw(.13,true);
    expect(reduced.length).toBeGreaterThan(0);
    expect(reduced.length).toBeLessThan(cells.length/2);
    expect(span(reduced,'z')).toBeLessThan(span(cells,'z'));
  });

it('limits small contacts in a flurry and reserves the gold edge for a heavy strike',()=>{
  const light=contact('fire',.3,3)(.105),heavy=contact('fire',.3,17)(.105);
  expect(light.length).toBeLessThan(heavy.length/2);
  expect(light.some(c=>c.ink==='amber')).toBe(false);
  expect(heavy.some(c=>c.ink==='amber')).toBe(true);
  expect(span(light,'x')).toBeLessThan(span(heavy,'x'));
});
