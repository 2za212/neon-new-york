import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {shopFixtures} from './shop-fixtures.mjs';
import {isLettering} from './facade-panels.mjs';

const [dir, scratch=dir] = process.argv.slice(2);
const source=JSON.parse(fs.readFileSync(path.join(dir,'scene-city.json')));
const panels=[], windows=[], posters=new Map(), slots=new Map();
for(const node of source.nodes){
  if(!node.visible || node.count || node.mats.length!==1) continue;
  const material=source.materials[node.mats[0]], attributes=source.geometries[node.geo].attributes;
  if(material.name==='glass' && material.transparent) windows.push(node);
  // This mesh already uses the original poster artist's packed UV layout.
  if(node.name==='沿街原创招贴与站牌' && attributes.uv && material.map!=null){
    if(!posters.has(material.map))posters.set(material.map,[]);
    posters.get(material.map).push(node);continue;
  }
  if(!isLettering(node,material,attributes) || !fs.existsSync(path.join(dir,'texture-'+material.map+'.png'))) continue;
  if(!slots.has(material.map)) slots.set(material.map,slots.size);
  panels.push(node);
}
const tileW=384,tileH=152,cols=Math.min(20,slots.size),rows=Math.ceil(slots.size/cols);
if(rows*tileH>8192) throw Error('Sign atlas exceeds texture dimensions');
fs.mkdirSync(scratch,{recursive:true});
const image=path.join(scratch,'lettering.png'), list=path.join(scratch,'lettering-ids.json');
fs.writeFileSync(list,JSON.stringify([...slots.keys()]));
function run(cmd,args){const job=spawnSync(cmd,args,{encoding:'utf8'});if(job.status!==0)throw Error(job.error||job.stdout+job.stderr);}
run(process.env.PYTHON||'python',['scripts/lettering-atlas.py',dir,image,list,cols,tileW,tileH].map(String));

