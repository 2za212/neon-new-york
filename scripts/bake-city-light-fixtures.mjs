import {readFileSync,writeFileSync} from 'node:fs';
import {crc32} from 'node:zlib';
import {cityColumn} from '../shanghai/city-surfaces.js';
import {
 fixtureFamilies,fixturePaletteIndex,fixtureSeed,fixtureSides,localCitySpill,
} from '../shanghai/city-light-style.ts';

// node --import tsx scripts/bake-city-light-fixtures.mjs
const read=(path)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const layouts=read('./city-building-layouts.json');
const repairs=new Map(read('../shanghai/shopfront-repairs.json').map(row=>
 [row.id,Math.max(row.ground+row.height,row.roof??0)+.10]));
const cells=new Map();
const roundEven=n=>n%1===.5?2*Math.round(n*.5-.25):Math.round(n);
const detailEncoder=new TextEncoder();

function consider(key,edgeX,y,edgeZ,nx,nz,u,tag,rank){
 const srcX=edgeX+nz*u,srcZ=edgeZ-nx*u;
 if(y<3.4&&localCitySpill.some(([x,z])=>Math.hypot(srcX-x,srcZ-z)<4.0))return;
 // Upper lamps stand clear of deep sills so their pools spread across the panel.
 // This long loading canopy needs a wider pool across the apron and a lower peak at the wall.
 const loadingCanopy=key==='PORT-0390-1/0/2/canopy';
 const clearance=loadingCanopy?2.9:(tag&2)!==0?2.10:1.45;
 for(const extension of [0,.60,1.20,1.80]){
  const offset=clearance+extension;
  const x=Math.round(4*(srcX+nx*offset));
  const z=Math.round(4*(srcZ+nz*offset));
  if(cityColumn(x/4,z/4)>y-.35)continue;
  const iy=Math.round(4*y);
  const bin=Math.floor(x/96)+','+Math.floor(iy/32)+','+Math.floor(z/96);
  const priority=rank-extension*.26;
  const previous=cells.get(bin);
  if(!previous||priority>previous.priority){
   const row=[x,iy,z,tag];
   if(loadingCanopy)row.push(1);
   cells.set(bin,{row,key,priority});
  }
  return;
 }
}

for(const [index,record] of layouts.entries()){
 const {id,kind,use,parts}=record;
 const seed=fixtureSeed(id);
 // Match city_style_components.py, which uses the CRC of the survey lot for glazing.
 const modelSeed=crc32(detailEncoder.encode(id));
 const family=fixtureFamilies[kind];
 const tag=family.id*16+fixturePaletteIndex(kind,use,seed)*4+index%2;
 const signature=Math.max(repairs.get(id)??0,record.signature??0);
 const rank=family.power+(seed%73)/103;
 for(const [partIndex,[x,z,angle,front,walls]] of parts.entries()){
  for(const wall of walls){
   const [side,at,plane,width,ground,ceiling]=wall;
   const span=width-.29;
   const height=ceiling-ground;
   if(span<1.28||(signature&&ceiling<=signature+.15))continue;
   const primary=side===front;
   const [lx,lz]=fixtureSides[side];
   const c=Math.cos(angle),s=Math.sin(angle);
   const nx=lx*c-lz*s,nz=lx*s+lz*c;
   const edgeX=x+nx*plane+nz*at,edgeZ=z+nz*plane-nx*at;
   const start=signature?Math.max(ground,signature):ground;
   const first=Math.max(start+.20,height>4.10?3.14:start+.62);
   const vertical=ceiling-first;
   const hasFloors=width>=1.57&&ceiling>signature+.15&&vertical>=1.19;

   // Street base luminaires and the short-cap strip from upgrade_wall.
   if(primary&&!signature&&ground> -1.28&&ground<1.25&&span>=3.25){
    const canopy=Math.min(first-.18,ground+3.08);
    if(hasFloors&&canopy>=2.69){
     consider([id,partIndex,side,'canopy'].join('/'),edgeX,canopy-.11,edgeZ,nx,nz,0,tag,rank+1);
    }else if(!hasFloors&&height<3.8&&ceiling-.60>ground+1.5){
     consider([id,partIndex,side,'cap'].join('/'),edgeX,ceiling-.60,edgeZ,nx,nz,0,tag,rank);
    }else if(hasFloors&&['food','market'].includes(kind)&&span>7.8){
     const u=(modelSeed%2?1:-1)*span*.265;
     consider([id,partIndex,side,'shop'].join('/'),edgeX,ground+1.56,edgeZ,nx,nz,u,tag,rank+.4);
    }
   }
   if(!hasFloors||ceiling<5.4)continue;

   // Sample actual illuminated casements using the same bays and room pattern as casements().
   const count=Math.max(1,roundEven(vertical/3.20));
   const rise=vertical/count;
   const styled=primary&&first>=2.55;
   const strip=styled&&(kind==='warehouse'||kind==='cold');
   const working=strip||styled&&['workshop','communications','civic'].includes(kind);
   const bays=Math.max(1,Math.min(!styled||strip?3:6,roundEven(span/(working?3.55:3.18))));
   const floorsPerSample=Math.max(1,Math.round(8/rise));
   for(let floor=seed%Math.min(floorsPerSample,count);floor<count;floor+=floorsPerSample){
    const y=first+(floor+(strip?.69:.58))*rise;
    if(y<5.1||y>84)continue;
    const variant=modelSeed+floor*11;
    const lit=Array.from({length:bays},(_,bay)=>bay).filter(bay=>[0,1,4].includes((variant+bay*7)%9));
    if(lit.length===0)continue;
    const bay=lit[(seed+floor)%lit.length];
    const u=(bay+.5-bays/2)*(span/bays);
    consider([id,partIndex,side,floor,bay].join('/'),edgeX,y,edgeZ,nx,nz,u,tag+2,rank+(primary?.44:0));
   }
  }
 }
}

const rows=[...cells.values()].sort((a,b)=>a.key.localeCompare(b.key,'en')).map(({row})=>row);
const url=new URL('../shanghai/city-light-fixtures.json',import.meta.url);
writeFileSync(url,'['+rows.map(row=>JSON.stringify(row)).join(',\n')+']\n');
console.log(rows.length+' fixture positions written');
