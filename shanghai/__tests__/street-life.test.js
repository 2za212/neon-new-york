import {expect,it} from 'vitest';
import {streetWalkerMesh} from '../street-walker-mesh.ts';
import {pedestrians} from '../walkers.js';
import {streetHeight} from '../city-ground.js';
import {streetStructureBlocks} from '../street-structures.js';
import locals from '../street-locals.json';
import routes from '../walkers.json';
import parasols from '../street-parasols.json';
import traffic from '../routes.json';

it('keeps fixed street groups separated from vehicles, walking paths, platforms and each other',()=>{
 const nodes=routes.flatMap(r=>r.points);
 const lanes=traffic.flatMap(t=>t.points);
 const pairs=new Map();
 let groupCount=0;
 for(let i=0;i<locals.length;i++){
  const [x,y,z,yaw,style,action,seed,site]=locals[i];
  expect([x,y,z,yaw,style,action,seed].every(Number.isFinite)).toBe(true);
  if(streetStructureBlocks(x,z,y))throw Error('Occupied pavement at '+site);
  for(let j=0;j<i;j++)if((locals[j][0]-x)**2+(locals[j][2]-z)**2<1.12**2)throw Error('Overlap at '+site);
  for(const [a,,b] of nodes)if((a-x)**2+(b-z)**2<1.18**2)throw Error('Walk path at '+site);
  for(const [a,b] of lanes)if((a-x)**2+(b-z)**2<3.71**2)throw Error('Car path at '+site);
  if(action===1)pairs.set(site,[x,z,yaw]);
  if(action===2){
   const [a,b,facing]=pairs.get(site);
   expect((x-a)*Math.sin(facing)+(z-b)*Math.cos(facing)).toBeGreaterThan(.87);
   expect((a-x)*Math.sin(yaw)+(b-z)*Math.cos(yaw)).toBeGreaterThan(.87);
   groupCount++;
  }
 }
 expect(groupCount).toBeGreaterThan(85);
 expect(new Set(locals.map(q=>q[7])).size).toBeGreaterThan(550);
 expect(new Set(locals.map(([x,,z])=>[Math.floor(x/256),Math.floor(z/256)].join(','))).size).toBeGreaterThan(100);
});

it('builds one triangle batch per pivot with vertex clothes and warm or jade accents',()=>{
 for(let i=0;i<8;i++){
  for(const part of ['body','leg','left','right','head','far','right-rain','far-rain']){
   const m=streetWalkerMesh(i+'/'+part);
   const {normal,position,uv1,color}=m.attributes;
   expect(m.submeshes).toHaveLength(1);
   expect(m.submeshes[0].indexCount).toBeGreaterThan(0);
   expect(position.every(Number.isFinite)).toBe(true);
   expect(normal.length).toBe(position.length);
   expect(color.length*3).toBe(position.length*4);
   expect(uv1.length*3).toBe(position.length*2);
   if(part==='head'||part==='right')expect(uv1).toContain(171);
   // Check face winding, including hand props, in the round.
   for(let k=0;k<position.length;k+=12){
    const m=position,ax=m[k+3]-m[k],ay=m[k+4]-m[k+1],az=m[k+5]-m[k+2];
    const bx=m[k+6]-m[k],by=m[k+7]-m[k+1],bz=m[k+8]-m[k+2];
    const dot=normal[k]*(ay*bz-az*by)+normal[k+1]*(az*bx-ax*bz)+normal[k+2]*(ax*by-ay*bx);
    if(dot<=0)throw Error('Inverted face '+part+' '+k);
   }
  }
 }
});

