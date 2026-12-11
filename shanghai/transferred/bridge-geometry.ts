import {createMeshBuilder} from '@forgeax/engine/geometry';
import type {MeshAsset,VertexAttributeMap} from '@forgeax/engine/types';

export type V3={x:number;y:number;z:number};
export type Q4={x:number;y:number;z:number;w:number};
export type MatrixLike={elements:ArrayLike<number>};
export interface AttributeLike {
 array?:ArrayLike<number>;itemSize:number;count:number;version?:number;usage?:number;normalized?:boolean;isFloat16BufferAttribute?:boolean;
 data?:{version?:number};isInstancedBufferAttribute?:boolean;getX?(i:number):number;getY?(i:number):number;getZ?(i:number):number;getW?(i:number):number;
}
export interface GeometryLike {
 uuid?:string;attributes:Record<string,AttributeLike>;index?:AttributeLike|null;
 groups?:{start:number;count:number;materialIndex?:number}[];drawRange?:{start:number;count:number};
 isInstancedBufferGeometry?:boolean;instanceCount?:number;
}
export interface GeometryContext {mode:'standard'|'telegraph'|'stroke'|'field';uniforms?:Record<string,{value:unknown}>;world:MatrixLike;camera:MatrixLike;
 instanceIndex?:number;materialCount?:number;grouped?:boolean;tint?:readonly [number,number,number];topology?:'triangle-list'|'point-list'|'line-list'|'line-strip';loop?:boolean;}
export const identity=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
export function lane(a:AttributeLike,i:number,c:number){
 if(!a.data&&!a.normalized&&!a.isFloat16BufferAttribute&&a.array)return a.array[i*a.itemSize+c]??0;
 const getter=c===0?a.getX:c===1?a.getY:c===2?a.getZ:a.getW;return getter?getter.call(a,i):0;
}
export function floats(a:AttributeLike,size=a.itemSize){
 if(a.array instanceof Float32Array&&a.itemSize===size&&!a.data)return a.array.slice(0,a.count*size);
 const result=new Float32Array(a.count*size);
 for(let i=0;i<a.count;i++)for(let c=0;c<size;c++)result[i*size+c]=c<a.itemSize?lane(a,i,c):c===3?1:0;
 return result;
}

// A variable-length effect often draws a few strips out of a large fixed pool.
// Restrict both deformation and upload to the vertices referenced by this draw.
export function activeGeometry(source:GeometryLike):GeometryLike {
 const range=source.drawRange,pos=source.attributes.position;
 if(!range||!pos||range.start!==0||!(range.count>0)||range.count>=(source.index?.count??pos.count))return source;
 let vertices=range.count;
 if(source.index){
  vertices=0;for(let i=0;i<range.count;i++)vertices=Math.max(vertices,1+lane(source.index,i,0));
 }
 if(vertices>=pos.count)return source;
 const trim=(a:AttributeLike,count:number):AttributeLike=>{
  if(a.array&&!a.data&&!a.normalized&&!a.isFloat16BufferAttribute)return {array:a.array,itemSize:a.itemSize,count,version:a.version};
  return Object.assign(Object.create(a),{count});
 };
 const attributes={...source.attributes};
 for(const [key,a]of Object.entries(attributes))if(!a.isInstancedBufferAttribute&&a.count===pos.count)attributes[key]=trim(a,vertices);
 return {...source,attributes,index:source.index?trim(source.index,range.count):null};
}
function point(m:ArrayLike<number>,x:number,y:number,z:number,w=1):V3{return {x:m[0]!*x+m[4]!*y+m[8]!*z+m[12]!*w,y:m[1]!*x+m[5]!*y+m[9]!*z+m[13]!*w,z:m[2]!*x+m[6]!*y+m[10]!*z+m[14]!*w};}
function normalized(v:V3){const length=Math.hypot(v.x,v.y,v.z);return length>.000001?{x:v.x/length,y:v.y/length,z:v.z/length}:{x:1,y:0,z:0};}
function cross(a:V3,b:V3){return {x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x};}
function inverseVector(m:ArrayLike<number>,v:V3){
 const a=m[0]!,b=m[4]!,c=m[8]!,d=m[1]!,e=m[5]!,f=m[9]!,g=m[2]!,h=m[6]!,i=m[10]!;
 const determinant=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
 if(Math.abs(determinant)<1e-12)return {x:0,y:0,z:0};
 return {x:((e*i-f*h)*v.x+(c*h-b*i)*v.y+(b*f-c*e)*v.z)/determinant,
  y:((f*g-d*i)*v.x+(a*i-c*g)*v.y+(c*d-a*f)*v.z)/determinant,
  z:((d*h-e*g)*v.x+(b*g-a*h)*v.y+(a*e-b*d)*v.z)/determinant};
}
function dimension(value:unknown,index:number){const v=value as {x?:number;y?:number;z?:number;w?:number;[index:number]:number}|undefined;return Number(v?.[['x','y','z','w'][index] as 'x']??v?.[index]??0);}

