import type {TextureAsset} from '@forgeax/engine/types';
import {facadeSamples} from './tenant-relief-samples.ts';
import {paintShopWindows} from './shop-windows.ts';
// Preserve the authored CC0 module samples, including the emissive mask.
export function tenantRelief():TextureAsset {
 const data=new Uint8Array(512*256*4),runs=atob(facadeSamples);
 const palette=['#67615e','#353438','#39464e','#6d7470','#556866','#bd8957','#779b99','#5d8075','#4c6c77','#9e7282','#72847a','#8b7163'].map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 let offset=0;
 for(let i=0;i<runs.length;i+=2){const count=runs.charCodeAt(i),v=runs.charCodeAt(i+1),m=v>>4,relief=(v%16)*.064+.32;for(let j=0;j<count;j++){for(let k=0;k<3;k++)data[offset++]=Math.min(255,Math.round(palette[m]![k]!*relief));data[offset++]=m===8?255:m===5?148:0;}}
 if(offset!==512*128*4)throw Error('Facade sample length mismatch');
 paintShopWindows(data);
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width:512,height:256}},mips:{kind:'generate'},data};
}