function fixture(){
 const rows=[];
 const make=(kind,part)=>{
  const row={kind,part,visible:true};rows.push(row);return row;
 };
 const show=(r,v)=>{r.visible=v;};
 const place=(r,p,q,s)=>{r.p=p;r.q=q;r.s=s;};
 const update=pedestrians(make,place,show);
 return {rows,update,active:()=>rows.filter(r=>r.visible)};
}
it('moves with panorama cuts, preserves surveyed soles, animates hands and parks everything indoors',()=>{
 const {active,update}=fixture();
 let time=3;
 for(const [site,x,z,yaw] of [['qijieli',176.88,-686.22,-2.76],['LOT-0665',-531.70,649.40,-.091],['LOT-0779',-1099.65,502.55,2.57],['platform',118.61,-186.79,.91]]){
  const eye={x,y:1.57,z};
  update(time,eye,null,yaw,1.78);
  const people=locals.filter(p=>p[7]===site);
  for(const [x,y,z,,style] of people){
   const body=active().find(r=>r.part===style+'/body'&&Math.hypot(x-r.p[0],z-r.p[2])<.001);
   expect(body,site).toBeTruthy();
   const feet=active().filter(r=>r.part===style+'/leg'&&Math.hypot(x-r.p[0],z-r.p[2])<.16);
   expect(feet).toHaveLength(2);
   for(const leg of feet)expect(leg.p[1]-.74*leg.s[1]).toBeCloseTo(y+.006,4);
  }
  const hands=active().filter(r=>r.part.endsWith('/left')).map(r=>[r,r.q]);
  update(time+=.39,eye,null,yaw,1.78);
  expect(hands.some(([r,q])=>Math.abs(r.q[0]-q[0])>.0001)).toBe(true);
  expect(active().length).toBeLessThanOrEqual(110);
 }
 update(time,{x:171,y:95,z:-683},null,0,1.78);
 expect(active()).toHaveLength(0);
 update(time,{x:175.16,y:-.12,z:-688},streetHeight,3.14,1.78,true);
 expect(active().length).toBeGreaterThan(0);
 expect(active().length).toBeLessThanOrEqual(48);
 update(time,null,null,null,1);
 expect(active()).toHaveLength(0);
});
it('bounds updates in dense blocks and reuses all parked rigs on a repeated orbit',()=>{
 const {active,rows,update}=fixture();
 function orbit(){
  for(let i=0;i<28;i++){
   update(i*.15,{x:116,y:0,z:-189},streetHeight,i*.24,1.78,false);
   const people=active();
   expect(people.length).toBeLessThanOrEqual(110);
   for(const p of people){
    if(![...p.q,...p.p,...p.s].every(Number.isFinite))throw Error('Invalid crowd transform');
    if(Math.abs(Math.hypot(...p.q)-1)>.00001)throw Error('Non-unit quaternion');
   }
  }
 }
 orbit();const n=rows.length;
 expect(n).toBeGreaterThan(10);
 orbit();expect(rows.length).toBe(n);
});

it('protects the frontage spawn, near plane and character boom while retaining passers outside the view corridor',()=>{
 const {active,update}=fixture();
 const [x,y,z,,style]=locals.find(p=>p[7]==='ROW-1609');
 const visible=()=>active().some(r=>r.part===style+'/body'&&Math.hypot(x-r.p[0],z-r.p[2])<.03);
 const player={x:170.41,y:-1/6,z:-689.39};
 update(0,player,streetHeight,-Math.PI*.75,1.78,false,[170.41,1.48,-689.39]);
 expect(visible()).toBe(false);
 // Standing halfway between the camera and the avatar cannot cover their back.
 const actor={x,y,z:z+2.8};
 update(1,actor,streetHeight,0,1.78,false,[x,y+2.2,z-1.76]);
 expect(visible()).toBe(false);
 // Keep the footprint clear in first person even on a frame shorter than the crowd tick.
 update(2,{x:x+3.11,y,z},streetHeight,0,1.78,false,[x+3.11,y+1.65,z]);
 expect(visible()).toBe(true);
 update(2.001,{x:x+1.39,y,z},streetHeight,0,1.78,false,[x+1.39,y+1.65,z]);
 expect(visible()).toBe(false);
 // Small shifts around the threshold do not flash the actor back into view.
 for(let i=0;i<15;i++){
  const a=x+1.59+Math.sin(i*.93)*.13;
  update(2.1+i*.1,{x:a,y,z},streetHeight,0,1.78,false,[a,y+1.65,z]);
  expect(visible()).toBe(false);
 }
 update(3.61,{x:x+3,y,z},streetHeight,0,1.78,false,[x+3,y+1.65,z]);
 expect(visible()).toBe(false);
 update(4,{x:x+3,y,z},streetHeight,0,1.78,false,[x+3,y+1.65,z]);
 expect(visible()).toBe(true);
 // A cut to a free survey camera clears gameplay-only occlusion state immediately.
 update(5,actor,streetHeight,0,1.78,false,[x,y+2.2,z-1.76]);
 expect(visible()).toBe(false);
 update(5.001,actor,null,0,1.78);
 expect(visible()).toBe(true);
});

