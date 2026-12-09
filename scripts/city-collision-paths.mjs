import {readFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const {citySupport,cityPassage,isRiverWater,cityBounds,resolveCityStops}=await tsImport('../shanghai/city-surfaces.js',import.meta.url);
const routes=JSON.parse(readFileSync(new URL('../shanghai/routes.json',import.meta.url),'utf8'));
export const districtKeys=Object.keys(JSON.parse(readFileSync(new URL('../shanghai/city-district-bytes.json',import.meta.url),'utf8')));
export const sites=Object.values(resolveCityStops());
export function nearestSite(x,z){
 return sites.reduce((nearest,site)=>
  Math.hypot(x-site.x,z-site.z)<Math.hypot(x-nearest.x,z-nearest.z)?site:nearest);
}

export function roadFoot(x,z){
 if(x<cityBounds.minX+.5||x>cityBounds.maxX-.5||z<cityBounds.minZ+.5||z>cityBounds.maxZ-.5)return null;
 const y=citySupport(x,z,1.6);
 if(y===null||y<-.7||y>1.60||isRiverWater(x,z)&&y<-.62)return null;
 return cityPassage(x,z,y)?[x,y,z]:null;
}

function leg(x,z,dx,dz){
 const points=[];
 for(let i=0;i<=10;i++){
  const p=roadFoot(x+dx*i*.24,z+dz*i*.24);
  if(!p||i&&Math.abs(p[1]-points[i-1][1])>.34)return null;
  points.push(p);
 }
 const elevations=points.map(p=>p[1]);
 return {start:points[0],end:points.at(-1),rise:Math.max(...elevations)-Math.min(...elevations)};
}

function closeLeg(x,z,targetX,targetZ,range,wantCurb){
 const angle=Math.atan2(targetZ-z,targetX-x);
 const directions=[0,Math.PI/2,-Math.PI/2,Math.PI,Math.PI/4,-Math.PI/4].map(delta=>
  [Math.cos(angle+delta),Math.sin(angle+delta)]);
 let fallback=null;
 for(let ring=0;ring<=range;ring+=1.5){
  for(let i=0;i<(ring?16:1);i++){
   const heading=i*Math.PI/8,a=x+ring*Math.cos(heading),b=z+ring*Math.sin(heading);
   for(const [dx,dz] of directions){
    const check=leg(a,b,dx,dz);
    if(!check)continue;
    if(!wantCurb||check.rise>=.08)return check;
    fallback??=check;
   }
  }
 }
 return fallback;
}

function streetCurb(route,index){
 let best=null;
 for(const offset of [0,-8,8,-16,16,-25,25]){
  const i=index+offset,[x,z]=route.points[i];
  const [ax,az]=route.points[i-5],[bx,bz]=route.points[i+5];
  const angle=Math.atan2(bz-az,bx-ax)+Math.PI/2;
  for(const side of [-1,1])for(let distance=2.5;distance<=16.5;distance+=.5){
   const dx=Math.cos(angle)*side,dz=Math.sin(angle)*side;
   const walk=leg(x+dx*distance,z+dz*distance,dx,dz);
   if(!walk)continue;
   const step=walk.end[1]-walk.start[1];
   if(Math.abs(step)<.08||Math.abs(step)>.34)continue;
   const from=roadFoot(walk.start[0]+dx*.45,walk.start[2]+dz*.45);
   const to=roadFoot(walk.end[0]-dx*.45,walk.end[2]-dz*.45);
   if(!from||!to||Math.abs(from[1]-walk.start[1])>.04||Math.abs(to[1]-walk.end[1])>.04)continue;
   const score=Math.abs(step)*75-Math.abs(distance-6)*.39-Math.abs(offset)*.13;
   if(!best||score>best.score){
    best={...(step>0?walk:{start:walk.end,end:walk.start,rise:walk.rise}),score};
   }
  }
 }
 return best;
}

export const roadChecks=routes.flatMap((route,row)=>[0,.5,1].map((fraction,column)=>{
 const index=Math.round((route.points.length-1)*fraction);
 const [x,z]=route.points[index],target=route.points[Math.max(0,Math.min(route.points.length-1,index+(column===2?-9:9)))];
 const geometry=(column===1&&streetCurb(route,index))||closeLeg(x,z,...target,36,true);
 if(!geometry)throw Error('未找到道路的可步行实机检查点 '+route.name+' '+column);
 return {id:'road-'+(row+1)+'-'+(column+1),label:route.name+' · '+['起段','中段','末段'][column],source:route.name,anchor:[x,z],...geometry};
}));

export function entranceCheck(x,z){
 const site=nearestSite(x,z),dir=Math.atan2(site.z-z,site.x-x);
 for(const radius of [2.45,2.85,3.2,3.6,4.1,4.7]){
  for(let k=0;k<16;k++){
   const theta=dir+k*Math.PI/8,dx=Math.cos(theta),dz=Math.sin(theta);
   const start=roadFoot(x+dx*radius,z+dz*radius),end=roadFoot(x+dx*1.55,z+dz*1.55);
   if(!start||!end)continue;
   const clear=[.2,.4,.6,.8].every(t=>roadFoot(start[0]+(end[0]-start[0])*t,start[2]+(end[2]-start[2])*t));
   if(clear)return {site,start,end};
  }
 }
 return null;
}
