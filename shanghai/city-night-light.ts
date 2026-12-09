import type {TextureAsset} from '@forgeax/engine/types';
import layouts from '../scripts/city-building-layouts.json';
import {riverBanks} from './river-channel.ts';
import {airBounds,type SkyRGB} from './sky-weather.ts';

// Row numbers are shared with the room uses in city-night.wgsl.
const families = {
 residence:      {id:1,power:.44,colors:[[1,.43,.16],[.71,.76,1],[1,.68,.33]]},
 shikumen:       {id:2,power:.57,colors:[[1,.27,.065],[1,.58,.24],[.96,.40,.16]]},
 arcade:         {id:3,power:1.20,colors:[[1,.055,.26],[.035,.86,.68],[.45,.21,1],[1,.50,.13]]},
 market:         {id:4,power:1.72,colors:[[1,.025,.25],[.17,.74,1],[.56,.10,1],[.10,.84,.53]]},
 food:           {id:5,power:1.59,colors:[[1,.033,.115],[1,.143,.036],[1,.42,.08]]},
 workshop:       {id:6,power:1.18,colors:[[.32,.77,.97],[1,.48,.10],[.09,.81,.56]]},
 warehouse:      {id:7,power:1.27,colors:[[1,.43,.052],[.43,.73,1],[1,.65,.22]]},
 cold:           {id:8,power:1.37,colors:[[.045,.80,.61],[.142,.60,1],[.32,.91,.85]]},
 communications: {id:9,power:1.57,colors:[[.085,.87,1],[.30,.29,1],[.07,.93,.64]]},
 civic:          {id:10,power:.87,colors:[[.42,.68,.88],[.77,.87,1],[1,.66,.26]]},
} satisfies Record<string,{id:number,power:number,colors:SkyRGB[]}>;
type Use = keyof typeof families;

const bounds = {x:-1920,z:-1140,width:3840,depth:2550};
const sides = [[0,-1],[1,0],[0,1],[-1,0]] as const;
const tableWidth = 128;
const spillWidth = 1536;
const spillHeight = 1020;
const spillLimit = 2.4;

function seedOf(id:string):number {
 let seed=2166136261;
 for(const letter of id)seed=Math.imul(seed^letter.charCodeAt(0),16777619);
 return seed>>>0;
}

function rgba(width:number,height:number,data:Uint8Array):TextureAsset {
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',
  shape:{viewDimension:'2d',extent:{width,height}},mips:{kind:'none'},data};
}

