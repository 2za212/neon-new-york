import fs from 'node:fs';
const root='shanghai/city/';
const road={},lanes={};
for(const file of fs.readdirSync(root).filter(i=>i.endsWith('.glb')&&i.startsWith('bank-')).sort()){
 const b=fs.readFileSync(root+file),off=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,off));
 const take=i=>{const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],arr=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];return new arr(b.buffer,b.byteOffset+off+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC2:2,VEC3:3,VEC4:4,SCALAR:1})[a.type]);};
 for(const m of doc.meshes){
 if(!/^tile_-?\d+_-?\d+$/.test(m.name))continue;
 const {indices,attributes:a}=m.primitives[0],P=take(a.POSITION),N=take(a.NORMAL),U=take(a.TEXCOORD_1),I=take(indices),UV=take(a.TEXCOORD_0);
 for(let j=0;j<I.length;j+=3){
 const k=I[j],p=k*3,q=I[j+1]*3,r=I[j+2]*3;
 if(N[p+1]<.85)continue;
 const x=P[q]-P[p],z=P[q+2]-P[p+2],a=P[r]-P[p],d=P[r+2]-P[p+2],area=Math.abs(x*d-z*a);
 const st=Math.round(U[k*2]);
 if(P[p+1]>1.6||P[p+1]<-1.16||![0,5,6,46,47].includes(st))continue;
 if(area<([0,47].includes(st)?3:st===5?138:290))continue;
 const key=m.name.slice(5);
 const pieces=road[key]??=[];
 const points=[];
 for(let v of [p,q,r])points.push(Math.round(P[v]*10),Math.round(P[v+1]*100),Math.round(P[v+2]*10));
 // Rounding a thin gutter can collapse or flip its face.
 const [ax,,az,bx,,bz,cx,,cz]=points;
 if((bz-az)*(cx-ax)<=(bx-ax)*(cz-az))continue;
 pieces.push(st,...points);
 // UV stations stay in survey order even when a bend crosses a tile.
 // Preserve sub-centimetre lateral offsets for the thin verge lights.
 if(st===47){
  const buf=lanes[key]??=[];
  buf.push(Math.round(U[k*2+1]));
  for(let s=j;s<j+3;s++)buf.push(Math.round(UV[I[s]*2]*10),Math.round(UV[I[s]*2+1]*1000));
 }
 }
 }
}
const packed={};
for(const [key,rows] of Object.entries(road)){
 if(rows.some(v=>Math.abs(v)>32767))throw Error(key);
 packed[key]=Buffer.from(new Int16Array(rows).buffer).toString('base64');
}
fs.writeFileSync('shanghai/skyline-paving.json',JSON.stringify(packed)+'\n');
const stripes={};
for(const [key,rows] of Object.entries(lanes)){
 if(rows.some(v=>!Number.isFinite(v)||Math.abs(v)>32767))throw Error('Invalid road coordinates '+key);
 stripes[key]=Buffer.from(new Int16Array(rows).buffer).toString('base64');
}
fs.writeFileSync('shanghai/skyline-lanes.json',JSON.stringify(stripes)+'\n');
console.log(Object.keys(packed).length,'blocks',Object.values(road).reduce((sum,v)=>sum+v.length,0)/10,'road faces');
