import type {TextureAsset} from '@forgeax/engine/types';
import field from './quay-irradiance.json';

export function quayIrradiance():TextureAsset {
 const {width,height}=field;
 const data=new Uint8Array(width*height*4);
 const bytes=Uint8Array.from(atob(field.spans),ch=>ch.charCodeAt(0));
 const table=new DataView(bytes.buffer);
 for(let pos=0;pos<bytes.length;){
  const first=table.getUint32(pos,true),count=table.getUint16(pos+4,true);pos+=6;
  for(let i=first;i<first+count;i++){
   data.set(bytes.subarray(pos,pos+3),i*4);pos+=3;
  }
 }
 // Alpha carries the original opening-hours field. A back lane receives less spill than a market.
 const use=atob(field.district.activity),dw=field.district.width,dh=field.district.height;
 for(let y=0;y<height;y++){
  const z=(y+.5)*2550/height-1140,iz=Math.floor((z+860)*dh/2060);
  for(let x=0;x<width;x++){
   const wx=(x+.5)*3840/width-1920,ix=Math.floor((wx+1450)*dw/2900);
   data[(y*width+x)*4+3]=(ix>=0&&ix<dw&&iz>=0&&iz<dh)?use.charCodeAt(iz*dw+ix):120;
  }
 }
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width,height}},mips:{kind:'none'},data};
}

