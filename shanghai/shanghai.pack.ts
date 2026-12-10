import overlayAssets from './overlay-assets.json';
import streetDetails from './street-detail-map.json';
import facadeRelief from './facade-relief-map.json';
import voxelFrontage from './voxel-frontage-map.json';
import {definePack,definePackageId} from '@forgeax/engine/pack/source';
import {ok} from '@forgeax/engine/types';
import {tenantRelief} from './tenant-relief.ts';
import {quayIrradiance} from './quay-irradiance.ts';
import {cityNightTextures} from './city-night-light.ts';
import {cloudDeck,nightSky} from './night-sky.ts';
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
const keyParameter={name:'skyWeather',type:'vec4'} as const;
const airParameter={name:'airGlow',type:'texture'} as const;
const cloudParameter={name:'cloudPattern',type:'texture'} as const;
function nightTexture(key:string){return AssetGuid.format(AssetGuid.derive(packageId,'texture/'+key));}
const roomFixtures=nightTexture('night-fixtures'),streetSpill=nightTexture('night-spill');
const airGlow=nightTexture('air-glow'),cloudPattern=nightTexture('cloud-pattern');
const fogParameters=[{name:'celFog',type:'vec4'},{name:'celFogPlane',type:'vec4'},{name:'celFogMax',type:'f32'}] as const;
const fogValues={celFog:[...cityFog.color,cityFog.density] as [number,number,number,number],celFogPlane:[0,0,0,0] as [number,number,number,number],celFogMax:cityFog.maxOpacity};
const facades=Materials.standard({surfaceModule:'shanghai::facades',parameters:[{name:'quayLight',type:'texture'},{name:'tenantRelief',type:'texture'},fixturesParameter,spillParameter,keyParameter,airParameter,...fogParameters,...spiritParameters],values:{...spiritValues,...fogValues,skyWeather,airGlow,cityFixtures:roomFixtures,citySpill:streetSpill,quayLight:AssetGuid.format(AssetGuid.derive(packageId,'texture/quay-light')),tenantRelief:AssetGuid.format(AssetGuid.derive(packageId,'texture/tenant-relief'))}});
const [forward,...otherPasses]=facades.passes!;
const buildingMaterial={...facades,passes:[forward,...otherPasses.map(pass=>pass.name==='shadow-caster'
 ?{...pass,program:{...pass.program,moduleSlots:{surface:'forgeax_material::default_standard_surface'}}}
 :pass)] as NonNullable<typeof facades.passes>};
export default definePack({schemaVersion:'2.0.0',plugins:true,packageId:definePackageId('8f477248-b669-4a9c-ada8-bfb5a49ecd32'),build:()=>{const night=cityNightTextures();return ok({
 'texture/night-fixtures':night.fixtures,
 'texture/night-spill':night.spill,
 'texture/air-glow':night.haze,
 'texture/cloud-pattern':cloudDeck(),
 'texture/quay-light':quayIrradiance(),
 'texture/tenant-relief':tenantRelief(),
 'material/realm-spell':spellSurface('shanghai::realm_spell'),
 'material/flight-flow':spellSurface('shanghai::flight_flow'),
 'material/spirit-scan':spellSurface('shanghai::spirit_scan'),
 'material/walkable':Materials.standard({surfaceModule:'shanghai::walkable',parameters:[...spiritParameters,spillParameter],values:{...spiritValues,citySpill:streetSpill}}),
 'material/residence':Materials.standard({surfaceModule:'shanghai::residence',parameters:spiritParameters,values:spiritValues}),
 'material/facades':buildingMaterial,
 [residentCelKey]:residentCelMaterial(),
 [bladeCelKey]:bladeCelMaterial(),
'material/river':Materials.standard({surfaceModule:'shanghai::river',parameters:[...spiritParameters,spillParameter,keyParameter,airParameter,cloudParameter,...fogParameters],values:{...spiritValues,...fogValues,skyWeather,airGlow,cloudPattern,citySpill:streetSpill},queue:3000,renderState:{fog:false,depthWriteEnabled:false,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}}),
'environment/night':nightSky(night.sample),
'material/sky':Materials.standard({surfaceModule:'shanghai::sky',parameters:[keyParameter,airParameter,cloudParameter],
 values:{skyWeather,airGlow,cloudPattern},queue:2900,
 renderState:{cullMode:'none',depthWriteEnabled:false,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}}),
// Do not let the mirrored foundations rise above the river and occlude the actual street.
'material/reflection':withClipping(Materials.standard({surfaceModule:'shanghai::reflection',parameters:[fixturesParameter,keyParameter,...fogParameters],values:{...fogValues,skyWeather,cityFixtures:roomFixtures},renderState:{cullMode:'none'}}),{planes:[[0,-1,0,-1.025]]}),
'plugin/world':{kind:'plugin',module:{specifier:'./runtime.ts',export:'city'},config:{assets:[...[overlayAssets.material,...Object.values(overlayAssets.meshes)].map(id=>({$asset:id})),...[...streetDetails,...facadeRelief,...voxelFrontage].map(t=>({$asset:t.guid})),...dependencies,...actorDependencies,...transferredMaterialDependencies.map(id=>({$asset:id})),...surfaceRefs,{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/realm-spell'))},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/flight-flow'))},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/spirit-scan'))},...walkable.map(m=>({$asset:m.guid})),{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/walkable'))},{$asset:'01a23f75-b244-7207-9fc4-1d350f0ab252'},{$asset:AssetGuid.format(AssetGuid.derive(packageId,'material/residence'))},{$asset:'01a23725-30e7-788a-aed8-6661d176667e'},{$asset:AssetGuid.format(residentCelId)},{$asset:AssetGuid.format(bladeCelId)},{\u0024asset:AssetGuid.format(AssetGuid.derive(packageId,'environment/night'))},{\u0024asset:'01a23710-ae55-7fd8-9410-dd167c95b0fe'}]}},
 'plugin/frontend':{kind:'plugin',module:{specifier:'./runtime.ts',export:'frontend'},config:{}}
});}});
