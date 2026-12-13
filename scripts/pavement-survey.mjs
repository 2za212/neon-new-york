// Five foot probes and a swept body test against every city mesh layer.
import fs from 'node:fs';
export function surveyPavement(samples){
const cell=x=>Math.floor(x/2),key=(a,b)=>a+4096*b;
const feet=[[0,0],[-.24,0],[.24,0],[0,-.24],[0,.24]];
function inspect(p,ax,ay,az,bx,by,bz,cx,cy,cz,low,high,style){
 const u=bx-ax,v=bz-az,s=cx-ax,t=cz-az,det=u*t-v*s;
 const dx=p.x-ax,dz=p.z-az;
 const inside=(x,z)=>{
  if(Math.abs(det)<1.e-7)return false;
  const a=(x*t-z*s)/det,b=(z*u-x*v)/det;
  return a>=-1.e-5&&b>=-1.e-5&&a+b<=1.00001;
 };
 const dist=(x,z,u,v)=>{
  const f=Math.max(0,Math.min(1,(x*u+z*v)/Math.max(.000001,u*u+v*v)));
  return (x-f*u)**2+(z-f*v)**2;
 };
 if(!inside(dx,dz)&&Math.min(dist(dx,dz,u,v),dist(dx,dz,s,t),dist(dx-u,dz-v,s-u,t-v))>.56**2)return;
 if(high<=.46&&low>=-.57&&high-low<.03&&Math.abs(det)>.001){
  for(let j=0;j<feet.length;j++){
   const rx=dx+feet[j][0],rz=dz+feet[j][1];
   if(!inside(rx,rz))continue;
   const h=ay+(by-ay)*(rx*t-rz*s)/det+(cy-ay)*(rz*u-rx*v)/det;
   if(h<=p.h[j])continue;
   p.h[j]=h;
   if(!j)p.surface=style;
  }
 }
 if(high>-.52)p.obstacles.push(low,high);
}
for(const dir of ['city','city-components','city-relief','city-voxel','city-near'])for(const file of fs.readdirSync('shanghai/'+dir).filter(f=>/^bank-.*\.glb$/.test(f))){
 const b=fs.readFileSync('shanghai/'+dir+'/'+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 function take(i){
  if(i===undefined)return null;
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const T=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
  if(v.byteStride||!T)throw Error('Unexpected vertex layout in '+file);
  return new T(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,SCALAR:1})[a.type]);
 }
 for(const m of doc.meshes)for(const p of m.primitives){
  if(m.name.includes('moving'))continue;
  const {min:l,max:h}=doc.accessors[p.attributes.POSITION];
  if(h[1]<-.57||l[1]>2.56)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices),UV=take(p.attributes.TEXCOORD_1);
  for(let j=0;j<I.length;j+=3){
   const i=I[j]*3,k=I[j+1]*3,t=I[j+2]*3;
   const ay=P[i+1],by=P[k+1],cy=P[t+1];
   const low=Math.min(ay,by,cy),high=Math.max(ay,by,cy);
   if(low>2.56||high<-.57)continue;
   const ax=P[i],az=P[i+2],bx=P[k],bz=P[k+2],cx=P[t],cz=P[t+2];
   const endX=cell(Math.max(ax,bx,cx)+.56),endZ=cell(Math.max(az,bz,cz)+.56);
   for(let u=cell(Math.min(ax,bx,cx)-.56);u<=endX;u++)
    for(let v=cell(Math.min(az,bz,cz)-.56);v<=endZ;v++){
     const bucket=samples.get(key(u,v));
     if(!bucket)continue;
     for(const point of bucket)inspect(point,ax,ay,az,bx,by,bz,cx,cy,cz,low,high,UV?.[I[j]*2]??-1);
    }
  }
 }
}
}
export function valid(p){
 if(p.surface===47||p.h[0]<-.52||Math.max(...p.h)-Math.min(...p.h)>.026)return false;
 for(let i=0;i<p.obstacles.length;i+=2)if(p.obstacles[i+1]>p.h[0]+.047&&p.obstacles[i]<p.h[0]+1.99)return false;
 return true;
}
