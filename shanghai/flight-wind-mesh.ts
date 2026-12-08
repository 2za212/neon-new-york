import {meshFromInterleaved} from '@forgeax/engine/geometry';

const tiles={current:24,fringe:25,downwash:26} as const;
export type FlightWindShape=keyof typeof tiles;

export function flightWindMesh(shape:FlightWindShape){
 const rows=24,columns=4;
 const vertices=new Float32Array((rows+1)*(columns+1)*8);
 const indices=new Uint32Array(rows*columns*6);
 const downwash=shape==='downwash',fringe=shape==='fringe';
 let offset=0,index=0;
 for(let row=0;row<=rows;row++){
  const t=row/rows;
  const arch=Math.sin(t*Math.PI);
  const x=downwash?.24+2.95*t:.40+2.37*t+.46*arch+(fringe?.47*arch:0);
  const y=downwash?.16-.91*t+.19*arch:.53*Math.cos(t*3.9)-.22*t+(fringe?.28*arch:0);
  const z=downwash?.52-.96*t-1.07*t*t:2.48-7.05*t;
  const roll=downwash?.30+1.22*t:.42+1.2*Math.sin(t*2.7);
  const width=(.17+.48*arch)*(downwash?1.30:fringe?.82:1);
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
