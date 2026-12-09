import type {TextureAsset} from '@forgeax/engine/types';
import layouts from '../scripts/city-building-layouts.json';

type RGB = readonly [number, number, number];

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
} satisfies Record<string,{id:number,power:number,colors:RGB[]}>;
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

export function cityNightTextures(){
 const tableHeight=Math.ceil(layouts.length/tableWidth);
 const fixtures=new Uint8Array(tableWidth*tableHeight*4);
 const light=new Float32Array(spillWidth*spillHeight*3);
 const pixelsPerX=spillWidth/bounds.width,pixelsPerZ=spillHeight/bounds.depth;

 function illuminate(x:number,z:number,nx:number,nz:number,wide:number,reach:number,tint:RGB,power:number){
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
 const local:readonly [number,number,number,number,number,number,RGB,number][]=[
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
 return {fixtures:rgba(tableWidth,tableHeight,fixtures),spill:rgba(spillWidth,spillHeight,pixels)};
}
