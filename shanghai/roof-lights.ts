import {lampCount,mountMarquees} from './arcade.ts';
import {windowLight,awning} from './front-light.ts';
import {gallery} from './gallery-bays.ts';
import {gardens,plantGardens} from './lane-gardens.ts';
import {createMeshBuilder} from '@forgeax/engine/geometry';
import {urbanProfiles,profileStart,profileStride} from './urban-profiles.ts';
import {decorateQijieli} from './qijieli.ts';
import crossings from './road-junctions.json';
import paving from './skyline-paving.json';
import lanes from './skyline-lanes.json';
import lettering from './street-type-geometry.json';
import inlayLocations from './roof-inlays.json';
import occupied from './occupied-fronts.json';
import caps from './roof-caps.json';

// One local mesh per streamable block. All parts share the existing city surface.
// Use identical setbacks in detailed and airborne districts.
const signs:Record<string,string>=lettering;
const intersections:Record<string,string>=crossings;
const roads:Record<string,string>=paving;
const laneStations:Record<string,string>=lanes;
const inlays:Record<string,number[]>=inlayLocations;
const windows:Record<string,number[]>=occupied;
const blocks:Record<string,number[][]>=caps;
// Append directly into typed buffers. Large central blocks used to grow
// four JS arrays and allocate their full Float32 copies on a streaming frame.
class AttributeSink{
 length=0;
 values:Float32Array;
 constructor(capacity:number){this.values=new Float32Array(capacity);}
 push(a:number,b:number,c?:number){
  if(this.length+3>this.values.length){
   const larger=new Float32Array(Math.max(256,this.values.length*2));
   larger.set(this.values);this.values=larger;
  }
  this.values[this.length++]=a;this.values[this.length++]=b;
  if(c!==undefined)this.values[this.length++]=c;
 }
 view(){return this.values.subarray(0,this.length);}
}
export function roofLights(key:string,skyline=false){
 const rows=blocks[key]??[];
 const join=intersections[key];
 const fronts=skyline?undefined:windows[key];
 const pavement=skyline&&roads[key];
 if(!join&&!fronts&&!rows.length&&!pavement&&(skyline||!signs[key]))return;
 const profiles=urbanProfiles[key];
 const solids=profiles?.reduce((n,p)=>n+(p.length-profileStart)/profileStride,0)??0;
 const reserve=(join?Math.ceil(join.length*.161):0)+(fronts?fronts.length/9*20:0)+(skyline?0:lampCount(key)*119+(key==='0_-1'?5840:0))+rows.length*(skyline?27:148)+solids*20+32+
  (pavement?Math.ceil(pavement.length*.1125):0)+(gardens[key]?.length??0)*(skyline?112:280)+
  (!skyline?Math.ceil((signs[key]?.length??0)*.075)+(key==='0_-3'?2304:0):0);
 const position=new AttributeSink(reserve*3),normal=new AttributeSink(reserve*3);
 const uv=new AttributeSink(reserve*2),uv1=new AttributeSink(reserve*2),indices:number[]=[];
 for(let r=0;r<rows.length;r++){
  const row=rows[r]!,plan=profiles![r]!;
  const [x,y,z,w,d,a]=row as [number,number,number,number,number,number];
  const co=Math.cos(a),si=Math.sin(a);
  const seed=Math.abs(Math.round(x*517+z*53+y*17))%1024;
  const high=y>30,major=y>19&&seed%3===0;
  // In local space the four tangents run around the perimeter. The front
  // of a vertical strip is always facing outwards.
  function quad(X:number,Y:number,Z:number,ux:number,uz:number,vx:number,vy:number,vz:number,nx:number,ny:number,nz:number,style:number,u:number,v:number,tag=seed){
   const first=position.length/3;
   for(let i=0;i<4;i++){
    const l=i&1,j=i>>1;
    const px=X+ux*l+vx*j,pz=Z+uz*l+vz*j;
    position.push(x+co*px-si*pz,y+Y+vy*j,z+si*px+co*pz);
    normal.push(nx*co-nz*si,ny,nz*co+nx*si);
    uv.push(l*u,j*v);uv1.push(style,tag);
   }
   indices.push(first,first+1,first+2,first+2,first+1,first+3);
  }
  // The same oriented solids are present in both meshes. UVs span one
  // elevation, with integer bay and floor counts in the second attribute.
  // Each upper tier sits on the previous one. There are no hidden bottoms.
  for(let j=profileStart;j<plan.length;j+=profileStride){
   const W=plan[j+2]!,D=plan[j+3]!,b=plan[j+4]!,t=plan[j+5]!,face=plan[j+6]!;
   const x0=plan[j]!-W*.5,z0=plan[j+1]!-D*.5,x1=x0+W,z1=z0+D,h=t-b;
   const bays=(L:number)=>Math.max(1,Math.round(L/(face===133?2.72:1.63)));
   const floors=Math.max(1,Math.round(h/3.2));
   const fw=bays(W)*16+floors,fd=bays(D)*16+floors;
   quad(x0,b,z1,W,0,0,h,0,0,0,1,face,1,1,fw);
   quad(x1,b,z0,-W,0,0,h,0,0,0,-1,face,1,1,fw);
   quad(x1,b,z1,0,-D,0,h,0,1,0,0,face,1,1,fd);
   quad(x0,b,z0,0,D,0,h,0,-1,0,0,face,1,1,fd);
   // The top has no storeys. Encode the survey district and two short
   // aspect counts here, always exact even with a half-precision attribute.
   const deck=plan[0]!*256+Math.min(15,bays(W))*16+Math.min(15,bays(D));
   quad(x0,t,z1,W,0,0,0,-D,0,1,0,face,1,1,deck);
  }
  if(!skyline&&plan.length>profileStart){
   // A service channel at the foot of the upper storey. Follow its long
   // face and clip to the wider free shoulder. The 3 cm inset is trim,
   // below the coping and clear of the registered landing inlays.
   const u=plan[2]!,v=plan[3]!,W=plan[4]!,D=plan[5]!;
   const along=W>=D,span=along?W:D,across=along?v:u;
   const gap=((along?d:w)-(along?D:W))*.5+Math.abs(across);
   if(span>4.5&&gap>1.38){
    const sign=across>0?-1:1;
    const ax=along?sign:0,az=along?0:-sign,nx=-az,nz=ax;
    const len=span-.24,strip=Math.min(1.42,gap-.55);
    const t=ax*u+az*v-len*.5,dist=nx*u+nz*v+(along?D:W)*.5+strip;
    quad(ax*t+nx*dist,.032,az*t+nz*dist,ax*len,az*len,-nx*strip,0,-nz*strip,0,1,0,
     145+plan[0]!,Math.max(2,Math.round(len/2.15)),1);
   }
  }
  // A bronze induction pad set flush into selected high, broad roofs.
  // Keep its parent and registration in both the detailed and flight meshes.
  const inlay=y>20?inlays[[x,y,z].join(',')]:undefined;
  if(inlay){
   const [cx,cz,diameter]=inlay as [number,number,number];
   // Cut the plate to its octagonal bezel. A square would paint over the
   // paving joints in the four corners even though the seal ends earlier.
   const first=position.length/3;
   function vertex(u:number,v:number){
    const px=cx+(u-.5)*diameter,pz=cz-(v-.5)*diameter;
    position.push(x+co*px-si*pz,y+.037,z+si*px+co*pz);
    normal.push(0,1,0);uv.push(u,v);uv1.push(127,seed);
   }
   vertex(.5,.5);
   for(let j=0;j<8;j++){
    const a=Math.PI/8+j*Math.PI/4;
    vertex(.5+.49*Math.cos(a),.5+.49*Math.sin(a));
    indices.push(first,first+1+j,first+1+(j+1)%8);
   }
  }
  if(skyline){
   quad(-w*.5,0,d*.5,w,0,0,0,-d,0,1,0,121,w,d);
  }
  // A thin coping, outside riser and inner scupper. Do not cover the original roof.
  for(let side=0;side<4;side++){
   const ax=[1,0,-1,0][side]!,az=[0,-1,0,1][side]!,nx=-az,nz=ax;
   const len=side%2?d:w,span=side%2?w:d;
   const dist=span*.5+.105,start=-len*.5-.105;
   const cornice=high?.53:plan[0]===0?.41:.31;
   function panel(t:number,h:number,r:number,W:number,H:number,style:number,normalized=false){
    quad(ax*t+nx*r,h,az*t+nz*r,ax*W,az*W,0,H,0,nx,0,nz,style,normalized?1:W,normalized?1:H);
   }
   const bay=gallery(plan[0]!,seed,side,y,len);
   if(bay){
    const {x:u,width:L,low:b,high:t,depth,style,tag}=bay;
    const out=dist+depth,inner=dist-.22,reach=out-inner;
    function face(u:number,R:number,B:number,w:number,h:number,finish:number){
     quad(ax*u+nx*R,B,az*u+nz*R,ax*w,az*w,0,h,0,nx,0,nz,finish,1,1,tag);
    }
    // Keep the exact visible face on both sides of the streaming boundary.
    face(u,out,b,L,t-b,style);
    if(!skyline){
     const U=ax*u+nx*out,V=az*u+nz*out;
     quad(U-nx*reach,b,V-nz*reach,nx*reach,nz*reach,0,t-b,0,-ax,0,-az,207,1,1,tag);
     quad(U+ax*L,b,V+az*L,-nx*reach,-nz*reach,0,t-b,0,ax,0,az,207,1,1,tag);
     quad(U,t,V,ax*L,az*L,-nx*reach,0,-nz*reach,0,1,0,207,1,1,tag);
     quad(U-nx*reach,b,V-nz*reach,ax*L,az*L,nx*reach,0,nz*reach,0,-1,0,207,1,1,tag);
     // A real lintel casts a deep edge above the glazing. The far LOD
     // retains the same luminous transom, without the individual soffits.
     const lip=.13,fascia=style===203?.21:.147;
     face(u,out+lip,t-fascia,L,fascia,208);
     quad(U+nx*lip,t,V+nz*lip,ax*L,az*L,-nx*lip,0,-nz*lip,0,1,0,207,1,1,tag);
     quad(U,t-fascia,V,ax*L,az*L,nx*lip,0,nz*lip,0,-1,0,207,1,1,tag);
    }
   }
   // The two return elevations are free of the projecting roof blade and
   // the central bronze fin. Keep the signs out of the street marquee zone
   // and below the parapet, with the exact same mount in both LODs.
   if(y>25&&len>7&&side%2!==seed%2&&seed%7!==0){
    const hero=y>=34&&seed%5<2&&len>9;
    const width=Math.min(hero?10.7:5.1,len*(hero?.66:.355),(y-15.6)*(hero?.56:.33));
    const height=Math.min(y-15,width*(hero?1.71:3.18));
    const tag=hero?Math.floor(seed/5)%6:6+(plan[0]!+Math.floor(seed/13))%6;
    const t=-width*.5+(hero?0:(len-width)*.394*(seed&8?1:-1)),bottom=-height-1.21;
    const r=dist+.138;
    quad(ax*t+nx*r,bottom,az*t+nz*r,ax*width,az*width,0,height,0,nx,0,nz,195,1,1,tag);
    if(!skyline){
     const lip=.31;
     const u=ax*t+nx*r,v=az*t+nz*r;
     quad(u-nx*lip,bottom,v-nz*lip,nx*lip,nz*lip,0,height,0,-ax,0,-az,182,1,1);
     quad(u+ax*width,bottom,v+az*width,nx*-lip,nz*-lip,0,height,0,ax,0,az,182,1,1);
     quad(u,bottom+height,v,ax*width,az*width,-nx*lip,0,-nz*lip,0,1,0,182,1,1);
     quad(u-nx*lip,bottom,v-nz*lip,ax*width,az*width,nx*lip,0,nz*lip,0,-1,0,182,1,1);
    }
   }
   if(y>23&&len>8&&side===(seed+2)%4){
    // Flush on one elevation opposite the tenant blade, never across roof access.
    const h=Math.min(17.5,y*.49),width=Math.min(2.88,len*.19);
    panel(-width*.5,-h,dist+.04,width,h-.17,128,true);
    if(!skyline)panel(-width*.5,-h-.08,dist+.057,width,.08,113);
   }
   if(skyline){
    panel(-len*.5,-y-.35,span*.5,len,y+.35,121);
    continue;
   }
   panel(start,-cornice,dist,len+.21,cornice+.12,152+plan[0]!,true);
   const depth=side%2?.33:.415;
   quad(ax*start+nx*dist,.12,az*start+nz*dist,ax*(len+.21),az*(len+.21),-nx*depth,0,-nz*depth,0,1,0,113,len+.21,depth);
   quad(ax*(start+len+.21)+nx*(dist-depth),0,az*(start+len+.21)+nz*(dist-depth),-ax*(len+.21),-az*(len+.21),0,.12,0,-nx,0,-nz,114,len+.21,.12);
   if((major||high)&&side%2===seed%2){
    const h=Math.min(11.4,y*.34),width=Math.min(2.26,h*.262);
    const t=-len*.5+.42;
    const sign=(seed%5!==2||major)&&side===seed%4;
    if(sign){
     panel(t-.13,-h-.19,dist+.61,width+.26,h+.35,114);
     panel(t,-h,dist+.635,width,h,115,true);
     for(const lateral of [-1,1]){
      const ledge=t+width*.5+lateral*(width*.5+.13);
      quad(ax*ledge+nx*(dist+.61),-h-.19,az*ledge+nz*(dist+.61),-nx*.72*lateral,-nz*.72*lateral,0,h+.35,0,ax*lateral,0,az*lateral,114,.72,h+.35);
     }
     quad(ax*(t-.13)+nx*(dist+.61),.16,az*(t-.13)+nz*(dist+.61),ax*(width+.26),az*(width+.26),-nx*.8,0,-nz*.8,0,1,0,113,width+.26,.8);
    }else{
     panel(t,-h*.67,dist+.067,.33,h*.67,116,true);
    }
   }
   // A folded corner pier has two real returns. Keep it above canopies
   // and the shopfront lettering. Never project across the occupied roof.
   if(side%2===seed%2&&len>7.2){
    const drop=Math.min(y-4.45,high?y*.81:8.95);
    const width=Math.min(len*.077,high?1.18:.81);
    const offset=high?.305:.242;
    const t=len*.5-width-.19;
    const mat=145+plan[0]!;
    const height=drop-cornice;
    panel(t,-drop,dist+offset,width,height,mat,true);
    for(const lateral of [-1,1]){
     const edge=t+(lateral>0?width:0);
     const startR=dist+(lateral>0?offset:-.24);
     quad(ax*edge+nx*startR,-drop,az*edge+nz*startR,-nx*(offset+.24)*lateral,-nz*(offset+.24)*lateral,0,height,0,ax*lateral,0,az*lateral,114,offset+.24,height);
    }
    quad(ax*t+nx*(dist-.24),-drop,az*t+nz*(dist-.24),ax*width,az*width,nx*(offset+.24),0,nz*(offset+.24),0,-1,0,114,width,offset+.24);
    quad(ax*t+nx*(dist+offset),-cornice,az*t+nz*(dist+offset),ax*width,az*width,-nx*(offset+.24),0,-nz*(offset+.24),0,1,0,113,width,offset+.24);
   }
   // Narrow service rails on opposite sides, keeping the middle for landing.
   if(plan.length===profileStart&&!(side%2)&&w>10&&d>9){
    const strip=Math.min(2.1,d*.14),l=Math.min(len*.61,13);
    const t=-len*.36,dist2=dist-.61;
    quad(ax*t+nx*dist2,.048,az*t+nz*dist2,ax*l,az*l,-nx*strip,0,-nz*strip,0,1,0,117,l,strip);
   }
  }
 }
 // Silhouette mode keeps the real street grid underneath even during fast
 // travel. Coordinates are decimetres in X/Z and centimetres for kerb height.
 if(pavement){
  const text=atob(pavement),bytes=new Uint8Array(text.length);
  for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
  const chunks=new Int16Array(bytes.buffer);
  const stationData=laneStations[key];
  const stations=stationData?new Int16Array(Uint8Array.from(atob(stationData),s=>s.charCodeAt(0)).buffer):undefined;
  let at=0;
  for(let i=0;i<chunks.length;i+=10){
   const style=chunks[i]!,first=position.length/3;
   const paint=style===47&&stations;
   const code=paint?47+paint[at++]!*.01:style;
   for(let j=i+1;j<i+10;j+=3){
    const x=chunks[j]!*.1,y=chunks[j+1]!*.01,z=chunks[j+2]!*.1;
    position.push(x,y,z);normal.push(0,1,0);
    if(paint)uv.push(paint[at++]!*.1,paint[at++]!*.001);
    else uv.push(x,z);
    uv1.push(122,code);
   }
   indices.push(first,first+1,first+2);
  }
 }
 // The two carriageway elevations are independent. The raised intersection
 // clears the highest of the crossing kerbs by 14 mm. The short approach
 // chamfers run back into the asphalt. No duplicate coplanar paint decals.
 if(join){
  const raw=atob(join),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const faces=new Int16Array(bytes.buffer);
  const [cx,cz]=key.split('_').map(v=>Number(v)*256+128);
  for(let i=0;i<faces.length;i+=7){
   const code=faces[i]!,first=position.length/3;
   const level=(code&1)?.262:-.083;
   for(let j=0;j<3;j++){
    const x=cx!+faces[i+1+j*2]!*.01,z=cz!+faces[i+2+j*2]!*.01;
    const y=level+((code&(4<<j))?-.004:.059);
    position.push(x,y,z);normal.push(0,1,0);
    uv.push(x,z+1536);
    if(skyline)uv1.push(122,47);
    else uv1.push(47.3,(code&2)?18:7);
   }
   indices.push(first,first+1,first+2);
  }
 }
 // Preserve every mapped sign triangle, including split or slanted panels.
 // The small normal offset keeps the sharp face just clear of its backing.
 const face=signs[key];
 if(!skyline&&face){
  const raw=atob(face),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const data=new Float32Array(bytes.buffer);
  for(let i=0;i<data.length;i+=15){
   const ax=data[i+5]!-data[i]!,ay=data[i+6]!-data[i+1]!,az=data[i+7]!-data[i+2]!;
   const bx=data[i+10]!-data[i]!,by=data[i+11]!-data[i+1]!,bz=data[i+12]!-data[i+2]!;
   const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,size=Math.hypot(x,y,z);
   if(size<.00001)continue;
   const deltaU=Math.max(Math.abs(data[i+3]!-data[i+8]!),Math.abs(data[i+8]!-data[i+13]!),Math.abs(data[i+3]!-data[i+13]!));
   const micro=deltaU*3840<70;
   const lo=Math.min(data[i+1]!,data[i+6]!,data[i+11]!);
   const hi=Math.max(data[i+1]!,data[i+6]!,data[i+11]!);
   const midX=(Math.min(data[i]!,data[i+5]!,data[i+10]!)+Math.max(data[i]!,data[i+5]!,data[i+10]!))*.5;
   const midZ=(Math.min(data[i+2]!,data[i+7]!,data[i+12]!)+Math.max(data[i+2]!,data[i+7]!,data[i+12]!))*.5;
   for(const side of [-1,1]){
    const nx=x*side/size,ny=y*side/size,nz=z*side/size;
    const axis=(j:number)=>nz*data[j]!-nx*data[j+2]!;
    const left=Math.min(axis(i),axis(i+5),axis(i+10)),right=Math.max(axis(i),axis(i+5),axis(i+10));
    const vertical=hi-lo>right-left;
    const replace=micro&&hi-lo>.01&&right-left>.01;
    const fish=Math.hypot(midX+348,midZ-106)<9;
    const label=fish?(vertical?1:lo>3?0:2):3+Math.abs(Math.round(13*midX+midZ*5))%13;
    const first=position.length/3;
    for(let j=i;j<i+15;j+=5){
     position.push(data[j]!+nx*.014,data[j+1]!+ny*.014,data[j+2]!+nz*.014);
     normal.push(nx,ny,nz);
     if(replace){
      uv.push((axis(j)-left)/(right-left),(hi-data[j+1]!)/(hi-lo));
      uv1.push(vertical?126:125,label);
     }else{uv.push(data[j+3]!,data[j+4]!);uv1.push(123,0);}
    }
    if(side===1)indices.push(first,first+1,first+2);
    else indices.push(first,first+2,first+1);
   }
  }
 }
 if(!skyline&&key==='0_-3'){
  // Original residence doors span x=174.05..176.27. The exterior faces -Z.
  // The call box and nameplates sit under the existing shelter.
  function entry(x:number,y:number,z:number,w:number,h:number,d:number,finish:number){
   const x0=175.16+x-w/2,x1=x0+w,z0=z-d,z1=z;
   function plane(X:number,Z:number,dx:number,dz:number,dy:number,back:number,nx:number,ny:number,nz:number,mat:number){
    const first=position.length/3;
    for(let j=0;j<4;j++){
     const u=j&1,v=j>>1;
     position.push(X+dx*u,y+h+dy*v,Z+dz*u+back*v);
     normal.push(nx,ny,nz);uv.push(1-u,v);uv1.push(124,mat);
    }
    indices.push(first,first+1,first+2,first+2,first+1,first+3);
   }
   plane(x0,z0,w,0,-h,0,0,0,-1,finish);
   const sideFinish=finish===13||finish===14||finish===11?finish:0;
   plane(x1,z0,0,d,-h,0,1,0,0,sideFinish);
   plane(x0,z1,0,-d,-h,0,-1,0,0,sideFinish);
   plane(x1,z0,-w,0,0,d,0,1,0,1);
   if(z< -682){
    plane(x1,z1,-w,0,-h,0,0,0,1,finish);
    const first=position.length/3;
    for(let i=0;i<4;i++){
     position.push(x0+(i&1)*w,y,z0+(i>>1)*d);normal.push(0,-1,0);uv.push(i&1,i>>1);uv1.push(124,0);
    }
    indices.push(first,first+1,first+2,first+2,first+1,first+3);
   }
  }
  decorateQijieli(entry);
  entry(0,2.24,-681.08,2.68,.44,.19,3);
  entry(0,2.205,-681.14,2.71,.028,.10,2);
  for(const s of [-1,1]){
   entry(1.125*s,-.09,-681.06,.092,2.33,.12,0);
   entry(1.125*s,.12,-681.19,.017,1.81,.01,5);
   entry(.496*s,.46,-681.132,.847,1.58,.018,7);
   entry(.135*s,.75,-681.15,.043,.49,.091,1);
   entry(.5*s,.066,-681.09,.79,.19,.02,1);
   if(s<0)continue; // The west pier projects through the wall when its brickwork streams in.
   entry(2.39*s,.52,-681.005,1.24,1.17,.19,8);
   entry(2.39*s,1.698,-681.03,1.27,.031,.195,1);
  }
  entry(-1.39,.96,-681.09,.383,.74,.14,0);
  entry(-1.39,1.27,-681.23,.28,.29,.02,9);
  entry(-1.39,1.06,-681.23,.14,.086,.02,5);
  entry(-1.39,1.58,-681.23,.34,.09,.02,6);

 }
 // Brick-backed display cases. The survey already removed every door,
 // louvre, lightbox and projecting ledge from the available span. Return
 // the four edges into the wall, including its small survey tolerances.
 if(fronts)for(let i=0;i<fronts.length;i+=9){
  const x=fronts[i]!,z=fronts[i+1]!,nx=fronts[i+2]!,nz=fronts[i+3]!;
  const bottom=fronts[i+4]!,width=fronts[i+5]!,height=fronts[i+6]!;
  const style=159+fronts[i+7]!,tag=fronts[i+8]!+128*Math.min(4,Math.max(1,Math.round(width/1.35)));
  const left=-width*.5,right=width*.5,back=-.028,front=.076,lip=front-back;
  // Local axes along the facade, up and out respectively.
  function face(u:number,v:number,r:number,du:number,dr:number,dv:number,dz:number,ox:number,oy:number,oz:number,finish:number,code=tag){
   const start=position.length/3;
   for(let j=0;j<4;j++){
    const a=j&1,b=j>>1,t=u+du*a,q=r+dr*a+dz*b;
    position.push(x+nz*t+nx*q,bottom+v+dv*b,z-nx*t+nz*q);
    normal.push(ox,oy,oz);uv.push(a,finish===180?1-b:b);uv1.push(finish,code);
   }
   indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  face(left,0,front,width,0,height,0,nx,0,nz,style);
  face(left,0,back,0,lip,height,0,-nz,0,nx,169);
  face(right,0,front,0,-lip,height,0,nz,0,-nx,169);
  face(left,0,back,width,0,0,lip,0,-1,0,169);
  face(left,height,front,width,0,0,-lip,0,1,0,169);
  const seed=fronts[i+8]!;
  const kind=style-159,shade=awning(kind,seed,width,bottom+height);
  if(shade>=0){
   const L=width-.12,u=-L*.5,Y=height-.015,tip=front+.412;
   // Under a high window head, outside the type plate and above the player.
   // The folded fabric has a roof, a valance and an opaque underside.
   face(u,Y,tip,L,0,0,front-tip,0,1,0,209,shade);
   face(u,Y-.137,tip,L,0,.137,0,nx,0,nz,209,shade);
   face(u,Y-.137,front,L,0,0,tip-front,0,-1,0,207,shade);
   face(u,Y-.137,front,0,tip-front,.137,0,-nz,0,nx,207,shade);
   face(u+L,Y-.137,tip,0,front-tip,.137,0,nz,0,-nx,207,shade);
  }
  const {label}=windowLight(style-159,seed,width,bottom+height);
  if(label>=0){
   // Cap the transom inside the surveyed span, clear of shutters and doors.
   const h=Math.min(.455,bottom+height-2.03),w=h*4.12;
   const u=(width-w)*[0,-.37,.37][(seed>>3)%3]!-w*.5;
   const lo=height-h-.032,depth=.14;
   face(u,lo,front+depth,w,0,h,0,nx,0,nz,180,label);
   face(u,lo,front,0,depth,h,0,-nz,0,nx,181,label);
   face(u+w,lo,front+depth,0,-depth,h,0,nz,0,-nx,181,label);
   face(u,lo,front,w,0,0,depth,0,-1,0,182);
   face(u,lo+h,front+depth,w,0,0,-depth,0,1,0,182);
  }
 }
 plantGardens({position,normal,uv,uv1,indices},key,skyline);
 if(!skyline)mountMarquees({position,normal,uv,uv1,indices},key);
 const attributes={position:position.view(),normal:normal.view(),uv:uv.view(),uv1:uv1.view()};
 return createMeshBuilder({attributes,indices,submeshes:[{indexOffset:0,indexCount:indices.length,materialSlot:0,topology:'triangle-list'}],materialSlots:[{slotName:'crown'}]}).build().unwrap();
}