function airborneLight(){
 const {x,z,width,depth,columns,rows}=airBounds;
 const air=new Float32Array(columns*rows*3);
 const stepX=width/columns,stepZ=depth/rows;

 function add(wx:number,wz:number,tint:SkyRGB,power:number){
  const xcell=(wx-x)/stepX-.5,zcell=(wz-z)/stepZ-.5;
  const i=Math.floor(xcell),j=Math.floor(zcell);
  for(let dz=0;dz<2;dz++)for(let dx=0;dx<2;dx++){
   if(i+dx<0||i+dx>=columns||j+dz<0||j+dz>=rows)continue;
   const weight=(1-Math.abs(xcell-i-dx))*(1-Math.abs(zcell-j-dz))*power;
   const offset=((j+dz)*columns+i+dx)*3;
   for(let channel=0;channel<3;channel++)air[offset+channel]!+=weight*tint[channel]!;
  }
 }

 function finish(){
  const radius=23,sigma=7.5;
  const weights=Array.from({length:radius*2+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2));
  const weightSum=weights.reduce((n,w)=>n+w,0);
  const crosswind=new Float32Array(air.length);
  const haze=new Float32Array(air.length);
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)for(let channel=0;channel<3;channel++){
   const at=(j*columns+i)*3+channel;
   for(let k=Math.max(-radius,-i);k<=Math.min(radius,columns-1-i);k++){
    crosswind[at]!+=air[at+k*3]!*weights[k+radius]!/weightSum;
   }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)for(let channel=0;channel<3;channel++){
   const at=(j*columns+i)*3+channel;
   for(let k=Math.max(-radius,-j);k<=Math.min(radius,rows-1-j);k++){
    haze[at]!+=crosswind[at+k*columns*3]!*weights[k+radius]!/weightSum;
   }
  }

  // Tall broadcast lights and open loading yards have a larger reach above the roofs.
  const uplights:readonly [number,number,number,number,SkyRGB,number][]=[
   [20,396,190,165,[1,.035,.27],1.05],
   [107.93,164.15,200,150,[.04,.59,.73],.67],
   [118.1,-187.8,202,173,[.88,.09,.25],.54],
   [-528,643,224,158,[.55,.085,.97],.63],
   [-1620,213,280,224,[.88,.47,.13],.55],
   [1702,157,310,240,[.082,.71,.87],.82],
  ];
  const airPixels=new Uint8Array(columns*rows*4);
  for(let i=0;i<columns;i++){
   const wx=x+(i+.5)*stepX;
   const [bank1,bank2]=riverBanks(wx);
   const channel=(bank1+bank2)*.5,channelWidth=(bank2-bank1)*.5+116;
   for(let j=0;j<rows;j++){
    const wz=z+(j+.5)*stepZ;
    const pixel=j*columns+i;
    for(const [lx,lz,sx,sz,tint,power] of uplights){
     const lux=Math.exp(-.5*(((wx-lx)/sx)**2+((wz-lz)/sz)**2))*power;
     for(let c=0;c<3;c++)haze[pixel*3+c]!+=lux*tint[c]!;
    }
    for(let c=0;c<3;c++){
     const level=haze[pixel*3+c]!;
     const radiance=1-Math.exp(-level*1.52);
     haze[pixel*3+c]=radiance;
     airPixels[pixel*4+c]=Math.round(255*Math.sqrt(radiance));
    }
    // Wind over the river gives the underside of the low clouds an uneven channel.
    const gap=Math.exp(-.5*((wz-channel-31*Math.sin(wx/315))/channelWidth)**2);
    airPixels[pixel*4+3]=Math.round(gap*255);
   }
  }

  function sample(wx:number,wz:number):SkyRGB {
   const px=(wx-x)/stepX-.5,pz=(wz-z)/stepZ-.5;
   const i=Math.floor(px),j=Math.floor(pz);
   if(i<0||i>=columns-1||j<0||j>=rows-1)return [0,0,0];
   const tx=px-i,tz=pz-j;
   const at=(j*columns+i)*3;
   const output:[number,number,number]=[0,0,0];
   for(let c=0;c<3;c++){
    const a=haze[at+c]!*(1-tx)+haze[at+3+c]!*tx;
    const b=haze[at+columns*3+c]!*(1-tx)+haze[at+columns*3+3+c]!*tx;
    output[c]=a*(1-tz)+b*tz;
   }
   return output;
  }
  return {haze:rgba(columns,rows,airPixels),sample};
 }
 return {add,finish};
}

