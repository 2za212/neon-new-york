import {surveyPavement,valid} from './pavement-survey.mjs';
// Independent offline survey of occupied volumes, including late-streamed props.
// Only source GLBs and the authored city layout are needed to rebuild this list.
import fs from 'node:fs';
import {CITY_SITES} from '../shanghai/city-cultivation.js';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const layouts=read('scripts/city-building-layouts.json');
const lanes=read('shanghai/routes.json'),walkers=read('shanghai/walkers.json');
const visits=new Set(read('scripts/city-component-views.json').shared.map(v=>v.id));
const sites=[],samples=new Map(),near=new Map();
const cell=t=>Math.floor(t/2),key=(a,b)=>a+4096*b;
function addObstacle(x,z,r){
 for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
  const k=key(i,j);
  if(!near.has(k))near.set(k,[]);
  near.get(k).push({x,z,r});
 }
}
for(const lane of lanes)for(const [x,z] of lane.points)addObstacle(x,z,3.72);
for(const w of walkers)for(const [x,,z] of w.points)addObstacle(x,z,1.19);
for(const {x,z} of CITY_SITES)addObstacle(x,z,2.4);
for(const [x,z,w,d] of [[113,-191,2.46,.68],[109.62,-190.85,1.1,.48],[130.5,166,2.46,.68]]){
 for(let u=-w;u<w;u+=.32)for(let v=-d;v<d;v+=.27)addObstacle(x+u,z+v,.75);
}
function clear(x,z){
 return !(near.get(key(cell(x),cell(z)))??[]).some(b=>(x-b.x)**2+(z-b.z)**2<b.r*b.r);
}
function frontage(id,kind,x,z,nx,nz,span,priority=0) {
 const all=[];
 const trials=priority?[1.07,1.47,1.88,2.29,2.7,3.15]:[1.24,1.88,2.53];
 for(const gap of trials)for(const side of [-1,1]){
  for(let d=1.63;d<Math.min(6.81,span*.5-.59);d+=priority?.68:1.32){
   const a=x+nx*gap+side*nz*d,b=z+nz*gap-side*nx*d;
   if(!clear(a,b))continue;
   const p={x:a,z:b,d:side*d,gap,h:[-5,-5,-5,-5,-5],obstacles:[],surface:null};
   const k=key(cell(a),cell(b));
   if(!samples.has(k))samples.set(k,[]);
   samples.get(k).push(p);all.push(p);
  }
 }
 sites.push({id,kind,nx,nz,all,priority});
}
frontage('qijieli','residence',175.16,-681.15,0,-1,13,2);
frontage('platform','market',113,-190.94,1,0,9,2);
frontage('tea','food',109.62,-190.85,0,1,8,2);
for(const [i,b] of layouts.entries()){
 const priority=+visits.has(b.id);
 if(!priority&&i%(b.kind==='market'||b.kind==='food'?2:5)!==1)continue;
 for(const [x,z,a,side,walls] of b.parts.slice(0,1)){
  const wall=walls.find(w=>w[0]===side);
  if(!wall)continue;
  const [,u,plane,span]=wall;
  const nx=Math.sin(a+side*Math.PI*.5),nz=-Math.cos(a+side*Math.PI*.5);
  frontage(b.id,b.kind,x+plane*nx-u*nz,z+plane*nz+u*nx,nx,nz,span,priority);
 }
}
// The market shares the bearing and origin of arcade.ts#sevenStreet.
// The pavement is surveyed after excluding moving lanes, stalls and shelters.
const avenue=[];
const c=Math.cos(Math.PI/20),s=Math.sin(Math.PI/20);
for(const side of [-1,1])for(let i=-130;i<=110;i++)for(let j=0;j<=23;j++){
 const u=i*.2,v=side*(6+j*.1);
 const x=+(123.937+c*u-s*v).toFixed(3),z=+(-193.078+s*u+c*v).toFixed(3);
 if(!clear(x,z))continue;
 const p={x,z,u,v,h:[-5,-5,-5,-5,-5],obstacles:[],surface:null};
 const k=key(cell(x),cell(z));
 if(!samples.has(k))samples.set(k,[]);
 samples.get(k).push(p);avenue.push(p);
}
surveyPavement(samples);
// Deterministic daily routines. Conversing pairs stand at different angles,
// leaving doorway centres and the measured pedestrian lanes open.
const people=[];
let groups=0;
for(const s of sites.sort((a,b)=>b.priority-a.priority)){
 const {id,kind,nx,nz,priority}=s;
 const candidates=s.all.filter(p=>valid(p)&&[0,5,6,46].includes(p.surface));
 let seed=0;
 for(const c of id)seed=(seed*31+c.charCodeAt(0))%7919;
 const work=['warehouse','workshop','cold','communications'].includes(kind);
 const shop=['food','market','arcade'].includes(kind);
 if(!priority&&seed%9>=(shop?7:work?3:5))continue;
 const toward=Math.atan2(nx,nz);
 const options=work?[3,2,6,0,3]:shop?[1,2,4,5,0,7]:[5,4,0,7,6,1];
 const add=(p,angle,style,gesture,offset)=>{
  if(!p||!clear(p.x,p.z))return;
  people.push([+p.x.toFixed(3),+p.h[0].toFixed(3),+p.z.toFixed(3),+angle.toFixed(4),style,gesture,(seed+offset)%127,id]);
  addObstacle(p.x,p.z,1.13);
 };
 const pick=(d,gap=1.44)=>{
  let best=Infinity,found;
  for(const p of candidates){
   if(!clear(p.x,p.z))continue;
   const cost=Math.abs(d-p.d)+Math.abs(p.gap-gap)*1.52;
   if(cost<best){found=p;best=cost;}
  }
  return found;
 };
 const group=(first,facing,second,a,b)=>{
  if(!first||!second||Math.hypot(first.x-second.x,first.z-second.z)>2.1||
    Math.hypot(first.x-second.x,first.z-second.z)<1.16||Math.abs(first.h[0]-second.h[0])>.055)return false;
  const yaw=Math.atan2(second.x-first.x,second.z-first.z);
  const sign=Math.sin(facing-yaw)>0?1:-1;
  add(first,yaw+.29*sign,a,1,11);
  add(second,yaw+Math.PI-.36*sign,b,2,37);
  groups++;
  return true;
 };
 if(id==='qijieli'){
  group(pick(-2.31,1.88),toward,pick(-3.67,1.88),7,4);
  add(pick(2.32,1.88),toward-.73,2,0,52);
  continue;
 }
 if(id==='platform'){
  add(pick(-1.63,2.29),toward-.91,5,0,13);
  continue;
 }
 if(id==='tea'){add(pick(-2.99),toward+.78,4,0,1);continue;}
 if(id==='LOT-0665'||id==='LOT-0779'){
  group(pick(-2.31,2.7),toward,pick(-3.67,2.7),shop&&kind==='food'?4:1,kind==='food'?7:5);
  add(pick(2.31,2.7),toward+.61,kind==='food'?2:0,0,3);
  continue;
 }
 const dir=seed%2?1:-1;
 const first=pick(dir*(1.64+seed%4*.42),1.24+.31*(seed%3));
 if(!first)continue;
 const style=options[seed%options.length];
 if((priority||seed%5===1)&&group(first,toward,pick(first.d+dir*1.35,first.gap),
    style,options[(seed+1)%options.length]))continue;
 add(first,toward+dir*(.28+.19*(seed%6)),style,0,3);
}

