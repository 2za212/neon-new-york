// Bake local pavement and body-height obstacles from the shipped city geometry.
import fs from 'node:fs';
import encodeHeightmap from './encode-heightmap.cjs';
import {CITY_SITES} from '../shanghai/city-cultivation.js';
const step=.5,w=201,h=201;
const tiles=CITY_SITES.filter(s=>s.id!=='island').map(s=>({id:s.id,x:Math.floor(s.x)-50,z:Math.floor(s.z)-50,w,h,step,ground:new Uint8Array(w*h).fill(255),wall:new Uint8Array(w*h)}));
for(const name of fs.readdirSync('shanghai/city').filter(f=>/^bank-.*\.glb$/.test(f))){
 const b=fs.readFileSync('shanghai/city/'+name),head=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+head)),offset=28+head;
 function read(i){const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],ctor=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];return new ctor(b.buffer,b.byteOffset+offset+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));}
 for(const m of doc.meshes){if(!m.name.startsWith('tile_'))continue;
  for(const p of m.primitives){
   const a=doc.accessors[p.attributes.POSITION],near=tiles.filter(t=>a.min[0]<t.x+101&&a.max[0]>t.x&&a.min[2]<t.z+101&&a.max[2]>t.z);
   if(!near.length||a.min[1]>2.4)continue;
   const pts=read(p.attributes.POSITION),idx=read(p.indices);
   for(let i=0;i<idx.length;i+=3){const ia=idx[i]*3,ib=idx[i+1]*3,ic=idx[i+2]*3;
    const ay=pts[ia+1],by=pts[ib+1],cy=pts[ic+1],lo=Math.min(ay,by,cy),hi=Math.max(ay,by,cy);if(lo>2.4||hi<-.65)continue;
    const ax=pts[ia],az=pts[ia+2],bx=pts[ib],bz=pts[ib+2],cx=pts[ic],cz=pts[ic+2];
    const xmin=Math.min(ax,bx,cx),xmax=Math.max(ax,bx,cx),zmin=Math.min(az,bz,cz),zmax=Math.max(az,bz,cz);
    const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
    for(const t of near){if(xmax<t.x||xmin>t.x+100||zmax<t.z||zmin>t.z+100)continue;
     if(hi-lo>1&&lo<1.25&&hi>1.25){
      const hits=[];for(const [x1,y1,z1,x2,y2,z2] of [[ax,ay,az,bx,by,bz],[bx,by,bz,cx,cy,cz],[cx,cy,cz,ax,ay,az]])if((y1<1.25)!==(y2<1.25)){const u=(1.25-y1)/(y2-y1);hits.push([x1+u*(x2-x1),z1+u*(z2-z1)]);}
      if(hits.length===2){const [[x1,z1],[x2,z2]]=hits,n=Math.max(1,Math.ceil(Math.hypot(x2-x1,z2-z1)/.23));for(let k=0;k<=n;k++){const x=Math.round((x1+(x2-x1)*k/n-t.x)/step),z=Math.round((z1+(z2-z1)*k/n-t.z)/step);if(x>=0&&x<w&&z>=0&&z<h)t.wall[z*w+x]=1;}}
     }
     if(Math.abs(det)<.005||hi-lo>1||lo>1.25||hi<-.65)continue;
     for(let z=Math.max(0,Math.ceil((zmin-t.z)/step));z<=Math.min(h-1,Math.floor((zmax-t.z)/step));z++)
      for(let x=Math.max(0,Math.ceil((xmin-t.x)/step));x<=Math.min(w-1,Math.floor((xmax-t.x)/step));x++){
       const dx=t.x+x*step-ax,dz=t.z+z*step-az,u=(dx*(cz-az)-dz*(cx-ax))/det,v=((bx-ax)*dz-(bz-az)*dx)/det;
       if(u<0||v<0||u+v>1)continue;const floor=ay+u*(by-ay)+v*(cy-ay);if(floor<-.65||floor>1.25)continue;
       const k=z*w+x,byte=Math.round((floor+2)*12);if(t.ground[k]===255||byte>t.ground[k])t.ground[k]=byte;
      }
    }
   }
  }
 }
}
const output=tiles.map(({ground,wall,...t})=>{for(let i=0;i<wall.length;i++)if(wall[i])ground[i]=254;return {...t,...encodeHeightmap(ground)};});
fs.writeFileSync('shanghai/city-doorsteps.json',JSON.stringify(output));