export function cityNightTextures(){
 const tableHeight=Math.ceil(layouts.length/tableWidth);
 const fixtures=new Uint8Array(tableWidth*tableHeight*4);
 const light=new Float32Array(spillWidth*spillHeight*3);
 const air=airborneLight();
 const pixelsPerX=spillWidth/bounds.width,pixelsPerZ=spillHeight/bounds.depth;

 function illuminate(x:number,z:number,nx:number,nz:number,wide:number,reach:number,tint:SkyRGB,power:number){
  air.add(x,z,tint,power*Math.min(1.4,wide/5));
  const radius=Math.hypot(wide,reach);
  const left=Math.max(0,Math.floor((x-radius-bounds.x)*pixelsPerX));
  const right=Math.min(spillWidth-1,Math.ceil((x+radius-bounds.x)*pixelsPerX));
  const top=Math.max(0,Math.floor((z-radius-bounds.z)*pixelsPerZ));
  const bottom=Math.min(spillHeight-1,Math.ceil((z+radius-bounds.z)*pixelsPerZ));
  for(let j=top;j<=bottom;j++){
   const dz=(j+.5)/pixelsPerZ+bounds.z-z;
   for(let i=left;i<=right;i++){
    const dx=(i+.5)/pixelsPerX+bounds.x-x;
    const across=(dx*nz-dz*nx)/wide;
    const along=(dx*nx+dz*nz)/reach;
    const spread=Math.max(0,1-across*across-along*along);
    const amount=power*spread*spread;
    const pixel=(j*spillWidth+i)*3;
    light[pixel]!+=amount*tint[0];
    light[pixel+1]!+=amount*tint[1];
    light[pixel+2]!+=amount*tint[2];
   }
  }
 }

 layouts.forEach((record,index)=>{
  const kind=record.kind as Use;
  const family=families[kind];
  const seed=seedOf(record.id);
  const colors=kind==='market'&&record.use.includes('唱片店')
   ?[families.market.colors[0],families.market.colors[2]]
   :family.colors;
  const tint=colors[(seed>>>9)%colors.length]!;
  fixtures.set([...tint.map(value=>Math.round(value*255)),family.id],index*4);
  const commercial=family.id>=3&&family.id<=5||family.id===9;
  const industrial=family.id>=6&&family.id<=8;
  for(const part of record.parts){
   const [x,z,angle,front,walls]=part as [number,number,number,number,number[][],number[]];
   const wall=walls.find(values=>values[0]===front);
   if(!wall)continue;
   const [side,at,plane,span,ground,ceiling]=wall as [number,number,number,number,number,number];
   if(span<3.25||ground>1.25||ground< -1.28||ceiling-ground<2.69)continue;
   const [lx,lz]=sides[side]!;
   const c=Math.cos(angle),s=Math.sin(angle);
   const nx=lx*c-lz*s,nz=lx*s+lz*c;
   const edgeX=x+nx*plane+nz*at;
   const edgeZ=z+nz*plane-nx*at;
   const variation=.48+(seed%13)/21;
   const width=Math.min(9.4,Math.max(3.1,span*(commercial?.43:.32)));
   const reach=commercial?10.1:industrial?8.1:6.1;
   const offset=commercial?2.7:industrial?2.0:1.5;
   illuminate(edgeX+nx*offset,edgeZ+nz*offset,nx,nz,width,reach,tint,family.power*variation);
  }
 });

 // Existing illuminated entrances and landing decks. Positions are lamp mounts or shopfronts.
 const local:readonly [number,number,number,number,number,number,SkyRGB,number][]=[
  [118.1,-187.8,0,1,5.4,8.3,[1,.10,.08],1.60],
  [110.3,-189.2,0,1,4.4,6.8,[.13,.78,.86],1.32],
  [55.95,-133.63,0,1,4.7,6.8,[1,.33,.10],1.15],
  [175.6,-683.3,0,-1,6.4,8.0,[.11,.68,.92],.72],
  [163.0,-690.1,-.7,-.7,4.4,6.5,[1,.48,.16],.85],
  [107.93,164.15,0,1,14.0,15.0,[.10,.71,.74],1.20],
  [-72.0,100.5,0,1,6.7,10.2,[1,.38,.11],.82],
  [-65.3,61.8,0,-1,7.6,9.6,[.25,.74,.99],.92],
 ];
 for(const source of local) illuminate(...source);

 const pixels=new Uint8Array(spillWidth*spillHeight*4);
 for(let i=0,j=0;i<light.length;i+=3,j+=4){
  for(let channel=0;channel<3;channel++){
   pixels[j+channel]=Math.round(255*Math.sqrt(Math.min(1,light[i+channel]!/spillLimit)));
  }
  pixels[j+3]=255;
 }
 return {fixtures:rgba(tableWidth,tableHeight,fixtures),spill:rgba(spillWidth,spillHeight,pixels),...air.finish()};
}