/** Exact CPU equivalent of the two legacy vertex-deformation contracts.
 * Fragment glyphs remain owned by the caller's cooked native material. */
export function projectGeometry(geometry:GeometryLike,context:GeometryContext):MeshAsset|undefined {
 const source=geometry.attributes.position;if(!source||!source.count)return;
 const attributes:VertexAttributeMap={position:floats(source,3)};
 for(const key of ['normal','uv','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent'] as const){
  const attribute=geometry.attributes[key];if(attribute&&attribute.count===source.count)attributes[key]=floats(attribute,key==='tangent'?4:key==='normal'?3:2);
 }
 const color=geometry.attributes.color;if(color)attributes.color=floats(color,4);
 const positions=attributes.position as Float32Array,uniforms=context.uniforms??{};
 if(context.mode==='telegraph'){
  const dimensions=uniforms.dimensions?.value,radius=dimension(dimensions,0),width=dimension(dimensions,1),angle=dimension(dimensions,3);
  const shape=Number(uniforms.shape?.value??0),slope=Number(uniforms.slope?.value??0);
  const floor=new Float32Array(source.count*2);attributes.uv=floor;
  for(let i=0;i<source.count;i++){
   const x=lane(source,i,0),z=lane(source,i,2);let px=x*radius,pz=z*radius;
   if(shape>1.5){px=x*width;pz=(z*.5+.5)*radius;}
   else if(shape>.5&&angle<=1.5708){px=x*radius*Math.sin(angle);pz=(z*.5+.5)*radius;}
   positions.set([px,slope*pz,pz],i*3);floor.set([px,pz],i*2);
  }
 }else if(context.mode==='stroke'){
  const headings=geometry.attributes.heading,stroke=geometry.attributes.stroke,strength=geometry.attributes.strength;
  if(!headings||!stroke||!strength)throw Error('native-stroke-attributes-missing');
  const wm=context.world.elements,cm=context.camera.elements;
  const rgba=attributes.color??new Float32Array(source.count*4).fill(1);attributes.color=rgba;
  const across=new Float32Array(source.count*2);attributes.uv=across;
  for(let i=0;i<source.count;i++){
   const x=lane(source,i,0),y=lane(source,i,1),z=lane(source,i,2),world=point(wm,x,y,z);
   const forward=point(wm,lane(headings,i,0),lane(headings,i,1),lane(headings,i,2),0);
   const side=normalized(cross({x:cm[12]!-world.x,y:cm[13]!-world.y,z:cm[14]!-world.z},forward));
   const offset=inverseVector(wm,side),width=lane(stroke,i,0)*lane(stroke,i,1);
   positions.set([x+offset.x*width,y+offset.y*width,z+offset.z*width],i*3);rgba[i*4+3]=lane(strength,i,0);
   across.set([0,(lane(stroke,i,0)+1)/2],i*2);
  }
 }else if(context.mode==='field'){
  const field=geometry.attributes.fieldData;if(!field)throw Error('native-field-data-missing');
  const index=context.instanceIndex??0,uv=new Float32Array(source.count*2),rgba=new Float32Array(source.count*4);
  for(let i=0;i<source.count;i++){
   uv.set([lane(field,index,0),lane(field,index,1)],i*2);
   rgba.set([lane(field,index,2),lane(field,index,3),1,1],i*4);
  }
  attributes.uv1=uv;attributes.color=rgba;
  const ground=new Float32Array(source.count*2);
  for(let i=0;i<source.count;i++)ground.set([lane(source,i,0),lane(source,i,2)],i*2);
  attributes.uv=ground;
 }
 if(context.topology==='point-list'&&!attributes.uv1){
  const sizes=new Float32Array(source.count*2);for(let i=0;i<source.count;i++)sizes[i*2]=1;attributes.uv1=sizes;
 }
 // Changing the attribute set after build would invalidate the packed vertex
 // stride. Instance tints belong to the builder input, including its RGBA lane.
 if(context.tint){
  const rgba=attributes.color?new Float32Array(attributes.color):new Float32Array(source.count*4).fill(1);
  for(let i=0;i<source.count;i++)for(let c=0;c<3;c++)rgba[i*4+c]*=context.tint[c]!;
  attributes.color=rgba;
 }
 const length=geometry.index?.count??source.count,at=(i:number)=>geometry.index?lane(geometry.index,i,0):i;
 const start=Math.max(0,geometry.drawRange?.start??0),end=Math.min(length,start+(geometry.drawRange?.count??Infinity));
 if(end<=start)return;
 // Three ignores geometry groups when Mesh.material is a single material.
 const groups=context.grouped===false?[{start:0,count:length,materialIndex:0}]:
  (geometry.groups?.length?geometry.groups:[{start:0,count:length,materialIndex:0}]);
 const indices:number[]=[],submeshes:{indexOffset:number;indexCount:number;materialSlot:number}[]=[];
 for(const group of groups){
  if(context.materialCount!==undefined&&(group.materialIndex??0)>=context.materialCount)continue;
  const lo=Math.max(start,group.start),hi=Math.min(end,group.start+group.count);if(hi<=lo)continue;
  const offset=indices.length;for(let i=lo;i<hi;i++)indices.push(at(i));
  if(context.loop&&hi-lo>1)indices.push(at(lo));
  submeshes.push({indexOffset:offset,indexCount:indices.length-offset,materialSlot:group.materialIndex??0});
 }
 if(!indices.length)return;
 const count=Math.max(...submeshes.map(s=>s.materialSlot))+1;
 return createMeshBuilder({attributes,indices,submeshes:submeshes.map(s=>({...s,topology:context.topology??'triangle-list'})),materialSlots:Array.from({length:count},(_,i)=>({slotName:'three-slot-'+i}))}).build().unwrap();
}

