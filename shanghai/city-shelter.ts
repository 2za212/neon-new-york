import type {TextureAsset} from '@forgeax/engine/types';
import field from './flight-clearance.json';
import roofs from './roof-caps.json';
import {rooftopPlans as plans} from './roof-program.ts';
import fittings from './city-light-fixtures.json';
import {localCitySpill} from './city-light-style.ts';
import {moonDirection} from './sky-weather.ts';

// Same world rectangle as the fixture and spill maps. Bake once in the pack
// builder, never scan roof geometry or allocate this field during play.
const w=2560,h=1700,step=1.5,x0=-1920,z0=-1140;
const clamp=(n:number)=>Math.min(255,Math.max(0,Math.round(n)));

function unpack(channel:{runs:string}){
 const encoded=atob(channel.runs),bytes=new Uint8Array(field.w*field.h);
 let offset=0;
 for(let i=0;i<encoded.length;i+=2){
  const next=offset+1+encoded.charCodeAt(i);
  bytes.fill(encoded.charCodeAt(i+1),offset,next);offset=next;
 }
 if(offset!==bytes.length)throw Error('Incomplete city height channel');
 return bytes;
}

function skyline(){
 const hi=unpack(field.hi),lo=unpack(field.lo),surface=new Float32Array(w*h);
 const first=(x0-field.x)/step+(z0-field.z)/step*field.w;
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const r=first+x+z*field.w;
  surface[z*w+x]=(hi[r]!*256+lo[r]!)/16;
 }
 // The legacy survey predates the rebuilt crowns. Test rotated boxes at
 // texel centres, leaving the original decks, cranes and parapets intact.
 const profiles:Record<string,number[][]>=plans;
 for(const [key,group] of Object.entries(roofs))for(let j=0;j<group.length;j++){
  const [x,y,z,,,angle]=group[j] as [number,number,number,number,number,number];
  const c=Math.cos(angle),s=Math.sin(angle),plan=profiles[key]![j]!;
  for(let p=2;p<plan.length;p+=7){
   const u=plan[p]!,v=plan[p+1]!,W=plan[p+2]!*.5,D=plan[p+3]!*.5;
   const cx=x+u*c-v*s,cz=z+u*s+v*c,r=Math.hypot(W,D);
   const left=Math.max(0,Math.floor((cx-r-x0)/step)),right=Math.min(w-1,Math.floor((cx+r-x0)/step));
   const back=Math.max(0,Math.floor((cz-r-z0)/step)),front=Math.min(h-1,Math.floor((cz+r-z0)/step));
   for(let row=back;row<=front;row++)for(let col=left;col<=right;col++){
    const dx=x0+(col+.5)*step-cx,dz=z0+(row+.5)*step-cz;
    if(Math.abs(c*dx+s*dz)>W||Math.abs(c*dz-s*dx)>D)continue;
    const at=row*w+col;
    surface[at]=Math.max(surface[at]!,y+plan[p+5]!);
   }
  }
 }
 return surface;
}

// Red is the highest point in shadow at this XZ. The moon vector is shared
// with the sky. Trace two interleaved digital lines to soften stair steps.
export function moonHorizon(surface:Float32Array,width:number,height:number){
 const horizon=new Float32Array(surface.length);
 const drop=step*moonDirection[1]/Math.abs(moonDirection[0]);
 const slope=moonDirection[2]/moonDirection[0];
 for(const phase of [.25,.75]){
  let front=new Float32Array(height),next=new Float32Array(height);
  for(let x=0;x<width;x++){
   const drift=Math.floor(x*slope+phase)-Math.floor((x-1)*slope+phase);
   for(let z=0;z<height;z++){
    const k=z*width+x;
    const m=Math.max(0,(front[z-drift]??0)-drop);
    horizon[k]+=m*.5;
    next[z]=Math.max(m,surface[k]!);
   }
   [front,next]=[next,front];
  }
 }
 return horizon;
}

export function cityShelter():TextureAsset{
 const surface=skyline(),horizon=moonHorizon(surface,w,h);
 const data=new Uint8Array(w*h*4);
 // Four pairs of opposite horizons. Evaluate a short, medium and long
 // baseline per direction. Store valley enclosure independently of moonlight.
 const axes=[1,w+1,w,w-1,-1,-w-1,-w,1-w];
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const k=z*w+x;
  let sum=0;
  if(x>=16&&x<w-16&&z>=16&&z<h-16){
   for(let i=0;i<8;i++){
    const a=axes[i]!;
    const grade=Math.max(surface[k+2*a]!/3,surface[k+6*a]!/9,surface[k+16*a]!/24)*(i%2?.7071:1.);
    sum+=grade/(1+grade);
   }
  }
  data[4*k]=clamp(horizon[k]!);
  data[4*k+1]=clamp(surface[k]!);
  data[4*k+2]=clamp(255*sum/8);
 }
 // Alpha locates the narrow cores of individual mounts inside broad spill
 // pools. Projection on the wet surface is view dependent, not baked here.
 function stamp(x:number,z:number,power:number){
  const cx=(x-x0)/step-.5,cz=(z-z0)/step-.5;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const i=Math.round(cx)+dx,j=Math.round(cz)+dz;
   if(i<0||j<0||i>=w||j>=h)continue;
   const falloff=Math.max(0,1-((cx-i)**2+(cz-j)**2)*.64);
   const at=4*(i+j*w)+3;
   data[at]=Math.max(data[at]!,clamp(255*falloff*power));
  }
 }
 for(const [x,y,z] of fittings)if(y!<32)stamp(x!/4,z!/4,y!<17?1:.56);
 for(const [x,z] of localCitySpill)stamp(x,z,1);
 for(const dx of [-3.55,3.55])stamp(175.16+dx,-683.34,1);
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',
  shape:{viewDimension:'2d',extent:{width:w,height:h}},mips:{kind:'none'},data};
}