it('keeps moving pedestrians clear of a player occupying their route',()=>{
 const {active,update}=fixture();
 const r=routes.find(r=>r.role==='browse');
 const [x,y,z]=r.points[Math.floor(r.points.length/2)];
 const actor={x,y,z},camera=[x-2.5,y+2.25,z-2.5];
 for(let i=0;i<300;i++){
  update(i*.1,actor,streetHeight,-Math.PI*.75,1.78,false,camera);
  for(const person of active()){
   if(!person.part.endsWith('/body'))continue;
   const [u,v,w]=person.p;
   if(Math.abs(v-y)<1.7&&Math.hypot(u-x,w-z)<.89)throw Error('Actor overlap');
  }
 }
});


it('keeps the stepped canopy inside the surveyed volume at all arm pitches and distances',()=>{
 const palettes=new Set();
 for(let style=0;style<8;style++){
  for(const far of [false,true]){
   const mesh=streetWalkerMesh(style+(far?'/far-rain':'/right-rain'));
   const {position:p,uv1,color}=mesh.attributes;
   expect(mesh.submeshes).toHaveLength(1);
   expect(mesh.submeshes[0].indexCount/3).toBeLessThan(far?255:1850);
   let top=0,bottom=5,radius=0;
   for(let i=0;i<p.length/3;i++){
    const material=uv1[i*2];
    if(material===170.25)palettes.add(color.slice(i*4,i*4+3).join(','));
    for(const pitch of far?[0]:[-.032,0,.032]){
     const x=p[i*3]+(far?0:.278);
     const y=p[i*3+1],z=p[i*3+2];
     const h=y*Math.cos(pitch)-z*Math.sin(pitch)+(far?0:1.222);
     const d=z*Math.cos(pitch)+y*Math.sin(pitch);
     top=Math.max(top,h);
     if(h<1.8)continue;
     radius=Math.max(radius,Math.hypot(x,d));
     if(material===170.25)bottom=Math.min(bottom,h);
    }
   }
   expect(radius*1.045).toBeLessThan(.90);
   expect(top).toBeGreaterThan(2.30);
   expect(top).toBeLessThan(2.39);
   expect(bottom).toBeGreaterThan(1.89);
  }
 }
 expect(palettes.size).toBe(6);
});

it('reserves the full route including evasive steps and keeps speakers and entrances free',()=>{
 expect(parasols.waiting.length).toBeGreaterThan(160);
 expect(parasols.waiting.length).toBeLessThan(locals.length/2);
 expect(Object.keys(parasols.walking).length).toBeGreaterThan(110);
 const points=[];
 const reserve=(x,z,r)=>{
  for(const q of points)if((x-q[0])**2+(z-q[1])**2<(q[2]+r)**2-1.e-5)throw Error('Canopy conflict');
 };
 for(const id of parasols.waiting){
  const [x,,z,,,gesture,,site]=locals[id];
  expect(gesture).not.toBe(1);
  expect(['qijieli','ROW-1609']).not.toContain(site);
  reserve(x,z,.90);
  points.push([x,z,.90]);
 }
 for(const [id,step] of Object.entries(parasols.walking)){
  const route=routes[id];
  expect(['takeout','boarding','porter']).not.toContain(route.role);
  expect(step>=0&&step<=1.03).toBe(true);
  const r=1.02+step;
  for(const [x,,z] of route.points)reserve(x,z,r);
  for(const [x,,z] of route.points)points.push([x,z,r]);
 }
});

it('animates the red umbrella at the platform but protects the shoulder camera from it',()=>{
 const {active,update}=fixture();
 const [x,y,z,,style]=locals.find(q=>q[7]==='platform');
 const covered=()=>active().find(r=>r.part===style+'/right-rain'&&Math.hypot(r.p[0]-x,r.p[2]-z)<.35);
 const view={x:118.61,y:1.57,z:-186.79};
 update(3,view,null,.91,1.78);
 const q=covered().q;
 update(4,view,null,.91,1.78);
 expect(covered().q).not.toEqual(q);
 const actor={x:x+1.14,y,z:z+2};
 update(5,actor,streetHeight,0,1.78,false,[x+1.14,y+2.15,z-2]);
 expect(covered()).toBeUndefined();
 update(5.5,actor,streetHeight,0,1.78,false,[x+1.41,y+2.15,z-2]);
 expect(covered()).toBeUndefined();
 update(6,view,null,.91,1.78);
 expect(covered()).toBeTruthy();
});

