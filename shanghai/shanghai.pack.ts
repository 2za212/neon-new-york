import {towerGlass} from './tower-glass.ts';
import {arcadeAtlas} from './arcade-texture.ts';
import airLods from './city-air-lods.json';
import {cityShelter} from './city-shelter.ts';
import shopRuns from './street-type.json';
import glyphMask from './roof-letters.json';
import type {TextureAsset} from '@forgeax/engine/types';
function roofLetters():TextureAsset{
 const data=new Uint8Array(4096*1536*4),source=atob(glyphMask);
 for(let i=0;i<source.length*8;i++){
  const v=source.charCodeAt(i>>3)&(1<<(i&7))?255:0;
  const k=i*4;
  data[k]=data[k+1]=data[k+2]=v;data[k+3]=255;
 }
 // The same sampler serves the original city lettering below the roof strip.
 const packed=atob(shopRuns);
 let pixel=0;
 for(let i=0;i<packed.length;i+=3){
  const count=packed.charCodeAt(i),rgb=(packed.charCodeAt(i+1)<<8)|packed.charCodeAt(i+2);
  for(let n=0;n<count;n++,pixel++){
   const k=(pixel%3840+(288+Math.floor(pixel/3840))*4096)*4;
   data[k]=(rgb>>11)*255/31;data[k+1]=((rgb>>5)&63)*255/63;data[k+2]=(rgb&31)*255/31;data[k+3]=255;
  }
 }
 towerGlass(data);
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width:4096,height:1536}},mips:{kind:'generate'},data};
}
import overlayAssets from './overlay-assets.json';
import streetDetails from './street-detail-map.json';
import facadeRelief from './facade-relief-map.json';
import voxelFrontage from './voxel-frontage-map.json';
import {definePack,definePackageId} from '@forgeax/engine/pack/source';
import {ok} from '@forgeax/engine/types';
import {tenantRelief} from './tenant-relief.ts';
import {quayIrradiance} from './quay-irradiance.ts';
import {cityNightTextures} from './city-night-light.ts';
import {cloudDeck} from './night-sky.ts';
import {citySkyId} from './city-sky-asset.ts';
import {skyWeather} from './sky-weather.ts';
import {cityFog} from './cel-fog.ts';
import {bladeCelId,bladeCelKey,bladeCelMaterial,residentCelId,residentCelKey,residentCelMaterial} from './cel-actors.ts';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {packageId} from './surfaces.ts';
import {Materials,withClipping} from '@forgeax/engine/render';
import {surfaceRefs} from './surfaces.ts';
import walkable from './walkable.json';
import {dependencies} from './asset-ids.ts';
import {actorDependencies} from './transferred/assets-ids.ts';
import {transferredMaterialDependencies} from './transferred/material-contract.ts';
const spiritParameters=[{name:'spiritPulse',type:'vec4'},{name:'spiritStrength',type:'f32'}] as const;
const spiritValues={spiritPulse:[0,0,0,0] as [number,number,number,number],spiritStrength:0};
const spellSurface=(surfaceModule:string)=>Materials.standard({surfaceModule,parameters:[],values:{},queue:3050,
 renderState:{cullMode:'none',depthWriteEnabled:false,blend:{color:{srcFactor:'one',dstFactor:'one'},alpha:{srcFactor:'zero',dstFactor:'one'}}}});
