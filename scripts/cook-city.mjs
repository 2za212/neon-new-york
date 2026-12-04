import {fitStreetAddress,fitTowerFootings} from './street-addresses.mjs';
// Cook the original mesh positions, indices, instancing transforms and facade coordinates into spatially grouped glTF meshes.
import fs from 'node:fs';
import path from 'node:path';
import reviewSites from './building-review-sites.cjs';
import {isLettering} from './facade-panels.mjs';
import {harborCabins, fitCabin} from './harbor-cabins.mjs';
const extraDetail=process.argv.includes('--remaining-details');
const distanceOnly=process.argv.includes('--distance-layer');
const dir=process.argv[2];if(!dir)throw Error('Expected extracted city directory');
const s=JSON.parse(fs.readFileSync(path.join(dir,'scene-city.json'))),buffers=new Map(),tiles=new Map(),ident=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function geometry(i){let g=buffers.get(i);if(g)return g;const b=fs.readFileSync(path.join(dir,'geometry-'+i+'.bin')),attrs={};for(const [k,a] of Object.entries(s.geometries[i].attributes)){const Type=globalThis[a.type],factor=a.normalized?(a.type.includes('Uint16')?65535:a.type.includes('Int16')?32767:a.type.includes('Uint8')?255:127):1;const raw=b.subarray(a.offset,a.offset+a.bytes),aligned=(raw.byteOffset%Type.BYTES_PER_ELEMENT===0?raw:Uint8Array.from(raw));attrs[k]={a:new Type(aligned.buffer,aligned.byteOffset,a.bytes/Type.BYTES_PER_ELEMENT),d:a.step,f:factor};}buffers.set(i,attrs);if(buffers.size>100)buffers.delete(buffers.keys().next().value);return attrs;}
function mult(a,b){return Array.from({length:16},(_,i)=>a[i%4]*b[i-i%4]+a[4+i%4]*b[i-i%4+1]+a[8+i%4]*b[i-i%4+2]+a[12+i%4]*b[i-i%4+3]);}
const fields=JSON.parse(fs.readFileSync(process.argv[4]||path.join(dir,'lights.json')));
for(const field of Object.values(fields))field.bytes=Buffer.from(field.data,'base64');
function sample(field,x,z,x0,z0,rangeX,rangeZ){const ix=Math.max(0,Math.min(field.width-1,Math.round((x-x0)/rangeX*(field.width-1)))),iz=Math.max(0,Math.min(field.height-1,Math.round((z-z0)/rangeZ*(field.height-1))));return (iz*field.width+ix)*4;}
const textureSamples=fs.readFileSync(path.join(dir,'palette-samples.bin'));const movingNames={'电动小巴':'bus','街坊出租':'taxi','冷运厢车':'van','夜班客车':'coach','黄浦江夜渡':'ferry','沿江夜班飞车':'shuttle','沿江悬浮货运':'cargo','浦东沿江高架夜班车':'metro'},movingSeen=new Set();
const auditRoute=JSON.parse(fs.readFileSync('验收/沿街步行/步行路线.json','utf8')).points;
const inventoryFile=path.join(dir,'scene-inventory.json');
const inventory=JSON.parse(fs.readFileSync(inventoryFile));
const cabins=harborCabins(inventory.rim);
const nearNames=new Set(s.nodes.filter(n=>n.visible && n.name.endsWith('原近景')).map(n=>n.name.slice(0,-3)));
const omittedProxies=new Set();
const protectedLots=new Map();
if(fs.existsSync(inventoryFile)){
 for(const site of reviewSites(JSON.parse(fs.readFileSync(inventoryFile)))){
  // Keep the surveyed lot and a small eave/forecourt allowance, without
  // pulling every side street around these dispersed buildings into the pack.
  const radius=Math.hypot(site.w,site.d)/2+3;
  const halo=site.seed===17176||site.seed===17179?52:8;
  for(let ix=Math.floor((site.x-radius-halo)/64);ix<=Math.floor((site.x+radius+halo)/64);ix++)
   for(let iz=Math.floor((site.z-radius-halo)/64);iz<=Math.floor((site.z+radius+halo)/64);iz++){
    const key=ix+','+iz;
    if(!protectedLots.has(key))protectedLots.set(key,[]);
    protectedLots.get(key).push({x:site.x,z:site.z,radius,halo});
   }
 }
}
const corridor=new Map();
for(let i=1;i<auditRoute.length;i++){const [a,b]=[auditRoute[i-1],auditRoute[i]];for(let ix=Math.floor((Math.min(a[0],b[0])-60)/64);ix<=Math.floor((Math.max(a[0],b[0])+60)/64);ix++)for(let iz=Math.floor((Math.min(a[1],b[1])-60)/64);iz<=Math.floor((Math.max(a[1],b[1])+60)/64);iz++){const k=ix+','+iz;if(!corridor.has(k))corridor.set(k,[]);corridor.get(k).push([a,b]);}}
function walkDistance(x,z){let nearest=Infinity;const key=Math.floor(x/64)+','+Math.floor(z/64);for(const [a,b] of corridor.get(key)||[]){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));nearest=Math.min(nearest,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t));}for(const p of protectedLots.get(key)||[]){const offset=Math.hypot(x-p.x,z-p.z)-p.radius;if(offset<p.halo)nearest=Math.min(nearest,Math.max(0,offset)*52/p.halo);}return nearest;}
const outside=new Map();const count={meshes:0,faces:0,kept:0};
function tile(x,z){return namedTile(Math.floor(x/256)+'_'+Math.floor(z/256));}function namedTile(k){if(!tiles.has(k))tiles.set(k,{k,faces:0,blocks:[],used:0});return tiles.get(k);}
function vertex(t,x,y,z,nx,ny,nz,r,g,b,u,v,st,seed){if(t.used%24576===0)t.blocks.push(Buffer.allocUnsafe(24576*26));const a=t.blocks.at(-1),p=(t.used++%24576)*26;
 a.writeFloatLE(x,p);a.writeFloatLE(y,p+4);a.writeFloatLE(z,p+8);a.writeInt8(Math.round(Math.max(-1,Math.min(1,nx))*127),p+12);a.writeInt8(Math.round(Math.max(-1,Math.min(1,ny))*127),p+13);a.writeInt8(Math.round(Math.max(-1,Math.min(1,nz))*127),p+14);a[p+15]=Math.min(255,Math.round(Math.sqrt(Math.max(0,r))*255));a[p+16]=Math.min(255,Math.round(Math.sqrt(Math.max(0,g))*255));a[p+17]=Math.min(255,Math.round(Math.sqrt(Math.max(0,b))*255));a.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(u*12))),p+18);a.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(v*12))),p+20);a.writeInt16LE(Math.round(st*10),p+22);a.writeUInt16LE(Math.abs(Math.round(seed))%65536,p+24);}

