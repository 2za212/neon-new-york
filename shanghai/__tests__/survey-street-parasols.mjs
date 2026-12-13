// Re-evaluate fixed neighbours and the complete trajectory of each walker
// against all five authored street layers. Run from the game project root:
// node shanghai/__tests__/survey-street-parasols.mjs [--write]
// Omit --write for a read-only check. Rerun whenever geometry or routes change.
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const routes=read('shanghai/walkers.json'),locals=read('shanghai/street-locals.json');
const people=[],samples=new Map();
const cell=t=>Math.floor(t/2),key=(a,b)=>a+4096*b;
function sample(person,[x,y,z]){
 const p={x,y,z,person},k=key(cell(x),cell(z));
 if(!samples.has(k))samples.set(k,[]);
 samples.get(k).push(p);
 person.points.push(p);
 // Keep the entrance apron and both transit shelters clear, including
 // their non-GLB sign poles. The stalls are below the canvas.
 if(Math.abs(x-175.16)<7&&Math.abs(z+681.15)<4)person.gap=0;
 for(const [cx,cz] of [[113,-191],[130.5,166]]){
  person.gap=Math.min(person.gap,Math.hypot(Math.max(0,Math.abs(x-cx)-2.46),Math.max(0,Math.abs(z-cz)-.68)));
 }
}
for(const [id,{points,role}] of routes.entries()){
 const p={id,role,points:[],gap:2.4,pad:.12};
 people.push(p);
 sample(p,points[0]);
 for(let j=1;j<points.length;j++){
  const a=points[j-1],b=points[j];
  const n=Math.ceil(Math.hypot(...a.map((x,i)=>x-b[i]))/.24);
  for(let k=1;k<=n;k++)sample(p,a.map((x,i)=>x+(b[i]-x)*k/n));
 }
}
for(const [id,row] of locals.entries()){
 const p={id,points:[],gap:2.4,pad:0};
 people.push(p);sample(p,row);
}
function inspect(p,ax,ay,az,bx,by,bz,cx,cy,cz,low,high){
 if(p.person.gap<.9||low>p.y+2.87||high<p.y+1.42)return;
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

 p.person.gap=Math.min(p.person.gap,inside(dx,dz)?0:
  Math.sqrt(Math.min(dist(dx,dz,u,v),dist(dx,dz,s,t),dist(dx-u,dz-v,s-u,t-v))));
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
  if(h[1]<0.78||l[1]>16)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices);
  for(let j=0;j<I.length;j+=3){
   const i=I[j]*3,k=I[j+1]*3,t=I[j+2]*3;
   const ay=P[i+1],by=P[k+1],cy=P[t+1];
   const low=Math.min(ay,by,cy),high=Math.max(ay,by,cy);
   if(low>16||high<0.78)continue;
   const ax=P[i],az=P[i+2],bx=P[k],bz=P[k+2],cx=P[t],cz=P[t+2];
   const endX=cell(Math.max(ax,bx,cx)+2.4),endZ=cell(Math.max(az,bz,cz)+2.4);
   for(let u=cell(Math.min(ax,bx,cx)-2.4);u<=endX;u++)
    for(let v=cell(Math.min(az,bz,cz)-2.4);v<=endZ;v++){
     const bucket=samples.get(key(u,v));
     if(!bucket)continue;
     for(const point of bucket)inspect(point,ax,ay,az,bx,by,bz,cx,cy,cz,low,high);
    }
  }
 }
}

// One folded-paper canopy per cluster. Listeners keep their partner's
// waving arm visible. Include each possible sidestep in the exclusion zone.
const reserved=[],walking={},waiting=[];
for(const p of people){
 const moving=!!p.role;
 if(p.gap<.90+p.pad)continue;
 if(moving){
  if(p.role==='boarding'||p.role==='takeout'||p.role==='porter')continue;
 }else{
  const [,,,,,gesture,seed,site]=locals[p.id];
  if(gesture===1||site==='ROW-1609'||site==='qijieli')continue;
  if(site.startsWith('seven-')){
   if(!['seven-tea','seven-lantern','seven-friends','seven-dusk','seven-dessert'].includes(site))continue;
  }else if(site!=='platform'&&site!=='tea'&&(seed+p.id)%3===1)continue;
 }
 const shift=moving?Math.min(1.03,Math.floor((p.gap-.90-p.pad)*100)/100):0;
 const radius=.90+p.pad+shift;
 if(p.points.some(({x,z})=>reserved.some(q=>(q.x-x)**2+(q.z-z)**2<(q.radius+radius)**2)))continue;
 for(const {x,z} of p.points)reserved.push({x,z,radius});
 if(moving)walking[p.id]=shift;
 else waiting.push(p.id);
}
const result={walking,waiting};
const path='shanghai/street-parasols.json';
console.log('Covered routes:',Object.keys(walking).length,'Covered neighbours:',waiting.length);
if(process.argv.includes('--write'))fs.writeFileSync(path,JSON.stringify(result)+'\n');
else if(JSON.stringify(read(path))!==JSON.stringify(result))throw Error('Stale parasol clearances. Regenerate with --write.');
