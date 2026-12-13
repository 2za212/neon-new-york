// Rebuild from the original survey, including late-streamed mechanical plant.
// Keep half-metre occupancy masks offline. The client only gets fitted solids.
import fs from 'node:fs';
const banks=['city','city-components','city-relief','city-near','city-voxel'];
const read=name=>JSON.parse(fs.readFileSync('shanghai/'+name+'.json','utf8'));
const paths=read('roof-caps'),landings=read('roof-inlays');
const roofs=[],grid=new Map();
const key=(i,j)=>i+j*4096;
const cell=n=>Math.floor(n/16);
for(const [tile,rows] of Object.entries(paths))for(const [x,y,z,w,d,a] of rows){
 const W=Math.floor((w-1.34)*2),D=Math.floor((d-1.34)*2);
 const r={x,y,z,w,d,a,tile,co:Math.cos(a),si:Math.sin(a),W,D,mask:new Float32Array(W*D)};
 roofs.push(r);
 const range=Math.hypot(w,d)/2;
 for(let i=cell(x-range);i<=cell(x+range);i++)for(let j=cell(z-range);j<=cell(z+range);j++){
  const id=key(i,j);
  if(!grid.has(id))grid.set(id,[]);
  grid.get(id).push(r);
 }
}
function reserve(r,u,v,s,e,height){
 const {W,D}=r;
 const x0=Math.max(0,Math.floor(2*u+W/2-.28)),x1=Math.min(W,Math.ceil(2*s+W/2+.28));
 if(x0>=x1)return;
 const z0=Math.max(0,Math.floor(2*v+D/2-.28)),z1=Math.min(D,Math.ceil(2*e+D/2+.28));
 for(let j=z0;j<z1;j++)for(let i=j*W+x0;i<j*W+x1;i++)if(height>r.mask[i])r.mask[i]=height;
}
let stamp=0;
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
  if(h[1]<7.55)continue;
  const P=take(p.attributes.POSITION),I=take(p.indices);
  for(let j=0;j<I.length;j+=3){
   const i=I[j]*3,k=I[j+1]*3,t=I[j+2]*3;
   const top=Math.max(P[i+1],P[k+1],P[t+1]),bottom=Math.min(P[i+1],P[k+1],P[t+1]);
   if(top<7.55)continue;
   stamp++;
   const left=cell(Math.min(P[i],P[k],P[t])),right=cell(Math.max(P[i],P[k],P[t]));
   const start=cell(Math.min(P[i+2],P[k+2],P[t+2])),end=cell(Math.max(P[i+2],P[k+2],P[t+2]));
   for(let g=left;g<=right;g++)for(let h=start;h<=end;h++){
    const nearby=grid.get(key(g,h));
    if(!nearby)continue;
    for(const r of nearby){
     if(top<r.y+.024||bottom>r.y+27||r.stamp===stamp)continue;
     r.stamp=stamp;
     const {x,y,z,w,d,co,si}=r;
    const ax=(P[i]-x)*co+(P[i+2]-z)*si,az=(P[i+2]-z)*co-(P[i]-x)*si;
    const bx=(P[k]-x)*co+(P[k+2]-z)*si,bz=(P[k+2]-z)*co-(P[k]-x)*si;
    const cx=(P[t]-x)*co+(P[t+2]-z)*si,cz=(P[t+2]-z)*co-(P[t]-x)*si;
    const u=Math.min(ax,bx,cx),v=Math.min(az,bz,cz),s=Math.max(ax,bx,cx),e=Math.max(az,bz,cz);
    if(u>w/2||s< -w/2||v>d/2||e< -d/2)continue;
     reserve(r,u,v,s,e,top-y);
    }
   }
  }
 }
}
// Largest free rectangle, with a bias towards a usable short axis.
function fit(r,limit){
 const {W,D,mask}=r,H=new Int16Array(W+1);
 let best=0,result=null;
 for(let j=0;j<D;j++){
  const stack=[-1];
  for(let i=0;i<=W;i++){
   if(i<W)H[i]=mask[j*W+i]>limit?0:H[i]+1;
   while(stack.length>1&&H[stack.at(-1)]>H[i]){
    const h=H[stack.pop()],w=i-stack.at(-1)-1;
    const score=w*h+.38*Math.min(w,h)**2;
    if(score>best){
     best=score;
     result=[(i*2-w-W)*.25,((j+1)*2-h-D)*.25,w*.5,h*.5];
    }
   }
   stack.push(i);
  }
 }
 return result;
}

