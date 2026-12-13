import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {AssetGuid} from '@forgeax/engine/pack/guid';

const city=new URL('../shanghai/city/',import.meta.url);
const moving=name=>name.startsWith('tile_moving-');
const hash=body=>createHash('sha256').update(body).digest('hex');

function parseBank(raw){
 const length=raw.readUInt32LE(12);
 assert.equal(raw.toString('ascii',0,4),'glTF');
 assert.equal(raw.readUInt32LE(4),2);
 assert.equal(raw.length,raw.readUInt32LE(8));
 assert.equal(raw.toString('ascii',16,20),'JSON');
 assert.equal(raw.toString('ascii',24+length,27+length),'BIN');
 const document=JSON.parse(raw.subarray(20,20+length));
 assert.equal(document.buffers.length,1);
 assert.equal(document.scenes.length,1);
 assert.equal(document.meshes.length,document.nodes.length);
 const body=raw.subarray(28+length);
 return document.meshes.map((mesh,index)=>{
  const node=document.nodes[index];
  assert.equal(node.mesh,index);
  assert.equal(node.name,mesh.name);
  const [primitive,...rest]=mesh.primitives;
  assert.ok(primitive&&!rest.length&&!primitive.material&&!primitive.targets);
  const attribute=index=>{
   const details=document.accessors[index];
   const view=document.bufferViews[details.bufferView];
   const start=view.byteOffset??0;
   return {details,view,data:body.subarray(start,start+view.byteLength)};
  };
  const attrs=Object.entries(primitive.attributes).map(([name,i])=>[name,attribute(i)]);
  return {mesh:mesh.name,attrs,indices:attribute(primitive.indices)};
 });
}

function buildBank(meshes){
 const doc={asset:{version:'2.0'},buffers:[{byteLength:0}],bufferViews:[],accessors:[],meshes:[],nodes:[],scenes:[{nodes:[]}],scene:0};
 const chunks=[];
 let bytes=0;
 function append({details,view,data}){
  const pad=(4-bytes%4)%4;
  if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}
  const bufferView=doc.bufferViews.length;
  doc.bufferViews.push({...view,byteOffset:bytes});
  doc.accessors.push({...details,bufferView});
  chunks.push(data);bytes+=data.length;
  return doc.accessors.length-1;
 }
 for(const {mesh,attrs,indices} of meshes){
  const index=doc.meshes.length;
  const attributes=Object.fromEntries(attrs.map(([name,a])=>[name,append(a)]));
  doc.meshes.push({name:mesh,primitives:[{attributes,indices:append(indices)}]});
  doc.nodes.push({mesh:index,name:mesh});
  doc.scenes[0].nodes.push(index);
 }
 doc.buffers[0].byteLength=bytes;
 const json=Buffer.from(JSON.stringify(doc)),j=Math.ceil(json.length/4)*4,k=Math.ceil(bytes/4)*4;
 const head=Buffer.alloc(20),bin=Buffer.alloc(8);
 head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+j+k,8);head.writeUInt32LE(j,12);head.write('JSON',16);
 bin.writeUInt32LE(k,0);bin.write('BIN\0',4);
 return Buffer.concat([head,json,Buffer.alloc(j-json.length,32),bin,...chunks,Buffer.alloc(k-bytes)]);
}

function buildMetadata(file,bank,meshes,scene,subAssets,descriptors,overrides){
 const outputKeys=new Set(meshes.map(({mesh})=>'mesh:'+mesh));
 return {
  ...bank.meta,
  source:file,
  importSettings:{...bank.meta.importSettings,diagnostics:{...bank.meta.importSettings.diagnostics,
   nodeNames:meshes.map(row=>row.mesh),
  }},
  sourceOverrideDescriptors:descriptors.filter(row=>outputKeys.has(row.sourceKey)),
  sourceOverrides:Object.fromEntries(Object.entries(overrides).filter(([key])=>outputKeys.has(key))),
  subAssets:[...meshes.map(({mesh},sourceIndex)=>({...subAssets.get(mesh),sourceIndex})),scene]
 };
}

function write(file,data,meta){
 fs.writeFileSync(new URL(file,city),data);
 fs.writeFileSync(new URL(file+'.meta.json',city),JSON.stringify(meta,null,2)+'\n');
}

const fleet='fleet.glb';
const findReplaced=()=>{
 const entries=fs.readdirSync(city).filter(name=>/^bank-\d+\.glb\.meta\.json$/.test(name));
 return entries.flatMap(name=>{
  const meta=JSON.parse(fs.readFileSync(new URL(name,city),'utf8'));
  if(!meta.subAssets.some(asset=>asset.kind==='mesh'&&moving(asset.name)))return [];
  const file=name.slice(0,-'.meta.json'.length);
  return [{file,meta,meshes:parseBank(fs.readFileSync(new URL(file,city)))}];
 });
};
const banks=findReplaced();
if(banks.length===0){
 assert.ok(fs.existsSync(new URL(fleet,city)),'No fleet or moving tile declarations found');
 console.log('Fleet meshes already have their own bank');
}else{
 const subAssets=new Map(banks.flatMap(({meta})=>meta.subAssets.filter(a=>a.kind==='mesh').map(a=>[a.name,a])));
 const descriptors=banks.flatMap(({meta})=>meta.sourceOverrideDescriptors);
 const overrides=Object.assign({},...banks.map(({meta})=>meta.sourceOverrides));
 const meshes=banks.flatMap(({meshes})=>meshes.filter(({mesh})=>moving(mesh)));
 assert.equal(meshes.length,8);
 assert.equal(new Set(meshes.map(({mesh})=>mesh)).size,meshes.length);
 assert.ok(meshes.every(({mesh})=>subAssets.has(mesh)));
 assert.ok(!fs.existsSync(new URL(fleet,city)),'A fleet bank already exists');
 const namespace=AssetGuid.parse('8f477248-b669-4a9c-ada8-bfb5a49ecd32').value;
 const scene={guid:AssetGuid.format(AssetGuid.derive(namespace,'city/fleet-scene')),kind:'scene',sourceIndex:0,sourceKey:'scene'};
 const fleetData=buildBank(meshes);
 const fleetMeta=buildMetadata(fleet,banks[0],meshes,scene,subAssets,descriptors,overrides);
 const retained=banks.map(bank=>{
  const remaining=bank.meshes.filter(({mesh})=>!moving(mesh));
  assert.ok(remaining.length);
  const scene=bank.meta.subAssets.find(asset=>asset.kind==='scene');
  assert.ok(scene);
  return {file:bank.file,data:buildBank(remaining),meta:buildMetadata(bank.file,bank,remaining,scene,subAssets,descriptors,overrides)};
 });
 // Compare the full position, material and topology byte streams after the split.
 const payloadsByName=meshes=>new Map(meshes.map(({mesh,attrs,indices})=>[mesh,
  hash(Buffer.concat([...attrs.map(([,a])=>a.data),indices.data]))]));
 const previous=payloadsByName(banks.flatMap(bank=>bank.meshes));
 const current=payloadsByName([fleetData,...retained.map(bank=>bank.data)].flatMap(parseBank));
 assert.deepEqual(current,previous);
 write(fleet,fleetData,fleetMeta);
 for(const {file,data,meta} of retained)write(file,data,meta);
 console.log(JSON.stringify({isolated:meshes.length,verified:previous.size,fleetSourceBytes:fleetData.length}));
}
