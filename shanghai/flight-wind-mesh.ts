import {meshFromInterleaved} from '@forgeax/engine/geometry';

const tiles={current:24,fringe:25,downwash:26} as const;
export type FlightWindShape=keyof typeof tiles;

export function flightWindMesh(shape:FlightWindShape){
 const rows=18,columns=4;
 const vertices=new Float32Array((rows+1)*(columns+1)*8);
 const indices=new Uint32Array(rows*columns*6);
 const downwash=shape==='downwash',fringe=shape==='fringe';
 let offset=0,index=0;
 for(let row=0;row<=rows;row++){
  const t=row/rows;
  const arch=Math.sin(t*Math.PI);
  const x=downwash?.24+1.66*t:.13+.74*t+.30*arch+(fringe?.28*arch:0);
  const y=downwash?.11-.56*t+.16*arch:.24*Math.cos(t*3.7)-.14*t+(fringe?.12*arch:0);
  const z=downwash?.27-.42*t-.62*t*t:.53-3.15*t;
  const roll=downwash?.34+1.06*t:.38+.93*Math.sin(t*2.7);
  const width=(.12+.34*arch)*(downwash?1.04:fringe?.82:1);
  const spanX=downwash?.19:Math.cos(roll);
  const spanY=Math.sin(roll);
  const spanZ=downwash?.84*Math.cos(roll)-.32:.19+.21*t;
  for(let col=0;col<=columns;col++){
   const u=col/columns;
   const cross=(2*u-1)*width;
   vertices.set([x+spanX*cross,y+spanY*cross,z+spanZ*cross,0,1,0,tiles[shape]+Math.min(.9999,u),t],offset);
   offset+=8;
   if(row===rows||col===columns)continue;
   const a=row*(columns+1)+col,b=a+columns+1;
   indices.set([a,b,a+1,a+1,b,b+1],index);
   index+=6;
  }
 }
 return meshFromInterleaved(vertices,indices).unwrap();
}
