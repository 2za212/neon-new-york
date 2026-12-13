import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {keepActiveOverrides} from './mesh-overrides.mjs';

const root=new URL('../',import.meta.url);
// --air bakes a separate streaming level for elevated stops, leaving street meshes intact.
const air=process.argv.includes('--air');
const prefix=air?'air_':'distance_';
const output=new URL(air?'shanghai/city-air/':'shanghai/city-lod/',root);
const cliff=4.25;
const pin=[
 'tile_-1_-1','tile_0_-1','tile_0_-3','tile_0_-4','tile_1_-3','tile_1_-4','tile_0_-2',
 'tile_survey_1_-2',
];
const extra=3;
const layouts={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const components={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const wantedName=/^tile_(?:survey_)?-?\d+_-?\d+$/;

function readBank(file){
 const data=fs.readFileSync(file),headerLength=data.readUInt32LE(12);
 if(data.toString('ascii',0,4)!=='glTF'||data.readUInt32LE(4)!==2||
    data.toString('ascii',16,20)!=='JSON'||data.toString('ascii',24+headerLength,27+headerLength)!=='BIN')
  throw Error('Unexpected tile bank '+file.pathname);
 const document=JSON.parse(data.subarray(20,20+headerLength));
 return {document,read(index){
  const attribute=document.accessors[index],view=document.bufferViews[attribute.bufferView];
  const {componentType,count,type}=attribute;
  const ArrayType=components[componentType],width=layouts[type];
  if(!ArrayType||!width||view.byteStride&&view.byteStride!==width*ArrayType.BYTES_PER_ELEMENT)
   throw Error('Unexpected district accessor '+index+' in '+file.pathname);
  const offset=data.byteOffset+28+headerLength+(view.byteOffset??0)+(attribute.byteOffset??0);
  return {attribute,width,data:new ArrayType(data.buffer,offset,count*width)};
 }};
}

function reduce(bank,mesh,authoring=false){
 if(mesh.primitives.length!==1)throw Error('Unexpected primitive count: '+mesh.name);
 const primitive=mesh.primitives[0], {POSITION:position,TEXCOORD_1:style}=primitive.attributes;
 const p=bank.read(position).data,s=bank.read(style).data,indices=bank.read(primitive.indices).data;
 const survey=mesh.name==='tile_survey_1_-2';
 const positions=survey?p.slice():p;
 const microFaces=survey?microSurveyFaces(p,s,indices,positions):undefined;
 const remap=new Int32Array(p.length/3).fill(-1);
 const used=new Uint32Array(p.length/3);
 const kept=new Uint32Array(indices.length);
 let vertexCount=0,indexCount=0;
 // Roof crowns and load-bearing surfaces occupy larger connected faces. Only
 // prune small ornament faces in the converted solid/metal styles above play.
 const cutoff=authoring?1.28:.76;
 const diameter=authoring?3.2:2.35;
 const occupied=new Map();
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,styleAt=s[indices[i]*2];
  if(air){
   // Keep the silhouette, all encoded facades, transit strips, and shop volumes.
   // Test triangle area and span, not a proportion of vertices. Long, narrow
   // coping pieces and broad roof planes matter in a view from above.
   const essential=styleAt>=1&&styleAt<=4||styleAt>=46&&styleAt<80;
   if(!essential){
    const ax=p[b]-p[a],ay=p[b+1]-p[a+1],az=p[b+2]-p[a+2];
    const bx=p[c]-p[a],by=p[c+1]-p[a+1],bz=p[c+2]-p[a+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const area4=nx*nx+ny*ny+nz*nz;
    const major=ny>0&&ny*ny>.65*area4;
    const trim=styleAt===81||styleAt===83||styleAt===85;
    const minArea=trim?(major?3.2:5.5):major?1.1:styleAt===5||styleAt===6?1.2:3.1;
    const span2=Math.max(ax*ax+ay*ay+az*az,bx*bx+by*by+bz*bz,(ax-bx)**2+(ay-by)**2+(az-bz)**2);
    if(area4<4*minArea*minArea&&(trim?(span2<196||area4<20):(span2<64||area4<1.5)))continue;
   }
  }else if((styleAt===81||styleAt===85)&&s[indices[i+1]*2]===styleAt&&s[indices[i+2]*2]===styleAt&&
     Math.min(p[a+1],p[b+1],p[c+1])>cliff){
   const ax=p[b]-p[a],ay=p[b+1]-p[a+1],az=p[b+2]-p[a+2];
   const bx=p[c]-p[a],by=p[c+1]-p[a+1],bz=p[c+2]-p[a+2];
   const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
   const crossSquared=nx*nx+ny*ny+nz*nz;
   // Keep dominant upward-facing roof pieces and elongated parapet profiles.
   const roof=ny>0&&ny*ny>.86*crossSquared&&Math.abs(ax*bz-az*bx)>.75;
   if(!roof&&crossSquared<(2*cutoff)**2&&
      Math.max(ax*ax+ay*ay+az*az,bx*bx+by*by+bz*bz,(ax-bx)**2+(ay-by)**2+(az-bz)**2)<diameter**2)
    continue;
  }
  if(microFaces?.[i/3]){
   const ax=positions[b]-positions[a],ay=positions[b+1]-positions[a+1],az=positions[b+2]-positions[a+2];
   const bx=positions[c]-positions[a],by=positions[c+1]-positions[a+1],bz=positions[c+2]-positions[a+2];
   const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
   if(nx*nx+ny*ny+nz*nz<1e-8)continue;
   const points=[a,b,c].map(at=>positions[at]+','+positions[at+1]+','+positions[at+2]).sort();
   const key=points.join('/');
   const prior=occupied.get(key);
   // Coincident front faces are invisible over one another. Preserve opposite
   // winding because the renderer can approach a piece from either side.
   if(prior&&nx*prior[0]+ny*prior[1]+nz*prior[2]>0)continue;
   occupied.set(key,[nx,ny,nz]);
  }
  for(let j=0;j<3;j++){
   const source=indices[i+j];
   if(remap[source]<0){
    remap[source]=vertexCount;
    used[vertexCount++]=source;
   }
   kept[indexCount++]=remap[source];
  }
 }
 if(!indexCount)throw Error('Empty proxy for '+mesh.name);
 const samples=Object.entries(primitive.attributes).map(([name,index])=>[name,bank.read(index)]);
 const stride=samples.reduce((sum,[,entry])=>sum+entry.width*entry.data.BYTES_PER_ELEMENT,0);
 const indexSize=vertexCount<=65536?2:4;
 const bytes=vertexCount*stride+indexCount*indexSize;
 const sourceBytes=p.length/3*stride+indices.byteLength;
 return {vertexCount, indexCount, sourceTriangles:indices.length/3, bytes, sourceBytes, compact(){
  return {
   attributes:samples.map(([name,{attribute,width,data}])=>{
    const compact=new data.constructor(vertexCount*width);
    for(let i=0;i<vertexCount;i++){
     const start=used[i]*width;
     for(let j=0;j<width;j++)compact[i*width+j]=(name==='POSITION'?positions:data)[start+j];
    }
    return [name,attribute,compact];
   }),
   indices:indexSize===2?Uint16Array.from(kept.subarray(0,indexCount)):kept.subarray(0,indexCount),
  };
 }};
}

function microSurveyFaces(positions,styles,indices,snapped){
 const locked=new Uint8Array(positions.length/3);
 const faces=new Uint8Array(indices.length/3);
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const compact=Math.min(positions[a+1],positions[b+1],positions[c+1])>.015
   &&Math.max(positions[a+1],positions[b+1],positions[c+1])<.92
   &&styles[indices[i]*2]===0&&styles[indices[i+1]*2]===0&&styles[indices[i+2]*2]===0
   && Math.max(...[0,1,2].map(axis=>Math.max(positions[a+axis],positions[b+axis],positions[c+axis])-
     Math.min(positions[a+axis],positions[b+axis],positions[c+axis])))<.39;
  if(compact){faces[i/3]=1;continue;}
  locked[indices[i]]=locked[indices[i+1]]=locked[indices[i+2]]=1;
 }
 // The optional market survey contains hundreds of thousands of tiny surface
 // triangles near floor level. Snap only this dressing, keeping all vertices
 // touched by larger pieces and all ground/entry surfaces at source positions.
 const grid=.20;
 for(let v=0;v<locked.length;v++){
  if(locked[v])continue;
  for(let j=0;j<3;j++)snapped[v*3+j]=Math.round(positions[v*3+j]/grid)*grid;
 }
 return faces;
}

function publish(groups){
 fs.mkdirSync(output,{recursive:true});
 const maps={districts:{},survey:{}};
 for(const [serial,group] of groups.entries()){
  const document={asset:{version:'2.0'},buffers:[{byteLength:0}],bufferViews:[],accessors:[],meshes:[],nodes:[],scenes:[{nodes:[]}],scene:0};
  const chunks=[];
  let length=0;
  function write(array,componentType,type,options={}){
   const pad=(4-length%4)%4;
   if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}
   const source=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
   const bufferView=document.bufferViews.length;
   document.bufferViews.push({buffer:0,byteOffset:length,byteLength:source.length});
   document.accessors.push({bufferView,componentType,count:array.length/layouts[type],type,...options});
   chunks.push(source);
   length+=source.length;
   return document.accessors.length-1;
  }
  for(const {key,lod} of group){
   const {attributes,indices}=lod.compact();
   const slots={};
   for(const [name,attribute,compact] of attributes){
    const {type,componentType,normalized}=attribute;
    const facts=normalized===undefined?{}:{normalized};
    if(name==='POSITION'){
     facts.min=[Infinity,Infinity,Infinity];facts.max=[-Infinity,-Infinity,-Infinity];
     for(let i=0;i<compact.length;i++) {
      facts.min[i%3]=Math.min(facts.min[i%3],compact[i]);
      facts.max[i%3]=Math.max(facts.max[i%3],compact[i]);
     }
    }
    slots[name]=write(compact,componentType,type,facts);
   }
   const name=prefix+key;
   const mesh=document.meshes.length;
   document.meshes.push({name,primitives:[{attributes:slots,indices:write(indices,indices.BYTES_PER_ELEMENT===2?5123:5125,'SCALAR')}]});
   document.nodes.push({mesh,name});
   document.scenes[0].nodes.push(mesh);
  }
  document.buffers[0].byteLength=length;
  const json=Buffer.from(JSON.stringify(document)),jsonSize=Math.ceil(json.length/4)*4,binSize=Math.ceil(length/4)*4;
  const header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonSize+binSize,8);
  header.writeUInt32LE(jsonSize,12);header.write('JSON',16);
  binHeader.writeUInt32LE(binSize);binHeader.write('BIN\0',4);
  const file=new URL('bank-'+serial+'.glb',output);
  fs.writeFileSync(file,Buffer.concat([header,json,Buffer.alloc(jsonSize-json.length,32),binHeader,...chunks,Buffer.alloc(binSize-length)]));
  const command=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',
   fileURLToPath(file),'--root','.','--json'],{cwd:fileURLToPath(root),encoding:'utf8'});
  if(command.status!==0)throw Error(command.stdout+command.stderr);
  const meta=keepActiveOverrides(fileURLToPath(new URL('bank-'+serial+'.glb.meta.json',output)));
  for(const {key,lod} of group){
   const item=meta.subAssets.find(a=>a.kind==='mesh'&&a.name===prefix+key);
   if(!item)throw Error('No published mesh for '+key);
   const table=key.startsWith('survey_')?maps.survey:maps.districts;
   table[key]={guid:item.guid,bytes:lod.bytes,sourceTriangles:lod.sourceTriangles,triangles:lod.indexCount/3};
  }
 }
 fs.writeFileSync(new URL(air?'shanghai/city-air-lods.json':'shanghai/city-geometry-lods.json',root),JSON.stringify(maps,null,2)+'\n');
}

