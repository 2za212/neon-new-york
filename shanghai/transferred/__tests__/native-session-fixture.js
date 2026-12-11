// Test-only native asset boundary. Source decoding uses ForgeAX's official glTF
// parser; runtime actor/session code still receives only GUID-loaded payloads.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseGlb,meshIrToMeshAsset,toMaterialAsset} from '@forgeax/engine/gltf';
import {Transform,Children,Name} from '@forgeax/engine/scene';
import {AnimationTargetId} from '@forgeax/engine/animation';
import {MeshFilter,MeshRenderer} from '@forgeax/engine/render';
import {Skin} from '@forgeax/engine/skinning';

const folder=fileURLToPath(new URL('../actors/',import.meta.url));
const ok=value=>({ok:true,value,unwrap:()=>value});
export function nativeSourceFixture({textureOwner}={}){
 let serial=1,nextHandle=1000;
 const records=new Map(),resources=new Map(),loaded=new Map(),sources=new Map(),requests=[];
 for(const name of ['player','CyberRat','HoundKing','Nemesis','OldZhuo','RecyclingBoss','ThunderSpider','sword','sword-preview','effects/circle_slash']){
  const meta=JSON.parse(fs.readFileSync(path.join(folder,name+'.glb.meta.json'),'utf8'));
  for(const item of meta.subAssets)sources.set(item.guid,{...item,file:name,meta});
 }
 for(const directory of ['effects','fulton'])for(const name of fs.readdirSync(path.join(folder,directory)).filter(file=>/\.(png|wav)\.meta\.json$/.test(file))){
  const meta=JSON.parse(fs.readFileSync(path.join(folder,directory,name),'utf8'));
  for(const item of meta.subAssets)sources.set(item.guid,{...item,file:directory+'/'+name.slice(0,-10),meta});
 }
 const docs=new Map();
 async function documentFor(file){
  if(docs.has(file))return docs.get(file);
  const request=(async()=>{const buffer=fs.readFileSync(path.join(folder,file+'.glb'));const result=await parseGlb(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),file+'.glb');
   if(!result.ok)throw result.error;return result.value;})();docs.set(file,request);return request;
 }
 function store(payload){const handle=nextHandle++;resources.set(handle,payload);return handle;}
 function component(entity,token){return records.get(entity)?.get(token);}
 function spawn(values){const entity=serial++;records.set(entity,new Map(values));return entity;}
 const world={
  get:(entity,token)=>records.get(entity)?.has(token)?ok(component(entity,token)):{ok:false},
  set:(entity,token,values)=>{const data=component(entity,token);records.get(entity).set(token,{...data,...values});return ok();},
  addComponent:(entity,{component:token,data})=>{records.get(entity).set(token,data);return ok();},
  removeComponent:(entity,token)=>{records.get(entity).delete(token);return ok();},
  removeTree:root=>{function visit(entity){for(const child of component(entity,Children)?.entities??[])visit(child);records.delete(entity);}visit(root);},
 };
 async function load(guid,kind){
  requests.push({guid,kind});if(loaded.has(guid))return ok(loaded.get(guid));
  const item=sources.get(guid);if(!item||item.kind!==kind)throw Error('Fixture GUID kind mismatch '+kind+' '+guid);
  let payload;
  if(kind==='texture')payload={kind,shape:{viewDimension:'2d',extent:{width:2,height:2}},format:'rgba8unorm',data:new Uint8Array(16).fill(255),colorSpace:item.meta.importSettings.colorSpace,mips:{kind:'none'}};
  else if(kind==='audio')payload={kind,sourceKey:item.sourceKey,mediaType:'audio/wav',bytes:new Uint8Array(fs.readFileSync(path.join(folder,item.file)))};
  else{
   const doc=await documentFor(item.file);
   if(kind==='scene')payload={kind,file:item.file,doc};
   else if(kind==='animation-clip')payload={kind,...doc.animationClips[item.sourceIndex]};
   else if(kind==='skeleton')payload={kind,...doc.skeletons[item.sourceIndex]};
   else if(kind==='mesh'){
    const result=meshIrToMeshAsset(doc.meshes.filter(mesh=>mesh.meshIndex===item.sourceIndex));if(!result.ok)throw result.error;payload=result.value;
   }else payload={kind};
  }
  const handle=textureOwner&&kind==='texture'?textureOwner.create(payload).unwrap():store(payload);
  resources.set(handle,payload);loaded.set(guid,handle);return ok(handle);
 }
 const assets={load,read:handle=>ok(resources.get(handle)),release:handle=>{requests.push({release:handle});return ok();},
  create:payload=>ok(store(payload)),replace:(handle,payload)=>{resources.set(handle,payload);return ok();},
  instantiate:handle=>{
   const {file,doc}=resources.get(handle),identity=()=>({pos:[0,0,0],quat:[0,0,0,1],scale:[1,1,1]});
   const root=spawn([[Transform,identity()]]),entities=[],byPath=new Map(),targetIds=new Map();
   // Geometry, hierarchy, clip samplers and material contracts are real source
   // products. Pixels remain tiny placeholders: this test does not render.
   const textureHandles=new Map((doc.textures??[]).map((_,index)=>[index,store({kind:'texture',shape:{viewDimension:'2d',extent:{width:2,height:2}},format:'rgba8unorm',data:new Uint8Array(16).fill(255),colorSpace:'srgb',mips:{kind:'none'}})]));
   const materialHandles=doc.materials.map(material=>store(toMaterialAsset(material,{textureHandles})));
   for(const clip of doc.animationClips)for(const channel of clip.channels)targetIds.set(channel.targetNodeIndex,channel.targetId);
   const meta=JSON.parse(fs.readFileSync(path.join(folder,file+'.glb.meta.json'),'utf8'));
   for(const [index,node]of doc.nodes.entries()){
    const {translation:pos,rotation:quat,scale}=node.transform;
    const values=[[Name,{value:node.name??''}],[Transform,{pos:[...pos],quat:[...quat],scale:[...scale]}]];
    if(targetIds.has(index))values.push([AnimationTargetId,{value:targetIds.get(index)}]);
    if(node.meshIndex!==null){
     const meshItem=meta.subAssets.find(item=>item.kind==='mesh'&&item.sourceIndex===node.meshIndex);
     let meshHandle=loaded.get(meshItem.guid);
     if(meshHandle===undefined){const result=meshIrToMeshAsset(doc.meshes.filter(mesh=>mesh.meshIndex===node.meshIndex));if(!result.ok)throw result.error;meshHandle=store(result.value);loaded.set(meshItem.guid,meshHandle);}
     const materials=doc.meshes.filter(mesh=>mesh.meshIndex===node.meshIndex).map(mesh=>materialHandles[mesh.materialIndex]??999);
     // Match the cooked glTF scene: the renderer inherits mesh-owned slots.
     const mesh=resources.get(meshHandle);
     mesh.materialSlots=mesh.materialSlots.map((slot,i)=>({...slot,defaultMaterial:materials[i]}));
     values.push([MeshFilter,{assetHandle:meshHandle}],[MeshRenderer,{materials:[]}]);
    }
    entities.push(spawn(values));
   }
   function connect(index,parent,prefix){const node=doc.nodes[index],entity=entities[index],name=prefix?prefix+'/'+node.name:node.name;byPath.set(name,entity);
    const siblings=component(parent,Children)?.entities??[];records.get(parent).set(Children,{entities:[...siblings,entity]});for(const child of node.children)connect(child,entity,name);}
   for(const index of doc.scenes[doc.defaultSceneIndex].nodes)connect(index,root,'');
   for(const [index,node]of doc.nodes.entries())if(node.skinIndex!==null){
    const skeleton=doc.skeletons[node.skinIndex],joints=skeleton.jointPaths.map(name=>byPath.get(name));
    if(joints.some(joint=>joint===undefined))throw Error('Fixture joint path missing '+file);
    const skeletonItem=meta.subAssets.find(item=>item.kind==='skeleton'&&item.sourceIndex===node.skinIndex);
    let skeletonHandle=loaded.get(skeletonItem.guid);if(skeletonHandle===undefined){skeletonHandle=store({kind:'skeleton',...skeleton});loaded.set(skeletonItem.guid,skeletonHandle);}
    records.get(entities[index]).set(Skin,{skeleton:skeletonHandle,joints});
   }
   return ok(root);
  },
 };
 return {world,assets,records,requests};
}