const boxFaces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
const boxCorners=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
function cabinBox(p,u,y,v,w,h,d,hex,style){
 const corners=boxCorners.map(([a,b,c])=>{const lx=u+a*w/2,lz=v+c*d/2;return [p.x+p.c*lx-p.s*lz,p.ground+y+b*h/2,p.z+p.s*lx+p.c*lz];});
 const color=[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2);
 const t=extraDetail?namedTile('survey_'+Math.floor(p.x/128)+'_'+Math.floor(p.z/128)):Math.max(w,h,d)>2.6?tile(p.x,p.z):namedTile('detail_'+Math.floor(p.x/32)+'_'+Math.floor(p.z/32));
 for(const [a,b,c,e] of boxFaces){
  const origin=corners[a], A=corners[b].map((v,j)=>v-origin[j]), B=corners[c].map((v,j)=>v-origin[j]);
  const n=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]],mag=Math.hypot(...n);
  for(const i of [a,b,c,a,c,e])vertex(t,...corners[i],...n.map(v=>v/mag),...color,0,0,style,p.seed);
  t.faces+=2;count.kept+=2;
 }
}
for(const [ni,o] of s.nodes.entries()){
 // These two authoring systems toggle complete, complementary detail batches
 // against the source camera. Other invisible nodes include replaced full-city
 // meshes and must retain their authored visibility.
 const distanceLayer=!o.visible && (/^街区实体构件 [12]\//.test(o.name)||o.name.startsWith('里弄窗墙 '));
 if(distanceOnly&&!distanceLayer)continue;
 const near=o.name.endsWith('原近景');
 if(o.name.endsWith(' · 远景') && nearNames.has(o.name.slice(0,-5))){omittedProxies.add(o.name);continue;}
 if((!o.visible&&!(extraDetail&&distanceLayer))||/低云与城市天光|黄浦江与外海|沿街行人和候船乘客|远街行人/.test(o.name))continue;const mat=s.materials[o.mats[0]];if(mat?.shader&&!mat.shader.uniforms.includes('waterfrontLight')&&!/远景/.test(o.name))continue;
 if(mat && isLettering(o,mat,s.geometries[o.geo].attributes) && fs.existsSync(path.join(dir,'texture-'+mat.map+'.png')))continue;
 if(mat?.transparent&&mat.opacity<.58)continue;
 if(!mat||mat.type==='SpriteMaterial'||mat.shader?.uniforms.includes('tDiffuse')||mat.opacity<.18)continue;
 const moving=movingNames[o.name.split(" · ").at(-1)];if(moving&&movingSeen.has(moving))continue;if(moving)movingSeen.add(moving);
 const g=geometry(o.geo),pos=g.position,idx=g.index?.a,len=idx?.length??pos.a.length/3;const inst=o.count?fs.readFileSync(path.join(dir,'instances-'+ni+'.bin')):null;const vals=inst?new Float32Array(inst.buffer,inst.byteOffset,inst.length/4):null;
 for(let k=0;k<(o.count||1);k++){const m=moving?ident:vals?mult(o.matrix,vals.subarray(k*16,k*16+16)):o.matrix;if(vals && g.parcelStyle){const cabin=cabins.take(m);if(cabin){if(!extraDetail)fitCabin(cabin,cabinBox);continue;}}
 const color=(mat.base||[1,1,1]).map((v,j)=>v*(o.instanceColor?vals[16*o.count+3*k+j]:1));const basic=mat.type==='MeshBasicMaterial'&&!mat.map&&Math.max(...color)>.25;const emit=mat.glow&&Math.max(...mat.glow)*(mat.glowIntensity||0)>.13;const glow=emit||basic;const parcel=g.parcelStyle&&vals?g.parcelStyle:null;const sizes=parcel?[0,4,8].map(j=>Math.hypot(...vals.subarray(k*16+j,k*16+j+3))):[1,1,1];count.meshes++;
 for(let a=0;a+2<len;a+=3){count.faces++;const tri=[idx?idx[a]:a,idx?idx[a+1]:a+1,idx?idx[a+2]:a+2];const ws=tri.map(i=>{const x=pos.a[i*3]/pos.f,y=pos.a[i*3+1]/pos.f,z=pos.a[i*3+2]/pos.f;return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];});const [[x,y,z],[x1,y1,z1],[x2,y2,z2]]=ws,ax=x1-x,ay=y1-y,az=z1-z,bx=x2-x,by=y2-y,bz=z2-z,dx=ay*bz-az*by,dy=az*bx-ax*bz,dz=ax*by-ay*bx,area=Math.hypot(dx,dy,dz);if(!area)continue;if(ws.some(p=>Math.abs(p[0])>4096||Math.abs(p[2])>4096||p[1]<-300||p[1]>2500)){outside.set(o.name,(outside.get(o.name)||0)+1);continue;}
 const focus=Math.min(Math.hypot(x-175.156,z+684.641),Math.hypot(x-20,z-396),Math.hypot(x+45,z+30));const walking=walkDistance(x,z);const coarseThreshold=focus<28?.004:focus<90?.09:focus<300?1.15:focus<850?7:18;const threshold=Math.min(near?(y<5.5?.001:.005):Infinity,walking<24?.001:walking<55?.035:Infinity,coarseThreshold);
 const omitted=!moving && area<threshold*(glow?.10:1);
 if(extraDetail ? (!omitted&&!distanceLayer) : omitted)continue;
 let texel=null;if(mat.map!=null&&g.uv){const uv=g.uv,uu=tri.reduce((sum,i)=>sum+uv.a[i*uv.d]/uv.f/3,0),vv=tri.reduce((sum,i)=>sum+uv.a[i*uv.d+1]/uv.f/3,0);
 const tu=Math.min(31,Math.max(0,Math.floor(uu*32))),tv=Math.min(31,Math.max(0,Math.floor((s.textures[mat.map].flipY?1-vv:vv)*32)));const off=(mat.map*1024+tv*32+tu)*4;
 if(mat.transparent&&textureSamples[off+3]<95)continue;texel=[0,1,2].map(l=>(textureSamples[off+l]/255)**2.2);}
 const cx=(x+x1+x2)/3,cz=(z+z1+z2)/3;const t=extraDetail?namedTile('survey_'+Math.floor(cx/128)+'_'+Math.floor(cz/128)):moving?namedTile("moving-"+moving):area<coarseThreshold*(glow?.10:1)?namedTile("detail_"+Math.floor(cx/32)+"_"+Math.floor(cz/32)):tile(cx,cz);for(let j=0;j<3;j++){const i=tri[j],c=g.color&&mat.vertexColors!==false||g.color&&mat.shader?g.color:null,h=g.aStyle,uv=g.uv;const rgb=color.map((v,l)=>Math.max(emit?mat.glow[l]*mat.glowIntensity:0,v*(texel?texel[l]:1)*(c&&!parcel?c.a[i*c.d+l]/c.f:1)));let style=h?h.a[i*h.d]:(glow?91:0),seed=h?h.a[i*h.d+1]:0,u=uv?uv.a[i*uv.d]/uv.f:0,v=uv?uv.a[i*uv.d+1]/uv.f:0;
 if(near && g.paintGlow){
  const a=g.paintGlow, lamp=[0,1,2].map(ch=>a.a[i*a.d+ch]/a.f), intensity=Math.max(...lamp);
  if(intensity>.012){const scale=Math.max(1,intensity);style=-scale;for(let ch=0;ch<3;ch++)rgb[ch]=(lamp[ch]+rgb[ch]*.22)/scale;}
  else style=81;
 }
 if(g.bay){const bay=g.bay;style=50+bay.a[i*bay.d];seed=Math.round(bay.a[i*bay.d+1]*1000)+Math.floor(bay.a[i*bay.d+2])*1001;}
 if(parcel){const face=h.a[i*h.d+2];style=parcel.a[k*parcel.d];seed=parcel.a[k*parcel.d+1];if(face===2&&style>0&&style<5)style=0;u*=face===1?sizes[2]:sizes[0];v*=face===2?sizes[2]:sizes[1];}
 if(!moving&&style>=0&&style<90){const [wx,wy,wz]=ws[j],light=fields.waterfrontLight,district=fields.districtNight;const li=sample(light,wx,wz,-1920,-1140,3840,2550),di=sample(district,wx,wz,-1450,-860,2900,2060);const use=.69+.48*district.bytes[di+3]/255,contact=1-light.bytes[li+3]/255*Math.exp(-Math.abs(wy-.3)*.34)*(.19+.28*Math.max(0,dy/area)),height=Math.exp(-Math.abs(wy-2.1)*.19);for(let ch=0;ch<3;ch++)rgb[ch]=rgb[ch]*use*contact+(rgb[ch]*1.29+[.039,.030,.043][ch])*light.bytes[li+ch]/255*height*3;}
 vertex(t,...ws[j],dx/area,dy/area,dz/area,...rgb,u,v,style,seed);}
 t.faces++;count.kept++;}}}
if(extraDetail&&!distanceOnly){
 const fronts=JSON.parse(fs.readFileSync(new URL('./city-fronts.json',import.meta.url)));
 for(const front of fronts)fitStreetAddress(front,cabinBox);
 fitTowerFootings(cabinBox);
 console.log('Surveyed street addresses '+fronts.length);
}
if(!distanceOnly&&cabins.remaining.size)throw Error('Unmatched harbor bodies '+cabins.remaining.size+' / '+cabins.size);
console.log('Restored '+omittedProxies.size+' distinct near buildings and fitted '+cabins.size+' harbor cabins.');
console.log('Out of city bounds '+JSON.stringify([...outside]));
const out=process.argv[3]||'shanghai/city';fs.mkdirSync(out,{recursive:true});const streams=[];
for(const t of tiles.values()){const raw=Buffer.concat(t.blocks,t.used*26);streams.push({key:t.k,vertices:t.used,faces:t.faces});fs.writeFileSync(path.join(out,t.k+'.raw'),raw);}
fs.writeFileSync(path.join(out,'tiles.json'),JSON.stringify(streams));console.log(JSON.stringify({tiles:streams.length,...count}));
