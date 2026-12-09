import type {EquirectAsset,TextureAsset} from '@forgeax/engine/types';
import {moonDirection,type SkyRGB} from './sky-weather.ts';

const pi=Math.PI;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
function smooth(lo:number,hi:number,v:number){
 const t=clamp((v-lo)/(hi-lo));
 return t*t*(3-2*t);
}

function gridValue(x:number,z:number,seed:number):number {
 let bits=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(seed,2246822519);
 bits=Math.imul(bits^(bits>>>16),2246822519);
 bits=Math.imul(bits^(bits>>>13),3266489917);
 return ((bits^(bits>>>16))>>>0)/4294967295;
}

function tileNoise(x:number,z:number,period:number,seed:number):number {
 const gx=x*period,gz=z*period;
 const i=Math.floor(gx),j=Math.floor(gz);
 const a=((i%period)+period)%period,b=((j%period)+period)%period;
 const u=(a+1)%period,v=(b+1)%period;
 const s=smooth(0,1,gx-i),t=smooth(0,1,gz-j);
 return mix(mix(gridValue(a,b,seed),gridValue(u,b,seed),s),
  mix(gridValue(a,v,seed),gridValue(u,v,seed),s),t);
}

export function cloudDeck():TextureAsset {
 const width=512,height=256,data=new Uint8Array(width*height*4);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const u=(i+.5)/width,v=(j+.5)/height;
  const x=u+.065*(tileNoise(u,v,4,9)-.5);
  const z=v+.109*(tileNoise(u,v,4,28)-.5);
  const large=tileNoise(x,z,6,82);
  const bank=.61*large+.26*tileNoise(x,z,12,248)+.13*tileNoise(x,z,24,11);
  const fringe=.51*tileNoise(x,z,19,209)+.31*tileNoise(x,z,38,45)+.18*tileNoise(x,z,72,62);
  const wisps=.62*tileNoise(x,z,17,99)+.24*tileNoise(x,z,36,168)+.14*tileNoise(x,z,70,18);
  const at=(j*width+i)*4;
  data[at]=Math.round(bank*255);
  data[at+1]=Math.round(fringe*255);
  data[at+2]=Math.round(wisps*255);
  data[at+3]=255;
 }
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',
  shape:{viewDimension:'2d',extent:{width,height}},mips:{kind:'generate'},data};
}

export function nightSky(airLight:(x:number,z:number)=>SkyRGB):EquirectAsset {
 const width=1024,height=512,data=new Float32Array(width*height*4);
 const bearings=Array.from({length:width},(_,x)=>{
  const a=((x+.5)/width-.5)*2*pi;
  return [Math.cos(a),Math.sin(a)] as const;
 });
 const scattered=bearings.map(([x,z])=>{
  // A distant background glow integrates the actual lamps along each bearing.
  const sources=[airLight(110+x*480,325+z*480),airLight(110+x*940,325+z*940),
   airLight(110+x*1570,325+z*1570),airLight(110+x*2180,325+z*2180)];
  return sources.reduce<[number,number,number]>((a,b,i)=>{
   const w=[.14,.37,.36,.13][i]!;
   return [a[0]+b[0]*w,a[1]+b[1]*w,a[2]+b[2]*w];
  },[0,0,0]);
 });

 for(let j=0;j<height;j++){
  const elevation=(.5-(j+.5)/height)*pi;
  const dy=Math.sin(elevation),horizontal=Math.cos(elevation);
  const above=Math.max(0,dy);
  const horizon=Math.exp(-Math.abs(dy)*6.7);
  const highAir=smooth(.018,.133,above);
  for(let i=0;i<width;i++){
   const [x,z]=bearings[i]!;
   const [red,green,blue]=scattered[i]!;
   const directionX=x*horizontal,directionZ=z*horizontal;
   const moonDot=directionX*moonDirection[0]+dy*moonDirection[1]+directionZ*moonDirection[2];
   const away=Math.max(0,1-moonDot);
   const halo=.072*Math.exp(-away*63)+.045*Math.exp(-away*520);
   const moon=1.12*(1-smooth(.000011,.000036,away));

   const projection=1/(above+.20);
   const u=(directionX+.32*directionZ)*projection*.36+.17;
   const v=(directionZ-.25*directionX)*projection*.64+.81;
   const warp=.065*tileNoise(u,v,4,68);
   const veil=.57*tileNoise(u+warp,v,5,56)+.27*tileNoise(u,v+warp,10,129)
    +.11*tileNoise(u,v,22,139)+.05*tileNoise(u,v,42,177);
   const cirrus=smooth(.43,.76,veil)*highAir;
   const scatteredMoon=halo*(1-.63*cirrus)+moon*(1-.91*cirrus);
   const below=1-smooth(-.26,0,dy);

   const k=(j*width+i)*4;
   data[k]=.006+.017*horizon+.064*red*horizon+.027*cirrus
    +.62*scatteredMoon-.0035*below;
   data[k+1]=.011+.023*horizon+.056*green*horizon+.033*cirrus
    +.78*scatteredMoon-.006*below;
   data[k+2]=.026+.034*horizon+.054*blue*horizon+.050*cirrus
    +scatteredMoon-.013*below;
   data[k+3]=1;
  }
 }
 return {kind:'equirect',width,height,colorSpace:'linear',format:'rgba32float',data:new Uint8Array(data.buffer)};
}
