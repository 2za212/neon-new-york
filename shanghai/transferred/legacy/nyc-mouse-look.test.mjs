import test from 'node:test';
import assert from 'node:assert/strict';
import {createMouseLook} from './nyc-mouse-look.js';

function setup(request) {
  const win=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();
  Object.assign(doc,{defaultView:win,pointerLockElement:null,exitPointerLock(){this.pointerLockElement=null;this.dispatchEvent(new Event('pointerlockchange'));}});
  Object.assign(canvas,{ownerDocument:doc,focus(){},requestPointerLock:request});
  const deltas=[],unlocks=[];
  const mouse=createMouseLook(canvas,{listen:(target,...args)=>target.addEventListener(...args),
    look:(x,y)=>deltas.push([x,y]),onUnlock:()=>unlocks.push(true)});
  mouse.setEnabled(true);
  const send=(target,name,values)=>target.dispatchEvent(Object.assign(new Event(name),values));
  const hover=(x,y,type='mouse')=>send(canvas,'pointermove',{clientX:x,clientY:y,pointerType:type});
  const lock=()=>{doc.pointerLockElement=canvas;send(doc,'pointerlockchange');};
  return {canvas,doc,win,mouse,deltas,unlocks,send,hover,lock};
}

test('one click captures, mouse motion turns once, and voluntary release leaves menus usable',()=>{
  const {mouse,doc,canvas,hover,send,lock,deltas,unlocks}=setup();
  hover(100,90);hover(103,95);assert.deepEqual(deltas,[[3,5]]);
  assert.equal(mouse.engage(),true);lock();
  assert.equal(mouse.engage(),false);
  hover(200,195);send(doc,'mousemove',{movementX:6,movementY:-8});
  assert.deepEqual(deltas,[[3,5],[6,-8]]);
  send(doc,'keydown',{key:'Alt'});hover(215,200);hover(240,205);
  assert.equal(doc.pointerLockElement,null);assert.deepEqual(unlocks,[]);assert.equal(deltas.length,2);
  assert.equal(mouse.engage(),true);lock();
  doc.exitPointerLock();assert.equal(unlocks.length,1);
  mouse.setEnabled(false);assert.equal(mouse.engage(),false);
  lock();assert.notEqual(doc.pointerLockElement,canvas);assert.equal(unlocks.length,1);
});

test('sandboxed canvas follows bare mouse motion without stealing clicks, touch, or modal input',()=>{
  const {mouse,hover,send,canvas,deltas}=setup(()=>{throw new Error('locked by host');});
  assert.equal(mouse.engage(),true);assert.equal(mouse.engage(),false);
  hover(28,10);hover(31,19);hover(800,400,'touch');
  send(canvas,'pointerleave');hover(0,0);hover(8,4);
  assert.deepEqual(deltas,[[3,9],[8,4]]);
  mouse.setEnabled(false);hover(14,8);hover(22,10);assert.equal(deltas.length,2);
  mouse.setEnabled(true);hover(905,405);hover(902,403);
  assert.deepEqual(deltas.at(-1),[-3,-2]);assert.equal(mouse.engage(),true);
});