/** Column-major world matrix -> native TRS, retaining shear via Gram-Schmidt. */
export function nativeTransform(matrix:MatrixLike){
 const m=matrix.elements,col=(i:number):V3=>({x:m[i]!,y:m[i+1]!,z:m[i+2]!});
 const dot=(a:V3,b:V3)=>a.x*b.x+a.y*b.y+a.z*b.z;
 const sub=(a:V3,b:V3,s:number):V3=>({x:a.x-b.x*s,y:a.y-b.y*s,z:a.z-b.z*s});
 const x=col(0),y=col(4),z=col(8);let sx=Math.hypot(x.x,x.y,x.z)||1;
 const determinant=dot(x,cross(y,z));if(determinant<0)sx=-sx;
 const r0={x:x.x/sx,y:x.y/sx,z:x.z/sx},xy=dot(r0,y),y1=sub(y,r0,xy),sy=Math.hypot(y1.x,y1.y,y1.z)||1;
 const r1={x:y1.x/sy,y:y1.y/sy,z:y1.z/sy},xz=dot(r0,z),z1=sub(z,r0,xz),yz=dot(r1,z1),z2=sub(z1,r1,yz),sz=Math.hypot(z2.x,z2.y,z2.z)||1;
 const r2={x:z2.x/sz,y:z2.y/sz,z:z2.z/sz};
 const a=r0.x,b=r1.x,c=r2.x,d=r0.y,e=r1.y,f=r2.y,g=r0.z,h=r1.z,i=r2.z;
 const trace=a+e+i;let q:[number,number,number,number];
 if(trace>0){const s=Math.sqrt(trace+1)*2;q=[(h-f)/s,(c-g)/s,(d-b)/s,.25*s];}
 else if(a>e&&a>i){const s=Math.sqrt(1+a-e-i)*2;q=[.25*s,(b+d)/s,(c+g)/s,(h-f)/s];}
 else if(e>i){const s=Math.sqrt(1+e-a-i)*2;q=[(b+d)/s,.25*s,(f+h)/s,(c-g)/s];}
 else{const s=Math.sqrt(1+i-a-e)*2;q=[(c+g)/s,(f+h)/s,.25*s,(d-b)/s];}
 return {pos:[m[12]!,m[13]!,m[14]!] as [number,number,number],quat:q,scale:[sx,sy,sz] as [number,number,number],shear:[xy/sy,xz/sz,yz/sz] as [number,number,number]};
}