export class TestSurface extends EventTarget{
 constructor(){super();this.nodes=new Map();this.children=[];this.dataset={};this.style={setProperty(){},removeProperty(){}};this.hidden=false;this.classes=new Set();
  this.classList={add:(...keys)=>keys.forEach(key=>this.classes.add(key)),toggle:(key,value)=>value?this.classes.add(key):this.classes.delete(key),remove:(...keys)=>keys.forEach(key=>this.classes.delete(key)),contains:key=>this.classes.has(key)};
  this.listeners=new Set();this.attributes=new Map();}
 querySelector(key){if(!this.nodes.has(key)){const node=new TestSurface();node.ownerDocument=this.ownerDocument;node.parentNode=this;this.nodes.set(key,node);}return this.nodes.get(key);}
 querySelectorAll(){return [];}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 prepend(...nodes){for(const node of nodes.reverse()){node.parentNode=this;this.children.unshift(node);}}
 appendChild(node){this.append(node);return node;}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 after(...nodes){this.parentNode?.append(...nodes);}showModal(){this.open=true;}close(){this.open=false;}
 remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);}
 focus(){}contains(){return false;}closest(){return null;}matches(){return false;}
 setAttribute(key,value){this.attributes.set(key,value);}removeAttribute(key){this.attributes.delete(key);}getAttribute(key){return this.attributes.get(key);}
 getBoundingClientRect(){return {x:0,y:0,left:0,top:0,width:1280,height:720};}
 getContext(){return new Proxy({measureText:text=>({width:String(text).length*7}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),getImageData:()=>({data:new Uint8ClampedArray(16)})},{get:(object,key)=>object[key]??(()=>{})});}
 addEventListener(type,handler,options){super.addEventListener(type,handler,options);this.listeners.add(handler);}
 removeEventListener(type,handler,options){super.removeEventListener(type,handler,options);this.listeners.delete(handler);}
}
export function testDocument(){
 const win=new TestSurface(),document=new TestSurface();document.defaultView=win;document.body=new TestSurface();document.head=new TestSurface();document.ownerDocument=document;
 document.createElement=()=>{const node=new TestSurface();node.ownerDocument=document;return node;};document.createElementNS=document.createElement;
 win.matchMedia=()=>Object.assign(new TestSurface(),{matches:false});win.innerWidth=1280;win.innerHeight=720;
 const canvas=document.createElement('canvas');return {document,canvas,win};
}