function allBanks(folder){
 const url=new URL(folder+'/',root);
 return fs.readdirSync(url).filter(n=>/^bank-\d+\.glb$/.test(n)).sort().map(n=>new URL(n,url));
}
const source=air?allBanks('shanghai/city'):[...allBanks('shanghai/city'),...allBanks('shanghai/city-near')];
const ranked=[];
for(const file of source){
 const bank=readBank(file);
 for(const mesh of bank.document.meshes){
  if(!wantedName.test(mesh.name)||mesh.name.startsWith('tile_survey_')&&!pin.includes(mesh.name))continue;
  const lod=reduce(bank,mesh,pin.includes(mesh.name));
  const saved=lod.sourceBytes-lod.bytes;
  if(air?lod.sourceBytes>1_800_000&&lod.bytes/lod.sourceBytes<.69:pin.includes(mesh.name)||saved>=2_500_000&&lod.bytes/lod.sourceBytes<=.67)
   ranked.push({key:mesh.name.slice(5),file,name:mesh.name,saved,bytes:lod.bytes,indexCount:lod.indexCount,sourceTriangles:lod.sourceTriangles});
 }
}
const fixed=ranked.filter(row=>pin.includes(row.name));
if(!air&&fixed.length!==pin.length)throw Error('A pinned source mesh is missing');
const selected=air?ranked:[...fixed,...ranked.filter(row=>!pin.includes(row.name)).sort((a,b)=>b.saved-a.saved).slice(0,extra)];
console.table(selected.map(({key,bytes,saved,indexCount,sourceTriangles})=>({key,MiB:(bytes/1048576).toFixed(2),
 savedMiB:(saved/1048576).toFixed(2),sourceTriangles,triangles:indexCount/3})));
if(air)console.log('Air LODs:',selected.length,'from',selected.reduce((n,t)=>n+t.saved+t.bytes,0),'to',selected.reduce((n,t)=>n+t.bytes,0));
if(!process.argv.includes('--report')){
 const groups=[];
 let group=[],size=0;
 const banks=new Map();
 for(const {key,file,name,bytes} of selected){
  if(group.length&&size+bytes>18*1024*1024){groups.push(group);group=[];size=0;}
  if(!banks.has(file))banks.set(file,readBank(file));
  const bank=banks.get(file),mesh=bank.document.meshes.find(mesh=>mesh.name===name);
  group.push({key,lod:reduce(bank,mesh,pin.includes(name))});size+=bytes;
 }
 if(group.length)groups.push(group);
 publish(groups);
}
