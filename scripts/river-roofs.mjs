import fs from 'node:fs';
const root='shanghai/city/';
const roof=[],hist={},wall=[],trees=[];
let total=0;
for(const file of fs.readdirSync(root).filter(i=>i.endsWith('.glb')&&i.startsWith('bank-'))){
 const b=fs.readFileSync(root+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 const take=i=>{const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],arr=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];return new arr(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC2:2,VEC3:3,VEC4:4,SCALAR:1})[a.type]);};
 for(const m of doc.meshes){
 if(!/^tile_-?\d+_-?\d+$/.test(m.name))continue;
 const {indices,attributes:a}=m.primitives[0],P=take(a.POSITION),N=take(a.NORMAL),U=take(a.TEXCOORD_1),C=take(a.COLOR_0),I=take(indices);
 for(let j=0;j<I.length;j+=3){
 const k=I[j],p=k*3,q=I[j+1]*3,r=I[j+2]*3;
 if(N[p+1]<.99||P[p+1]<2.5)continue;
 const x=P[q]-P[p],z=P[q+2]-P[p+2],a=P[r]-P[p],d=P[r+2]-P[p+2],area=Math.abs(x*d-z*a);
 const st=Math.round(U[k*2]);
 if(area<30)continue;
 total++;hist[st]=(hist[st]||0)+1;
 const A=[P[p],P[p+2]],B=[P[q],P[q+2]],D=[P[r],P[r+2]];
 const col=Array.from(C.slice(k*4,k*4+3));
 roof.push([m.name,st,P[p+1],A,B,D,area,col]);
 }
 }
}
// Pick uppermost rectangular roof caps using the long diagonal of a right triangle.
// Filter the service boxes, balconies and duplicate coplanar triangles before baking.
const entries=new Map();
for(let [key,st,y,A,B,D,S,col] of roof){
 if(y<7.55||y>175||S<85||S>2450||!([0,7,8,85,81].includes(st)))continue;
 const ds=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
 const l0=ds(A,B),l1=ds(B,D),l2=ds(A,D);
 if(l1>=l0&&l1>=l2)[A,B,D]=[B,A,D];
 else if(l0>=l2)[B,D]=[D,B];
 if(Math.abs(ds(A,B)+ds(B,D)-ds(A,D))>.008*S)continue;
 const w=Math.sqrt(ds(A,B)),h=Math.sqrt(ds(B,D));if(Math.min(w,h)<6.4||Math.max(w,h)>74)continue;
 const x=(A[0]+D[0])/2,z=(A[1]+D[1])/2,angle=Math.atan2(B[1]-A[1],B[0]-A[0]);
 const id=[Math.round(x*.57),Math.round(z*.57),Math.round(y*.25)].join('.');
 const pool=entries.get(id);if(pool&&pool.y>=y)continue;
 entries.set(id,{x,y,z,w,h,angle,key:key.slice(5),st,col});
}
const grid=new Map(),tiles={};
const cell=(x,z)=>Math.floor(x/16)+':'+Math.floor(z/16);
for(const r of [...entries.values()].sort((a,b)=>b.y-a.y)){
 const {x,y,z,w,h,angle,key}=r;
 const larger=[];
 for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)larger.push(...grid.get(cell(x+j*16,z+k*16))??[]);
 if(larger.some(q=>{
   const c=Math.cos(q.angle),s=Math.sin(q.angle);
   return Math.abs((x-q.x)*c+(z-q.z)*s)<q.w*.5+2&&Math.abs((z-q.z)*c-(x-q.x)*s)<q.h*.5+2;
 }))continue;
 const id=cell(x,z);if(!grid.has(id))grid.set(id,[]);grid.get(id).push(r);
 (tiles[key]??=[]).push([x,y,z,w,h,angle].map((v,i)=>+v.toFixed(i===5?5:3)));
}
const groups=Object.values(tiles),list=groups.flat();
console.log(entries.size,list.length,groups.length,Math.max(...groups.map(g=>g.length)), list.filter(v=>v[1]>30).length);
console.log('test roof',tiles['0_-1']?.filter(([x,y,z])=>Math.hypot(x-151,z+238)<55).slice(0,4));
fs.writeFileSync('shanghai/roof-caps.json',JSON.stringify(tiles)+'\n');
