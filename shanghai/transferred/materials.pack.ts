import {definePack,definePackageId} from '@forgeax/engine/pack/source';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {Materials} from '@forgeax/engine/render';
import {ok} from '@forgeax/engine/types';
import type {TextureAsset,MaterialPass} from '@forgeax/engine/types';
import {transferredMaterialPackage,transferredParameters,transferredSurface} from './material-contract.ts';
const white=AssetGuid.format(AssetGuid.derive(transferredMaterialPackage,'texture/white'));
const values={tint:[1,1,1,1],other:[.1,.5,.6,1],highlight:[1,1,1,1],p0:[0,0,1,0],p1:[1,1,0,Math.PI],p2:[0,0,0,0],p3:[1,1,0,0],waveA:[0,1,0,0],waveB:[1,-1,0,0],anchorA:[0,0,0,0],anchorB:[0,0,1,0],uvTransform:[0,0,1,1],mode:0,mainTexture:white,detailTexture:white};
const surface=(additive=false,background=false,queue=3050,screen=false)=>Materials.standard({surfaceModule:transferredSurface,parameters:transferredParameters,values:values as any,queue:background?900:queue,
 renderState:{cullMode:'none',depthCompare:screen?'always':'less-equal',depthWriteEnabled:queue===3951||queue===2000,blend:additive?{color:{srcFactor:'src-alpha',dstFactor:'one'},alpha:{srcFactor:'zero',dstFactor:'one'}}:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}});
function skinnedSurface(queue=3050){
 const base=surface(false,false,queue),[first,...rest]=base.passes!;
 const skin=(pass:MaterialPass):MaterialPass=>({...pass,
  program:pass.name==='forward'||pass.name==='deferred'?{...pass.program,module:'forgeax_material::pbr-skin'}:pass.program,
  renderState:{...pass.renderState,cullMode:'back',depthWriteEnabled:true,tags:{...(pass.renderState?.tags as Record<string,unknown>??{}),GeometryVariant:'skinned'}},
 });
 return {...base,passes:[skin(first),...rest.map(skin)] as [MaterialPass,...MaterialPass[]]};
}
export default definePack({schemaVersion:'2.0.0',packageId:definePackageId(transferredMaterialPackage),build:()=>ok({
 'texture/white':{kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width:1,height:1}},mips:{kind:'generate'},data:new Uint8Array([255,255,255,255])} satisfies TextureAsset,
 'material/island-stone':surface(false,false,2000),
 'material/alpha':surface(),'material/additive':surface(true),'material/background':surface(false,true),'material/skinned-alpha':skinnedSurface(),
 'material/mist-screen':surface(false,false,3950,true),'material/mist-rigid':surface(false,false,3951),'material/mist-skin':skinnedSurface(3951),
})});
