import type {TextureAsset} from '@forgeax/engine/types';
import contours from './arcade-type.json';
import signs from './arcade-sites.json';
import fixtures from './city-light-fixtures.json';
import {fixtureFamilies} from './city-light-style.ts';
import routes from './routes.json';
import fronts from './occupied-fronts.json';
import {windowLight,awning} from './front-light.ts';
import sites from './lane-gardens.json';

// Share a sampler. Top 640 rows are 8x8 typography plates. Below a gutter,
// the lower portion holds light from the actual blade and shop installations.
export const lamps:Record<string,number[][]>=signs;
export function arcadeAtlas():TextureAsset{
 const side=2048,data=new Uint8Array(side*side*4),runs=atob(contours);
 let at=0;
 for(let j=0;j<runs.length;j++){
  const value=runs.charCodeAt(j),tone=value&3;
  for(let n=value>>2;n>0;n--,at++){
   if(!tone)continue;
   const id=Math.floor(at/(240*68)),x=(id%8)*256+8+at%240;
   const y=(id>>3)*80+6+Math.floor(at/240)%68;
   data[4*(x+y*side)+tone-1]=255;
  }
 }
 if(at!==240*68*64)throw Error('Incomplete marquee plate');
 const rgb=[[1,.052,.093],[.018,.48,1],[.78,.045,.59],[.013,.83,.69],[1,.31,.042],[.28,.22,1]];
 for(const signs of Object.values(lamps))for(const lamp of signs){
  const [x,z,nx,nz,b,w,h,,tint,flush,gap]=lamp as [number,number,number,number,number,number,number,number,number,number,number];
  const r=gap+(flush?.11:w*.54);
  const x0=(1920+x+nx*r)/1.875,z0=672+(1140+z+nz*r)/1.875;
  const power=(flush?.61:.82)*Math.min(1.41,Math.sqrt(w*h/9.3));
  const ink=rgb[tint]!;
  for(let j=Math.max(664,Math.floor(z0)-13);j<=Math.min(side-1,Math.ceil(z0)+13);j++){
   for(let i=Math.max(0,Math.floor(x0)-13);i<=Math.min(side-1,Math.ceil(x0)+13);i++){
    const dx=(i+.5-x0)*1.875,dz=(j+.5-z0)*1.875;
    const forward=nx*dx+nz*dz,lateral=Math.max(0,Math.abs(nz*dx-nx*dz)-(flush?w*.36:0));
    const d=(forward<0?forward*forward*2.6:forward*forward*.57)+lateral*lateral*1.4;
    const fall=power*(.78/(1+d*.065)+.22*Math.max(0,1-d/232)**2)*Math.min(1,Math.max(0,1.38-d*.0055));
    const k=(i+j*side)*4;
    for(let c=0;c<3;c++)data[k+c]=Math.min(255,data[k+c]!+Math.round(ink[c]!*fall*162));
    data[k+3]=Math.max(data[k+3]!,Math.round(255*Math.min(1,(b+h*.44)/13)*Math.min(1,fall*2.7)));
   }
  }
 }
 // Irradiance is baked once by the Pack, never during a flight. Reuse the
 // existing field and keep the typography gutter free of city lighting.
 function spill(x:number,z:number,dx:number,dz:number,reach:number,width:number,ink:readonly number[],energy:number,y:number){
  const px=(1920+x)/1.875,pz=672+(1140+z)/1.875;
  const span=Math.ceil(Math.max(reach,width)/1.875);
  for(let j=Math.max(664,Math.floor(pz)-span);j<=Math.min(side-1,Math.ceil(pz)+span);j++){
   for(let i=Math.max(0,Math.floor(px)-span);i<=Math.min(side-1,Math.ceil(px)+span);i++){
    const u=(i+.5-px)*1.875,v=(j+.5-pz)*1.875;
    const a=(u*dx+v*dz)/reach,b=(v*dx-u*dz)/width,k=1-a*a-b*b;
    if(k<=0)continue;
    const at=(i+j*side)*4;
    for(let n=0;n<3;n++){
     const old=data[at+n]!;
     // Energy in this portion of the atlas is square-root encoded.
     const added=energy*k*ink[n]!;
     data[at+n]=Math.min(255,Math.round(Math.sqrt(old*old+added*added)));
    }
    data[at+3]=Math.max(data[at+3]!,Math.round(255*k*y/13));
   }
  }
 }
 const families=new Map<number,{colors:readonly (readonly number[])[];power:number}>(Object.values(fixtureFamilies).map(group=>[group.id,group]));
 for(const row of fixtures){
  const [x,y,z,tag]=row as [number,number,number,number];
  if(y>26||y<0)continue;
  const group=families.get(tag>>4),tint=group?.colors[(tag>>2)&3];
  if(!group||!tint)continue;
  const range=row[4]===1?7.8:4.4+group.power*1.44;
  spill(x/4,z/4,1,0,range,range,tint,56+group.power*29,y/4);
 }
 // Direct spill from a lit display, with a shorter throw on the closed
 // industrial and residential runs. Fit both lobes against the shop's
 // outward normal, not an axis-aligned circular streetlight.
 for(const rows of Object.values(fronts))for(let i=0;i<rows.length;i+=9){
  const x=rows[i]!,z=rows[i+1]!,nx=rows[i+2]!,nz=rows[i+3]!,sill=rows[i+4]!;
  const span=rows[i+5]!,height=rows[i+6]!,use=rows[i+7]!,seed=rows[i+8]!;
  const {tint,label}=windowLight(use,seed,span,sill+height);
  const hue=rgb[tint]!,lit=label>=0,open=use<3||use===7;
  const power=(lit?151:open?108:use>=8?51:75)*(.76+.36*((seed*17)%31)/30);
  const canopy=awning(use,seed,span,sill+height);
  if(canopy>=0){
   const cloth=seed%4===1||use===4||use===6?[.021,.58,.95]:use===0?[1,.145,.078]:[1,.41,.085];
   spill(x+nx*1.65,z+nz*1.65,nz,-nx,span*.65+1.24,1.62,cloth,120,sill+height-.18);
  }
  const colour=hue.map(n=>.22+.78*n);
  spill(x+nx*1.3,z+nz*1.3,nz,-nx,span*.5+1.32,2.62,colour,power,sill+height*.52);
  if(lit||open)spill(x+nx*3.9,z+nz*3.9,nx,nz,5.4,span*.62+.84,hue,power*.67,2.19);
 }
 for(const rows of Object.values(sites))for(const row of rows){
  const [x,,z,a,seed]=row as [number,number,number,number,number];
  const warm=seed%3===0;
  spill(x,z,Math.cos(a),Math.sin(a),warm?4.87:3.51,3.35,warm?[1,.34,.08]:[.053,.59,.87],warm?126:84,warm?2.8:.52);
 }
 // Seven physical trunk roads. Stagger the warm loading bays and cool
 // passenger-side spill so lights reveal the curves instead of a grid.
 for(const route of routes){
  const industrial=route.use==='cargo',commercial=route.use==='market';
  const interval=industrial?14:commercial?9:12;
  for(let i=4,j=0;i+1<route.points.length;i+=interval,j++){
   const [x,z]=route.points[i]! as [number,number],q=route.points[i+1]!;
   const u=q[0]!-x,v=q[1]!-z,len=Math.hypot(u,v);
   if(len<.01||commercial&&Math.abs(x-124)<73)continue;
   const tx=u/len,tz=v/len,offset=(j%2?1:-1)*4.32;
   const ink=industrial?[1,.47,.12]:commercial?(j%2?[.09,.71,1]:[1,.13,.42]):route.use==='radio'?[.19,.88,1]:[1,.65,.29];
   spill(x-tz*offset,z+tx*offset,tx,tz,industrial?10.2:8.2,6.34,ink,industrial?117:108,3.76);
  }
 }
 return {kind:'texture',format:'rgba8unorm',colorSpace:'linear',shape:{viewDimension:'2d',extent:{width:side,height:side}},mips:{kind:'generate'},data};
}