it('keeps movement, rain props and shadows inside the existing transform caps',()=>{
 const {active,update}=fixture();
 const sizes=new Map();
 let maxFull=0,maxSmall=0,maxTriangles=0,maxSmallTriangles=0,maxUmbrellas=0;
 for(const small of [true,false]){
  for(let i=0;i<100;i++){
   const [x,y,z]=routes[Number(Object.keys(parasols.walking)[i])].points[0];
   update(i,{x:x+4,y:y+1.5,z:z+4},null,null,1.78,small);
   const visible=active();
   let tris=0,umbrellas=0;
   for(const {kind,part} of visible){
    if(kind!=='street-walker')continue;
    if(part.endsWith('-rain'))umbrellas++;
    if(!sizes.has(part))sizes.set(part,streetWalkerMesh(part).submeshes[0].indexCount/3);
    tris+=sizes.get(part);
   }
   if(small){
    maxSmall=Math.max(maxSmall,visible.length);
    maxSmallTriangles=Math.max(maxSmallTriangles,tris);
   }else{
    maxFull=Math.max(maxFull,visible.length);
    maxTriangles=Math.max(maxTriangles,tris);
   }
   maxUmbrellas=Math.max(maxUmbrellas,umbrellas);
  }
 }
 expect(maxFull).toBeLessThanOrEqual(110);
 expect(maxSmall).toBeLessThanOrEqual(48);
 expect(maxUmbrellas).toBeGreaterThan(3);
 expect(maxTriangles).toBeLessThan(29000);
 expect(maxSmallTriangles).toBeLessThan(16000);
});

it('keeps a walking umbrella clear of the player even on a constrained route',()=>{
 const [id]=Object.entries(parasols.walking).find(([,step])=>step<.2);
 const route=routes[id];
 const [x,y,z]=route.points[Math.floor(route.points.length*.5)];
 const {active,update}=fixture();
 let seen=0;
 for(let i=0;i<220;i++){
  update(i*.1,{x,y,z},streetHeight,null,1.78,false,[x,y+1.57,z]);
  for(const p of active()){
   if(!p.part.endsWith('/right-rain'))continue;
   const [u,h,v]=p.p;
   if(Math.abs(h-y-1.222)>1.7)continue;
   if(Math.hypot(u-x,v-z)<1.94-.3)throw Error('Canopy in near plane');
   if(Math.abs(p.s[0]-route.human)<.00001)seen++;
  }
 }
 expect(seen).toBeGreaterThan(12);
});

it('holds both colours in the foreground of Seven Street and keeps the player approach open',()=>{
 const c=Math.cos(Math.PI/20),s=Math.sin(Math.PI/20);
 const at=(u,v,y)=>({x:123.937+c*u-s*v,y,z:-193.078+s*u+c*v});
 const localsHere=locals.filter(p=>p[7].startsWith('seven-'));
 expect(localsHere).toHaveLength(16);
 expect(new Set(localsHere.map(p=>p[4])).size).toBe(8);
 expect(localsHere.filter(p=>p[5]===1)).toHaveLength(4);
 const covered=localsHere.filter(p=>parasols.waiting.includes(locals.indexOf(p)));
 expect(covered).toHaveLength(5);
 const front=covered.filter(([x,,z])=>c*(x-123.937)+s*(z+193.078)>7);
 expect(front.map(p=>p[4]).sort()).toEqual([4,7]);
 for(const [x,,z] of localsHere){
  const v=Math.abs(-s*(x-123.937)+c*(z+193.078));
  expect(v).toBeGreaterThan(6);
  expect(v).toBeLessThan(8.3);
 }
 const {active,update}=fixture();
 const yaw=Math.PI/2-Math.PI/20;
 for(const t of [0,1.2,3,7.3,14]){
  update(t,at(22,0,1.61),null,yaw,16/9);
  const rigs=active();
  for(const [x,,z,,style] of front){
   expect(rigs.some(p=>p.part===style+'/right-rain'&&Math.hypot(p.p[0]-x,p.p[2]-z)<.34)).toBe(true);
  }
 }
 for(let i=0;i<100;i++){
  const u=22-i*.23,v=4.6-i*.026;
  const player=at(u,v,0),cam=at(u+2.85,v+.18,2.18);
  update(15+i*.1,player,streetHeight,yaw,16/9,false,[cam.x,cam.y,cam.z]);
  const rigs=active();
  expect(rigs.length).toBeLessThanOrEqual(110);
  for(const r of rigs){
   if(!r.part.endsWith('/body'))continue;
   const [x,y,z]=r.p;
   if(Math.abs(y)<1.7&&Math.hypot(player.x-x,player.z-z)<.9)throw Error('Occupied approach');
  }
 }
});
