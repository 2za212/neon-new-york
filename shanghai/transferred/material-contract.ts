import {AssetGuid} from '@forgeax/engine/pack/guid';
import {definePackageId} from '@forgeax/engine/pack/source';
export const transferredMaterialPackage=definePackageId('78e53be8-a7f2-4ea2-a2f9-269b9d69210d');
export const transferredSurface='shanghai_transferred::surface';
export const transferredParameters=[
 {name:'tint',type:'vec4'},{name:'other',type:'vec4'},{name:'highlight',type:'vec4'},
 {name:'p0',type:'vec4'},{name:'p1',type:'vec4'},{name:'p2',type:'vec4'},{name:'p3',type:'vec4'},
 {name:'waveA',type:'vec4'},{name:'waveB',type:'vec4'},{name:'anchorA',type:'vec4'},{name:'anchorB',type:'vec4'},
 {name:'uvTransform',type:'vec4'},{name:'mode',type:'f32'},
 {name:'mainTexture',type:'texture'},{name:'detailTexture',type:'texture'},
] as const;
export const transferredMaterialId=(name:string)=>AssetGuid.derive(transferredMaterialPackage,'material/'+name);
export const transferredMaterialBases=['island-stone','alpha','additive','background','skinned-alpha','mist-screen','mist-rigid','mist-skin'] as const;
export const transferredMaterialDependencies=transferredMaterialBases.map(name=>AssetGuid.format(transferredMaterialId(name)));
