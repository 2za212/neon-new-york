import {expect,it} from 'vitest';
import fronts from '../occupied-fronts.json';
import {roofLights} from '../roof-lights.ts';
import {tenantRelief} from '../tenant-relief.ts';
import terraces from '../../scripts/terrace-apartment-layout.json';

it('mounts cases on surveyed masonry in one local draw, without changing distant silhouettes',()=>{
 const cases=new Set<number>();
 let total=0;
 for(const [key,register] of Object.entries(fronts)){
  const tile=roofLights(key)!,far=roofLights(key,true)!;
  const {position,normal,uv1}=tile.attributes as Record<string,Float32Array>;
  expect(tile.submeshes).toHaveLength(1);
  expect(register.length%9).toBe(0);
  const distant=far.attributes.uv1 as Float32Array;
  for(let i=0;i<distant.length;i+=2){
   if(distant[i]>=159&&distant[i]<=169)throw Error('Distant display '+key);
  }
  let row=0;
  for(let i=0;i<uv1.length;i+=2){
   const style=uv1[i];
   if(style<159||style>168)continue;
   const x=register[row],z=register[row+1],nx=register[row+2],nz=register[row+3];
   const sill=register[row+4],w=register[row+5],h=register[row+6];
   if(Math.abs(x-123.94)<29&&Math.abs(z+193.08)<13)throw Error('Market overlap');
   if(style!==159+register[row+7]||sill<.59||sill+h>2.731||w<1.449||w>5.601)throw Error('Unsupported aperture '+key);
   for(let j=0;j<20;j++){
    const v=i*1.5+j*3,dx=position[v]-x,dz=position[v+2]-z;
    const t=dx*nz-dz*nx,r=dx*nx+dz*nz,y=position[v+1]-sill;
    if(j>=4&&uv1[i+j*2]!==169)throw Error('Uncapped edge');
    if(Math.abs(Math.abs(t)-w*.5)>.001||Math.min(Math.abs(y),Math.abs(y-h))>.001
       ||Math.min(Math.abs(r-.076),Math.abs(r+.028))>.001)throw Error('Unregistered vertex '+key);
    if(j%4===0){
     const ax=position[v+3]-position[v],ay=position[v+4]-position[v+1],az=position[v+5]-position[v+2];
     const bx=position[v+6]-position[v],by=position[v+7]-position[v+1],bz=position[v+8]-position[v+2];
     const dot=(ay*bz-az*by)*normal[v]+(az*bx-ax*bz)*normal[v+1]+(ax*by-ay*bx)*normal[v+2];
     if(!(dot>.05))throw Error('Invalid winding '+key);
    }
   }
   cases.add(style);row+=9;total++;i+=38;
  }
  expect(row).toBe(register.length);
 }
 expect(total).toBeGreaterThan(4600);
 expect(Object.keys(fronts).length).toBeGreaterThan(120);
 expect(cases.size).toBe(10);
},30000);

it('keeps the thirty micro-interiors distinct and restores all surveyed gallery grids',()=>{
 const atlas=tenantRelief();
 const data=atlas.data as Uint8Array;
 expect(data.length).toBe(512*256*4);
 const hashes=new Set<number>();
 for(let tile=0;tile<30;tile++){
  const start=tile%8*64+(128+(tile>>3)*32)*512;
  let hash=0,lights=0;
  for(let y=0;y<32;y++)for(let x=0;x<64;x++){
   const a=(start+x+y*512)*4;
   for(let c=0;c<4;c++)hash=Math.imul(hash,31)+data[a+c];
   if(data[a+3]>0)lights++;
  }
  if(!lights)throw Error('Missing light in '+tile);
  hashes.add(hash);
 }
 expect(hashes.size).toBe(30);
 const record=(index:number)=>{
  const pos=((224+(index>>7))*512+384+(index&127))*4;
  return data.slice(pos,pos+4);
 };
 for(const b of terraces){
  const id=record(b.seed%339);
  expect(id[0]+id[1]*256).toBe(b.seed);
  const row=339+id[2]*10;
  for(const [j,[u,v,w,d,bottom,top]] of b.tiers.slice(1).entries()){
   const pos=record(row+1+j*3),pitch=record(row+2+j*3),levels=record(row+3+j*3);
   const x=b.x+Math.cos(b.angle)*u-Math.sin(b.angle)*v;
   const z=b.z+Math.sin(b.angle)*u+Math.cos(b.angle)*v;
   expect(Math.abs((pos[0]+pos[1]*256)/16-2048-x)).toBeLessThan(.032);
   expect(Math.abs((pos[2]+pos[3]*256)/16-2048-z)).toBeLessThan(.032);
   expect(Math.abs(record(row)[j]*.4-bottom)).toBeLessThan(.201);
   const floors=Math.max(1,Math.round((top-bottom)/3.16));
   expect(Math.abs((levels[0]+levels[1]*256)/128-bottom)).toBeLessThan(.004);
   expect(Math.abs((levels[2]+levels[3]*256)/4096*floors+bottom-top)).toBeLessThan(.003);
   for(const [i,span] of [w-.82,d-.82].entries()){
    const bays=Math.max(2,Math.round(span/3.85));
    expect(pitch[2+i]).toBe(bays%2);
    expect(Math.abs(pitch[i]*.02-span/bays)).toBeLessThan(.011);
   }
  }
 }
});

// The lot register describes an inner wall. Independent measurements of the
// two exterior panels in the street GLBs, in metres from that wall, are
// 1.857..1.861 (tea) and 1.883 (radio). Test the mesh that actually draws.
it('brings the tea and radio cases through the outer cladding and leaves their entrance clear',()=>{
 for(const [x,z,nx,nz,depth,left,right,style] of [
  [-1105.513,506.817,.433164,-.901315,1.861,-7.14,5.466,159],
  [-280.151,538.491,.626919,.779084,1.883,-4.557,6.106,166]
 ]){
  const spans:number[][]=[];
  // Tea straddles a stream boundary. Check every tile touched by the frontage.
  for(let u=Math.floor((x-9)/256);u<=Math.floor((x+9)/256);u++)
   for(let v=Math.floor((z-9)/256);v<=Math.floor((z+9)/256);v++){
    const {position,uv1}=roofLights(u+'_'+v)!.attributes as Record<string,Float32Array>;
    for(let i=0;i<uv1.length;i+=2){
     if(uv1[i]!==style)continue;
     const a=i*1.5;
     if(Math.hypot(position[a]-x,position[a+2]-z)>9)continue;
     const span:number[]=[];
     for(let j=a;j<a+12;j+=3){
      const dx=position[j]-x,dz=position[j+2]-z;
      const s=dx*nz-dz*nx,r=dx*nx+dz*nz;
      expect(s).toBeGreaterThan(left+.11);
      expect(s).toBeLessThan(right-.11);
      expect(Math.abs(r-depth-.076)).toBeLessThan(.006);
      span.push(s);
     }
     spans.push([Math.min(...span),Math.max(...span)]);
     i+=6;
    }
   }
  expect(spans).toHaveLength(2);
  for(const [u,v] of spans)expect(v-u).toBeGreaterThan(4.3);
  if(style===159){
   // Sightline through the talking pair in the existing near tea shot.
   const u0=(-1099.65-x)*nz-(502.55-z)*nx;
   const r0=(-1099.65-x)*nx+(502.55-z)*nz;
   const along=-2.02*nz-3.12*nx,forward=-2.02*nx+3.12*nz;
   const hit=u0+along*(depth+.076-r0)/forward;
   expect(spans.some(([a,b])=>hit>a+.3&&hit<b-.3)).toBe(true);
  }
 }
});
