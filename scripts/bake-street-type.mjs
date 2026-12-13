// Reuse the actual shop atlas and UVs. Bake only the glyph layer, keeping the
// original glass, hardware and street posters available to the sign streamer.
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const UPNG=require(require.resolve('upng-js',{paths:['./node_modules/@forgeax/engine','./node_modules/.pnpm/node_modules']}));
const b=fs.readFileSync('shanghai/city/signs.glb'),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
const take=i=>{const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],arr=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];return new arr(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC2:2,VEC3:3,VEC4:4,SCALAR:1})[a.type]);};
const image=doc.bufferViews[doc.images[0].bufferView];
const i0=b.byteOffset+off+8+(image.byteOffset||0);
const png=UPNG.decode(b.buffer.slice(i0,i0+image.byteLength));
if(png.width!==3840||png.height!==1216)throw Error('Unexpected lettering atlas');
const raw=new Uint8Array(UPNG.toRGBA8(png)[0]);
const runs=[];
let last=-1,count=0;
for(let i=0;i<raw.length;i+=4){
 const packed=((raw[i]>>3)<<11)|((raw[i+1]>>2)<<5)|(raw[i+2]>>3);
 if(packed===last&&count<255){count++;continue;}
 if(count)runs.push(count,last>>8,last&255);
 count=1;last=packed;
}
runs.push(count,last>>8,last&255);
fs.writeFileSync('shanghai/street-type.json',JSON.stringify(Buffer.from(runs).toString('base64'))+'\n');
const faces={};
let tris=0;
for(const tile of doc.meshes){
 for(const p of tile.primitives){
  if(p.material!==0)continue;
  const P=take(p.attributes.POSITION),U=take(p.attributes.TEXCOORD_0),I=take(p.indices);
  const vertices=new Float32Array(I.length*5);
  for(let i=0;i<I.length;i++){
   const j=I[i];
   vertices.set([P[j*3],P[j*3+1],P[j*3+2],U[j*2],U[j*2+1]],i*5);
  }
  const key=tile.name.replace('city-signs_','');
  if(faces[key])throw Error('duplicate sign mesh '+key);
  faces[key]=Buffer.from(vertices.buffer).toString('base64');tris+=I.length/3;
 }
}
fs.writeFileSync('shanghai/street-type-geometry.json',JSON.stringify(faces)+'\n');
console.log('Street lettering:',tris,'faces',runs.length,'packed bytes');

const plain=doc.meshes.filter(t=>t.primitives.every(p=>p.material===0)).map(t=>t.name.replace('city-signs_',''));
fs.writeFileSync('shanghai/lettering-only.json',JSON.stringify(plain)+'\n');
