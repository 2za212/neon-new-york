import fs from 'node:fs';
import path from 'node:path';
import {stitchResidentSkin} from './stitch-resident-skin.mjs';
const source=path.resolve('../天工工程/content');
function read(name){const b=fs.readFileSync(path.join(source,name+'.glb')),e=20+b.readUInt32LE(12);return {doc:JSON.parse(b.subarray(20,e)),data:b.subarray(e+8)};}
const base=read('ue-voxel/idle'),out=base.doc,parts=[base.data];let length=base.data.length;
stitchResidentSkin(out,base.data);
out.nodes[0].name ||= "ResidentRig";const names=new Map(out.nodes.map((n,i)=>[n.name,i]));out.animations=[];
const lifts={};
const originalText=fs.readFileSync('../../../../霓虹纽约-七招接入/nyc-player-avatar.js','utf8');
const originals=JSON.parse(originalText.match(/const groundLifts = (\{[\s\S]*?\n\});/)[1].replace(/(?<![\d])\.(?=\d)/g,'0.').replace(/([\w]+):/g,'"$1":').replace(/,\s*([}\]])/g,'$1'));
Object.assign(lifts,{death:originals.A_Dead,'meditate-enter':originals.MonkH__Anim_Monk_sit,'meditate-rise':originals.MonkH__Anim_Monk_sitrise});
function attr(bytes,meta){const pad=(4-length%4)%4;if(pad){parts.push(Buffer.alloc(pad));length+=pad;}let array=Buffer.from(bytes);const i=out.bufferViews.length;out.bufferViews.push({buffer:0,byteOffset:length,byteLength:array.length});parts.push(array);length+=array.length;out.accessors.push({...meta,bufferView:i,byteOffset:0});return out.accessors.length-1;}
const files={Idle:'ue-voxel/idle',Walking:'ue-voxel/walk',Running:'ue-voxel/run',Jump:'ue-voxel/jump'};
for(let i=1;i<=3;i++)files['slash-'+i]='ue-rapier/attack-'+i;
for(const key of ['dodge-forward','dodge-left','dodge-right','dodge-back','punch','charged-punch','hurt','death','skill-1','skill-2','skill-3','meditate-enter','meditate-rise','meditate-idle'])files[key]='ue-voxel/'+key;
for (const [role,file] of Object.entries(files)){const {doc,data}=read(file),input=doc.animations[0],samplers=[],channels=[],seen=new Map();let duration=0;
function copy(i){if(seen.has(i))return seen.get(i);let a=doc.accessors[i],v=doc.bufferViews[a.bufferView];if(v.byteStride||a.byteOffset)throw Error('Interleaved animation');const idx=attr(data.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),a);seen.set(i,idx);return idx;}
for(const ch of input.channels){const node=doc.nodes[ch.target.node],target=names.get(node.name),p=ch.target.path;if(target===undefined)throw Error(file+' '+node.name);if(node.name==='root'&&p==='translation')continue;
const s=input.samplers[ch.sampler];duration=Math.max(duration,doc.accessors[s.input].max[0]);const output=copy(s.output);
if(node.name==='root'&&p==='rotation'){const last=parts.at(-1);if(last.length!==doc.accessors[s.output].count*16)throw Error('rotation layout');const q=new Float32Array(last.buffer,last.byteOffset,last.length/4);const x=-q[0],y=-q[1],z=-q[2],w=q[3];for(let k=0;k<q.length;k+=4){const [a,b,c,d]=q.subarray(k,k+4);q.set([w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c],k);}}
channels.push({target:{node:target,path:p},sampler:samplers.length});samplers.push({...s,input:copy(s.input),output});}
if(lifts[role]){const l=lifts[role],pos=out.nodes[names.get('root')].translation,scale=1.75/(1.59749842-.00250002742),times=Float32Array.from(l,(_,i)=>i*duration/32),vals=Float32Array.from(l.flatMap(y=>[pos[0],pos[1]+y/scale,pos[2]]));channels.push({target:{node:names.get('root'),path:'translation'},sampler:samplers.length});samplers.push({input:attr(Buffer.from(times.buffer),{type:'SCALAR',componentType:5126,count:l.length,min:[0],max:[times.at(-1)]}),output:attr(Buffer.from(vals.buffer),{type:'VEC3',componentType:5126,count:l.length}),interpolation:'LINEAR'});}
out.animations.push({name:role,channels,samplers});}
out.buffers=[{byteLength:length}];const j=Buffer.from(JSON.stringify(out)),jl=Math.ceil(j.length/4)*4,bl=Math.ceil(length/4)*4,header=Buffer.alloc(20),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jl+bl,8);header.writeUInt32LE(jl,12);header.write('JSON',16);bh.writeUInt32LE(bl);bh.write('BIN\0',4);fs.writeFileSync('shanghai/actors/resident.glb',Buffer.concat([header,j,Buffer.alloc(jl-j.length,32),bh,...parts,Buffer.alloc(bl-length)]));console.log('Imported '+out.animations.length+' motions, '+out.skins[0].joints.length+' joints');
