// Build an offline register of solid masonry, not inferred lot frontages.
// Project the baked GLB triangles into wall coordinates and subtract all
// projecting surfaces (including those only present at walking distance).
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const bins=new Map(),walls=[];
const cell=x=>Math.floor(x/16),key=(i,j)=>i+256*j;
const kinds=['food','market','arcade','workshop','warehouse','cold','civic','communications','residence','shikumen'];
for(const b of read('scripts/city-building-layouts.json')){
 const k=kinds.indexOf(b.kind);
 if(k<0)throw Error(b.kind);
 const [x,z,a,primary,sides]=b.parts[0];
 if(Math.abs(x-123)<47&&Math.abs(z+193)<39||Math.abs(x-175)<19&&Math.abs(z+681)<16)continue;
 for(const [side,u,plane,w,y,h] of sides){
  if(y>.82||y<-.79||w<3.64||h<3.25)continue;
  const nx=Math.sin(a+side*Math.PI*.5),nz=-Math.cos(a+side*Math.PI*.5);
  const X=x+plane*nx-u*nz,Z=z+plane*nz+u*nx;
  const wall={id:b.id,k,x:X,z:Z,nx,nz,w,y,primary:primary===side,backs:[],obstacles:[]};
  walls.push(wall);
  // The outermost solid in a covered bay may be over 2 m in front of
  // the survey plane. Include this depth in both spatial axes.
  const dx=Math.abs(nz)*w*.5+3.6,dz=Math.abs(nx)*w*.5+3.6;
  for(let i=cell(X-dx);i<=cell(X+dx);i++)for(let j=cell(Z-dz);j<=cell(Z+dz);j++){
   const index=key(i,j);
   if(!bins.has(index))bins.set(index,[]);
   bins.get(index).push(wall);
  }
 }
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
  if(h[1]<.51||l[1]>2.74)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices),UV=take(p.attributes.TEXCOORD_1),N=take(p.attributes.NORMAL);
  for(let j=0;j<I.length;j+=3){
   const i=I[j]*3,t=I[j+1]*3,v=I[j+2]*3;
   const low=Math.min(P[i+1],P[t+1],P[v+1]),high=Math.max(P[i+1],P[t+1],P[v+1]);
   if(low>2.74||high<.51)continue;
   const ax=P[i],az=P[i+2],bx=P[t],bz=P[t+2],cx=P[v],cz=P[v+2];
   const bin=bins.get(key(cell((ax+bx+cx)/3),cell((az+bz+cz)/3)));
   if(!bin)continue;
   for(const wall of bin){
    const {x,z,nx,nz,w}=wall;
    const A=(ax-x)*nx+(az-z)*nz,B=(bx-x)*nx+(bz-z)*nz,C=(cx-x)*nx+(cz-z)*nz;
    const front=Math.max(A,B,C),back=Math.min(A,B,C);
    if(front<-.11||back>3.4)continue;
    const a=(ax-x)*nz-(az-z)*nx,b=(bx-x)*nz-(bz-z)*nx,c=(cx-x)*nz-(cz-z)*nx;
    const start=Math.min(a,b,c),end=Math.max(a,b,c);
    if(start>w*.5||end<-w*.5)continue;
    const style=UV?.[I[j]*2]??-1;
    const facing=nx*N[i]+nz*N[i+2];
    // Solid, outward-facing wall triangles only. Never seal an open bay.
    const shopSkin=wall.primary&&style===0&&front>.71&&front<3.1&&end-start>w*.44&&high-low>=1.9;
    if((front<.71||shopSkin)&&dir==='city'&&facing>.98&&(style===7||style===8||style===9||style===0)&&low<=1.08&&high>=2.1&&end-start>=2&&front-back<.022){
     const width=end-start;
     const cross=Math.abs((b-a)*(P[v+1]-P[i+1])-(c-a)*(P[t+1]-P[i+1]));
     if(cross>width*(high-low)*.999){
      // A rectangular wall needs both triangles and four opposing corners.
      const mask=[i,t,v].reduce((bits,o)=>{
       const right=((P[o]-x)*nz-(P[o+2]-z)*nx)>start+width*.5;
       return bits|(1<<((right?1:0)+(P[o+1]===high?2:0)));
      },0);
      const prev=wall.backs.find(q=>Math.abs(q.start-start)+Math.abs(q.end-end)+Math.abs(q.front-front)<.001&&q.high===high&&q.low===low);
      if(prev)prev.mask|=mask;
      else wall.backs.push({start,end,front,high,low,mask});
     }
    }
    wall.obstacles.push(start,end,low,high,back,front);
   }
  }
 }
}
const output={},count=kinds.map(()=>0);
const scenes=process.argv.includes('--report')?new Set(read('scripts/city-component-views.json').shared.map(v=>v.id)):null;
const places=new Set(),outer=new Set();
for(const wall of walls){
 const {id,x,z,nx,nz,w,y,k,primary,obstacles}=wall;
 const seed=Math.abs(Math.round(x*76+z*31+nx*17))%997;
 // Keep a mix of occupied and closed premises, in particular in back lanes.
 if(!primary&&seed%4!==0)continue;
 const candidates=[];
 for(const surface of wall.backs){
  const {start,end,low,high,front,mask}=surface;
  if(mask!==15)continue;
  const left=Math.max(start+.14,.83-w*.5),right=Math.min(end-.14,w*.5-.83);
  if(right-left<1.45)continue;
  const industrial=k>=3&&k<=5;
  const sill=Math.max(low+.13,.60,y+(industrial?.73:k>=8?.81:.45));
  const head=Math.min(high-.12,2.73,y+2.61);
  for(const [bottom,top] of [[sill,head],[sill,Math.min(head,2.11)],[Math.max(1.11,sill),head],[Math.max(1.08,sill),Math.min(head,2.12)]]){
   if(top-bottom<1.0)continue;
   const intervals=[];
   for(let i=0;i<obstacles.length;i+=6){
    if(obstacles[i+5]<front+.006||obstacles[i+2]>top+.047||obstacles[i+3]<bottom-.047)continue;
    const projectedWidth=obstacles[i+1]-obstacles[i];
    const projectedHeight=obstacles[i+3]-obstacles[i+2];
    // Deduct any wall, shutter or other broad surface in the sightline,
    // including outer skins which are well clear of the inner wall.
    // A shallow prop, a stall perpendicular to the wall or a passing
    // street fixture should not erase an entire shop seen from an angle.
    const broadPanel=projectedWidth>Math.max(w*.28,2.2)&&projectedHeight>1.85&&obstacles[i+5]-obstacles[i+4]<.075;
    if(obstacles[i+4]>front+.265&&!broadPanel)continue;
    intervals.push([obstacles[i]-.12,obstacles[i+1]+.12]);
   }
   // Keep a central pier or a clear walk-in even on perfectly blank lots.
   if(primary&&w>9.5&&end-start>7.8){
    const center=front>.71?(left+right)*.5:0;
    const pier=front>.71?.36:.84;
    intervals.push([center-pier,center+pier]);
   }
   intervals.push([right,right]);
   intervals.sort((a,b)=>a[0]-b[0]);
   let u=left;
   for(const [a,b] of intervals){
    const end=Math.min(a,right);
    const size=Math.min(end-u,industrial?4.8:k>=8?3.24:5.6,(top-bottom)*3.21);
    if(size>=1.45){
     candidates.push({u:(u+end)*.5,size,bottom,top,front,score:size*(top-bottom)+(front>.71?12:0)});
    }
    u=Math.max(u,b);
   }
  }
 }
 const accepted=[];
 for(const p of candidates.sort((a,b)=>b.score-a.score)){
  const {u,size,bottom,top,front}=p;
  if(accepted.some(q=>Math.abs(q.u-u)<(q.size+size)*.5+.54))continue;
  const X=x+nz*u+nx*front,Z=z-nx*u+nz*front;
  const idPos=[Math.round(X*6),Math.round(Z*6)].join('_');
  if(places.has(idPos))continue;
  places.add(idPos);
  if(front>.71)outer.add(id);
  const key=Math.floor(X/256)+'_'+Math.floor(Z/256);
  const variant=(seed+accepted.length*43)%128;
  const row=[+X.toFixed(3),+Z.toFixed(3),+nx.toFixed(5),+nz.toFixed(5),+bottom.toFixed(3),+size.toFixed(3),+(top-bottom).toFixed(3),k,variant];
  (output[key]??=[]).push(...row);
  count[k]++;
  if(scenes?.has(id)&&primary)console.log(id,kinds[k],row.join(' '));
  accepted.push(p);
  if(!primary||accepted.length>=2)break;
 }
}
console.log(Object.fromEntries(kinds.map((v,i)=>[v,count[i]])),Object.keys(output).length,places.size,outer.size+' projecting fronts');
fs.writeFileSync('shanghai/occupied-fronts.json',JSON.stringify(output)+'\n');