export function geometryRevision(geometry:GeometryLike){
 return Object.entries(geometry.attributes).map(([key,a])=>key+':'+a.count+':'+(a.version??a.data?.version??0)).join('|')+
  '/'+(geometry.index?.version??0)+'/'+(geometry.drawRange?.start??0)+'/'+(geometry.drawRange?.count??Infinity)+
  '/'+(geometry.groups??[]).map(group=>group.start+','+group.count+','+group.materialIndex).join(';');
}

/** CPU-deformed InstancedBufferGeometry shares one native draw, rather than
 * publishing hundreds of tiny entities for shader-authored clouds/cinders. */
export function mergeProjectedGeometry(meshes:MeshAsset[]):MeshAsset|undefined {
 if(!meshes.length)return;if(meshes.length===1)return meshes[0];
 const counts=meshes.map(mesh=>(mesh.attributes.position as Float32Array).length/3),count=counts.reduce((a,b)=>a+b,0);
 const keys=new Set(meshes.flatMap(mesh=>Object.keys(mesh.attributes))),attributes:VertexAttributeMap={};
 for(const key of keys){
  const width=key==='position'||key==='normal'?3:key==='tangent'||key==='color'?4:2;
  const combined=new Float32Array(count*width);if(key==='color')combined.fill(1);
  let offset=0;
  for(let i=0;i<meshes.length;i++){
   const source=meshes[i]!.attributes[key as keyof VertexAttributeMap];
   if(source instanceof Float32Array)combined.set(source,offset*width);offset+=counts[i]!;
  }
  attributes[key as keyof VertexAttributeMap]=combined;
 }
 const indices:number[]=[];let offset=0;
 for(let i=0;i<meshes.length;i++){
  const mesh=meshes[i]!;
  if(mesh.submeshes.some(submesh=>submesh.materialSlot!==0))throw Error('native-instanced-buffer-multimaterial: split source material slots before CPU deformation');
  if(mesh.indices)for(const index of mesh.indices)indices.push(index+offset);
  else for(let index=0;index<counts[i]!;index++)indices.push(index+offset);
  offset+=counts[i]!;
 }
 return createMeshBuilder({attributes,indices,submeshes:[{indexOffset:0,indexCount:indices.length,materialSlot:0,topology:meshes[0]!.submeshes[0]!.topology}],
  materialSlots:[{slotName:'three-instanced-cpu'}]}).build().unwrap();
}
