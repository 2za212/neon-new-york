import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {nativeSourceFixture} from './native-session-fixture.js';
import {configureLegacyAssets} from '../legacy/native-assets.js';
import {loadCaveSpiritAvatar} from '../legacy/enemy-system/cave-spirit-avatar.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));


async function inspect(check){
  const native=nativeSourceFixture();
  const actors=createNativeActorLoader(native.world,native.assets);
  const restore=configureLegacyAssets(actors);
  let boss;
  try{
    boss=await loadCaveSpiritAvatar();

    boss.update(.05,{phase:'windup',skill:'orb',progress:.68,sequence:1,hitSerial:0,flash:0,realm:'last',realmAge:2});
    check(boss);
  }finally{boss?.dispose();restore();actors.dispose?.();}
}

const death=progress=>({phase:'dying',duration:1.6,progress,hitSerial:1,flash:1-progress});
const layers=boss=>boss.group.children.filter(n=>n.name.startsWith('法相瓦解'));
function bodyUniforms(boss){
  let uniforms;
  boss.group.traverse(n=>{if(n.isSkinnedMesh)uniforms=n.material.uniforms;});
  return uniforms;
}

it('takes the killing blow in the interrupted pose before shedding the outer shell',()=>inspect(boss=>{
  const limbs=['core','eyes','left','right'].map(name=>[name,boss.getSocket(name)]);
  boss.update(0,death(0));
  for(const [name,p] of limbs)expect(boss.getSocket(name).distanceTo(p)).toBeLessThan(.001);
  const uniforms=bodyUniforms(boss);
  boss.update(.144,death(.09));
  expect(boss.getSocket('core').z).toBeLessThan(limbs[0][1].z-1);
  expect(uniforms.uForm.value).toBe(1);
  expect(uniforms.uHeartLight.value).toBeGreaterThan(1);
  expect(layers(boss).every(n=>!n.visible&&!n.count)).toBe(true);
}));

it('sheds the shoulders and crown in a bounded set of native instances, falling away before the last frame',()=>inspect(boss=>{
  const meshes=layers(boss),body=bodyUniforms(boss);
  expect(meshes).toHaveLength(3);
  const matrix=new T.Matrix4(),point=new T.Vector3();
  const step=p=>{
    boss.update(1/30,death(p));
    const shell=new T.Box3();
    for(const n of meshes){
      expect(n.count).toBeLessThanOrEqual(n.instanceMatrix.count);
      expect(n.material.userData.effectFamily).toBe('island-jade');
      for(let i=0;i<n.count;i++){
        n.getMatrixAt(i,matrix);
        expect(matrix.elements.every(Number.isFinite)).toBe(true);
        if(n===meshes[0])shell.expandByPoint(point.setFromMatrixPosition(matrix));
      }
    }
    return shell;
  };
  for(const p of [0,.09,.16,.23,.29,.36])step(p);
  const middle=step(.46);
  expect(middle.min.x).toBeLessThan(-12);
  expect(middle.max.x).toBeGreaterThan(12);
  expect(meshes[0].count).toBeGreaterThan(20);
  expect(meshes[1].count).toBeGreaterThan(meshes[0].count);
  expect(meshes.reduce((n,m)=>n+m.count,0)).toBeLessThanOrEqual(192);
  expect(step(.74).max.y).toBeLessThan(middle.max.y-5);
  step(.949);
  expect(body.uForm.value+body.uFade.value+body.uGaze.value+body.uHeartLight.value).toBe(0);
  expect(meshes.every(n=>!n.visible&&!n.count)).toBe(true);
  boss.update(.02,{phase:'dead'});
  expect(boss.group.visible).toBe(false);
}));

it('retains the outline fade but omits moving chunks when motion is reduced',async()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  try{
    await inspect(boss=>{
      for(const p of [0,.15,.34,.52,.69,.97]){
        boss.update(.016,death(p));
        expect(layers(boss).every(n=>!n.visible&&!n.count)).toBe(true);
      }
      expect(bodyUniforms(boss).uFade.value).toBe(0);
    });
  }finally{vi.unstubAllGlobals();}
});
