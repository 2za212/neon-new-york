// Bake short errands outside the festival using the actual storefront normals.
// Run from the project root with node --import tsx scripts/bake-sidewalks.mjs.
import fs from 'node:fs';
import {surveyPavement,valid} from './pavement-survey.mjs';
import {streetHeight,doorwayWall} from '../shanghai/city-ground.js';
import {streetWall} from '../shanghai/street-walls.js';
import {streetStructureBlocks} from '../shanghai/street-structures.js';
import {CITY_SITES} from '../shanghai/city-cultivation.js';

const data=k=>JSON.parse(fs.readFileSync('shanghai/'+k+'.json','utf8'));
const near=new Map(),samples=new Map(),trails=[],routes=[],locals=[];
const cell=x=>Math.floor(x/2),key=(x,z)=>x+4096*z;
function protect(x,z,d){
 for(let i=cell(x-d);i<=cell(x+d);i++)for(let j=cell(z-d);j<=cell(z+d);j++){
  const k=key(i,j);
  if(!near.has(k))near.set(k,[]);
  near.get(k).push({x,z,dist:d*d});
 }
}
function clear(x,z){
 return !(near.get(key(cell(x),cell(z)))??[]).some(p=>(p.x-x)**2+(p.z-z)**2<p.dist);
}
for(const lane of data('routes'))for(const [x,z] of lane.points)protect(x,z,4.46);
for(const w of data('walkers'))for(const [x,,z] of w.points)protect(x,z,2.01);
for(const [x,,z] of data('street-locals'))protect(x,z,1.82);
for(const group of Object.values(data('lane-gardens')))for(const [x,,z] of group)protect(x,z,2.14);
for(const {x,z} of CITY_SITES)protect(x,z,4);
for(const {origin:[x,,z]} of data('walkable'))if(x<2600)protect(x,z,18);
for(const [x,z,r] of [[175,-685,39],[124,-194,76],[55,-139,25],[49,-230,32],[-615,1344,28],[128,160,48]])protect(x,z,r);

function trial(x,z){
 if(!clear(x,z)||streetWall(x,z)||doorwayWall(x,z))return;
 const height=streetHeight(x,z);
 if(height===null||streetStructureBlocks(x,z,height))return;
 const p={x,z,height,h:[-5,-5,-5,-5,-5],obstacles:[],surface:null};
 const k=key(cell(x),cell(z));
 if(!samples.has(k))samples.set(k,[]);
 samples.get(k).push(p);
 return p;
}
const round=x=>+x.toFixed(3);
for(const [block,pts] of Object.entries(data('occupied-fronts'))){
 for(let j=0;j<pts.length;j+=9){
  const [x,z,nx,nz,,width,,style,seed]=pts.slice(j,j+9);
  if(width<1.28)continue;
  const track=[];
  // One continuous aisle at a fixed distance from the shop. Reverse the
  // errands at the ends, keeping both doors and other walkers accessible.
  const dist=1.37+(seed%5)*.205;
  const span=Math.min(23,Math.round(9+width*2.15));
  for(let i=-span;i<=span;i++){
   const u=i*.25;
   track.push(trial(round(x+nx*dist+nz*u),round(z+nz*dist-nx*u)));
  }
  if(track.some(Boolean))trails.push({block,track,nx,nz,style,seed,name:'lane-'+block+'-'+j});
 }
}
surveyPavement(samples);
function allowed(p){
 return p&&clear(p.x,p.z)&&valid(p)&&[0,5,6,46].includes(p.surface)&&Math.abs(p.h[0]-p.height)<.14;
}
const point=p=>[p.x,round(p.h[0]),p.z];
const buckets=new Map(),fill=new Map();
function quota(p){
 const k=key(Math.floor(p.x/48),Math.floor(p.z/48));
 return {k,count:buckets.get(k)??0};
}
function mark(points,r){
 for(const p of points)protect(p.x,p.z,r);
 const {k,count}=quota(points[Math.floor(points.length/2)]);
 buckets.set(k,count+1);
}
for(const s of trails){
 let curr=[],longest=[];
 for(const p of s.track){
  if(!allowed(p)){curr=[];continue;}
  if(curr.length&&Math.abs(p.h[0]-curr[0].h[0])>.033)curr=[];
  curr.push(p);
  if(curr.length>longest.length)longest=curr;
 }
 if(longest.length<19||quota(longest[longest.length>>1]).count>=2)continue;
 const {seed,style,nx,nz}=s;
 const work=style===3||style===6,role=work?'porter':style===1||style===5?'takeout':seed%3?'browse':'commute';
 const length=(longest.length-1)*.25;
 const points=longest.filter((_,i)=>i%2===0||i===longest.length-1);
 routes.push({role,phase:(seed*1.71)%48,speed:round((work?.94:1.145)+.041*(seed%6)),seed:seed+routes.length*23,
  human:round(.932+(seed%7)*.018),length,shopYaw:round(Math.atan2(-nx,-nz)),points:points.map(point)});
 mark(longest,1.59);
}
for(const s of trails){
 const {seed,style,nx,nz,name}=s;
 if(seed%5===2)continue;
 const ok=s.track.filter(allowed);
 if(!ok.length)continue;
 const p=ok[seed%ok.length];
 const {k,count}=quota(p);
 if(count>=3||(fill.get(k)??0)>=2)continue;
 const dir=Math.atan2(-nx,-nz);
 const friend=seed%3===0&&ok.find(q=>{
  const d=Math.hypot(p.x-q.x,p.z-q.z);
  return d>=1.35&&d<=1.77&&Math.abs(q.h[0]-p.h[0])<.04;
 });
 const styleA=[1,4,5,3,6,2,0,7,5,4][style]??seed%8;
 if(friend){
  const face=Math.atan2(friend.x-p.x,friend.z-p.z);
  const turn=Math.sin(dir-face)>0?1:-1;
  locals.push([...point(p),round(face+turn*.27),styleA,1,seed,name],
    [...point(friend),round(face+Math.PI-turn*.35),(styleA+5)%8,2,(seed+17)%127,name]);
  mark([p,friend],1.45);
 }else{
  locals.push([...point(p),round(dir+(seed%7-3)*.27),styleA,0,seed,name]);
  mark([p],1.45);
 }
 fill.set(k,(fill.get(k)??0)+1);
}
const blocks=new Set([...routes.map(r=>r.points[0]),...locals].map(([x,,z])=>Math.floor(x/256)+'_'+Math.floor(z/256)));
console.log({blocks:blocks.size,walks:routes.length,neighbours:locals.length,pairs:locals.filter(v=>v[5]===1).length,metres:routes.reduce((total,r)=>total+r.length,0)});
fs.writeFileSync(process.env.SIDEWALKS_OUT||'shanghai/sidewalk-life.json',JSON.stringify({routes,locals})+'\n');