const chunks=[],bufferViews=[],accessors=[];let bytes=0;
function add(buffer){
 const pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}
 const id=bufferViews.length;bufferViews.push({buffer:0,byteOffset:bytes,byteLength:buffer.length});
 chunks.push(buffer);bytes+=buffer.length;return id;
}
function attribute(array,type,format,extra={}){
 const size={SCALAR:1,VEC2:2,VEC3:3}[type];
 const id=accessors.length;accessors.push({bufferView:add(Buffer.from(array.buffer)),type,componentType:format,count:array.length/size,...extra});return id;
}
function geometry(nodes,lettering,materialIndex=lettering?0:1){
 const positions=[],coords=[],indices=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const node of nodes){
  const h=node.matrix, material=source.materials[node.mats[0]],meta=source.geometries[node.geo].attributes;
  const bin=fs.readFileSync(path.join(dir,'geometry-'+node.geo+'.bin'));
  function attr(key){const a=meta[key];if(!a)return null;const T=globalThis[a.type];const values=new T(Uint8Array.from(bin.subarray(a.offset,a.offset+a.bytes)).buffer);if(!a.normalized)return values;const denom=2**(T.BYTES_PER_ELEMENT*8-(a.type.startsWith('Int')?1:0))-1;return Float32Array.from(values,v=>Math.max(-1,v/denom));}
  const pos=attr('position'),uv=attr('uv'),idx=attr('index'),start=positions.length/3;
  let normal=attr('normal');
  // The street-poster batch stores only positions and UVs. Its panels have their own four vertices.
  if(lettering && !normal){
   normal=new Float32Array(pos.length);
   for(let j=0;j<(idx?.length??pos.length/3);j+=3){
    const [a,b,c]=[0,1,2].map(k=>(idx?idx[j+k]:j+k)*3);
    const u=[0,1,2].map(k=>pos[b+k]-pos[a+k]),v=[0,1,2].map(k=>pos[c+k]-pos[a+k]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const at of [a,b,c])for(let k=0;k<3;k++)normal[at+k]+=n[k];
   }
  }
  for(let i=0;i<pos.length/3;i++){
   const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];
   const pt=[0,1,2].map(j=>h[j]*x+h[4+j]*y+h[8+j]*z+h[12+j]);
   if(lettering && normal){
    const n=[0,1,2].map(j=>[0,1,2].reduce((v,k)=>v+h[4*k+j]*normal[3*i+k]/(h[4*k]**2+h[4*k+1]**2+h[4*k+2]**2||1),0));
    const scale=.014/(Math.hypot(...n)||1);pt.forEach((v,j)=>pt[j]=v+n[j]*scale);
   }
   positions.push(...pt);pt.forEach((v,j)=>{min[j]=Math.min(min[j],v);max[j]=Math.max(max[j],v);});
   if(lettering){const slot=slots.get(material.map),t=source.textures[material.map],u=uv[2*i],v=uv[2*i+1];
    if(lettering==='poster')coords.push(u,t.flipY?1-v:v);
    else coords.push(((slot%cols)*tileW+2+u*(tileW-4))/(cols*tileW),(Math.floor(slot/cols)*tileH+2+(t.flipY?1-v:v)*(tileH-4))/(rows*tileH));}
  }
  for(let i=0;i<(idx?.length??pos.length/3);i++)indices.push(start+(idx?idx[i]:i));
 }
 const attributes={POSITION:attribute(new Float32Array(positions),'VEC3',5126,{min,max})};
 if(lettering)attributes.TEXCOORD_0=attribute(new Float32Array(coords),'VEC2',5126);
 return {attributes,indices:attribute(new Uint32Array(indices),'SCALAR',5125),material:materialIndex};
}
const primitives=[geometry(panels,true)];if(windows.length)primitives.push(geometry(windows,false));
const atlasView=add(fs.readFileSync(image));
const posterImages=[];
for(const [map,nodes] of posters){
 primitives.push(geometry(nodes,'poster',2+posterImages.length));
 posterImages.push({name:'Street poster artwork '+map,mimeType:'image/png',bufferView:add(fs.readFileSync(path.join(dir,'texture-'+map+'.png')))});
}
const fittings=shopFixtures(), min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
fittings.position.forEach((v,i)=>{min[i%3]=Math.min(min[i%3],v);max[i%3]=Math.max(max[i%3],v);});
primitives.push({attributes:{POSITION:attribute(new Float32Array(fittings.position),'VEC3',5126,{min,max}),
 COLOR_0:attribute(new Float32Array(fittings.color),'VEC3',5126)},indices:attribute(new Uint32Array(fittings.index),'SCALAR',5125),material:2+posterImages.length});
const doc={asset:{version:'2.0'},buffers:[{byteLength:bytes}],bufferViews,accessors,
 images:[{name:'Shop signs',mimeType:'image/png',bufferView:atlasView},...posterImages],textures:[{source:0},...posterImages.map((_,i)=>({source:1+i}))],
 materials:[{name:'Street lettering',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0},alphaMode:'MASK',alphaCutoff:.27,doubleSided:true},
 {name:'Shop window glass',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorFactor:[.12,.20,.23,.13],metallicFactor:0},alphaMode:'BLEND'},...posterImages.map((img,i)=>({name:img.name,extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorTexture:{index:i+1},metallicFactor:0},doubleSided:true})),{name:'Fitted service hardware',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{metallicFactor:0}}],
 extensionsUsed:['KHR_materials_unlit'],meshes:[{name:'Shanghai-signs',primitives}],nodes:[{mesh:0,name:'Street signs'}],scenes:[{nodes:[0]}],scene:0};
const j=Buffer.from(JSON.stringify(doc)),pad=n=>(4-n%4)%4,h=Buffer.alloc(20),bh=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+pad(j.length)+bytes+pad(bytes),8);h.writeUInt32LE(j.length+pad(j.length),12);h.write('JSON',16);bh.writeUInt32LE(bytes+pad(bytes));bh.write('BIN\0',4);
const file='shanghai/city/signs.glb';fs.writeFileSync(file,Buffer.concat([h,j,Buffer.alloc(pad(j.length),32),bh,...chunks,Buffer.alloc(pad(bytes))]));
run(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',file,'--root','.','--json']);
console.log(JSON.stringify({panels:panels.length,textures:slots.size,windowGroups:windows.length}));
