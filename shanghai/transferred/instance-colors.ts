import {createMeshBuilder} from '@forgeax/engine/geometry';
import type {MeshRange} from '@forgeax/engine/assets-runtime';
import type {VertexAttributeMap} from '@forgeax/engine/types';
import {Matrix3,Matrix4} from 'three';
import {identity,projectGeometry,type GeometryLike} from './bridge-geometry.ts';

// ForgeAX Instances has transforms but no per-instance color. Preserve every
// authored tint on a single indexed particle mesh, including animated colors.
export function createColoredInstanceStream(geometry:GeometryLike,count:number){
 const world={elements:identity()};
 const source=projectGeometry(geometry,{world,camera:world,mode:'standard',grouped:false});
 if(!source)return;
 const lanes=source.attributes,sourcePosition=lanes.position as Float32Array;
 const vertices=sourcePosition.length/3,attributes:VertexAttributeMap={};
 for(const [name,value]of Object.entries(lanes)){
  if(!(value instanceof Float32Array))continue;
  const output=new Float32Array(value.length*count);
  if(!['color','position','normal','tangent'].includes(name))for(let i=0;i<count;i++)output.set(value,i*value.length);
  attributes[name as keyof VertexAttributeMap]=output;
 }
 const colors=attributes.color=new Float32Array(count*vertices*4);
 const sourceIndices=source.indices??Uint32Array.from({length:vertices},(_,i)=>i);
 const indices=new (vertices*count>65535?Uint32Array:Uint16Array)(sourceIndices.length*count);
 for(let i=0;i<count;i++)for(let k=0;k<sourceIndices.length;k++)indices[i*sourceIndices.length+k]=i*vertices+sourceIndices[k]!;
 const positions=attributes.position as Float32Array,normals=attributes.normal as Float32Array,tangents=attributes.tangent as Float32Array;
 const sourceNormals=lanes.normal as Float32Array,sourceTangents=lanes.tangent as Float32Array,sourceColors=lanes.color as Float32Array|undefined;
 const matrix=new Matrix4(),normalMatrix=new Matrix3();
 const ranges:MeshRange[]=[];
 for(const key of ['position','normal','tangent','color'] as const)if(attributes[key])ranges.push({attribute:key,first:0,values:attributes[key] as Float32Array});
 function update(matrices:ArrayLike<number>,tints:ArrayLike<number>){
  for(let i=0;i<count;i++){
   matrix.fromArray(matrices,i*16);normalMatrix.getNormalMatrix(matrix);
   const m=matrix.elements,n=normalMatrix.elements;
   const red=tints[i*3]!,green=tints[i*3+1]!,blue=tints[i*3+2]!;
   for(let j=0;j<vertices;j++){
    const a=j*3,b=j*4,k=(i*vertices+j)*3,h=(i*vertices+j)*4;
    const x=sourcePosition[a]!,y=sourcePosition[a+1]!,z=sourcePosition[a+2]!;
    positions[k]=m[0]*x+m[4]*y+m[8]*z+m[12];
    positions[k+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
    positions[k+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
    if(normals){
     const x=sourceNormals[a]!,y=sourceNormals[a+1]!,z=sourceNormals[a+2]!;
     const nx=n[0]*x+n[3]*y+n[6]*z,ny=n[1]*x+n[4]*y+n[7]*z,nz=n[2]*x+n[5]*y+n[8]*z;
     const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);normals[k]=nx*inv;normals[k+1]=ny*inv;normals[k+2]=nz*inv;
    }
    if(tangents){
     const x=sourceTangents[b]!,y=sourceTangents[b+1]!,z=sourceTangents[b+2]!;
     const tx=m[0]*x+m[4]*y+m[8]*z,ty=m[1]*x+m[5]*y+m[9]*z,tz=m[2]*x+m[6]*y+m[10]*z;
     const inv=1/(Math.sqrt(tx*tx+ty*ty+tz*tz)||1);tangents[h]=tx*inv;tangents[h+1]=ty*inv;tangents[h+2]=tz*inv;tangents[h+3]=sourceTangents[b+3]!;
    }
    colors[h]=(sourceColors?.[b]??1)*red;colors[h+1]=(sourceColors?.[b+1]??1)*green;
    colors[h+2]=(sourceColors?.[b+2]??1)*blue;colors[h+3]=sourceColors?.[b+3]??1;
   }
  }
 }
 return {update,ranges,mesh:()=>createMeshBuilder({attributes,indices,materialSlots:[{slotName:'colored-instances'}]}).build().unwrap()};
}
