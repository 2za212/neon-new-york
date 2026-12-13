import {it,expect,describe} from 'vitest';
import {Trial,sealMax,lifeMax,blocked,type Cast} from '../ascent/trial.ts';
function charge(d:Trial){d.press('gather');d.update(.56);d.lift();d.update(.36);}
function sealFight(d:Trial){
  for(let i=0;i<8;i++){
    if(i===4)d.update(.69,1);
    charge(d);
  }
  d.update(.71);
}
describe('镜湖问道',()=>{
  it('waits for input, sends a leading sword, then releases seven within half a second',()=>{
    const d=new Trial();d.update(45);expect(d.mode).toBe('ready');expect(d.time).toBe(0);
    d.press('gather');d.update(.17);expect(d.hits).toBe(1);d.update(.32);expect(d.swords).toBe(7);expect(d.flights).toHaveLength(0);
    d.lift();d.update(.18);expect(d.flights[0].count).toBe(7);
    d.update(.57);expect(d.seals[0]).toBeLessThan(sealMax);expect(d.seals[1]).toBe(sealMax);
    expect(d.hp).toBe(lifeMax);
  });
  it('locks each volley to its original side, keeps hovering and cancels a held charge on blur',()=>{
    const d=new Trial();charge(d);d.press('rise');d.update(.9,1);
    expect(d.target).toBe(1);expect(d.y).toBeGreaterThan(5.93);expect(d.seals[1]).toBe(sealMax);
    d.press('gather');d.update(.7);d.clear();d.update(.3);expect(d.swords).toBe(0);expect(d.flights).toHaveLength(0);
  });
  it('distinguishes physical altitude from the selected layer and ignores lateral dash against a flood',()=>{
    const d=new Trial();d.start();d.update(1.72);expect(d.casting?.kind).toBe('tide');
    d.press('step');d.update(.17);expect(d.life).toBe(78);
    const p=new Trial();p.press('rise');p.update(1.94);expect(p.life).toBe(100);
    const c={...p.casting!,kind:'net'} as Cast;expect(blocked(c,p)).toBe(true);
    p.press('rise');p.update(.73);expect(blocked(c,p)).toBe(false);
  });
  it('keeps the body invulnerable until both seals break, then sinks the lake',()=>{
    const d=new Trial();sealFight(d);
    expect(d.seals).toEqual([0,0]);expect(d.phase).toBe(2);expect(d.hp).toBe(lifeMax);
    d.update(2.7);expect(d.journey).toBe(1);expect(d.travel).toBeGreaterThan(94);
    charge(d);d.update(.83);expect(d.hp).toBeLessThan(lifeMax);
  });
  it('resolves a thunder release once within the last 650 milliseconds',()=>{
    const d=new Trial();
    d.start();d.phase=3;d.seals=[0,0];d.hp=1480;
    d.press('gather');d.update(1.39);expect(d.casting?.kind).toBe('thunder');
    expect(d.swords).toBe(7);expect(d.hits).toBe(1);expect(d.timing).toBeGreaterThan(0);
    d.lift();d.update(1.35);
    expect(d.deflected).toBe(1);expect(d.life).toBe(100);expect(d.hp).toBeLessThan(1200);
  });
  it('a stationary player cannot win, even with repeated full volleys',()=>{
    const d=new Trial();
    for(let i=0;i<45&&d.mode!=='lost';i++)charge(d);
    expect(d.mode).toBe('lost');expect(d.hp).toBe(lifeMax);
  });
  it('wins by changing layers and seals, and discharges the sword formation',()=>{
    const d=new Trial();d.press('gather');
    for(let i=0;i<5600&&d.mode==='fight';i++){
      const c=d.casting;
      let x=0;
      if(d.sealed)x=-d.side;
      else if(c&&d.timing>0&&d.timing<1.26&&!d.safe){
        if((c.kind==='tide'&&!d.high)||(c.kind==='net'&&d.high))d.press('rise');
        if(c.kind==='sweep')x=-c.side;
        if(c.kind==='mountain'&&d.timing<.24)d.press('step');
      }
      if(d.qi>=100&&d.phase>1&&c?.kind!=='thunder')d.press('array');
      if(!d.held)d.press('gather');
      if(c?.kind==='thunder'){
        if(d.swords>=4&&d.timing<.43&&d.timing>0)d.lift();
      }else if(d.swords===7)d.lift();
      d.update(1/60,x);
    }
    expect(d.time).toBeLessThan(20);expect(d.mode).toBe('won');expect(d.hp).toBe(0);expect(d.life).toBe(100);
    expect(d.deflected).toBeGreaterThan(0);expect(d.bursts).toBeGreaterThan(1);
    expect(d.casting).toBeNull();expect(d.flights).toHaveLength(0);
  });
});
it('buffers the next gathering gesture across a fast release without firing twice',()=>{
  const d=new Trial();d.press('gather');d.update(.247);
  d.lift();d.press('gather');d.update(.24);
  expect(d.flights).toHaveLength(1);expect(d.flights[0].count).toBe(4);
  expect(d.held).toBe(true);expect(d.swords).toBeGreaterThan(1);
  d.clear();d.update(.93);expect(d.hits).toBe(2);expect(d.swords).toBe(0);
});

it('auto fires without fresh presses and rewards releasing a full fan manually',()=>{
  const hold=new Trial(),manual=new Trial();
  hold.press('gather');manual.press('gather');manual.update(.49);manual.lift();manual.update(.62);
  hold.update(1.11);
  expect(hold.hits).toBe(2);expect(manual.hits).toBe(2);
  expect(manual.seals[0]).toBeLessThan(hold.seals[0]);
  hold.update(.72);expect(hold.hits).toBe(3);
});
it('does not consume a prepared fan or counter automatically during thunder',()=>{
  const d=new Trial();d.phase=3;d.press('gather');d.update(1.96);
  expect(d.deflected).toBe(0);expect(d.life).toBe(76);expect(d.hits).toBe(1);
});
it('a tap only sends one leading sword, and the next attack can overlap the array',()=>{
  const d=new Trial();d.press('gather');d.lift();d.update(.38);
  expect(d.hits).toBe(1);expect(d.held).toBe(false);
  d.qi=100;d.press('gather');d.update(.49);d.lift();d.press('array');d.update(.03);
  expect(d.flights.map(f=>f.ultimate)).toEqual([false,true]);
  expect(d.bursts).toBe(1);
});
it('the first two attacks start within three seconds and movement stays fast while charging',()=>{
  const d=new Trial();d.press('gather');d.update(.5,1);
  expect(d.x).toBeGreaterThan(3);expect(d.casting?.kind).toBe('tide');
  d.press('rise');d.update(.26);expect(d.y).toBeGreaterThan(5.4);
  d.update(2);expect(d.casting?.kind).toBe('mountain');expect(d.life).toBe(100);
});
