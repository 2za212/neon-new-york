import {expect,it} from 'vitest';
import {createStore,evolve,fresh,SAVE_KEY} from '../cultivation-state.js';
import {scanRifts,riftById,rifts} from '../secret-realms.js';
import {streetHeight} from '../city-ground.js';
import {streetWall} from '../street-walls.js';
import {schoolGateWall} from '../school-gate.js';
import {sitOnTerrace} from '../../scripts/rooftop-checkpoints.mjs';
const first=riftById['rift-stair'];
it('discovers entrances in all directions within 100 metres',()=>{
 const seen=(distance,angle)=>scanRifts(first.x-distance*Math.sin(angle),first.z-distance*Math.cos(angle)).some(h=>h.rift===first);
 for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2]){
  expect(seen(100,angle)).toBe(true);
  expect(seen(100.01,angle)).toBe(false);
 }
 for(const {x,z} of rifts){expect(streetHeight(x,z)).not.toBeNull();expect(streetWall(x,z)||schoolGateWall(x,z)).toBe(false);}
});
it('scans from the airborne position without changing the saved landing point',()=>{
 let s=fresh();
 for(const e of sitOnTerrace)s=evolve(s,e);
 const {x,z}=riftById['rift-court'];
 const scan={type:'flightScanRifts',x,z,radius:10};
 expect(()=>evolve(s,scan)).toThrow();
 s=evolve(s,{type:'awake'});
 expect(()=>evolve(s,{...scan,type:'scanRifts'})).toThrow();
 expect(()=>evolve(s,{...scan,x:2201})).toThrow();
 expect(()=>evolve(s,{...scan,radius:101})).toThrow();
 const surveyed=evolve(s,scan);
 expect(surveyed.discoveredRifts).toEqual({'rift-court':true});
 expect(surveyed.city).toEqual(s.city);
});
it('requires discovery and a physical entrance, rewards each clear once and carries excess cultivation into the next stage',()=>{
 let s=fresh();for(const e of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:158,z:-671},{type:'descendRoof'}])s=evolve(s,e);
 const enter={type:'enter',id:first.id,tx:'visit-1'};
 const move={type:'cityMove',id:'terrace',x:first.x,z:first.z};
 expect(()=>evolve(evolve(s,move),enter)).toThrow();
 expect(()=>evolve(s,{type:'scanRifts',x:158,z:-671,radius:101})).toThrow();
 s=evolve(s,{type:'scanRifts',x:158,z:-671,radius:11});
 expect(s.discoveredRifts[first.id]).toBe(true);
 expect(s.discoveredRifts['rift-well']).toBeUndefined();
 s=evolve(s,{type:'scanRifts',x:158,z:-671,radius:15});
 expect(s.discoveredRifts['rift-well']).toBe(true);
 expect(()=>evolve(s,enter)).toThrow();
 s=evolve(s,move);
 const finish=(tx,outcome)=>({type:'finish',instance:tx,outcome,hp:70,mp:20,tx:tx+'-finish'});
 for(const outcome of ['lost','withdrawn']){
  s=evolve(evolve(s,{...enter,tx:outcome}),finish(outcome,outcome));expect(s.xp).toBe(0);expect(s.riftLoot).toBeUndefined();
 }
 for(const tx of ['a','b']){
  s=evolve(s,{...enter,tx});expect(()=>evolve(s,finish(tx,'won'))).toThrow();
  const defeat=count=>({type:'riftDefeats',instance:tx,count});
  s=evolve(s,defeat(1));const xp=s.xp;
  expect(evolve(s,defeat(1)).xp).toBe(xp);expect(()=>evolve(s,defeat(3))).toThrow();
  s=evolve(s,defeat(2));const done=finish(tx,'won');
  s=evolve(s,done);expect(evolve(s,done)).toEqual(s);
  expect(s.riftLoot[first.id]).toBe(true);expect(s.credits).toBe(230);
  expect([s.items.health,s.items.scrap]).toEqual([2,1]);
 }
 const partial=evolve(evolve(evolve(s,{...enter,tx:'partial'}),{type:'riftDefeats',instance:'partial',count:1}),finish('partial','withdrawn'));
 expect(partial.xp).toBe(s.xp+27);
 expect([s.xp,s.stage]).toEqual([10,2]);expect(s.flags.duel).toBeUndefined();
 const store=createStore({getItem:k=>k===SAVE_KEY?JSON.stringify(s):null});
 expect(store.data.discoveredRifts[first.id]).toBe(true);expect(store.data.city).toMatchObject({x:first.x,z:first.z,mode:'street'});
});
