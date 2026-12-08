import {meshFromInterleaved} from '@forgeax/engine/geometry';
import {riverBanks,waterLevel} from './river-channel.ts';

export function riverMesh(){
 const columns=[-3700,...Array.from({length:226},(_,i)=>-1350+i*12),3700];
 const rows=5,vertices=new Float32Array(columns.length*rows*8),indices=new Uint32Array((columns.length-1)*(rows-1)*6);
 let distance=columns[0],lastX=columns[0]!,lastZ=0;
 for(const [col,x] of columns.entries()){
  const [near,far]=riverBanks(x),center=(near+far)*.5;
  if(col>0)distance+=Math.hypot(x-lastX,center-lastZ);
  const bank=[[ -3600,-3600-near ],[near,0],[center,(far-near)*.5],[far,0],[3600,far-3600]];
  for(const [row,[z,depth]] of bank.entries()){
   const i=col*rows+row;
   vertices.set([x,waterLevel,z!,0,1,0,distance,depth!],i*8);
   if(col+1<columns.length&&row+1<rows){
    const j=(col*(rows-1)+row)*6;
    indices.set([i,i+1,i+rows,i+1,i+rows+1,i+rows],j);
   }
  }
  lastX=x;lastZ=center;
 }
 return meshFromInterleaved(vertices,indices).unwrap();
}
