import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createBoxGeometry} from '@forgeax/engine/geometry';
import {sportsHall,streetStops} from '../shanghai/prologue-set.js';
import {cultivationSet} from '../shanghai/cultivation-set.js';
import {createInstanceRoom} from '../shanghai/instance-room.js';
import {streetShelters} from '../shanghai/street-structures.js';
import {stair,school,shelter,arena} from './walkable-craft.mjs';
const groups=new Map(), origins={};
function group(key,origin,night=false){
 origins[key]=origin;
 const entries=[];groups.set(key,entries);
 return (x,y,z,w,h,d,color,style=4)=>entries.push({x,y,z,w,h,d,color,style,night});
}
function original(b,p,origin,wooden=false){
 const [x,y,z]=p.position.map((v,i)=>v-origin[i]),[w,h,d]=p.scale;
 const [red,green,blue]=[1,3,5].map(j=>parseInt(p.color.slice(j,j+2),16));
 const style=p.glow?5:red>blue*1.16&&red>green*1.10?1:h<.53&&Math.max(w,d)>4?(wooden?1:6):Math.max(w,h,d)>3.2?3:4;
 b(x,y,z,w,h,d,p.color,style);
}
stair(group('landing',[12000,0,0]));
const hall=[12300,0,0],hb=group('hall',hall);
for(const p of sportsHall(()=>null))if(p.kind==='box')original(hb,p,hall,true);
school(hb);
for(const [key,[x,y,z]] of Object.entries(streetShelters)){
 const origin=[x,0,z];
 const b=group(key,origin,true);
 for(const p of streetStops(()=>null))if(p.kind==='box'&&Math.abs(p.position[2]-origin[2])<3)original(b,p,origin);
 shelter(b,key==='market');
 origins[key]=[x,y,z];
}
const cells=new Map();
for(const p of cultivationSet(()=>null))if(p.kind==='box'){
 const [x,,z]=p.position,origin=[Math.round(x/32)*32,0,Math.round(z/32)*32],key='annex_'+origin[0]+'_'+origin[2];
 if(!cells.has(key))cells.set(key,group(key,origin,x<10000));
 original(cells.get(key),p,origin);
}
for(const theme of ['school','dojo','lab','cargo','island','station','viaduct','clinic','tower','sky','facility','core']){
 const batches=new Map();
 function piece(x,y,z,w,h,d,c,style){
  const side=theme==='sky'||Math.hypot(x,z)<=8||y+h/2<=1.1?'floor':Math.abs(x)>Math.abs(z)?(x>0?'east':'west'):(z>0?'south':'north');
  if(!batches.has(side))batches.set(side,group('arena_'+theme+'_'+side,[0,0,0],!['school','lab','dojo'].includes(theme)));
  batches.get(side)(x,y,z,w,h,d,c,style);
 }
 const gym=['school','dojo','lab'].includes(theme);
 createInstanceRoom(theme,(x,y,z,w,h,d,c,lit)=>original(piece,{position:[x,y,z],scale:[w,h,d],color:c,glow:lit},[0,0,0],gym));
 arena(theme,piece);
}
const src=createBoxGeometry(1,1,1).unwrap();
const doc={asset:{version:'2.0'},buffers:[{}],bufferViews:[],accessors:[],nodes:[],meshes:[],scenes:[{nodes:[]}],scene:0};
const chunks=[];let bytes=0;
function attribute(values,ArrayType,type,count,extra={}){
 const array=new ArrayType(values),buf=Buffer.from(array.buffer),view=doc.bufferViews.length;
 doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:buf.length});chunks.push(buf);bytes+=buf.length;
 const componentType=ArrayType===Float32Array?5126:ArrayType===Uint16Array?5123:5121;
 doc.accessors.push({bufferView:view,componentType,count,type,...extra});return doc.accessors.length-1;
}
for(const [name,entries] of groups){
 const pos=[],normal=[],uv=[],ms=[],col=[],indices=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const [index,{x,y,z,w,h,d,color,style,night}] of entries.entries()){
  const center=[x,y,z],size=[w,h,d],rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  for(let i=0;i<24;i++){
   const n=src.attributes.normal.subarray(i*3,i*3+3),p=center.map((v,k)=>v+size[k]*src.attributes.position[i*3+k]);
   const axes=[0,1,2].filter(k=>!n[k]).sort((a,b)=>size[b]-size[a]);
   pos.push(...p);normal.push(...n);uv.push(p[axes[0]],p[axes[1]]);ms.push(style,(index%97)+(night?100:0));col.push(...rgb,255);
   for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  }
  for(const n of src.indices)indices.push(n+index*24);
 }
 if(pos.length/3>65535)throw Error('Split mesh '+name);
 const cnt=pos.length/3,attributes={POSITION:attribute(pos,Float32Array,'VEC3',cnt,{min,max}),NORMAL:attribute(normal,Float32Array,'VEC3',cnt),TEXCOORD_0:attribute(uv,Float32Array,'VEC2',cnt),TEXCOORD_1:attribute(ms,Float32Array,'VEC2',cnt),COLOR_0:attribute(col,Uint8Array,'VEC4',cnt,{normalized:true})};
 doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push({mesh:doc.meshes.length,name});doc.meshes.push({name,primitives:[{attributes,indices:attribute(indices,Uint16Array,'SCALAR',indices.length)}]});
}
doc.buffers[0].byteLength=bytes;
const str=Buffer.from(JSON.stringify(doc)),len=Math.ceil(str.length/4)*4,head=Buffer.alloc(20),bin=Buffer.alloc(8);
head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+len+bytes,8);head.writeUInt32LE(len,12);head.write('JSON',16);bin.writeUInt32LE(bytes);bin.write('BIN',4);
const f='shanghai/walkable.glb';fs.writeFileSync(f,Buffer.concat([head,str,Buffer.alloc(len-str.length,32),bin,...chunks]));
const run=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',f,'--root','.','--json'],{encoding:'utf8'});
if(run.status!==0)throw Error(run.stdout+run.stderr);
const meshes=JSON.parse(fs.readFileSync(f+'.meta.json')).subAssets.filter(a=>a.kind==='mesh').map(({guid,name})=>({name,guid,origin:origins[name]}));
if(meshes.length!==groups.size)throw Error('Mesh catalog is incomplete');
fs.writeFileSync('shanghai/walkable.json',JSON.stringify(meshes));
console.log(meshes.length+' native meshes; '+[...groups.values()].reduce((s,a)=>s+a.length,0)+' pieces');
