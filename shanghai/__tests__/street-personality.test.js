import {expect,it} from 'vitest';
import {streetWalkerMesh} from '../street-walker-mesh.ts';
import {pedestrians} from '../walkers.js';
import locals from '../street-locals.json';

function crowd(visibleAt){
 const actors=[];
 const update=pedestrians((kind,part)=>{
  const actor={kind,part,visible:true};
  actors.push(actor);
  return actor;
 },(actor,p,q,s)=>Object.assign(actor,{p,q,s}),(actor,visible)=>{actor.visible=visible;},visibleAt);
 return (site,time)=>{
  const [x,y,z]=locals.find(p=>p[7]===site);
  update(time,{x,y:y+1.6,z},null,null,1.78);
  return actors.filter(a=>a.visible);
 };
}
const pitch=([x,y,z,w])=>Math.asin(2*(w*x-y*z));

it('uses a single cached pivot per head and bent forearm with distinct hair, skin and trim',()=>{
 for(let style=0;style<8;style++){
  const heads=['head','head-alt'].map(part=>streetWalkerMesh(style+'/'+part));
  const palm=streetWalkerMesh(style+'/right-talk');
  expect(heads[0].attributes.position).not.toEqual(heads[1].attributes.position);
  for(const mesh of [...heads,palm]){
   const {position,uv1,color}=mesh.attributes;
   expect(mesh.submeshes).toHaveLength(1);
   expect(mesh.submeshes[0].indexCount/3).toBeLessThan(mesh===palm?150:650);
   expect(position.every(Number.isFinite)&&color.every(Number.isFinite)).toBe(true);
   expect(uv1).toContain(171);
   expect(uv1.some(value=>Math.abs(value-170.44)<.001)).toBe(true);
   if(mesh===palm)continue;
   expect(uv1.some(value=>Math.abs(value-170.48)<.001)).toBe(true);
   const y=position.filter((_,i)=>i%3===1);
   expect(Math.max(...y)+1.302).toBeLessThan(1.79);
  }
 }
});

it('retains each neighbour’s identity after leaving the block and hides everyone on missing street tiles',()=>{
 const sample=crowd();
 const faces=site=>{
  const rows=sample(site,2);
  return locals.filter(p=>p[7]===site).map(([x,,z,,style])=>{
   const head=rows.find(a=>a.part.startsWith(style+'/head')&&Math.hypot(a.p[0]-x,a.p[2]-z)<.1);
   return head.part;
  }).sort();
 };
 const first=faces('qijieli');
 expect(first).toEqual(['2/head','4/head','7/head']);
 expect(faces('LOT-0779')).toEqual(['2/head-alt','4/head-alt','7/head-alt']);
 expect(faces('qijieli')).toEqual(first);
 expect(crowd(()=>false)('qijieli',2)).toHaveLength(0);
});

it('alternates open-palm gestures, keeps both feet planted and resumes the same conversation after a cut',()=>{
 const sample=crowd();
 const pair=locals.filter(p=>p[7]==='qijieli'&&p[5]);
 const turns=new Set();
 function observe(time){
  const rows=sample('qijieli',time);
  return pair.map(([x,,z,,style])=>{
   const arm=rows.find(a=>a.part===style+'/right-talk'&&Math.hypot(a.p[0]-x,a.p[2]-z)<.41);
   const feet=rows.filter(a=>a.part===style+'/leg'&&Math.hypot(a.p[0]-x,a.p[2]-z)<.16);
   return {pitch:pitch(arm.q),feet:feet.map(f=>f.p)};
  });
 }
 const initial=observe(0);
 for(let frame=1;frame<=100;frame++){
  const people=observe(frame*.12);
  const active=people.flatMap((p,i)=>p.pitch<-.27?[i]:[]);
  expect(active.length).toBeLessThanOrEqual(1);
  if(active.length)turns.add(active[0]);
  for(let i=0;i<2;i++){
   expect(people[i].feet).toHaveLength(2);
   expect(people[i].feet).toEqual(initial[i].feet);
  }
 }
 expect(turns.size).toBe(2);
 sample('platform',20);
 expect(observe(0)).toEqual(initial);
});
