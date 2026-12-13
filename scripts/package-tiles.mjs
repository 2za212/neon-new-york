import {keepActiveOverrides} from './mesh-overrides.mjs';
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
const extraDetail=process.argv.includes('--remaining-details');
const root=extraDetail?'shanghai/city-near':'shanghai/city';
fs.mkdirSync(root,{recursive:true});
const input=process.argv[2]||root,tiles=JSON.parse(fs.readFileSync(path.join(input,'tiles.json'))),manifest=[];
function save(group,serial){const chunks=[],doc={asset:{version:'2.0'},buffers:[{byteLength:0}],bufferViews:[],accessors:[],meshes:[],nodes:[],scenes:[{nodes:[]}],scene:0};let len=0;
function attribute(data,type,c,componentType,extras={}){let pad=(4-len%4)%4;if(pad){chunks.push(Buffer.alloc(pad));len+=pad;}const bytes=Buffer.from(data.buffer,data.byteOffset,data.byteLength),v=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:len,byteLength:bytes.length});chunks.push(bytes);len+=bytes.length;doc.accessors.push({bufferView:v,componentType,count:data.length/c,type,...extras});return doc.accessors.length-1;}
for(const t of group){const raw=fs.readFileSync(path.join(input,t.key+'.raw')),unique=new Map(),inds=new Uint32Array(t.vertices),verts=[];for(let i=0;i<t.vertices;i++){const off=i*26,key=raw.toString('latin1',off,off+26);let id=unique.get(key);if(id===undefined){id=unique.size;unique.set(key,id);verts.push(off);}inds[i]=id;}const N=verts.length,p=new Float32Array(N*3),normal=new Float32Array(N*3),c=new Uint8Array(N*4),uv=new Float32Array(N*2),uv1=new Float32Array(N*2),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];verts.forEach((off,i)=>{for(let j=0;j<3;j++){let v=raw.readFloatLE(off+j*4);p[i*3+j]=v;min[j]=Math.min(v,min[j]);max[j]=Math.max(v,max[j]);normal[i*3+j]=raw.readInt8(off+12+j)/127;c[i*4+j]=raw[off+15+j];}c[i*4+3]=255;uv[i*2]=raw.readInt16LE(off+18)/12;uv[i*2+1]=raw.readInt16LE(off+20)/12;uv1[i*2]=raw.readInt16LE(off+22)/10;uv1[i*2+1]=raw.readUInt16LE(off+24);});
const attributes={POSITION:attribute(p,'VEC3',3,5126,{min,max}),NORMAL:attribute(normal,'VEC3',3,5126),COLOR_0:attribute(c,'VEC4',4,5121,{normalized:true}),TEXCOORD_0:attribute(uv,'VEC2',2,5126),TEXCOORD_1:attribute(uv1,'VEC2',2,5126)};const mesh=doc.meshes.length;doc.meshes.push({name:'tile_'+t.key,primitives:[{attributes,indices:attribute(inds,'SCALAR',1,5125)}]});doc.nodes.push({mesh,name:'tile_'+t.key});doc.scenes[0].nodes.push(mesh);}
doc.buffers[0].byteLength=len;const j=Buffer.from(JSON.stringify(doc)),jl=Math.ceil(j.length/4)*4,bl=Math.ceil(len/4)*4,h=Buffer.alloc(20),bh=Buffer.alloc(8);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+jl+bl,8);h.writeUInt32LE(jl,12);h.write('JSON',16);bh.writeUInt32LE(bl);bh.write('BIN\0',4);const file=path.join(root,typeof serial==='number'?'bank-'+serial+'.glb':serial+'.glb');fs.writeFileSync(file,Buffer.concat([h,j,Buffer.alloc(jl-j.length,32),bh,...chunks,Buffer.alloc(bl-len)]));
const r=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',file,'--root','.','--json'],{encoding:'utf8'});if(r.status!==0)throw Error(r.stdout+r.stderr);const meta=keepActiveOverrides(file+'.meta.json');for(const a of meta.subAssets.filter(a=>a.kind==='mesh'))manifest.push({key:a.name.slice(5),guid:a.guid});}
const moving=tiles.filter(t=>t.key.startsWith('moving-'));
let group=[],count=0,id=0;
for(const t of tiles){
 if(t.key.startsWith('moving-'))continue;
 group.push(t);count+=t.vertices;
 if(count>360000){save(group,id++);group=[];count=0;}
}
if(group.length)save(group,id);
if(moving.length)save(moving,'fleet');
fs.writeFileSync(extraDetail?'shanghai/street-detail-map.json':'shanghai/city-map.json',JSON.stringify(manifest));console.log('Native mesh assets '+manifest.length);