const fixturesParameter={name:'cityFixtures',type:'texture'} as const;
const spillParameter={name:'citySpill',type:'texture'} as const;
const motionParameter={name:'cityLightMotion',type:'f32'} as const;
const nightMotion={cityLightMotion:1};
const keyParameter={name:'skyWeather',type:'vec4'} as const;
const airParameter={name:'airGlow',type:'texture'} as const;
const cloudParameter={name:'cloudPattern',type:'texture'} as const;
function nightTexture(key:string){return AssetGuid.format(AssetGuid.derive(packageId,'texture/'+key));}
const roomFixtures=nightTexture('night-fixtures'),streetSpill=nightTexture('night-spill');
const airGlow=nightTexture('air-glow'),cloudPattern=nightTexture('cloud-pattern');
const fogParameters=[{name:'celFog',type:'vec4'},{name:'celFogPlane',type:'vec4'},{name:'celFogMax',type:'f32'}] as const;
const fogValues={celFog:[...cityFog.color,cityFog.density] as [number,number,number,number],celFogPlane:[0,0,0,0] as [number,number,number,number],celFogMax:cityFog.maxOpacity};
const facades=Materials.standard({surfaceModule:'shanghai::facades',parameters:[{name:'arcadeAtlas',type:'texture'},{name:'cityShelter',type:'texture'},{name:'quayLight',type:'texture'},{name:'tenantRelief',type:'texture'},fixturesParameter,spillParameter,motionParameter,keyParameter,airParameter,...fogParameters,...spiritParameters],values:{arcadeAtlas:nightTexture('arcade-atlas'),cityShelter:nightTexture('city-shelter'),...nightMotion,...spiritValues,...fogValues,skyWeather,airGlow,cityFixtures:roomFixtures,citySpill:streetSpill,quayLight:AssetGuid.format(AssetGuid.derive(packageId,'texture/quay-light')),tenantRelief:AssetGuid.format(AssetGuid.derive(packageId,'texture/tenant-relief'))}});
const districtTrim=Materials.standard({surfaceModule:'shanghai::district_trim',parameters:[{name:'arcadeAtlas',type:'texture'},{name:'cityShelter',type:'texture'},{name:'roofLetters',type:'texture'},{name:'quayLight',type:'texture'},{name:'tenantRelief',type:'texture'},spillParameter,motionParameter,keyParameter,...fogParameters],values:{arcadeAtlas:nightTexture('arcade-atlas'),cityShelter:nightTexture('city-shelter'),roofLetters:nightTexture('roof-letters'),...nightMotion,...fogValues,skyWeather,citySpill:streetSpill,quayLight:AssetGuid.format(AssetGuid.derive(packageId,'texture/quay-light')),tenantRelief:AssetGuid.format(AssetGuid.derive(packageId,'texture/tenant-relief'))}});
// No opacity mask, displacement or vertex animation on these surfaces.
// Share the ordinary depth-only caster without compiling the colour path.
function solidCaster(source:typeof facades){
 const [forward,...remaining]=source.passes!;
 const passes=remaining.map(pass=>pass.name==='shadow-caster'
  ?{...pass,program:{...pass.program,moduleSlots:{surface:'forgeax_material::default_standard_surface'}}}
  :pass);
 return {...source,passes:[forward,...passes] as NonNullable<typeof facades.passes>};
}
const buildingMaterial=solidCaster(facades);
export default definePack({schemaVersion:'2.0.0',plugins:true,packageId:definePackageId('8f477248-b669-4a9c-ada8-bfb5a49ecd32'),build:()=>{const night=cityNightTextures();return ok({
 'texture/arcade-atlas':arcadeAtlas(),
 'texture/city-shelter':cityShelter(),
 'texture/night-fixtures':night.fixtures,
 'texture/night-spill':night.spill,
 'texture/air-glow':night.haze,
 'texture/cloud-pattern':cloudDeck(),
 'texture/quay-light':quayIrradiance(),
 'texture/roof-letters':roofLetters(),
 'texture/tenant-relief':tenantRelief(),
 'material/realm-spell':spellSurface('shanghai::realm_spell'),
 'material/flight-flow':spellSurface('shanghai::flight_flow'),
 'material/spirit-scan':spellSurface('shanghai::spirit_scan'),
 'material/walkable':solidCaster(Materials.standard({surfaceModule:'shanghai::walkable',parameters:[...spiritParameters,spillParameter,motionParameter],values:{...nightMotion,...spiritValues,citySpill:streetSpill}})),
 'material/residence':solidCaster(Materials.standard({surfaceModule:'shanghai::residence',parameters:spiritParameters,values:spiritValues})),
 'material/facades':buildingMaterial,
 'material/district-trim':solidCaster(districtTrim),
 'material/street-cast':solidCaster(Materials.standard({
  surfaceModule:'shanghai::street_cast',
  parameters:[{name:'arcadeAtlas',type:'texture'},{name:'quayLight',type:'texture'},motionParameter,keyParameter,...fogParameters],
  values:{arcadeAtlas:nightTexture('arcade-atlas'),quayLight:nightTexture('quay-light'),...nightMotion,skyWeather,...fogValues}
 })),
 [residentCelKey]:residentCelMaterial(),
 [bladeCelKey]:bladeCelMaterial(),
'material/river':Materials.standard({surfaceModule:'shanghai::river',parameters:[...spiritParameters,spillParameter,motionParameter,keyParameter,airParameter,cloudParameter,...fogParameters,{name:'reducedWater',type:'f32'}],values:{...nightMotion,...spiritValues,...fogValues,skyWeather,airGlow,cloudPattern,citySpill:streetSpill,reducedWater:0},queue:3000,renderState:{fog:false,depthWriteEnabled:false,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}}),
'material/sky':Materials.standard({surfaceModule:'shanghai::sky',parameters:[keyParameter,airParameter,cloudParameter,motionParameter],
 values:{...nightMotion,skyWeather,airGlow,cloudPattern},queue:2900,
 renderState:{cullMode:'none',depthWriteEnabled:false,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}}),
// Do not let the mirrored foundations rise above the river and occlude the actual street.
'material/reflection':withClipping(Materials.standard({surfaceModule:'shanghai::reflection',parameters:[fixturesParameter,motionParameter,keyParameter,...fogParameters],values:{...nightMotion,...fogValues,skyWeather,cityFixtures:roomFixtures},renderState:{cullMode:'none'}}),{planes:[[0,-1,0,-1.025]]}),
'plugin/world':{kind:'plugin',module:{specifier:'./runtime.ts',export:'city'},config:{assets:[...[overlayAssets.material,...Object.values(overlayAssets.meshes)].map(id=>({$asset:id})),...[...streetDetails,...facadeRelief,...voxelFrontage].map(t=>({$asset:t.guid})),...Object.values(airLods.districts).map(t=>({$asset:t.guid})),...dependencies,...actorDependencies,...transferredMaterialDependencies.map(id=>({$asset:id})),...surfaceRefs,{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/realm-spell'))},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/flight-flow'))},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/spirit-scan'))},...walkable.map(m=>({$asset:m.guid})),{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/walkable'))},{$asset:'01a23f75-b244-7207-9fc4-1d350f0ab252'},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/residence'))},{$asset:'01a23725-30e7-788a-aed8-6661d176667e'},{$asset:AssetGuid.format(residentCelId)},{$asset:AssetGuid.format(bladeCelId)},{\u0024asset:AssetGuid.format(citySkyId)},{\u0024asset:'01a23710-ae55-7fd8-9410-dd167c95b0fe'}]}},
 'plugin/frontend':{kind:'plugin',module:{specifier:'./runtime.ts',export:'frontend'},config:{}}
});}});
