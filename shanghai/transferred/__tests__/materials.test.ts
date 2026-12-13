import {describe,it,expect,vi} from 'vitest';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetHandle,MaterialValue} from '@forgeax/engine/types';
import type {LegacyMaterial,LegacyNode,ShaderContext} from '../bridge.ts';
import {transferredMaterialBases} from '../material-contract.ts';
import {createTransferredMaterials} from '../materials.ts';

const ok=<T,>(value:T)=>({ok:true as const,value,unwrap:()=>value});
function fixture(failLoad=0){
 let serial=1,attempts=0;const live=new Set<number>(),released:number[]=[],updates=new Map<number,Record<string,unknown>>();
 const failure=Error('native-material-basis-unavailable');
 const assets={
  load:vi.fn(async()=>{
   if(++attempts===failLoad)return {ok:false as const,error:failure,unwrap:()=>{throw failure;}};
   const handle=serial++;live.add(handle);return ok(handle);
  }),
  copy:vi.fn((basis:number)=>{if(!live.has(basis))throw Error('Copying a released basis');const handle=serial++;live.add(handle);return ok(handle);}),
  update:vi.fn((handle:number,patch:{values:Record<string,unknown>})=>{if(!live.has(handle))throw Error('Updating a released material');updates.set(handle,patch.values);return ok(undefined);}),
  release:vi.fn((handle:number)=>{if(!live.delete(handle))throw Error('Material released twice: '+handle);released.push(handle);return ok(undefined);}),
 };
 return {assets:assets as unknown as AssetRegistry,raw:assets,live,released,updates,failure};
}
const node={matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}} satisfies LegacyNode;
const context=(assets:AssetRegistry,resolveTexture:ShaderContext['resolveTexture']=()=>{throw Error('Unexpected texture lookup');}):ShaderContext=>({geometryMode:'standard',assets,resolveTexture});
const shader=(uuid='shared-authored-shader'):LegacyMaterial=>({uuid,isShaderMaterial:true,uniforms:{time:{value:1}},vertexShader:'void main(){}',fragmentShader:'void main(){}'});

describe('transferred native material ownership',()=>{
 it('shares a shader handle across two bridge leases and releases only its last user',async()=>{
  const f=fixture(),scope=await createTransferredMaterials(f.assets),material=shader();
  const first=scope.resolveShaderMaterial(material,node,context(f.assets))!;
  const second=scope.resolveShaderMaterial(material,node,context(f.assets))!;
  expect(first).not.toBe(second);expect(first.handle).toBe(second.handle);expect(first.owned).toBe(false);
  expect(f.raw.copy).toHaveBeenCalledTimes(1);expect(scope.inspect().bindings).toBe(1);
  first.dispose!();first.dispose!();expect(f.released).toEqual([]);expect(f.live.has(second.handle)).toBe(true);
  material.uniforms!.time!.value=2;second.update!(material,node);
  expect(f.updates.get(second.handle)!.p0).toEqual([2,0,1,0]);
  second.dispose!();second.dispose!();expect(f.released).toEqual([first.handle]);expect(scope.inspect().bindings).toBe(0);
  const replacement=scope.resolveShaderMaterial(material,node,context(f.assets))!;
  expect(replacement.handle).not.toBe(first.handle);expect(f.raw.copy).toHaveBeenCalledTimes(2);
  scope.dispose();scope.dispose();replacement.dispose!();replacement.dispose!();
  expect(f.live.size).toBe(0);expect(f.released).toHaveLength(transferredMaterialBases.length+2);
  expect(new Set(f.released).size).toBe(transferredMaterialBases.length+2);expect(f.released.filter(handle=>handle===replacement.handle)).toHaveLength(1);
  expect(()=>scope.resolveShaderMaterial(material,node,context(f.assets))).toThrow('disposed');
 });

 it.each(transferredMaterialBases.map((_,index)=>index+1))('releases all previously loaded bases when preload %i fails',async failedLoad=>{
  const f=fixture(failedLoad);await expect(createTransferredMaterials(f.assets)).rejects.toBe(f.failure);
  expect(f.released).toHaveLength(failedLoad-1);expect(new Set(f.released).size).toBe(failedLoad-1);
  expect(f.live.size).toBe(0);expect(f.raw.copy).not.toHaveBeenCalled();expect(f.raw.update).not.toHaveBeenCalled();
 });

 it('keeps the same authored shader on distinct rigid and skinned basis handles',async()=>{
  const f=fixture(),scope=await createTransferredMaterials(f.assets),material=shader('shared-rigid-skin');
  const rigid=scope.resolveShaderMaterial(material,node,context(f.assets))!;
  const skinNode:LegacyNode={...node,isSkinnedMesh:true};
  const skinned=scope.resolveShaderMaterial(material,skinNode,context(f.assets))!;
  expect(skinned.handle).not.toBe(rigid.handle);expect(scope.inspect().bindings).toBe(2);
  expect(f.raw.copy.mock.calls.map(([basis])=>basis)).toEqual([1,4]);
  rigid.dispose!();expect(f.live.has(skinned.handle)).toBe(true);skinned.dispose!();
  scope.dispose();expect(f.live.size).toBe(0);expect(new Set(f.released).size).toBe(transferredMaterialBases.length+2);
 });

 it('keeps numeric u.wave out of the native texture resolver while binding real maps',async()=>{
  const f=fixture(),scope=await createTransferredMaterials(f.assets),map={userData:{nativeTextureHandle:501}},waveMap={userData:{nativeTextureHandle:502}};
  const resolveTexture=vi.fn((texture:unknown):MaterialValue=>{
   if(texture!==map&&texture!==waveMap)throw Error('A numeric wave reached texture resolution');
   return {texture:(texture===map?501:502) as AssetHandle<'texture'>};
  });
  try{
   for(const wave of [0,.7,-1,Number.NaN]){
    const material:LegacyMaterial={...shader('numeric-wave'),uniforms:{map:{value:map},wave:{value:wave},age:{value:.2}}};
    const binding=scope.resolveShaderMaterial(material,node,context(f.assets,resolveTexture))!;
    expect(f.updates.get(binding.handle)!.mainTexture).toEqual({texture:501});
    expect(f.updates.get(binding.handle)).not.toHaveProperty('detailTexture');binding.dispose!();
   }
   expect(resolveTexture.mock.calls.map(([texture])=>texture)).toEqual([map,map,map,map]);
   const material:LegacyMaterial={...shader('texture-wave'),uniforms:{map:{value:map},wave:{value:waveMap}}};
   const binding=scope.resolveShaderMaterial(material,node,context(f.assets,resolveTexture))!;
   expect(f.updates.get(binding.handle)!.detailTexture).toEqual({texture:502});binding.dispose!();
  }finally{scope.dispose();}
  expect(f.live.size).toBe(0);
 });
});
