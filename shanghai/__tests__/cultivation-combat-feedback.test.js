import {describe,expect,it,vi} from 'vitest';
import {createPrimitiveMesh} from '@forgeax/engine/geometry';
import {createBattle} from '../cultivation-battle.js';
import {fresh} from '../cultivation-state.js';
import {actionClip,bladeAngles,postZ,practiceContact,swordRenderer} from '../cultivation-sword.js';
import {combatFeedback} from '../cultivation-combat-feedback.js';
import {enemyFigure} from '../cultivation-figures.js';

function renderer(){
 const draws=[];
 return {draws,model:(shape,color)=>({shape,color}),pose:(id,p,q,scale)=>draws.push({id,p,q,scale})};
}
const home=[10,2,15],sound=()=>({play:vi.fn()});
const step=(b,n)=>{for(let i=0;i<n;i++)b.update(.01);};
function training(){
 const s=fresh();s.stage=4;s.hp=200;s.mp=80;s.learned=['sword','edge'];
 return createBattle(s,'training',{training:true});
}
describe('cultivation sword and contact feedback',()=>{
 it('retains a physical steel face and distinct crossguard through rest, windup, contact and recovery',()=>{
  const r=renderer(),draw=swordRenderer(r),hand=[10.2,3,15],swing={type:'sword',at:.16,end:.5,yaw:.7};
  const bounds=createPrimitiveMesh('sphere').unwrap().aabb;
  for(const [action,time] of [[null,0],[swing,.08],[swing,.16],[swing,.43],[null,0]]){
   r.draws.length=0;draw(home,hand,.7,action,time);
   const [blade,spine,bevel,guard]=r.draws;
   expect(blade.id.shape).toBe('blade');expect(blade.p).toEqual(hand);
   for(const part of [spine,bevel,guard])expect(part.q).toEqual(blade.q);
   expect(bevel.id.color).not.toBe(spine.id.color);
   const distance=p=>Math.hypot(...p.map((v,i)=>v-hand[i]));
   expect(distance(guard.p)).toBeCloseTo(.079,3);expect(distance(spine.p)).toBeCloseTo(.60,3);
   const extent=spine.scale.map((v,i)=>v*(bounds[i+3]-bounds[i]));
   expect(distance(spine.p)-extent[1]/2).toBeCloseTo(.07,3);
   expect(distance(spine.p)+extent[1]/2).toBeLessThan(1.08546*blade.scale[1]);
   // Horizontal or edge-on, the middle section still spans several pixels at a 9 m arena view.
   const pixelsPerMetre=720/(2*9*Math.tan(Math.PI/6));
   expect(Math.min(extent[0],extent[2])*pixelsPerMetre).toBeGreaterThan(5);
   expect(guard.scale[0]).toBeGreaterThan(2*extent[0]);
  }
 });
 it('places the mesh at the wrist, and takes its -Y tip across the forward line at the combat contact frame',()=>{
  const b=training(),r=renderer(),draw=swordRenderer(r),hand=[10.26,3,15];
  for(const type of ['basic','special']){
   if(type==='special'){step(b,55);}
   expect(b.command(type)).toBe(true);
   const a=b.p.action,[clip,speed]=actionClip(a);
   expect(speed*a.at).toBeCloseTo(clip==='slash-1'?1.60*.34:1.567*.36);
   expect(bladeAngles(a,a.at*.51)[0]).toBeGreaterThan(.7);
   expect(bladeAngles(a,a.at+.09)[0]).toBeLessThan(0);
   r.draws.length=0;draw(home,hand,a.yaw,a,a.at,5);
   const {id,p,q:[x,y,z,w]}=r.draws[0];
   expect(id.shape).toBe('blade');expect(p).toEqual(hand);
   const dx=2*(w*z-x*y),dz=-2*(y*z+w*x);
   expect(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)).toBeGreaterThan(.98);
  }
 });
 it('accepts a facing strike only at real practice posts and repairs a stale wrist after a scene change',()=>{
  expect(practiceContact('school',{x:0,z:postZ+1},Math.PI)).toBe(true);
  expect(practiceContact('school',{x:0,z:postZ+1},0)).toBe(false);
  for(const area of ['cargo','island','tower','home'])expect(practiceContact(area,{x:0,z:postZ},0)).toBe(false);
  expect(practiceContact('lab',{x:4,z:postZ},Math.PI)).toBe(false);
  const r=renderer();swordRenderer(r)(home,[12000,0,0],0,null,0);
  expect(Math.hypot(...r.draws[0].p.map((v,i)=>v-home[i]))).toBeLessThan(2);
 });
 it('plays the swing at empty range, but emits a spark and one contact sound only when the simulation lands a hit',()=>{
  const b=training(),r=renderer(),fx=combatFeedback(r),audio=sound(),enemy=b.enemies[1];
  b.command('basic');step(b,18);expect(b.flashes).toHaveLength(0);
  swordRenderer(r)(home,null,b.p.yaw,b.p.action,b.p.timer);expect(r.draws[0].id.shape).toBe('blade');
  step(b,40);b.p.x=enemy.x;b.p.z=enemy.z+1.2;b.command('basic');
  step(b,15);expect(b.flashes).toHaveLength(0);step(b,2);
  const event=b.flashes[0];expect(event.z).toBeGreaterThan(enemy.z);expect(event.incoming).toBe(false);
  r.draws.length=0;fx.impact(event,0,home,.4,0,audio);expect(r.draws).toHaveLength(3);
  fx.impact(event,0,home,.4,.05,audio);expect(audio.play.mock.calls).toEqual([['hit']]);
  r.draws.length=0;fx.impact(event,0,home,.4,.22,audio);expect(r.draws).toHaveLength(0);
 });
 it('distinguishes incoming practice contact from a dodge despite both dealing zero damage',()=>{
  const b=training(),e=b.enemies[0];b.p.x=e.x;b.p.z=e.z+1;e.yaw=0;e.phase='strike';e.time=0;e.hit=false;
  b.p.dodge=.1;b.update(.01);expect(b.flashes).toHaveLength(0);
  e.hit=false;b.p.dodge=0;b.update(.01);
  expect(b.flashes[0].incoming).toBe(true);
  const audio=sound();combatFeedback(renderer()).impact(b.flashes[0],0,home,0,0,audio);
  expect(audio.play).toHaveBeenCalledWith('hurt');
 });
 it('keeps the lunge warning on its locked starting ground through attacker travel at both ranks',()=>{
  for(const rank of ['earth','crystal']){
   const r=renderer(),fx=combatFeedback(r),e={kind:'rat',rank,attack:'strike',phase:'strike',x:0,z:1,yaw:0,fired:{x:0,z:0,yaw:0}};
   const draw=enemyFigure(r,'rat','tide',rank);
   function guide(){
    r.draws.length=0;fx.warning(e,0,[0,0,0]);draw(e.x,0,e.z,0,{phase:'strike',time:.2,duration:.4,guide:[0,0],attack:'strike'});
    return r.draws.filter(row=>row.scale[2]===4.5).map(row=>row.p);
   }
   const first=guide();expect(first).toHaveLength(2);e.z+=1.6;
   expect(guide()).toEqual(first);
  }
 });
});
