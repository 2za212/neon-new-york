import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {actorAssets,actorGLTFPaths,actorDependencies,actorTexturePaths} from '../assets-ids.ts';

const folder=fileURLToPath(new URL('../actors/',import.meta.url));
function source(file:string){
 const bytes=fs.readFileSync(path.join(folder,file+'.glb')),jsonLength=bytes.readUInt32LE(12);
 const json=JSON.parse(bytes.subarray(20,20+jsonLength).toString()),bin=bytes.subarray(28+jsonLength);
 function values(index:number){
  const accessor=json.accessors[index],view=json.bufferViews[accessor.bufferView],components=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4} as Record<string,number>)[accessor.type]!;
  expect(accessor.componentType).toBe(5126);
  const start=(view.byteOffset??0)+(accessor.byteOffset??0),result:number[]=[];
  for(let offset=0;offset<accessor.count*components;offset++)result.push(bin.readFloatLE(start+offset*4));
  return {values:result,components};
 }
 return {json,values};
}
describe('native actor author-source closure',()=>{
 it('uses the Shanghai resident topology for combat, with the original UE player fit and socket skeleton',()=>{
  const player=source('player').json,resident=source('../../actors/resident').json;
  const mesh=(model:typeof player)=>model.meshes[0].primitives[0];
  const positions=(model:typeof player)=>model.accessors[mesh(model).attributes.POSITION];
  expect(positions(player).count).toBe(positions(resident).count);
  expect(player.accessors[mesh(player).indices].count).toBe(resident.accessors[mesh(resident).indices].count);
  expect(positions(player).count).toBeLessThan(100000);
  expect(positions(player).min[1]).toBeCloseTo(.00250002742,8);
  expect(positions(player).max[1]).toBeCloseTo(1.59749842,7);
  const jointNames=(model:typeof player)=>model.skins[0].joints.map((index:number)=>model.nodes[index].name);
  expect(jointNames(player)).toEqual(jointNames(resident));expect(jointNames(player)).toContain('hand_r');
 });
 it('keeps all 52 player and 46 enemy motion clips with real changing joint keys',()=>{
  let count=0;
  for(const [file,asset]of Object.entries(actorAssets)){
   const {json,values}=source(file);expect(json.animations?.length??0).toBe(asset.clips.length);
   for(const animation of json.animations??[]){
    let changing=false;
    for(const channel of animation.channels){
     const node=json.nodes[channel.target.node];expect(node.name).toBeTruthy();
     if(node.name==='root'&&channel.target.path==='translation')continue;
     const output=values(animation.samplers[channel.sampler].output);
     if(output.values.some((value,index)=>Math.abs(value-output.values[index%output.components]!)>1e-7))changing=true;
    }
    expect(changing,`${file}/${animation.name} must move a joint`).toBe(true);count++;
   }
  }
  expect(actorAssets.player.clips).toHaveLength(52);expect(count).toBe(98);
 });
 it('uses a single player mesh and official Meta identities for every indexed subasset',()=>{
  const player=source('player').json;expect(player.meshes).toHaveLength(1);expect(player.skins[0].joints).toHaveLength(80);
  const refs=new Set(actorDependencies.map(reference=>reference.$asset));
  for(const [file,asset]of Object.entries(actorAssets)){
   const meta=JSON.parse(fs.readFileSync(path.join(folder,file+'.glb.meta.json'),'utf8'));
   expect(meta.importer).toBe('gltf');const guids=new Set(meta.subAssets.map((entry:{guid:string})=>entry.guid));
   expect(guids.has(asset.scene)).toBe(true);for(const clip of asset.clips){expect(guids.has(clip.guid)).toBe(true);expect(refs.has(clip.guid)).toBe(true);}
  }
  expect(Object.keys(actorGLTFPaths).filter(key=>key.startsWith('ue-rapier/move-'))).toHaveLength(16);
  expect(Object.keys(actorTexturePaths)).toHaveLength(15);
  for(const [file,space]of [['finish-color.png','srgb'],['finish-emission.png','srgb'],['finish-normal.png','linear'],['finish-orm.png','linear']]){
   const meta=JSON.parse(fs.readFileSync(path.join(folder,'fulton',file+'.meta.json'),'utf8'));
   expect(meta.importSettings.colorSpace).toBe(space);expect(actorTexturePaths['city-surfaces/fulton/'+file as keyof typeof actorTexturePaths]).toBe(meta.subAssets[0].guid);
  }
 });
});