// A protected flat roof is a valid silhouette. The district is kept even
// there, since cornices and window metalwork still use the same local key.
function precinct(x,z){
 if(x< -670&&z< -390||z>1220&&x> -360&&x<680)return 4; // refrigeration
 if(x>660&&z< -435||x> -236&&x<25&&z>24&&z<221)return 3; // foundries
 if(Math.abs(x)>735&&z<510)return 1; // freight
 if(x>360&&z>414)return 5; // radio
 if(x> -355&&x<=360&&z>257&&z<975)return 2; // exchanges
 if(x> -481&&x<390&&z> -365&&z<=257)return 6; // markets
 return 0; // residential lanes
}
const plans=[[1,2,7,1,2,8],[3,4,10,4,3,8],[5,6,7,8,5,9],[3,4,8,3,10,4],[10,4,3,10,2,6],[9,8,6,2,7,9],[1,2,7,8,6,1]];
const output={},used=[],parts=7,totals=Array(11).fill(0);
function clashes(a,b){
 for(const c of [a,b]){
  const dx=a.x-b.x,dz=a.z-b.z;
  const dp=Math.abs(a.co*b.co+a.si*b.si),cp=Math.abs(a.co*b.si-a.si*b.co);
  const o=c===a?b:a;
  if(Math.abs(dx*c.co+dz*c.si)>(c.w+o.w*dp+o.d*cp)*.5+.15||
     Math.abs(dz*c.co-dx*c.si)>(c.d+o.d*dp+o.w*cp)*.5+.15)return false;
 }
 return true;
}
let wrapped=0;
for(const r of roofs){
 const {x,y,z,w,d,co,si}=r;
 const district=precinct(x,z);
 const row=[district,0];
 (output[r.tile]??=[]).push(row);
 const pad=landings[[x,y,z].join(',')];
 if(pad||Math.abs(x-168)<w/2+15&&Math.abs(z+671)<d/2+12||
   Math.abs(x-53)<24&&Math.abs(z+204)<62||Math.hypot(x-286,z+261)<18||
   Math.hypot(x-151,z+238)<14)continue;
 const seed=Math.abs(Math.round(x*3593+z*7297+y*517));
 // Keep occasional original flat/service decks, especially on narrow houses.
 if(seed%11===3&&y<21)continue;
 let base=0,region=null,score=0;
 for(const limit of [0,1.35,2.28,3.33,4.45]){
  if(limit>y*.38)continue;
  const area=fit(r,limit);
  if(!area)continue;
  const [u,v,W,D]=area;
  if(Math.min(W,D)<2||Math.max(W,D)<3.5)continue;
  const value=W*D*(1.-limit*.095);
  if(value<=score)continue;
  const a={x:x+u*co-v*si,z:z+u*si+v*co,w:W,d:D,co,si};
  if(used.some(b=>Math.abs(a.x-b.x)<94&&Math.abs(a.z-b.z)<94&&clashes(a,b)))continue;
  score=value;base=limit;region=area;r.bound=a;
 }
 if(!region)continue;
 if(base)wrapped++;
 used.push(r.bound);
 const [u,v,W,D]=region;
 const turn=D>W,axis=turn?D:W,short=turn?W:D;
 const mirrored=(seed%7)<3?-1:1;
 // Colour the local neighbourhood in world space, across tile edges.
 // Break up both adjacent identical footprints and rows of same-height caps.
 const neighbors=[];
 for(let i=cell(x-48);i<=cell(x+48);i++)for(let j=cell(z-48);j<=cell(z+48);j++)
  for(const o of grid.get(key(i,j))??[]){
   if(!o.kind||o.visited===r)continue;
   o.visited=r;
   const dist=Math.hypot(o.x-x,o.z-z);
   if(dist<48)neighbors.push([o.kind,(1-dist/49)*(1+2*(Math.abs(o.y-y)<2))]);
  }
 const options=y>34?[5,6,8,9,7,5]:plans[district];
 let lowest=Infinity;
 for(let i=0;i<options.length;i++){
  const k=options[(i+seed)%options.length];
  let cost=i*.083;
  for(const [family,weight] of neighbors)if(k===family)cost+=weight;
  if(cost<lowest){row[1]=k;lowest=cost;}
 }
 const k=r.kind=row[1];
 totals[k]++;
 // Each block sits on the preceding deck or on the existing roof.
 // Seven scalars per solid in roof-local metres, rounded only at the end.
 const narrow=y<34&&(k===2||k===7||k===8||k===4);
 const lengthFactor=narrow?.68+.29*((seed%23)/22):1;
 const spanFactor=narrow?.72+.26*((seed%31)/30):1;
 const bias=(1-lengthFactor)*.456,sideBias=((seed>>4)%2?1:-1)*(1-spanFactor)*.44;
 const add=(along,across,length,width,b,t,finish)=>{
  along=along*lengthFactor+bias;
  across=across*spanFactor+sideBias;
  length*=lengthFactor;width*=spanFactor;
  const U=axis*along*mirrored,V=short*across;
  const coords=[u+(turn?V:U),v+(turn?U:V),turn?short*width:axis*length,turn?axis*length:short*width,b,t,finish];
  row.push(...coords.map(n=>Math.round(n*1000)/1000));
 };
 const height=Math.max(2.25+.25*(seed%4),base+.32);
 const rise=Math.min(15,short*1.38,.85+y*(.070+.016*(seed%5)))*(narrow?.62+.38*(seed%7)/6:1);
 const scale=.73+(seed%13)*.02;
 const width=.74+((seed>>3)%9)*.028;
 const emit=(finish)=>add(0,0,scale,width,0,height,finish);
 switch(k){
  case 1:{ // Longtang: stepped ridge, dark fired tiles on vermilion dormers
   emit(129);
   const h=Math.min(1.74,short*.204);
   for(let i=0;i<3;i++)add(0,0,scale*(.989-.019*i),width*(.72-i*.295),height+i*h/3,height+(i+1)*h/3,130);
   break;
  }
  case 2: // Communal winter garden and off-centre ventilation lantern
   emit(131);
   add(.18,.04,.31,.52,height,height+.62+rise*.34,132);
   break;
  case 3: // Paired northlights on a production hall
   emit(133);
   for(const j of [-1,1]){
    add(j*scale*.24,0,scale*.395,width*.92,height,height+.77,134);
    add((j*.24+.079)*scale,0,scale*.19,width*.84,height+.77,height+1.49,135);
   }
   break;
  case 4: // Service drum and a solitary brick exhaust stack
   emit(133);
   add(-.115,0,.395,.58,height,height+1.05,136);
   add(.249,-.085,Math.min(.136,1.51/axis),Math.min(.21,1.6/short),height,height+rise*1.4,137);
   break;
  case 5: // Bund: three setbacks carrying a fluted amber beacon
   emit(138);
   add(0,0,.69,.69,height,height+rise*.54,138);
   add(0,0,.46,.45,height+rise*.54,height+rise*.91,139);
   add(0,0,.21,.21,height+rise*.91,height+rise*1.22,140);
   break;
  case 6: // Unequal glass pylons on a shared transfer floor
   emit(131);
   add(-.19,0,.305,.64,height,height+rise*.65,141);
   add(.195,0,.284,.56,height,height+rise*1.10,142);
   break;
  case 7: // Stair garden: leave an accessible path at each setback
   emit(129);
   add(.107,.055,.497,.597,height,height+rise*.43,129);
   add(.198,.09,.261,.441,height+rise*.43,height+rise*.87,131);
   break;
  case 8: // Split asymmetric blade
   emit(142);
   add(-.12,0,.41,.645,height,height+rise*.61,141);
   add(-.225,.07,.181,.46,height+rise*.61,height+rise*1.24,142);
   break;
  case 9: // Jade relay. A thin mast breaks above the light cage
   emit(141);
   add(0,0,.48,.57,height,height+rise*.6,142);
   add(0,0,.319,.396,height+rise*.6,height+rise*.86,143);
   add(0,0,Math.min(.142,.79/axis),Math.min(.167,.79/short),height+rise*.86,height+rise*1.43,144);
   break;
  case 10: // Broad refrigerating hall, two parallel finned condensers
   emit(135);
   for(const j of [-1,1])add(0,j*.192,.662,.253,height,height+1.24,136);
   break;
 }
 if(row.length%parts!==2||row.some(n=>!Number.isFinite(n)))throw Error('bad envelope');
}
totals[0]=roofs.length-used.length;
console.log(JSON.stringify({survey:roofs.length,tiles:Object.keys(output).length,newTops:used.length,wrapped,totals,
 solids:Object.values(output).flat().reduce((sum,p)=>sum+(p.length-2)/parts,0)}));
fs.writeFileSync('shanghai/urban-profiles.json',JSON.stringify(output)+'\n');
