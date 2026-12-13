// Survey tree pits along actual road tangents. Run with node --import tsx.
// Resolve surface height from the source triangles and reject the entire
// pit if any centre or corner is unsupported, on a crossing, or occupied.
import fs from 'node:fs';
import {decodeHeightmap,streetHeight} from '../shanghai/city-ground.js';
const read=name=>JSON.parse(fs.readFileSync('shanghai/'+name+'.json','utf8'));
const grid=(x,z)=>Math.floor(x/8)+Math.floor(z/8)*1024;
const map=new Map(),candidates=[],taken=new Map();
function put(target,item,d){
 const {x,z}=item;
 for(let i=Math.floor((x-d)/8);i<=Math.floor((x+d)/8);i++)
 for(let j=Math.floor((z-d)/8);j<=Math.floor((z+d)/8);j++){
  const k=i+j*1024;
  if(!target.has(k))target.set(k,[]);
  target.get(k).push(item);
 }
}
function protect(x,z,d){put(taken,{x,z,d},d);}
function open(x,z){return !(taken.get(grid(x,z))??[]).some(p=>(p.x-x)**2+(p.z-z)**2<p.d*p.d);}
for(const group of Object.values(read('arcade-sites')))for(const [x,z,,,,w] of group)protect(x,z,w+3.5);
for(const [x,,z] of read('street-locals'))protect(x,z,4.2);
for(const w of read('walkers'))for(const [x,,z] of w.points)protect(x,z,2.8);
for(const r of read('routes'))for(const [x,z] of r.points)protect(x,z,5.2);
for(const {origin:[x,,z]} of read('walkable'))if(x<2600)protect(x,z,32);
for(const {eye:[x,y,z]} of Object.values(read('night-views')))if(y<8)protect(x,z,7);
for(const [x,z,r] of [[175,-685,46],[124,-194,68],[55,-139,30],[49,-230,37],[-615,1344,32],[128,160,61]])protect(x,z,r);

