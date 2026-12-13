import fs from 'node:fs';
// Offline survey of the two road datums. Work in metres and never connect
// crossing roads which are at different elevations.
function meshes(dirs,load){
for(const dir of dirs)for(const file of fs.readdirSync('shanghai/'+dir).filter(f=>/^bank-.*\.glb$/.test(f))){
 const b=fs.readFileSync('shanghai/'+dir+'/'+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 function take(i){
  if(i===undefined)return null;
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const T=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
  if(v.byteStride||!T)throw Error('Unexpected vertex layout in '+file);
  return new T(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,VEC4:4,SCALAR:1})[a.type]);
 }
 for(const m of doc.meshes)for(const p of m.primitives){
  if(m.name.includes('moving'))continue;
  const {min:l,max:h}=doc.accessors[p.attributes.POSITION];
  if(h[1]<-.4||l[1]>4.4)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices),S=take(p.attributes.TEXCOORD_1),N=take(p.attributes.NORMAL),UV=take(p.attributes.TEXCOORD_0),C=take(p.attributes.COLOR_0);
  load(m.name,{P,I,S,N,UV,C,l,h,file,dir});
 }
}
}

const roads=[],walks=[],cells=new Map(),junctions=[];
function nearby(pad,poly){
 const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),keys=[];
 const x1=Math.floor((Math.min(...xs)-pad)/16),x2=Math.floor((Math.max(...xs)+pad)/16);
 const z1=Math.floor((Math.min(...zs)-pad)/16),z2=Math.floor((Math.max(...zs)+pad)/16);
 for(let i=x1;i<=x2;i++)for(let j=z1;j<=z2;j++)keys.push(i+j*512);
 return keys;
}
function put(c,shape){
 for(const k of nearby(.08,shape.p)){
  if(!c.has(k))c.set(k,[]);
  c.get(k).push(shape);
 }
}
function touching(c,p){
 const hits=new Set();
 for(const k of nearby(.08,p))for(const s of c.get(k)??[])hits.add(s);
 return hits;
}
const cross=([x,z],[u,v],[a,b])=>(x-u)*(b-z)-(z-v)*(a-x);
function area(p){
 let v=0;for(let j=2;j<p.length;j++)v+=cross(p[0],p[j-1],p[j]);
 return v*.5;
}
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function trim(p,a,b,sign=1){
 const out=[];
 let v=p.at(-1);
 if(!v)return out;
 let last=cross(a,b,v)*sign;
 for(const u of p){
  const d=cross(a,b,u)*sign;
  if((d>=0)!==(last>=0))out.push(lerp(v,u,last/(last-d)));
  if(d>=0)out.push(u);
  v=u;last=d;
 }
 return out;
}
function overlap(p,q){
 for(let i=0;i<q.length&&p.length>=3;i++)p=trim(p,q[i],q[(i+1)%q.length]);
 return p;
}
function subtract(p,q){
 if(area(overlap(p,q))<.00001)return [p];
 const result=[];
 for(let i=0;i<q.length&&p.length>=3;i++){
  const a=q[i],b=q[(i+1)%q.length],outside=trim(p,a,b,-1);
  if(area(outside)>.0001)result.push(outside);
  p=trim(p,a,b);
 }
 return result;
}
const edges=new Map();
meshes(['city'],(name,{P,I,S,UV})=>{
 if(!/^tile_-?\d+_-?\d+$/.test(name))return;
 const key=name.slice(5),point=id=>[P[id*3],P[id*3+2]];
 for(let i=0;i<I.length;i+=3){
  const id=I[i],style=S[id*2],y=P[id*3+1];
  if(style===47){
   // Diagonals frequently straddle a streaming tile. Reassemble the
   // registered four corners from shared UVs, not local triangle order.
   const tri=[I[i],I[i+1],I[i+2]];
   const u=Math.min(...tri.map(j=>UV[j*2]));
   const corners=tri.map(j=>({p:point(j),id:(UV[j*2]===u?0:2)+(UV[j*2+1]>0?1:0)}));
   const diagonal=corners.filter(v=>corners.some(w=>w.id===3-v.id));
   const idKey=diagonal.map(v=>v.p.join(',')).sort().join(';');
   const pending=edges.get(idKey);
   if(!pending){edges.set(idKey,corners);continue;}
   edges.delete(idKey);
   const set=[];for(const v of pending.concat(corners))set[v.id]=v.p;
   const [a,b,c,d]=set,p=[a,b,d,c];
   if(!a||!b||!c||!d)throw Error('Road strip corners');
   if(area(p)<.05)continue;
   const w=length(a,b),l=length(lerp(a,b,.5),lerp(c,d,.5));
   const r={key,y,w,l,p,spans:[],kind:'road'};
   roads.push(r);put(cells,r);
   continue;
  }
  const foot=style===5&&(Math.abs(y+.048)<.002||Math.abs(y-.297)<.002);
  if(!foot&&style!==46)continue;
  if(Math.abs(y-P[I[i+1]*3+1])>.002||Math.abs(y-P[I[i+2]*3+1])>.002)continue;
  const p=[point(id),point(I[i+1]),point(I[i+2])];
  if(area(p)<.1)continue;
  const s={key,p,y,kind:'walk'};
  walks.push(s);put(cells,s);
 }
});
// Find the true span of crossing carriageways AND the raised footpaths
// that continue across them. Parallel paths overlap their own road by 9 cm.
for(const r of roads){
 const [a,b,d,c]=r.p;
 const run0=cross(a,b,c),run1=cross(a,b,d);
 const station=u=>cross(a,b,u);
 for(const s of touching(cells,r.p)){
  if(r===s)continue;
  const path=s.kind==='walk';
  if(path?(s.y-r.y<.012||s.y-r.y>.053):Math.abs(s.y-r.y)>.003)continue;
  const cut=overlap(s.p,r.p);
  if(area(cut)<.035)continue;
  if(path&&!cut.some(u=>cross(b,d,u)/length(b,d)>.16&&cross(c,a,u)/length(c,a)>.16))continue;
  const along=cut.map(station),lo=Math.max(0,Math.min(...along)/Math.max(run0,run1)),hi=Math.min(1,Math.max(...along)/Math.min(run0,run1));
  if((hi-lo)*r.l<.035)continue;
  r.spans.push([lo,hi,path?0:1]);
 }
}
console.log('road quads',roads.length,'foot triangles',walks.length,'affected quads',roads.filter(r=>r.spans.length).length);
if(edges.size)throw Error('Broken street diagonal');
const spans=[],startEdges=new Map(),endEdges=new Map();
for(const r of roads){
 const [a,b,d,c]=r.p;
 const from=a.join(',')+';'+b.join(','),to=c.join(',')+';'+d.join(',');
 startEdges.set(from,r);endEdges.set(to,r);
 r.from=from;r.to=to;
 // Cover the raised apron plus a short open approach for the stop bar.
 // Join very close conflicts rather than flicker back to painted lanes.
 const runs=[];
 for(const part of r.spans.sort((a,b)=>a[0]-b[0])){
  const prev=runs.at(-1);
  if(prev&&(part[0]-prev[1])*r.l<4.4){
   prev[1]=Math.max(prev[1],part[1]);prev[2]|=part[2];
  }else runs.push([...part]);
 }
 for(const [lo,hi,major] of runs){
  const left=lo*r.l<2?0:lo-1.22/r.l,right=(1-hi)*r.l<2?1:hi+1.22/r.l;
  const span={r,left,right,major};
  if(left===0)r.head=span;
  if(right===1)r.tail=span;
  spans.push(span);
 }
}
const patches=new Map();
let stops=0;
for(const {r,left,right,major} of spans){
 const [a,b,d,c]=r.p;
 const edge=(t,s)=>lerp(lerp(a,c,t),lerp(b,d,t),s);
 const strip=(lo,hi,s=0,t=1)=>[edge(lo,s),edge(lo,t),edge(hi,t),edge(hi,s)];
 const add=(p,style)=>{if(area(p)>.0001)junctions.push({r,p,style});};
 // An approach stops at one side of a junction. Crossroads and T merges
 // do not get paint through their centre, even at a stream boundary.
 const stop=(t,reverse)=>{
  const lo=t,hi=t+.205/r.l;
  const a=reverse?.54:.061,b=reverse?.939:.46;
  add(strip(lo,hi,0,a),0);
  add(strip(lo,hi,a,b),1);
  add(strip(lo,hi,b,1),0);
  stops++;
 };
 let s=left,t=right;
 if(left>0||endEdges.has(r.from)&&!endEdges.get(r.from).tail){
  // The transition fits in the clear apron. When a span starts at a
  // shared vertex and there is no apron, use a narrow sealed end instead.
  const gap=left>0?.36:.019;
  add(strip(s,s+gap/r.l),2);s+=gap/r.l;
  if(major&&left>0){add(strip(s,s+.19/r.l),0);s+=.19/r.l;stop(s,false);s+=.205/r.l;}
 }
 if(right<1||startEdges.has(r.to)&&!startEdges.get(r.to).head){
  const gap=right<1?.36:.019;
  add(strip(t-gap/r.l,t),3);t-=gap/r.l;
  if(major&&right<1){add(strip(t-.19/r.l,t),0);t-=.395/r.l;stop(t,true);}
 }
 if(t>s)add(strip(s,t),0);
}
// Partition the union once. A patch triangle from another road never shares
// pixels with these top faces, independent of draw order or camera angle.
const out={};
let n=0,areaM=0;
for(const piece of junctions.sort((a,b)=>a.style-b.style||b.r.w-a.r.w)){
 const {r,p,style}=piece;
 let parts=[p];
 for(const other of touching(patches,p)){
  if(other.r===r||Math.abs(other.r.y-r.y)>.003)continue;
  parts=parts.flatMap(poly=>subtract(poly,other.p));
  if(!parts.length)break;
 }
 put(patches,piece);
 // A patch belongs to its actual streaming district. Decimetre rounding
 // would expose thin strips of the old lane, so store each point in cm.
 const [tx,tz]=r.key.split('_').map(Number).map(v=>v*256+128);
 for(const poly of parts){
  const coords=poly.map(v=>[Math.round((v[0]-tx)*100),Math.round((v[1]-tz)*100)]);
  for(let k=2;k<coords.length;k++){
   const triangle=[coords[0],coords[k-1],coords[k]];
   const size=area(triangle)*.0001;
   if(size<.00001)continue;
   const shape=[poly[0],poly[k-1],poly[k]];
   let code=(r.y>0?1:0)+(style===1?2:0);
   if(style>=2){
    const u=style===2?p[0]:p[2],v=style===2?p[1]:p[3];
    for(let j=0;j<3;j++)if(Math.abs(cross(u,v,shape[j]))<.0001)code|=(4<<j);
   }
   if(triangle.flat().some(v=>Math.abs(v)>32767))throw Error('Patch too far from its district '+r.key);
   (out[r.key]??=[]).push(code,...triangle.flat());
   n++;areaM+=size;
  }
 }
}
const packed={};
for(const [key,rows] of Object.entries(out))packed[key]=Buffer.from(new Int16Array(rows).buffer).toString('base64');
console.log('junction pieces',spans.length,'triangles',n,'area',areaM,'stops',stops,'peak',Math.max(...Object.values(out).map(a=>a.length/7)),'districts',Object.keys(packed).length);
fs.writeFileSync('shanghai/road-junctions.json',JSON.stringify(packed)+'\n');
