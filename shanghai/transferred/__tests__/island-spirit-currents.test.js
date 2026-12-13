import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

it('draws eight sparse currents in two jade batches, clears the mask and releases the shared cube',async()=>{
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  const media={matches:false};
  vi.stubGlobal('matchMedia',()=>media);
  let boss;
  const dispose=vi.fn();
  try{
    boss=await loadCaveSpiritAvatar();
    const layers=boss.group.children.filter(n=>n.name.startsWith('灵识流尘'));
    expect(layers).toHaveLength(2);
    expect(boss.group.children.some(n=>n.isPoints)).toBe(false);
    expect(layers[0].geometry).toBe(layers[1].geometry);
    layers[0].geometry.addEventListener('dispose',dispose);
    for(const mesh of layers){
      expect(mesh.material.userData.effectFamily).toBe('island-jade');
      expect(mesh.instanceMatrix.count).toBe(72);
      mesh.addEventListener('dispose',dispose);
      mesh.material.addEventListener('dispose',dispose);
    }
    const state={phase:'windup',skill:'orb',progress:.68,sequence:1,hitSerial:0,flash:0};
    const total=()=>layers.reduce((n,m)=>n+m.count,0);
    const maxLength=()=>{
      const eyes=boss.getSocket('eyes').sub(boss.group.position);
      const matrix=new T.Matrix4(),p=new T.Vector3(),s=new T.Vector3();
      let max=0;
      for(const mesh of layers)for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        p.setFromMatrixPosition(matrix);s.setFromMatrixScale(matrix);
        expect(Math.hypot(p.x-eyes.x,p.y-eyes.y)).toBeGreaterThan(9);
        expect(s.z).toBeLessThan(.17);
        expect(s.x+s.y).toBeLessThan(s.z);
        max=Math.max(max,s.z);
      }
      return max;
    };
    boss.update(.01,{phase:'forming',progress:0});
    expect(total()).toBe(0);
    boss.update(.05,state);
    expect(total()).toBeGreaterThan(78);
    const span=maxLength(),first=layers[0].instanceMatrix.array[12];
    boss.update(.15,state);
    expect(layers[0].instanceMatrix.array[12]).not.toBe(first);
    media.matches=true;
    boss.update(.016,state);expect(total()).toBe(0);
    media.matches=false;
    boss.update(.016,state);
    boss.update(.26,{phase:'dying',duration:1.6,progress:.18});
    expect(maxLength()).toBeLessThan(span*.65);
    boss.update(.25,{phase:'dying',duration:1.6,progress:.34});
    expect(layers.every(n=>!n.visible&&!n.count)).toBe(true);
  }finally{boss?.dispose();restore();actors.dispose?.();vi.unstubAllGlobals();}
  expect(dispose).toHaveBeenCalledTimes(5);
});
