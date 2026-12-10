import {definePack,definePackageId} from '@forgeax/engine/pack/source';
import {AssetGuid} from '@forgeax/engine/pack/guid';
import {Materials} from '@forgeax/engine/render';
import {ok} from '@forgeax/engine/types';
import type {TextureAsset} from '@forgeax/engine/types';
import {transferredMaterialPackage,transferredParameters,transferredSurface} from './material-contract.ts';
const white=AssetGuid.format(AssetGuid.derive(transferredMaterialPackage,'texture/white'));
const values={tint:[1,1,1,1],other:[.1,.5,.6,1],highlight:[1,1,1,1],p0:[0,0,1,0],p1:[1,1,0,Math.PI],p2:[0,0,0,0],p3:[1,1,0,0],waveA:[0,1,0,0],waveB:[1,-1,0,0],anchorA:[0,0,0,0],anchorB:[0,0,1,0],uvTransform:[0,0,1,1],mode:0,mainTexture:white,detailTexture:white};
const surface=(additive=false,background=false)=>Materials.standard({surfaceModule:transferredSurface,parameters:transferredParameters,values:values as any,queue:background?900:3050,
 renderState:{cullMode:'none',depthWriteEnabled:false,blend:additive?{color:{srcFactor:'src-alpha',dstFactor:'one'},alpha:{srcFactor:'zero',dstFactor:'one'}}:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}});
export default definePack({schemaVersion:'2.0.0',packageId:definePackageId(transferredMaterialPackage),build:()=>ok({
 'texture/white':{kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width:1,height:1}},mips:{kind:'generate'},data:new Uint8Array([255,255,255,255])} satisfies TextureAsset,
 'material/alpha':surface(),'material/additive':surface(true),'material/background':surface(false,true),
})});
