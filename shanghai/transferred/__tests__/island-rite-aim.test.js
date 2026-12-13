import {expect,it,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
for(const skill of ['clasp','bloodTide']){
  it.each([false,true])('turns Q toward '+skill+' and pursues its break with a side camera (rapier=%s)',async rapier=>{
    const native=nativeSourceFixture(),dom=testDocument();
    vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
    vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
    // Replay one layout so a real guard crosses the sword lane. All
    // movement, contacts, interruptions and openings use session inputs.
    let seed=2327;
    const random=vi.spyOn(Math,'random').mockImplementation(()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const actors=createNativeActorLoader(native.world,native.assets);
    const s=createTransferredSession({canvas:dom.canvas,actors,restartCaveOnEntry:true,bossOpeningSkill:skill});
    const state=()=>s.arena.spiritViewState;
    const pos=()=>s.motor.position;
    const shots=new Map();
    function tick(impulse={},moveX=0,moveZ=0){
      s.tick(1/30,{input:{moveX,moveZ,sprint:true},impulse});
      for(const art of state()?.arts??[])shots.set(art.key,art);
    }
    function until(check,target){
      for(let i=0;i<480;i++){
        if(check(state()))return state();
        if(!s.combat.playerHP)break;
        if(target){
          const a=s.getState().yaw-angle(pos(),target);
          tick({},-Math.sin(a),-Math.cos(a));
        }else tick();
      }
      const st=state();
      throw Error(JSON.stringify({t:st.time,role:s.combat.presentation?.role,skill:st.skill,hp:s.combat.playerHP,player:pos(),target,stage:st.phase,
        link:st.clasp?.linkTarget,landed:st.clasp?.landed,hit:st.lastBossHit,shots:Array.from(shots.values()).map(o=>[o.skill,o.sparkKey,o.series])}));
    }
    function press(target,impulse){
      const expected=angle(pos(),target);
      tick(impulse);
      const view=s.combat.presentation;
      expect(Math.cos(s.avatar.group.rotation.y-expected)).toBeCloseTo(1,4);
      expect(view?.heart).toBe(true);
      expect(Math.cos(view.heading-expected)).toBeCloseTo(1,4);
    }
    try{
      await s.enter('memory-cave-boss');
      if(rapier)expect(s.setWeapon('rapier')).toBe(true);
      for(let i=0;i<150&&!s.loading;i++)tick({},0,1);
      await vi.waitFor(()=>expect(state()).toBeTruthy(),{timeout:7000});
      until(v=>v.skill===skill);
      tick({lookX:420});
      if(skill==='clasp'){
        expect(s.arena.getState().enemies.length).toBeGreaterThan(0);
        const nearest=()=>state().clasp.sparks.filter(k=>k.stage==='ground').sort((a,b)=>distance(pos(),a)-distance(pos(),b))[0];
        until(v=>v.clasp?.sparks.some(k=>k.stage!=='ground'),nearest());
        const count=state().clasp.total;
        const blocking=target=>{
          if(!target)return false;
          const yaw=angle(pos(),target);
          return s.arena.getState().enemies.some(({position:p})=>{
            const x=p.x-pos().x,z=p.z-pos().z;
            const along=x*Math.sin(yaw)+z*Math.cos(yaw);
            return along>=0&&along<=5&&Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw))<=2.85;
          });
        };
        if(rapier){
          const guard=s.arena.getState().enemies[0].position;
          until(v=>blocking(v.clasp?.linkTarget)&&!s.combat.presentation,guard);
        }
        let completeCasts=0;
        for(let i=1;i<count;i++){
          // Walking into range can also touch a spark. Stop looking for
          // another Q target once all sparks are in flight or have landed.
          const next=until(v=>v.clasp&&(!v.clasp.sparks.some(k=>k.stage==='ground')||
            (v.clasp.linkTarget&&!s.combat.presentation)),nearest());
          if(!next.clasp.sparks.some(k=>k.stage==='ground'))break;
          const target=state().clasp.linkTarget;
          // A guard can interrupt a cast before release. Retry only after
          // actual damage and hit recovery, never on a miss or a wrong aim.
          const before=s.combat.playerHP;
          press(target,{skill:1});
          const first=until(v=>v.arts.some(o=>o.sparkKey===target.key)||s.combat.presentation?.role==='hurt');
          if(!first.arts.some(o=>o.sparkKey===target.key)){
            expect(s.combat.playerHP).toBeLessThan(before);
            until(v=>v.clasp?.linkTarget?.key===target.key&&!s.combat.presentation,target);
            press(target,{skill:1});
          }
          until(v=>v.arts.some(o=>o.sparkKey===target.key));
          expect(Math.cos(s.avatar.group.rotation.y-angle(pos(),target))).toBeCloseTo(1,3);
          let interrupted=false;
          until(()=>{
            if(s.combat.presentation?.role==='hurt')interrupted=true;
            return !s.combat.presentation;
          });
          const edges=[...shots.values()].filter(o=>o.sparkKey===target.key);
          // A guard can also interrupt between cuts. Each released cut
          // must still target this spark, with no phantom finisher.
          if(rapier&&interrupted&&edges.length<3){
            expect(s.combat.playerHP).toBeLessThan(before);
            expect(edges.length).toBeGreaterThan(0);
            expect(edges.every(o=>!o.finisher)).toBe(true);
          }else{
            expect(edges).toHaveLength(rapier?3:1);
            completeCasts++;
          }
          if(rapier){
            expect(new Set(edges.map(o=>o.series)).size).toBe(1);
            expect([...shots.values()].filter(o=>o.series===edges[0].series)).toHaveLength(edges.length);
          }
        }
        expect(completeCasts).toBeGreaterThan(0);
        const broken=until(v=>v.clasp?.stage==='broken');
        expect(broken.clasp.landed).toBe(count);
        expect(broken.clasp.sparks.every(k=>k.stage==='hit')).toBe(true);
      }else{
        const seedPoint=state().bloodTide.seed;
        until(()=>distance(seedPoint,pos())<1.6,seedPoint);
        until(v=>v.bloodTide?.primed);
        press(state().origin,{skill:1});
        until(v=>v.arts.some(o=>o.tideReturn));
        until(()=>!s.combat.presentation);
        const edges=[...shots.values()];
        expect(edges).toHaveLength(rapier?3:1);
        expect(edges.filter(e=>e.tideReturn)).toHaveLength(1);
        if(rapier)expect(new Set(edges.map(o=>o.series)).size).toBe(1);
      }
      const early=skill==='bloodTide'&&!rapier;
      if(early)until(v=>v.bloodTide?.opensIn!=null&&v.bloodTide.opensIn<.32);
      else until(v=>v.opening?.reason===skill&&!s.combat.presentation);
      expect(Math.cos(s.getState().yaw+Math.PI-angle(pos(),state().origin))).toBeLessThan(.5);
      if(early){
        tick({mystic:{id:'rift'}});
        expect(state().opening).toBeNull();
        expect(s.combat.presentation).toBeFalsy();
        until(v=>v.opening?.reason===skill&&s.combat.presentation?.role==='rift');
        expect(s.combat.presentation.heart).toBe(true);
        expect(Math.cos(s.combat.presentation.heading-angle(pos(),state().origin))).toBeCloseTo(1,4);
      }else press(state().origin,{mystic:{id:'rift'}});
      expect(until(v=>v.lastBossHit?.kind==='rift').opening.spent).toBe(true);
    }finally{s.dispose();actors.dispose?.();random.mockRestore();vi.unstubAllGlobals();}
  },30000);
}