const paving=read('skyline-paving'),lanes=read('skyline-lanes');
function words(text){
 const b=Buffer.from(text??'','base64');return new Int16Array(b.buffer,b.byteOffset,b.byteLength/2);
}
for(const [key,str] of Object.entries(paving)){
 const road=words(str),station=words(lanes[key]);
 let at=0;
 for(let i=0;i<road.length;i+=10){
  if(road[i]!==47)continue;
  const width=station[at++],a=[];
  for(let k=0;k<3;k++)a.push({x:road[i+1+3*k]*.1,z:road[i+3+3*k]*.1,u:station[at++]*.1,v:station[at++]});
  for(let j=0;j<3;j++){
   const A=a[j],B=a[(j+1)%3],C=a[(j+2)%3];
   if(Math.sign(A.v)!==Math.sign(B.v))continue;
   const dx=B.x-A.x,dz=B.z-A.z,l=Math.hypot(dx,dz);
   if(l<3||l>200||width<5)continue;
   const alongX=dx/l,alongZ=dz/l;
   const side=Math.sign(dz*(C.x-A.x)-dx*(C.z-A.z));
   for(let s=Math.floor(Math.min(A.u,B.u)/13.5);s*13.5<Math.max(A.u,B.u);s++){
    const t=(s*13.5-A.u)/(B.u-A.u);
    if(t<0||t>=1)continue;
    for(const offset of [3.64,5.38]){
     const x=+(A.x+t*dx-side*alongZ*offset).toFixed(2),z=+(A.z+t*dz+side*alongX*offset).toFixed(2);
     if(!open(x,z)||Math.abs(x)>1850||z< -1120||z>1410)continue;
     const site={x,z,heights:[-10,-10,-10,-10,-10],angle:+Math.atan2(alongZ,alongX).toFixed(4)};
     put(map,site,3);candidates.push(site);
    }
   }
  }
 }
}
const samples=[[0,0],[-.81,-.81],[-.81,.81],[.81,-.81],[.81,.81]];
// The source city has additional pillars, shop hardware and palms in the
// close-only layers. Subtract those as well as the ordinary city masses.
for(const dir of ['city','city-components','city-relief','city-voxel','city-near']){
 for(const file of fs.readdirSync('shanghai/'+dir).filter(f=>/^bank-.*\.glb$/.test(f)).sort()){
  const b=fs.readFileSync('shanghai/'+dir+'/'+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
  function take(i){
   const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
   const T=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
   if(v.byteStride||!T)throw Error('Vertex format '+file);
   return new T(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,SCALAR:1})[a.type]);
  }
  for(const m of doc.meshes)for(const prim of m.primitives){
   if(m.name.includes('moving'))continue;
   const {min,max}=doc.accessors[prim.attributes.POSITION];
   if(min[1]>7.8||max[1]<-.34)continue;
   const P=take(prim.attributes.POSITION),I=take(prim.indices);
   const surface=dir==='city'&&/^tile_-?\d+_-?\d+$/.test(m.name);
   const S=surface?take(prim.attributes.TEXCOORD_1):null;
   for(let j=0;j<I.length;j+=3){
    const a=I[j]*3,d=I[j+1]*3,e=I[j+2]*3,minY=Math.min(P[a+1],P[d+1],P[e+1]),maxY=Math.max(P[a+1],P[d+1],P[e+1]);
    if(maxY<-.34||minY>7.8)continue;
    const code=S?Math.round(S[I[j]*2]):-1;
    const flat=surface&&minY>=-.22&&maxY<.47&&maxY-minY<.008&&[0,5,6,46,47].includes(code);
    if(!flat&&maxY<.14)continue;
    const X=P[a],Z=P[a+2],A=P[d]-X,B=P[d+2]-Z,C=P[e]-X,D=P[e+2]-Z;
    const x0=Math.min(X,P[d],P[e]),x1=Math.max(X,P[d],P[e]);
    const z0=Math.min(Z,P[d+2],P[e+2]),z1=Math.max(Z,P[d+2],P[e+2]);
    const det=A*D-B*C;
    if(flat&&Math.abs(det)<.012)continue;
    for(let ix=Math.floor(x0/8);ix<=Math.floor(x1/8);ix++)for(let iz=Math.floor(z0/8);iz<=Math.floor(z1/8);iz++){
     const set=map.get(ix+iz*1024);if(!set)continue;
     for(const p of set){
      if(p.closed||p.x<x0-2.93||p.x>x1+2.93||p.z<z0-2.93||p.z>z1+2.93)continue;
      if(!flat){
       if(maxY>.5||p.x>x0-1&&p.x<x1+1&&p.z>z0-1&&p.z<z1+1)p.closed=true;
       continue;
      }
      for(let n=0;n<5;n++){
       const u=p.x+samples[n][0]-X,v=p.z+samples[n][1]-Z;
       const l=(D*u-C*v)/det,r=(A*v-B*u)/det;
       if(l>=0&&r>=0&&l+r<=1){
        if(code===47){p.closed=true;break;}
        p.heights[n]=Math.max(p.heights[n],maxY);
       }
      }
     }
    }
   }
  }
 }
}
const beds={};
const flight=read('flight-clearance');
const hi=decodeHeightmap({...flight,...flight.hi}),lo=decodeHeightmap({...flight,...flight.lo});
function clear(x,z){
 const i=Math.floor((x-flight.x)/flight.step),j=Math.floor((z-flight.z)/flight.step);
 const k=i+j*flight.w;
 return hi[k]===0&&lo[k]<=16;
}
let total=0;
for(const {x,z,angle,heights,closed} of candidates){
 if(closed||!open(x,z)||Math.max(...heights)-Math.min(...heights)>.079||heights[0]<-.22)continue;
 if(!samples.every(([u,v])=>clear(x+u*2.4,z+v*2.4))||Math.abs((streetHeight(x,z)??heights[0])-heights[0])>.17)continue;
 const key=Math.floor(x/256)+'_'+Math.floor(z/256);
 if(!paving[key])continue;
 const variant=Math.abs(Math.round(x*221+z*537))%128;
 (beds[key]??=[]).push([x,+Math.max(...heights).toFixed(3),z,angle,variant]);
 protect(x,z,10.5);total++;
}
console.log({candidates:candidates.length,total,districts:Object.keys(beds).length,local:beds['-1_-3']?.length});
fs.writeFileSync('shanghai/lane-gardens.json',JSON.stringify(beds)+'\n');
