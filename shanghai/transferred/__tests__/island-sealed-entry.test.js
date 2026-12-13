import {it,expect} from 'vitest';
import {arrivalDuration,rematchDuration,sealedEntry,chainImpact,soundArrival} from '../legacy/enemy-system/island-sealed-entry.js';

it('rises against the chains, falls back and lifts the head before the first cast',()=>{
  const first=sealedEntry(0),tight=sealedEntry(.54),pulled=sealedEntry(.599),awake=sealedEntry(.8);
  expect(first.form).toBe(0);
  expect(first.height).toBeCloseTo(-16.8);
  expect(tight.height).toBeCloseTo(2.67);
  expect(tight.advance).toBeGreaterThan(1);
  expect(tight.spread).toBeGreaterThan(tight.drag);
  // Its upward momentum is still dying away when the shackles catch.
  expect(pulled.height).toBeLessThan(0);
  expect(sealedEntry(.65).height).toBeLessThan(pulled.height);
  expect(pulled.eyes).toBe(0);
  expect(awake.eyes).toBeGreaterThan(2);
  expect(awake.bow).toBeLessThan(pulled.bow);
  expect(sealedEntry(1)).toMatchObject({advance:1,eyes:1,body:0,form:1,spread:0,drag:0,bank:0,
    pitch:0,bow:.106,wide:0,close:0,heart:1,light:0});
  expect(sealedEntry(1).height).toBeCloseTo(0);
});

it('does not repeat the cue on a loading hold or drop a cue on a long frame',()=>{
  const kinds=[],audio={play:({kind})=>kinds.push(kind)};
  let previous=0;
  for(const progress of [0,.23,.23,.64,.64,.65,.81,1]){
    soundArrival(previous,{phase:'forming',progress},audio);
    previous=progress;
  }
  soundArrival(0,{phase:'windup',progress:1},audio);
  expect(kinds).toEqual(['sealDepth','chainRasp','chainCatch','sealAwake']);
});

it('keeps the catch on the same beat on retry and limits camera motion for reduced motion',()=>{
  expect(rematchDuration).toBeLessThan(arrivalDuration);
  for(const duration of [arrivalDuration,rematchDuration]){
    const t=.54*duration;
    expect(chainImpact({duration,elapsed:t-.01})).toBe(0);
    expect(chainImpact({duration,elapsed:t})).toBeGreaterThan(0);
    expect(chainImpact({duration,elapsed:t+.41})).toBe(0);
  }
  for(const p of [.54,.63,.8,1]){
    expect(sealedEntry(p,true)).toMatchObject({advance:1,wide:0,close:0});
    expect(sealedEntry(p,true).height).toBeCloseTo(0);
  }
});
