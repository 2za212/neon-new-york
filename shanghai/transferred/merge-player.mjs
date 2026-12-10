// Offline author-source migration. The source tree is read-only.
import fs from 'node:fs';
import path from 'node:path';
const source=process.argv[2]??'D:/zaohua/enemy-combat-web';
const output=process.argv[3]??'D:/zaohua/integration-stage/actors/player.glb';
const read=file=>{
 const bytes=fs.readFileSync(file);if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Not GLB: '+file);
 const length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length).toString());
 const offset=20+length;return {json,bin:bytes.subarray(offset+8,offset+8+bytes.readUInt32LE(offset))};
};
const base=read(path.join(source,'character-motion/ue-voxel/idle.glb'));
const j=base.json,jointByName=new Map(j.nodes.map((n,i)=>[n.name,i])),parts=[base.bin];
// Native SkinAsset uses explicit Name paths; the UE exporter left its mesh
// parent unnamed. Naming that parent changes no transforms or animation keys.
j.nodes.forEach((node,index)=>{if(!node.name)node.name='PlayerRig_'+index;});
let byteLength=base.bin.length;
const align=()=>{const pad=(4-byteLength%4)%4;if(pad){parts.push(Buffer.alloc(pad));byteLength+=pad;}};
const sources=[];j.animations=[];
for(const directory of ['ue-voxel','ue-rapier']){
 for(const file of fs.readdirSync(path.join(source,'character-motion',directory)).filter(f=>f.endsWith('.glb')&&f!=='sword.glb').sort()){
  const {json,bin}=read(path.join(source,'character-motion',directory,file));
  if(!json.animations?.length)continue;
  const animations=json.animations;if(animations.length!==1)throw Error('Expected single clip: '+file);
  const sourceClip=animations[0],key=directory+'__'+file.slice(0,-4),accessors=new Map();
  const copyAccessor=index=>{
   if(accessors.has(index))return accessors.get(index);
   const accessor=json.accessors[index];if(accessor.sparse)throw Error('Unexpected sparse animation accessor');
   const view=json.bufferViews[accessor.bufferView];align();
   const viewIndex=j.bufferViews.length;parts.push(bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength));
   j.bufferViews.push({...view,buffer:0,byteOffset:byteLength});byteLength+=view.byteLength;
   const result=j.accessors.length;j.accessors.push({...accessor,bufferView:viewIndex});accessors.set(index,result);return result;
  };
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
console.log(JSON.stringify({output,bytes:fs.statSync(output).size,clips:sources.length,meshCount:j.meshes.length,bones:j.skins[0].joints.length}));
