import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const weightTotal=255;

function accessorView(document,binary,index,type,component,bytes){
 const accessor=document.accessors[index],view=document.bufferViews[accessor.bufferView];
 assert.equal(accessor.type,type);
 assert.equal(accessor.componentType,component);
 assert.ok(!view.byteStride&&!accessor.sparse,'Expected a packed resident mesh accessor');
 const offset=(view.byteOffset??0)+(accessor.byteOffset??0);
 return binary.subarray(offset,offset+accessor.count*bytes);
}

function weightsForVertex(influences){
 const chosen=[...influences].sort(([jointA,weightA],[jointB,weightB])=>weightB-weightA||jointA-jointB).slice(0,4);
 const total=chosen.reduce((sum,[,value])=>sum+value,0);
 assert.ok(total>0,'The resident has a vertex with no skin weight');
 const quantized=chosen.map(([joint,value])=>{
  const scaled=value*weightTotal/total,weight=Math.floor(scaled);
  return {joint,weight,remainder:scaled-weight};
 });
 const short=weightTotal-quantized.reduce((sum,{weight})=>sum+weight,0);
 const remainders=[...quantized].sort((a,b)=>b.remainder-a.remainder||a.joint-b.joint);
 for(let i=0;i<short;i++)remainders[i].weight++;
 const jointIds=[0,0,0,0],weights=[0,0,0,0];
 quantized.filter(entry=>entry.weight>0).sort((a,b)=>b.weight-a.weight||a.joint-b.joint)
  .forEach(({joint,weight},i)=>{jointIds[i]=joint;weights[i]=weight;});
 return {jointIds,weights};
}

export function stitchResidentSkin(document,binary){
 assert.equal(document.meshes.length,1);
 assert.equal(document.meshes[0].primitives.length,1);
 const {attributes,indices}=document.meshes[0].primitives[0];
 const count=document.accessors[attributes.POSITION].count;
 const positions=accessorView(document,binary,attributes.POSITION,'VEC3',5126,12);
 const joints=accessorView(document,binary,attributes.JOINTS_0,'VEC4',5121,4);
 const weights=accessorView(document,binary,attributes.WEIGHTS_0,'VEC4',5121,4);
 assert.equal(joints.length,count*4);
 assert.equal(weights.length,count*4);
 assert.equal(document.accessors[attributes.WEIGHTS_0].normalized,true);
 const indexType=document.accessors[indices].componentType;
 assert.ok(indexType===5123||indexType===5125);
 const indexSize=indexType===5123?2:4;
 const triangles=accessorView(document,binary,indices,'SCALAR',indexType,indexSize);
 assert.equal(triangles.length%(3*indexSize),0);

 const corners=new Map();
 const cornerByVertex=Int32Array.from({length:count},(_,i)=>{
  const offset=i*12;
  const key=[0,4,8].map(channel=>Math.round(positions.readFloatLE(offset+channel)*1e6)).join(',');
  if(!corners.has(key))corners.set(key,corners.size);
  return corners.get(key);
 });
 const edges=new Map();
 function edge(a,b){
  const x=cornerByVertex[a],y=cornerByVertex[b];
  const key=x<y?x*corners.size+y:y*corners.size+x;
  if(!edges.has(key))edges.set(key,[]);
  edges.get(key).push(x<y?[a,b]:[b,a]);
 }
 const readIndex=offset=>indexSize===2?triangles.readUInt16LE(offset):triangles.readUInt32LE(offset);
 for(let start=0;start<triangles.length;start+=3*indexSize){
  const a=readIndex(start),b=readIndex(start+indexSize),c=readIndex(start+2*indexSize);
  edge(a,b);edge(b,c);edge(c,a);
 }
 const parent=Int32Array.from({length:count},(_,i)=>i);
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
  return i;
 }
 for(const pairs of edges.values()){
  // A single surface can split at hard normals and palette UVs. Connecting
  // manifold edges closes those seams without joining voxel shells that touch.
  if(pairs.length!==2)continue;
  const [[a,b],[c,d]]=pairs;
  parent[root(c)]=root(a);
  parent[root(d)]=root(b);
 }

 const groups=new Map();
 for(let i=0;i<count;i++){
  const id=root(i);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(i);
 }
 let changedVertices=0;
 for(const group of groups.values()){
  if(group.length===1)continue;
  const influences=new Map();
  for(const vertex of group){
   for(let lane=0;lane<4;lane++){
    const index=vertex*4+lane,weight=weights[index],joint=joints[index];
    if(weight)influences.set(joint,(influences.get(joint)??0)+weight);
   }
  }
  const canonical=weightsForVertex(influences);
  for(const vertex of group){
   let changed=false;
   for(let lane=0;lane<4;lane++){
    const index=vertex*4+lane;
    changed ||= joints[index]!==canonical.jointIds[lane]||weights[index]!==canonical.weights[lane];
    joints[index]=canonical.jointIds[lane];
    weights[index]=canonical.weights[lane];
   }
   if(changed)changedVertices++;
  }
 }
 return {vertices:count,changedVertices};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const path=process.argv[2]??new URL('../shanghai/actors/resident.glb',import.meta.url);
 const model=readFileSync(path);
 assert.equal(model.toString('ascii',0,4),'glTF');
 const jsonEnd=20+model.readUInt32LE(12);
 const document=JSON.parse(model.toString('utf8',20,jsonEnd));
 assert.equal(model.toString('ascii',jsonEnd+4,jsonEnd+8),'BIN\0');
 const binary=model.subarray(jsonEnd+8);
 const result=stitchResidentSkin(document,binary);
 if(result.changedVertices)writeFileSync(path,model);
 console.log(JSON.stringify(result));
}
