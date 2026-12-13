import {describe,it,expect} from 'vitest';
import {Duel,total,waveZ} from '../eclipse/duel.ts';
const still={x:0,z:0,held:false};
const swing={...still,held:true};
describe('蚀日天阙',()=>{
  it('waits for input, tracks windup against the locked footprint and takes damage once',()=>{
    const d=new Duel();
    d.update(30,still);
    expect(d.state).toBe('ready');expect(d.time).toBe(0);
    d.start();d.update(1.05,still);
    expect(d.marks[0].move).toBe('palm');
    expect(d.life).toBe(100);
    d.update(1.55,still);expect(d.life).toBe(78);
  });
  it('moves outside a locked mark and refuses to cross the edge',()=>{
    const d=new Duel();d.start();d.update(1.05,still);
    const lock=d.marks[0].x;
    d.update(1.36,{...still,x:1});
    expect(d.marks[0].x).toBe(lock);expect(d.life).toBe(100);
    d.update(2,{...still,x:1});expect(d.x).toBeLessThanOrEqual(10.4);
  });
  it('cancels a slash, slows a close dodge and empowers only the next attack',()=>{
    const d=new Duel();d.start();d.update(1.89,still);d.press('cut');d.update(.13,still);
    d.press('dash');d.update(.24,still);
    expect(d.perfects).toBe(1);expect(d.action).toBeNull();expect(d.slow).toBeGreaterThan(0);
    d.update(.38,still);d.press('cut');d.update(.13,still);
    expect(d.action?.boost).toBe(true);expect(d.life).toBe(100);
    d.update(.52,still);d.press('cut');d.update(.1,still);expect(d.action?.boost).toBe(false);
  });
  it('accepts a buffered second slash and does not consume an empty ultimate',()=>{
    const d=new Duel();d.press('cut');d.update(.24,still);d.press('cut');d.press('burst');d.update(.19,still);
    expect(d.action?.stage).toBe(2);expect(d.hits).toBe(1);expect(d.charge).toBe(5);
  });
  it('reaches a loss from holding attack and a win through timed dodges and a break',()=>{
    for(const dodge of [false,true]){
      const events:string[]=[];
      const d=new Duel(e=>events.push(e.kind));
      for(let i=0;i<3600&&(d.state==='ready'||d.state==='fight');i++){
        if(dodge){
          if(d.charge===100)d.press('burst');
          if(d.marks.some(m=>m.move==='wave'?waveZ(m)>d.z-2&&waveZ(m)<d.z-1:
            !m.fired&&m.delay-m.age<.12))d.press('dash');
        }
        d.update(1/60,swing);
      }
      expect(d.state).toBe(dodge?'won':'lost');
      if(dodge){
        expect(d.hp).toBe(0);
        for(const event of ['perfect','phase','burst','break','won'])expect(events).toContain(event);
      }else expect(d.hp).toBeGreaterThan(0);
      expect(d.marks).toEqual([]);expect(d.blades).toEqual([]);
      d.update(4,swing);expect(d.hp).toBeLessThan(total);
      expect(events.filter(e=>e==='won'||e==='lost')).toHaveLength(1);
    }
  });
});