// Seven Street. Shoppers on the two bordering pavements, never in the
// through lane. First two points of a conversation face each other with a
// slight turn toward the shops. Keep previous street indices stable.
const available=avenue.filter(p=>valid(p)&&[0,5,6,46].includes(p.surface));
function shopfront(name,positions){
 const group=[];
 for(const [u,v,style,angle,seed] of positions){
  const p=available.filter(p=>clear(p.x,p.z)&&group.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>=1.28))
   .sort((a,b)=>Math.hypot(a.u-u,a.v-v)-Math.hypot(b.u-u,b.v-v))[0];
  if(!p||Math.hypot(p.u-u,p.v-v)>.64)throw Error('Revisit street group '+name);
  group.push({...p,style,angle,seed});
 }
 if(group.length===2){
  const [a,b]=group;
  const facing=Math.atan2(b.x-a.x,b.z-a.z);
  if(Math.hypot(a.x-b.x,a.z-b.z)>2.1)throw Error('Separated companions '+name);
  a.angle+=facing;b.angle+=facing+Math.PI;
  groups++;
 }
 for(const [i,p] of group.entries()){
  people.push([p.x,+p.h[0].toFixed(3),p.z,+p.angle.toFixed(4),p.style,group.length===2?i+1:0,p.seed,'seven-'+name]);
  addObstacle(p.x,p.z,1.18);
 }
}
shopfront('pickup',[[10.4,-7.8,2,-.27,113]]);
shopfront('tea',[[12.2,-6.8,4,.85,76]]);
shopfront('read',[[14.2,-7.7,6,-1.2,45]]);
shopfront('lantern',[[13.2,6.8,7,2.24,31]]);
shopfront('noodles',[[16.4,6.8,0,.34,78],[14.8,7.7,1,-.41,65]]);
shopfront('friends',[[-8.2,-7.8,5,-.29,88],[-6.6,-6.8,0,.39,56]]);
shopfront('tickets',[[-11.8,-7.8,3,1.1,75]]);
shopfront('service',[[-17.4,-7.8,1,.8,37]]);
shopfront('dessert',[[-22,-7.7,7,.26,92],[-23.4,-6.8,4,-.31,41]]);
shopfront('takeaway',[[-18.6,6.8,2,2.75,22]]);
shopfront('dusk',[[-20.4,7.8,5,1.76,61]]);
shopfront('cinema',[[-23.2,7.8,6,-.4,15],[-24.8,7.8,7,.32,31]]);
// Bounds include the standing figure's carried items, checked in every surveyed layer.
fs.writeFileSync('shanghai/street-locals.json',JSON.stringify(people)+'\n');
const tiles=new Set(people.map(([x,,z])=>[Math.floor(x/256),Math.floor(z/256)].join('_')));
console.log({people:people.length,groups,tiles:tiles.size,frontages:new Set(people.map(v=>v.at(-1))).size});
console.log(people.filter(p=>['qijieli','tea','platform','LOT-0665','LOT-0779'].includes(p.at(-1))));
