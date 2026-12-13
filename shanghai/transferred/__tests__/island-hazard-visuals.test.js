import * as T from 'three';
import {it,expect} from 'vitest';
import {deformTransferredGeometry} from '../deformations.ts';
import {createCaveSpiritEffects} from '../legacy/enemy-system/cave-spirit-effects.js';
import {drawSpiritCast,starPose} from '../legacy/enemy-system/island-spirit-cast.js';

const player={x:0,y:0,z:6},core=new T.Vector3(0,15,-50);
function check(test){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),fx=createCaveSpiritEffects(scene);
  const at=name=>scene.getObjectByName(name);
  const draw=state=>{
    fx.update(.016,{time:1,progress:.55,phase:'active',origin:core,player,sockets:{core},...state});
    scene.updateMatrixWorld(true);
  };
  const native=mesh=>{
    const data=deformTransferredGeometry(mesh.material,mesh.geometry,mesh,camera).attributes.position;
    return Array.from({length:data.count},(_,i)=>new T.Vector3().fromArray(data.array,3*i).applyMatrix4(mesh.matrixWorld));
  };
  try{test({draw,at,native});}finally{fx.dispose();}
}
function boxes(state){
  const list=[];
  drawSpiritCast({time:2,...state},{core},player,false,{box:(...args)=>list.push(args),once(){}});
  return list;
}
it('fits the native spirit ring between the two damage edges and clears spent wakes',()=>check(({draw,at,native})=>{
  const ring={x:0,z:0,width:.94,radius:6,key:'fire'};
  draw({rings:[ring]});
  const wave=at('涤魂潮 · 浪锋');
  const points=native(wave),r=points.map(p=>Math.hypot(p.x,p.z));
  expect(Math.max(...r)).toBeCloseTo(6+.47+.20);
  expect(Math.min(...r)).toBeCloseTo(6-.47-.20);
  expect(Math.max(...points.map(p=>p.y))).toBeLessThan(.36);
  expect(boxes({rings:[ring]}).length).toBeLessThanOrEqual(21);
  ring.passed=true;ring.radius=10;
  draw({rings:[ring]});
  expect(wave.parent.visible).toBe(false);
  expect(boxes({rings:[ring]})).toEqual([]);
}));

it('shares the exact impact sockets between a pillar warning, its rise and its fading remnant',()=>{
  const mark={x:2,z:-4,radius:3.3,kind:'pillar',status:'warn',progress:.9};
  const {offset,z}=starPose({...mark,age:.17});
  const warning=boxes({circles:[mark]}),remnant=boxes({impacts:[{...mark,age:.97}]});
  for(const side of [-1,1]){
    const matches=p=>p[1]===mark.x+side*offset&&p[3]===z;
    expect(warning.some(matches)).toBe(true);expect(remnant.some(matches)).toBe(true);
  }
  expect(warning.every(p=>Math.hypot(p[1]-mark.x,p[3]-mark.z)<=mark.radius)).toBe(true);
  expect(remnant.every(p=>p[2]<.08)).toBe(true);
});

it('uses two deformed tide surfaces with small spindrift and leaves the face clear of lightning',()=>check(({draw,at,native})=>{
  draw({bloodTide:{seed:{x:-2,y:0,z:3,radius:3.25},stage:'rising',progress:1}});
  const far=at('血海 · 远浪'),near=at('血海 · 近浪');
  expect(far.visible).toBe(true);
  expect(Math.max(...native(far).map(p=>p.y))).toBeGreaterThan(Math.max(...native(near).map(p=>p.y)));
  expect(Math.min(...native(at('血海 · 远雷')).map(p=>Math.abs(p.x)))).toBeGreaterThan(36);
  const spray=at('血海 · 两重崩浪'),matrix=new T.Matrix4(),scale=new T.Vector3();
  for(let i=0;i<spray.count;i++){
    spray.getMatrixAt(i,matrix);
    expect(scale.setFromMatrixScale(matrix).y).toBeLessThan(.55);
  }
}));

it('reserves the foot cue for the jump window and moves guidance to the exposed ember',()=>check(({draw,at})=>{
  const point={x:4,y:1,z:-1};
  draw({surge:{stage:'wave',point,jumpNow:false}});
  const cues=at('神念 · 追种与凝印');
  expect(cues.count).toBe(0);
  draw({surge:{stage:'wave',point,jumpNow:true}});
  expect(cues.count).toBe(6);
  draw({surge:{stage:'punish',target:point}});
  expect(cues.count).toBeGreaterThan(12);
  draw({surge:null});
  expect(cues.visible).toBe(false);
}));
