import {createMeshBuilder} from '@forgeax/engine/geometry';
import {emitKoi,type KoiBuffers} from './sky-koi.ts';
import sites from './arcade-sites.json';

const addresses:Record<string,number[][]>=sites;
export const bearing=Math.PI/20;
const c=Math.cos(bearing),s=Math.sin(bearing);
export function sevenStreet(u:number,v:number){return [123.937+c*u-s*v,-193.078+s*u+c*v] as const;}
export function lampCount(key:string){return addresses[key]?.length??0;}
type P=KoiBuffers;

function beam(out:P,x:number,y:number,z:number,dx:number,dz:number,w:number,h:number,d:number,front:number,tag:number,back=182,edge=182){
 const ax=-dz,az=dx;
 // Each side uses its own rightward tangent, so a passenger can read the
 // returning face of the same blade from the other end of the avenue.
 function face(X:number,Y:number,Z:number,ux:number,uz:number,vx:number,vy:number,vz:number,nx:number,ny:number,nz:number,style:number){
  const at=out.position.length/3;
  for(let i=0;i<4;i++){
   const u=i&1,v=i>>1;
   out.position.push(X+ux*u+vx*v,Y+vy*v,Z+uz*u+vz*v);
   out.normal.push(nx,ny,nz);
   out.uv.push(u,1-v);out.uv1.push(style,tag);
  }
  out.indices.push(at,at+1,at+2,at+2,at+1,at+3);
 }
 const x0=x-dx*w*.5-ax*d*.5,z0=z-dz*w*.5-az*d*.5;
 const x1=x0+dx*w,z1=z0+dz*w,x2=x0+ax*d,z2=z0+az*d;
 face(x2,y,z2,dx*w,dz*w,0,h,0,ax,0,az,front);
 face(x1,y,z1,-dx*w,-dz*w,0,h,0,-ax,0,-az,back);
 face(x0,y,z0,ax*d,az*d,0,h,0,-dx,0,-dz,edge);
 face(x1+ax*d,y,z1+az*d,-ax*d,-az*d,0,h,0,dx,0,dz,edge);
 face(x2,y+h,z2,dx*w,dz*w,-ax*d,0,-az*d,0,1,0,edge);
 face(x0,y,z0,dx*w,dz*w,ax*d,0,az*d,0,-1,0,182);
}
export function mountMarquees(out:P,key:string){
 for(const row of addresses[key]??[]){
  const [x,z,nx,nz,b,w,h,id,t,flush,gap]=row as [number,number,number,number,number,number,number,number,number,number,number];
  const tag=id+64*t;
  const socket=row[11]!,upper=row[12]!,post=row[13]!;
  if(post){
   const end=b+h*(flush?.43:.86);
   beam(out,x-.21*nx,2.63,z-.21*nz,nx,nz,.185,end-2.56,.235,182,tag);
   beam(out,x-post*.5*nx,2.67,z-post*.5*nz,nx,nz,post,.15,.235,182,tag);
  }
  if(flush){
   const d=gap+.19;
   beam(out,x+nx*d,b,z+nz*d,nz,-nx,w,h,.48,180,tag,182,181);
   const reach=(d-socket)*.5;
   beam(out,x+nx*reach,b+h*.42,z+nz*reach,nz,-nx,w*.84,.19,socket+d,182,tag);
  }else{
   const d=gap+w*.5;
   beam(out,x+nx*d,b,z+nz*d,nx,nz,w,h,.34,180,tag,180,181);
   for(const f of [.14,.84]){
    const span=gap+(f>.4?upper:socket)+.07,dis=gap+.06-span*.5;
    beam(out,x+nx*dis,b+h*f,z+nz*dis,nx,nz,span,.139,.22,182,tag);
   }
   // Backlit strut running along the tenant's awning. Shorter and
   // less frequent on residential streets than on the market frontage.
   if((h>4.5||id===32)&&w>1.31){
    const long=Math.min(6.73,w*2.72);
    beam(out,x+nx*.14,b-.139,z+nz*.14,nz,-nx,long,.128,.87,193,tag,182,182);
   }
   if(h>5||id===32){
    const tip=d+w*.5+.03;
    beam(out,x+nx*tip,b+.12,z+nz*tip,nx,nz,.072,h*.28,.43,183,tag,183,183);
   }
  }
 }
 if(key!=='0_-1')return;
 function fixed(u:number,v:number,b:number,w:number,h:number,d:number,style:number,tag:number){
  const [x,z]=sevenStreet(u,v);
  beam(out,x,b,z,s,-c,w,h,d,style,tag,style,style===180?182:style);
 }
 function along(u:number,v:number,b:number,w:number,h:number,d:number,style:number,tag:number){
  const [x,z]=sevenStreet(u,v);
  beam(out,x,b,z,c,s,w,h,d,style,tag,style,style);
 }
 // Rail deck below the existing utility gantry. The shuttle disappears
 // into covered station bays on both sides; all supports stay off the road.
 fixed(-35.62,0,6.08,43.8,.72,3.75,185,0);
 // Side trusses support the railway from the existing overhead walkway.
 for(const v of [-10.77,-5.42,0,5.42,10.77]){
  for(const u of [-37.27,-33.97])fixed(u,v,6.32,.148,6.64,.159,182,0);
  fixed(-35.62,v,12.14,.158,.2,3.64,182,0);
 }
 fixed(-35.62,0,6.79,43.7,.13,2.26,182,0);
 for(const side of [-1,1]){
  fixed(-35.62,side*17.46,6.08,12.5,4.39,4.21,186,1);
  fixed(-35.62,side*17.46,10.47,12.73,.25,4.59,185,0);
  fixed(-35.62,side*11.7,5.71,.57,.44,3.98,182,0);
  fixed(-33.47,side*15,7.64,5.83,1.51,.21,180,52+64);
  for(const y of [6.18,6.64])fixed(-35.62+side*1.886,0,y,22.5,.058,.045,187,1);
  fixed(-35.62+side*1.86,0,6.8,22.3,.29,.15,188,1);
 }
 for(const i of [-1,0,1])fixed(-33.61,i*5.04,4.79,4.97,1.295,.32,180,(i===0?50:i<0?48:49)+64);
 for(const v of [-7.4,7.4])fixed(-33.58,v,5.75,.15,.57,.21,182,0);
 for(const [u,side,w,y] of [[-17,1,14,4.17],[-6,-1,7,3.83],[7,1,12,3.85],[7,-1,10,3.93],[25,1,14,3.84],[25,-1,14,3.86],[-24,-1,14,3.88],[-42,1,18,4.18]] as const){
  const t=side>0?0:1;
  along(u,side*10.81,y-.18,w,.27,1.74,189,t);
  along(u,side*9.92,y-.11,w,.081,.091,187,t);
  // Small paper lanterns and chilled tube lights hang from the steel
  // awning rim. Keep the pedestrian envelope clear below them.
  for(let j=0;j<4;j++){
   const spot=u+(j-1.5)*w*.243,front=side*9.87;
   along(spot,front,y-.61,.037,.63,.037,182,0);
   if(side>0){
    along(spot,front,y-1.05,.47,.52,.47,194,0);
    for(const dy of [-1.12,-.56])along(spot,front,y+dy,.33,.096,.33,182,0);
    along(spot,front,y-1.265,.08,.19,.08,194,4);
   }else{
    along(spot,front,y-.69,.83,.114,.14,187,1);
   }
  }
  for(let j=0;j<8;j++){
   const outward=side*9.98;
   along(u+(j-3.5)*w/8,outward,y-.366,w*.121,.19,.126,190,t);
  }
 }
 // Curved road has two lit arcades on opposing corners.
 for(const [u,side] of [[-13.2,1],[9.6,-1],[25,1],[-24,-1],[-44,1]] as const){
  const t=side>0?0:1;
  for(const end of [-1,1]){
   along(u+end*4,side*10.75,3.41,.14,8.83,1.1,182,0);
   along(u+end*4,side*10.17,3.87,.063,8.37,.077,187,t);
   along(u+end*4,side*11.76,3.57,.23,.146,3.07,182,0);
  }
  for(let j=0;j<3;j++){
   const h=6.19+j*2.93;
   along(u,side*11.47,h,8.2,.16,1.98,182,t);
   along(u,side*10.44,h+.02,8.21,.084,.093,187,t);
  }
 }
}
function mesh(draw:(out:P)=>void){
 const position:number[]=[],normal:number[]=[],uv:number[]=[],uv1:number[]=[],indices:number[]=[];
 draw({position,normal,uv,uv1,indices});
 const attributes={position:new Float32Array(position),normal:new Float32Array(normal),uv:new Float32Array(uv),uv1:new Float32Array(uv1)};
 return createMeshBuilder({attributes,indices,submeshes:[{indexOffset:0,indexCount:indices.length,materialSlot:0,topology:'triangle-list'}],materialSlots:[{slotName:'evening'}]}).build().unwrap();
}
export function fishShoal(){
 return mesh(out=>{
  emitKoi(out,0,0,0,bearing+1.57,5.21,0);
  emitKoi(out,-.65,-1.32,3.33,bearing+1.36,1.44,2.14);
  emitKoi(out,-1.5,-.58,4.68,bearing+1.49,1.05,4.26);
 });
}
export function localShuttle(){
 return mesh(out=>{
  for(let i=-1;i<=1;i++){
   const v=i*8.94;
   function train(u:number,h:number,w:number,H:number,d:number,style:number,tag=0){
    beam(out,c*u-s*v,h,s*u+c*v,-s,c,w,H,d,style,tag,style,style===191?192:style);
   }
   train(0,0,8.62,.38,2.16,182);
   train(0,.35,8.78,2.46,2.57,191,i+1);
   train(0,2.81,8.64,.14,2.38,182);
   train(0,2.94,4.6,.18,1.77,185);
   train(0,.63,8.79,.085,2.62,187,0);
   if(i)beam(out,-s*i*4.47,.49,c*i*4.47,-s,c,.26,1.93,2.12,182,0);
  }
 });
}

// Open runs verified against the Shanghai height survey. One shared school mesh.
export const festivalPlaces:[number,number,number,number,number][]=[[125.83513900340326,8.22,-195.40977364333662,0,1],[74.19861083708383,8.17,-199.94332180442447,0.29,0.63],[-895.692,11.5,-264.641,-0.1126,0.75],[-494.6,10.5,-219.787,0.2337,0.65],[519.342,13.5,-180.625,0.0925,0.9500000000000001],[910.566,13.5,-156.157,0.1206,0.9500000000000001],[-872.394,13.5,127.698,-0.2334,0.9500000000000001],[-478.492,12.5,187.524,0.3554,0.8500000000000001],[-895.265,11.5,528.906,-0.202,0.75],[-524.371,11.5,652.249,0.0227,0.75],[-66.363,13.5,412.434,0.2116,0.9500000000000001],[324.89,13.5,565.196,-0.461,0.9500000000000001],[706.173,12.5,637.713,0.4346,0.8500000000000001]];
