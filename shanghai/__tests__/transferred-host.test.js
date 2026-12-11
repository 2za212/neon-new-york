import {expect,it} from 'vitest';
import {createTransferredHost,observeResidentRender,transferredEntrances} from '../transferred/host.js';

function fixture(){
  const city={position:[4,8,12],yaw:.7,pitch:.2},gear={weapon:'rapier',slots:['form-1','form-2','rift','thunder']};
  let resolve,reject;const ready=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const controller={active:false,ticks:0,enter(){this.active=true;return ready;},leave(){this.active=false;},tick(){this.ticks++;},getState:()=>gear};
  let hidden=false,captures=0,restores=0,error=null;
  const host=createTransferredHost(controller,{capture(){captures++;return structuredClone(city);},suspend(){hidden=true;},restore(snapshot){restores++;Object.assign(city,snapshot);hidden=false;},onError:e=>{error=e.message;}});
  return {host,controller,city,gear,resolve,reject,get hidden(){return hidden;},get captures(){return captures;},get restores(){return restores;},get error(){return error;}};
}
it('offers all three transferred routes with readable labels',()=>{
  expect(transferredEntrances.map(value=>value.mode)).toEqual(['dungeon','memory-cave','practice']);
  expect(transferredEntrances.every(value=>value.title&&value.detail)).toBe(true);
});
it('freezes city updates during load and play, then restores its exact return point without rolling back shared gear',async()=>{
  const f=fixture(),enter=f.host.enter('dungeon');
  expect(f.hidden).toBe(true);expect(f.host.tick(.05)).toBe(true);expect(f.controller.ticks).toBe(1);
  f.resolve(true);expect(await enter).toBe(true);
  f.gear.weapon=null;f.gear.slots[0]='sword';f.city.position=[90,0,90];
  f.controller.leave();expect(f.host.tick(.05)).toBe(false);
  expect(f.city).toEqual({position:[4,8,12],yaw:.7,pitch:.2});expect(f.hidden).toBe(false);
  expect(f.gear.weapon).toBeNull();expect(f.gear.slots[0]).toBe('sword');expect(f.restores).toBe(1);
});
it('a loading cancellation restores once and its late completion cannot reenter or capture a second return point',async()=>{
  const f=fixture(),old=f.host.enter('memory-cave');
  expect(await f.host.enter('practice')).toBe(false);expect(f.captures).toBe(1);
  f.controller.leave();expect(f.host.tick(.05)).toBe(false);expect(f.restores).toBe(1);
  f.resolve(false);expect(await old).toBe(false);expect(f.restores).toBe(1);expect(f.host.active).toBe(false);
});
it('a rejected scene load resumes the city and remains reviewable without throwing from the frame loop',async()=>{
  const f=fixture(),pending=f.host.enter('practice');f.reject(Error('missing native scene'));
  expect(await pending).toBe(false);expect(f.hidden).toBe(false);expect(f.restores).toBe(1);
  expect(f.error).toBe('missing native scene');expect(f.host.inspect().error).toBe(f.error);
  expect(f.host.tick(.05)).toBe(false);
});
it('disposing a live transfer releases the encounter once and blocks further entrances',async()=>{
  const f=fixture(),pending=f.host.enter('practice');f.resolve(true);await pending;
  f.host.dispose();f.host.dispose();expect(f.controller.active).toBe(false);expect(f.restores).toBe(1);
  expect(await f.host.enter('dungeon')).toBe(false);expect(f.host.tick(.05)).toBe(false);
});
it('shared resident observation preserves all flight camera options and does not mutate the native renderer',()=>{
  const calls=[],render={actor(...args){calls.push(['actor',args]);},motion(...args){calls.push(['motion',args]);},camera(...args){calls.push(['camera',args]);}};
  const actor=render.actor,camera=render.camera,observer=observeResidentRender(render),r=observer.render;
  const eye=[4,8,12],rotation=[0,.7,0,.7];r.camera(eye,rotation,1.77,68,'landing',25,.6);
  r.actor([1,2,3],.5,true,.1,.2,false,'extension');r.motion('punch',true,1.2,.15,'extension');
  expect(calls).toEqual([['camera',[eye,rotation,1.77,68,'landing',25,.6]],['actor',[[1,2,3],.5,true,.1,.2,false,'extension']],['motion',['punch',true,1.2,.15,'extension']]]);
  expect(render.actor).toBe(actor);expect(render.camera).toBe(camera);
  expect(observer.sample(.05)).toMatchObject({cameraPosition:eye,cameraQuaternion:rotation,cameraFov:68,nativePose:true,grounded:false,action:'punch',speed:0});
});
it('delegates the sampled glide to the team skeleton for both flight and swimming, then resumes locomotion',()=>{
  const poses=[],observer=observeResidentRender({actor(){},motion(){},flightMotion:amount=>poses.push(amount),camera(){}}),r=observer.render;
  r.flightMotion(.75);r.actor([1,5,2],.5,true,1.4,-.62);r.camera([1,8,7],[0,0,0,1],1.6);
  expect(poses).toEqual([.75]);expect(observer.sample(.04)).toMatchObject({nativePose:true,lean:1.4,bow:-.62});
  observer.beginFrame();r.actor([1,0,2],.5);r.motion('Walking');expect(observer.sample(.04).nativePose).toBe(false);
});
it('shared resident movement samples do not turn return-point teleports into running or resend an invisible old pose',()=>{
  const observer=observeResidentRender({actor(){},motion(){},camera(){}}),r=observer.render;
  r.actor([0,0,0],0);observer.sample(.05);observer.beginFrame();expect(observer.sample(.05)).toBeNull();
  r.actor([.1,.025,0],0);expect(observer.sample(.05)).toMatchObject({speed:2,verticalSpeed:.5,velocityX:2,moveX:1,moveZ:0});
  observer.reset();r.actor([100,10,100],0);expect(observer.sample(.05).speed).toBe(0);
  r.actor([1000,10,100],0);expect(observer.sample(.05).speed).toBe(0);
});
