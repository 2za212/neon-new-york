import {expect,it} from 'vitest';
import {createMotor} from '../motor.js';
import {Vector3} from '../spatial.js';
import {movementAxes} from '../gamepad.js';

it('keeps walking across held frames and stops on the first grounded frame after release',()=>{
  const motor=createMotor({bounds:{minX:-20,maxX:20,minZ:-20,maxZ:20}},new Vector3());
  for(const dt of [.016,.05,.024,.033,.016]){
    const before=motor.position.z;
    motor.update(dt,{moveX:0,moveZ:1},0);
    expect(motor.position.z).toBeLessThan(before);
  }
  const stop=motor.position.z;
  for(let i=0;i<10;i++)expect(motor.update(.016,{moveX:0,moveZ:0},0).speed).toBe(0);
  expect(motor.position.z).toBe(stop);
});

it('keeps the other direction binding held when one is released',()=>{
  const keys=new Set(['KeyW','ArrowUp']),stick={x:0,z:0};
  expect(movementAxes(keys,stick).z).toBe(-1);
  keys.delete('KeyW');expect(movementAxes(keys,stick).z).toBe(-1);
  keys.delete('ArrowUp');expect(movementAxes(keys,stick).z).toBe(0);
});
