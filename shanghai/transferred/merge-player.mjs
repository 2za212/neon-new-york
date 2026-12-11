// Offline author-source migration. The source tree is read-only.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const source=process.argv[2]??'D:/zaohua/enemy-combat-web';
const output=process.argv[3]??'D:/zaohua/integration-stage/actors/player.glb';
const read=file=>{
 const bytes=fs.readFileSync(file);if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Not GLB: '+file);
 const length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length).toString());
 const offset=20+length;return {json,bin:bytes.subarray(offset+8,offset+8+bytes.readUInt32LE(offset))};
};
const base=read(path.join(source,'character-motion/ue-voxel/idle.glb'));
const resident=read(new URL('../actors/resident.glb',import.meta.url));
const j={...base.json,accessors:[],bufferViews:[],animations:[]};
const jointByName=new Map(j.nodes.map((n,i)=>[n.name,i])),parts=[];
let byteLength=0;
const align=()=>{const pad=(4-byteLength%4)%4;if(pad){parts.push(Buffer.alloc(pad));byteLength+=pad;}};
const sources=[];
function bytes({json,bin},index){
 const view=json.bufferViews[index];assert.equal(view.buffer,0);
 return bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
}
function appendView(view,data){
 align();const index=j.bufferViews.length;
 j.bufferViews.push({...view,buffer:0,byteOffset:byteLength,byteLength:data.length});
 // Clip views are slices of multi-megabyte exports; retain only their bytes.
 parts.push(Buffer.from(data));byteLength+=data.length;return index;
}
function copyFrom(asset){
 const copiedViews=new Map(),copiedAccessors=new Map();
 function view(index){
  if(!copiedViews.has(index))copiedViews.set(index,appendView(asset.json.bufferViews[index],bytes(asset,index)));
  return copiedViews.get(index);
 }
 function accessor(index){
  if(!copiedAccessors.has(index)){
   const entry=asset.json.accessors[index];assert.ok(!entry.sparse,'Expected a packed GLB accessor');
   copiedAccessors.set(index,j.accessors.push({...entry,bufferView:view(entry.bufferView)})-1);
  }
  return copiedAccessors.get(index);
 }
 return {view,accessor};
}
const fromBase=copyFrom(base),fromResident=copyFrom(resident);
const original=base.json,donor=resident.json;
assert.equal(original.meshes.length,1);assert.equal(donor.meshes.length,1);
assert.equal(original.meshes[0].name,donor.meshes[0].name);
assert.equal(original.meshes[0].primitives.length,1);assert.equal(donor.meshes[0].primitives.length,1);
assert.equal(original.skins.length,1);assert.deepEqual(original.skins,donor.skins,'Resident uses a different skin layout');
assert.equal(original.nodes.length,donor.nodes.length);
for(const [i,node] of original.nodes.entries()){
 const {name:oldName,...old}=node,{name:newName,...next}=donor.nodes[i];
 if(old.skin===undefined)assert.equal(oldName,newName);
 // JSON round-trip also canonicalizes the exporters' signed zero components.
 assert.deepEqual(JSON.parse(JSON.stringify(old)),JSON.parse(JSON.stringify(next)),'Resident bind hierarchy / transform mismatch at node '+i);
}
for(const key of ['materials','textures','samplers'])assert.deepEqual(original[key],donor[key],key+' mismatch');
assert.equal(original.images.length,donor.images.length);
j.images=original.images.map((image,i)=>{
 const other=donor.images[i];assert.equal(image.mimeType,other.mimeType);
 assert.ok(bytes(base,image.bufferView).equals(bytes(resident,other.bufferView)),'Resident palette image changed');
 return {...image,bufferView:fromBase.view(image.bufferView)};
});
j.skins=original.skins.map(skin=>{
 const a=original.accessors[skin.inverseBindMatrices],b=donor.accessors[donor.skins[0].inverseBindMatrices];
 assert.deepEqual(a,b);assert.ok(bytes(base,a.bufferView).equals(bytes(resident,b.bufferView)),'Inverse bind matrices differ');
 return {...skin,inverseBindMatrices:fromBase.accessor(skin.inverseBindMatrices)};
});
const primitive=original.meshes[0].primitives[0],low=donor.meshes[0].primitives[0];
assert.equal(primitive.material,low.material);assert.equal(primitive.mode,low.mode);
assert.ok(!primitive.targets&&!low.targets);assert.deepEqual(Object.keys(primitive.attributes).sort(),Object.keys(low.attributes).sort());
const attributes={};
for(const [key,index] of Object.entries(low.attributes)){
 const hi=original.accessors[primitive.attributes[key]],lo=donor.accessors[index];
 assert.equal(hi.type,lo.type);assert.equal(hi.componentType,lo.componentType);assert.equal(hi.normalized,lo.normalized);
 if(key!=='POSITION'){attributes[key]=fromResident.accessor(index);continue;}
 // Avatar scale / floor placement are derived from mesh Y bounds. Keep those
 // identical so equipment sockets, sampled sweeps and authored foot lifts keep
 // their original world scale. The donor has axis-aligned voxel normals.
 const view=donor.bufferViews[lo.bufferView],data=Buffer.from(bytes(resident,lo.bufferView));
 assert.equal(lo.type,'VEC3');assert.equal(lo.componentType,5126);assert.ok(!view.byteStride&&!lo.byteOffset);
 assert.equal(data.length,lo.count*12);
 const oldMin=Math.fround(hi.min[1]),oldMax=Math.fround(hi.max[1]);
 const lowMin=Math.fround(lo.min[1]),lowMax=Math.fround(lo.max[1]);
 const gain=(oldMax-oldMin)/(lowMax-lowMin);
 assert.ok(Math.abs(gain-1)<.01&&Math.abs(oldMin-lowMin)<.01,'Incompatible player geometry height');
 let minY=Infinity,maxY=-Infinity;
 for(let i=0;i<lo.count;i++){
  const offset=i*12+4,y=Math.fround((data.readFloatLE(offset)-lowMin)*gain+oldMin);
  data.writeFloatLE(y,offset);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 assert.equal(minY,oldMin);assert.equal(maxY,oldMax);
 const min=[...lo.min],max=[...lo.max];min[1]=minY;max[1]=maxY;
 attributes[key]=j.accessors.push({...lo,min,max,bufferView:appendView(view,data)})-1;
}
j.meshes=[{...original.meshes[0],primitives:[{...primitive,attributes,indices:fromResident.accessor(low.indices)}]}];
// Native SkinAsset uses explicit Name paths; the UE exporter left its mesh
// parent unnamed. Naming that parent changes no transforms or animation keys.
j.nodes.forEach((node,index)=>{if(!node.name)node.name='PlayerRig_'+index;});
for(const directory of ['ue-voxel','ue-rapier']){
 for(const file of fs.readdirSync(path.join(source,'character-motion',directory)).filter(f=>f.endsWith('.glb')&&f!=='sword.glb').sort()){
  const {json,bin}=read(path.join(source,'character-motion',directory,file));
  if(!json.animations?.length)continue;
  const animations=json.animations;if(animations.length!==1)throw Error('Expected single clip: '+file);
  const sourceClip=animations[0],key=directory+'__'+file.slice(0,-4),copyAccessor=copyFrom({json,bin}).accessor;
  const channels=sourceClip.channels.map(channel=>{
   const sourceNode=json.nodes[channel.target.node],node=jointByName.get(sourceNode.name);
   if(node===undefined)throw Error('Unknown player bone '+sourceNode.name+' in '+file);
   const target=j.nodes[node];for(const property of ['translation','rotation','scale']){
    if(JSON.stringify(sourceNode[property]??null)!==JSON.stringify(target[property]??null))throw Error('Bind pose mismatch '+sourceNode.name+' '+property+' in '+file);
   }
   return {...channel,target:{...channel.target,node}};
  });
  const samplers=sourceClip.samplers.map(s=>({...s,input:copyAccessor(s.input),output:copyAccessor(s.output)}));
  j.animations.push({...sourceClip,name:key,channels,samplers});sources.push({path:'./'+directory+'/'+file,key,name:sourceClip.name});
 }
}
align();j.buffers=[{byteLength}];
const text=Buffer.from(JSON.stringify(j)),jsonPadding=(4-text.length%4)%4,json=Buffer.concat([text,Buffer.alloc(jsonPadding,0x20)]);
const bin=Buffer.concat(parts),header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
binHeader.writeUInt32LE(bin.length,0);binHeader.writeUInt32LE(0x004e4942,4);
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,Buffer.concat([header,json,binHeader,bin]));
fs.writeFileSync(output.replace(/\.glb$/,'.sources.json'),JSON.stringify(sources,null,2)+'\n');
console.log(JSON.stringify({output,bytes:fs.statSync(output).size,clips:sources.length,bones:j.skins[0].joints.length,
 vertices:j.accessors[attributes.POSITION].count,triangles:j.accessors[j.meshes[0].primitives[0].indices].count/3}));
