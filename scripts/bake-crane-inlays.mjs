// Offline placement: test both the original building skin and the layers
// that stream in later. Leave room for the new rooftop edge equipment too.
import fs from 'node:fs';
const banks=['city','city-components','city-relief','city-near','city-voxel'];
const paths=JSON.parse(fs.readFileSync('shanghai/roof-caps.json','utf8'));
const plates=[];
for(const rows of Object.values(paths))for(const [x,y,z,w,d,a] of rows){
 const seed=Math.abs(Math.round(x*517+z*53+y*17))%1024;
 if(y>20&&w>9&&d>8&&(seed%7===0||y>48&&seed%4===0)){
  plates.push({x,y,z,w,d,co:Math.cos(a),si:Math.sin(a),walls:[]});
 }
}
const door={};
for(const dir of banks)for(const file of fs.readdirSync('shanghai/'+dir).filter(f=>f.endsWith('.glb')&&f.startsWith('bank-'))){
 const b=fs.readFileSync('shanghai/'+dir+'/'+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 const take=i=>{
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const T=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
  if(v.byteStride||!T)throw Error('Unexpected vertex layout in '+file);
  return new T(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
 };
 for(const m of doc.meshes)for(const p of m.primitives){
  const {min:l,max:h}=doc.accessors[p.attributes.POSITION];
  if(!l||!h)throw Error('No bounds for '+m.name);
  const nearby=plates.filter(r=>r.y<h[1]&&r.y+7>=l[1]&&r.x+40>=l[0]&&r.x-40<=h[0]&&r.z+40>=l[2]&&r.z-40<=h[2]);
  const gate=l[0]<181&&h[0]>169&&l[2]<-680&&h[2]>-685;
  if(!nearby.length&&!gate)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices);
  for(let j=0;j<I.length;j+=3){
   const i=I[j]*3,k=I[j+1]*3,t=I[j+2]*3;
   const top=Math.max(P[i+1],P[k+1],P[t+1]),bottom=Math.min(P[i+1],P[k+1],P[t+1]);
   if(gate&&top>.25&&bottom<2.55){
    for(const id of [i,k,t]){
     const x=P[id]-175.16,z=P[id+2];
     if(Math.abs(x)>5||z< -682||z> -680.6)continue;
     const a=door[dir]??={};
     const span=Math.floor(x*2)/2;
     a[span]=Math.min(a[span]||0,Math.round(100*z)/100);
    }
   }
   if(top<20)continue;
   for(const r of nearby){
    if(top<r.y+.029||bottom>r.y+7)continue;
    const {x,y,z,w,d,co,si}=r;
    const minX=Math.min(P[i],P[k],P[t]),maxX=Math.max(P[i],P[k],P[t]);
    if(maxX<x-w-d||minX>x+w+d)continue;
    const ax=(P[i]-x)*co+(P[i+2]-z)*si,az=(P[i+2]-z)*co-(P[i]-x)*si;
    const bx=(P[k]-x)*co+(P[k+2]-z)*si,bz=(P[k+2]-z)*co-(P[k]-x)*si;
    const cx=(P[t]-x)*co+(P[t+2]-z)*si,cz=(P[t+2]-z)*co-(P[t]-x)*si;
    const u=Math.min(ax,bx,cx),v=Math.min(az,bz,cz),s=Math.max(ax,bx,cx),e=Math.max(az,bz,cz);
    if(u>w/2||s< -w/2||v>d/2||e< -d/2)continue;
    r.walls.push([u,v,s,e]);
   }
  }
 }
}
const positions={};
for(const r of plates){
 const {x,y,z,w,d,walls}=r;
 const W=w/2-.74,D=d/2-(w>10&&d>9?2.95:.74);
 let best=0,fit=null;
 for(let i=-Math.floor(W*2);i<=Math.floor(W*2);i++)for(let j=-Math.floor(D*2);j<=Math.floor(D*2);j++){
  const ax=i*.5,az=j*.5;
  let radius=Math.min(5.25,W-Math.abs(ax),D-Math.abs(az));
  for(const [a,b,c,e] of walls){
   if(radius<1.65||radius<best)break;
   radius=Math.min(radius,Math.max(a-ax,ax-c,b-az,az-e)-.41);
  }
  const score=radius-.033*Math.hypot(ax,az);
  if(radius>=1.65&&score>best){best=score;fit=[ax,az,Math.floor(radius*16)/8];}
 }
 if(fit){
  const [a,b,dia]=fit;
  if(walls.some(([u,v,s,e])=>Math.max(u-a,a-s,v-b,b-e)<dia*.5+.40))throw Error('Obstructed plate');
  positions[[x,y,z].join(',')]=fit;
 }
}
console.log('fitted',Object.keys(positions).length,'of',plates.length);
console.log('market',positions['120.526,32.15,-146.033'],'gate',door);
fs.writeFileSync('shanghai/roof-inlays.json',JSON.stringify(positions)+'\n');
