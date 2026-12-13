import type {EquirectAsset,TextureAsset} from '@forgeax/engine/types';
import {halfFloat} from '@forgeax/engine/math';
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
 const width=2560,height=1280,data=new Float32Array(width*height*4);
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

  for(let i=0;i<width;i++){
   const [x,z]=bearings[i]!;
   const [red,green,blue]=scattered[i]!;
   const directionX=x*horizontal,directionZ=z*horizontal;
   const moonDot=directionX*moonDirection[0]+dy*moonDirection[1]+directionZ*moonDirection[2];
   const away=Math.max(0,1-moonDot);
   // The equirect only carries the colour of the air and the low skyline.
   // Stars and lunar linework are evaluated at the actual view resolution.
   const halo=.038*Math.exp(-away*29)+.072*Math.exp(-away*210);
   const radius=Math.sqrt(2*away);
   const moon=1.34*(1-smooth(.039,.042,radius));
   const west=Math.pow(.5+.5*Math.cos(Math.atan2(z,x)+2.93),3);
   const u=(i+.5)/width;
   const violet=Math.exp(-Math.abs(dy-.097)*12.2);
   const ember=Math.exp(-Math.abs(dy-.046)*26);
   const air=Math.exp(-above*5.9);
   // Two broken, flat-based banks with different wind directions. Quantise
   // their internal shade but leave the transition into the air continuous.
   let bank=0,lip=0;
   if(dy>.012&&dy<.334){
    const cut=tileNoise(u,dy*.86,12,28);
    const gust=tileNoise(u,dy*.82,36,42);
    const curl=tileNoise(u,dy*.94,81,11);
    const fibre=tileNoise(u,dy*1.45,154,92);
    const scatter=tileNoise(u,dy*1.12,380,41);
    const lines=gust*.25+curl*.137+fibre*.068+.039*scatter;
    const shelf=dy-.058-.014*cut;
    const lower=.346*cut+lines+.085*tileNoise(u,dy*.45,59,1)-.466
     -Math.max(0,-shelf*5.5,shelf*1.31);
    const drift=dy-.176+.05*(cut-.5);
    const upper=.33*tileNoise(u+.17,dy*.86,19,88)+lines-.527
     -Math.max(0,-drift*3.6,drift*1.54);
    const shape=Math.max(lower,upper);
    const cover=smooth(-.006,.008,shape)*smooth(.015,.058,dy)*(1-smooth(.27,.33,dy));
    bank=cover*(.52+.28*smooth(.029,.039,shape)+.2*smooth(.076,.084,shape));
    lip=cover*(1-smooth(.002,.023,shape))*(.17+fibre*.34);
   }
   const under=1-.67*bank;
   const below=1-.57*smooth(0,.22,-dy);
   const shine=halo+moon;
   const k=(j*width+i)*4;
   data[k]=below*(.002+.009*air+under*(.083*violet+.25*ember+west*.19*violet)+red*horizon*.056)+.88*shine+lip*.31;
   data[k+1]=below*(.009+.043*air+under*(.012*violet+.054*ember)+green*horizon*.059)+.78*shine+lip*.093;
   data[k+2]=below*(.04+.187*air+under*(.173*violet+.038*ember)+blue*horizon*.075)+.64*shine+lip*.20;
   data[k+3]=1;
  }
 }
 return {kind:'equirect',width,height,colorSpace:'linear',format:'rgba16float',data:halfFloat.f32ToF16Bytes(new Uint8Array(data.buffer))};
}
