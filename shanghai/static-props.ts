import {createPrimitiveMesh,meshFromInterleaved} from '@forgeax/engine/geometry';

type V3=[number,number,number];
export type Piece={kind:'box'|'sign';position:V3;scale:V3;rotation:[number,number,number,number];color:string;image?:HTMLCanvasElement;glow?:boolean};

// Keep signs and individually tilted props as separate drawables. Batch static, upright
// box faces by city block and material so each small mesh still has local culling bounds.
export function groupPieces(pieces:Piece[]){
 const groups=new Map<string,Piece[]>(),result:Piece[][]=[];
 for(const p of pieces){
  if(p.kind!=='box'||p.rotation[0]!==0||p.rotation[2]!==0||p.scale.some(v=>v<=0)){result.push([p]);continue;}
  const key=[Math.floor(p.position[0]/32),Math.floor(p.position[2]/32),p.color,!!p.glow].join('/');
  let group=groups.get(key);
  if(!group){group=[];groups.set(key,group);result.push(group);}
  group.push(p);
 }
 return result;
}
const unit=createPrimitiveMesh('cube').unwrap();
export function groupedBoxMesh(boxes:Piece[]){
 const origin=boxes[0]!.position;
 const positions=unit.attributes!.position!,normals=unit.attributes!.normal!,uv=unit.attributes!.uv!;
 const faces=unit.indices;
 if(!(positions instanceof Float32Array)||!(normals instanceof Float32Array)||!(uv instanceof Float32Array)||!faces)throw Error('Missing cube vertex data');
 const count=positions.length/3;
 const vertices=new Float32Array(boxes.length*count*8),indices=new Uint32Array(boxes.length*faces.length);
 boxes.forEach((p,b)=>{
  const sin=2*p.rotation[1]*p.rotation[3],cos=1-2*p.rotation[1]**2;
  for(let i=0;i<count;i++){
   const j=i*3,o=(b*count+i)*8,x=positions[j]!*p.scale[0],z=positions[j+2]!*p.scale[2];
   vertices[o]=p.position[0]-origin[0]+cos*x+sin*z;
   vertices[o+1]=p.position[1]-origin[1]+positions[j+1]!*p.scale[1];
   vertices[o+2]=p.position[2]-origin[2]-sin*x+cos*z;
   vertices[o+3]=cos*normals[j]!+sin*normals[j+2]!;
   vertices[o+4]=normals[j+1]!;
   vertices[o+5]=-sin*normals[j]!+cos*normals[j+2]!;
   vertices[o+6]=uv[i*2]!;vertices[o+7]=uv[i*2+1]!;
  }
  for(let i=0;i<faces.length;i++)indices[b*faces.length+i]=faces[i]!+b*count;
 });
 return meshFromInterleaved(vertices,indices).unwrap();
}
