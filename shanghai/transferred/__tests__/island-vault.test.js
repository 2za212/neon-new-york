import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {sweepCue,sweepTravel,sweepTime} from '../legacy/enemy-system/island-sweep.js';
import {riftCandidate} from '../legacy/combat-skills/runtime.js';
import {createMotor} from '../legacy/nyc-motor.js';

const wrist={stage:'windup',sweep:{from:{x:0,z:0},to:{x:12,z:0},radius:2.3},duration:.95,age:.59};
it('cues on arrival, including the rounded ends and the cleared part of a sweep',()=>{
  expect(sweepCue(wrist,{x:4,z:1},true)).toBe('jump');
  expect(sweepCue(wrist,{x:11,z:0},true)).toBe('brace');
  expect(sweepCue(wrist,{x:4,z:0},false)).toBe('over');
  expect(sweepCue(wrist,{x:4,z:2.31},true)).toBe('clear');
  const moving={...wrist,stage:'sweep',progress:.74};
  expect(sweepCue(moving,{x:4,z:0},true)).toBe('clear');
  expect(sweepCue(moving,{x:14,z:1},true)).toBe('jump');
  expect(sweepCue(moving,{x:14,z:1.2},true)).toBe('clear');
  expect(sweepCue({...moving,spent:true},{x:12,z:0},true)).toBe('clear');
});
it.each([20,30,60,120])('clears the knuckles without changing ordinary jumping at %i Hz',hz=>{
  const motor=createMotor({bounds:{minX:-10,maxX:10,minZ:-10,maxZ:10}},new Vector3());
  function arc(vault){
    let peak=0;
    for(let j=0;j<hz;j++){
      motor.update(1/hz,{moveX:0,moveZ:0,jump:j===0,vault},0);
      if(vault&&!motor.grounded)expect(motor.vaultProgress).toBeCloseTo((j+1)/(hz*.8125),6);
      else expect(motor.vaultProgress).toBeNull();
      peak=Math.max(peak,motor.position.y);
    }
    expect(motor.grounded).toBe(true);
    expect(motor.vaulting).toBe(false);
    return peak;
  }
  expect(arc(true)).toBeCloseTo(2.64,2);
  expect(arc(false)).toBeLessThan(1.1);
  motor.update(1/hz,{moveX:0,moveZ:0,jump:true,vault:true},0);
  motor.reset();
  expect(motor.vaulting).toBe(false);
});
it('uses one acceleration curve for the active line, strike and footwork cue',()=>{
  for(let i=0;i<=100;i++)expect(sweepTime(sweepTravel(i/100))).toBeCloseTo(i/100,7);
  expect(sweepTravel(.1)).toBeLessThan(.04);
  expect(sweepTravel(.5)).toBe(.5);
  expect(sweepTravel(.9)).toBeGreaterThan(.96);
});

it('reserves the instant cut prompt for a reachable enemy in the forward lane',()=>{
  const at=(x,y,z,counterable=false)=>riftCandidate({actor:{position:{x,y,z}},hp:1,counterable},new Vector3(),0);
  expect(at(1,0,-4)).toBe(true);
  expect(at(0,0,3)).toBe(false);
  expect(at(0,0,-1)).toBe(false);
  expect(at(0,0,-5.4)).toBe(false);
  expect(at(0,1.06,-2)).toBe(false);
  expect(at(0,0,-3,true)).toBe(false);
});
