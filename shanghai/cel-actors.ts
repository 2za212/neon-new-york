import {AssetGuid} from '@forgeax/engine/pack/guid';
import {Materials} from '@forgeax/engine/render';
import type {MaterialAsset} from '@forgeax/engine/types';
import residentMeta from './actors/resident.glb.meta.json';
import {packageId} from './surfaces.ts';

export const residentCelKey='material/resident-cel';
export const bladeCelKey='material/blade-cel';
export const residentCelId=AssetGuid.derive(packageId,residentCelKey);
export const bladeCelId=AssetGuid.derive(packageId,bladeCelKey);

function celForward(base:MaterialAsset,module:string,skinned=false):MaterialAsset {
 if(!base.passes)throw Error('Missing Standard material passes');
 const [forward,...rest]=base.passes;
 const program={...forward.program,module};
 delete program.moduleSlots;
 return {...base,parameters:[...(base.parameters??[]),{name:'celHighlightGain',type:'f32'}],
  values:{...base.values,celHighlightGain:1.15},passes:[
  {...forward,program},
  ...rest.map(pass=>skinned&&pass.name==='deferred'
   ?{...pass,program:{...pass.program,module:'forgeax_material::pbr-skin'}}
   :pass),
 ]};
}

export function residentCelMaterial(){
 const palette=residentMeta.subAssets.find(asset=>asset.kind==='texture'&&asset.sourceIndex===0)!.guid;
 const sampler=residentMeta.subAssets.find(asset=>asset.kind==='sampler'&&asset.sourceIndex===0)!.guid;
 const base=Materials.standard({baseColor:[1,1,1,1],baseColorTexture:{texture:palette,sampler},
  metallic:0,roughness:.839215755,specular:.0588235334,specularColor:[1,1,1]});
 return celForward(base,'shanghai::resident_cel',true);
}

export function bladeCelMaterial(){
 const base=Materials.standard({baseColor:[0,.784986019,.96875,1],metallic:0,roughness:.5});
 return celForward(base,'shanghai::blade_cel');
}
