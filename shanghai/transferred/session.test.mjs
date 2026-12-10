import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {createTransferredSession,transferredMode} from './session.js';
import {legacyAssetDiagnostics} from './legacy/native-assets.js';

class Surface extends EventTarget{
  constructor(){super();this.nodes=new Map();this.children=[];this.dataset={};this.style={};this.hidden=false;this.classes=new Set();
    this.classList={toggle:(key,value)=>value?this.classes.add(key):this.classes.delete(key),remove:(...keys)=>keys.forEach(key=>this.classes.delete(key)),contains:key=>this.classes.has(key)};
    this.listeners=new Set();}
  querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,new Surface());return this.nodes.get(key);}
  querySelectorAll(){return [];}
  append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);}
  focus(){}
  addEventListener(type,handler,options){super.addEventListener(type,handler,options);this.listeners.add(handler);}
  removeEventListener(type,handler,options){super.removeEventListener(type,handler,options);this.listeners.delete(handler);}
}
function fixture(){
  const win=new Surface(),doc=new Surface();doc.defaultView=win;doc.body=new Surface();doc.head=new Surface();doc.createElement=()=>new Surface();
  const canvas=new Surface();canvas.ownerDocument=doc;
  let resolve,reject;const pending=new Promise((yes,no)=>{resolve=yes;reject=no;});let gltf=0;
  const actors={preload:()=>pending,loadGLTF:async()=>{gltf++;throw Error('unexpected asset request');},loadJSON:async()=>({})};
  const avatar={group:new Group(),getActionDuration:()=>1,clearAction(){}};
  const exits=[];const session=createTransferredSession({canvas,actors,avatar,onExit:event=>exits.push(event)});
  return {session,win,doc,resolve,reject,exits,get gltf(){return gltf;}};
}
test('public encounter names preserve the three routes and the direct spirit boss start',()=>{
  assert.equal(transferredMode('enemy-arena'),'practice');assert.equal(transferredMode('dungeon-1'),'dungeon');
  assert.equal(transferredMode('memory-cave'),'memory-cave');assert.equal(transferredMode('memory-cave-boss'),'memory-cave-boss');
  assert.throws(()=>transferredMode('city'),/Unknown transferred/);
});
test('disposing during native preload cannot attach a late avatar or resurrect input and host DOM',async()=>{
  const f=fixture(),ready=f.session.enter('memory-cave');assert.equal(f.session.active,true);
  assert.ok(f.win.listeners.size>0);f.session.dispose();f.resolve();
  await assert.rejects(ready,/disposed while loading/);
  assert.equal(f.session.active,false);assert.equal(f.gltf,0);assert.equal(f.exits.length,0);
  assert.equal(f.win.listeners.size,0);assert.equal(f.doc.listeners.size,0);
  assert.equal(f.doc.body.children.length,0);assert.equal(f.doc.head.children.length,0);
  assert.equal(legacyAssetDiagnostics().configured,false);
});
test('leaving a pending entrance reports once and a late asset failure never reopens it',async()=>{
  const f=fixture(),ready=f.session.enter('dungeon');
  assert.equal(f.session.leave(),true);assert.equal(f.session.leave(),false);
  f.reject(Error('native asset unavailable'));await assert.rejects(ready,/native asset unavailable/);
  assert.equal(f.session.active,false);assert.equal(f.exits.length,1);assert.equal(f.exits[0].reason,'exit');
  assert.equal(f.session.getState().loading,false);f.session.dispose();
  assert.equal(f.win.listeners.size,0);assert.equal(legacyAssetDiagnostics().configured,false);
});
test('an invalid route never captures the city controls or begins loading resources',async()=>{
  const f=fixture();await assert.rejects(f.session.enter('unknown-mode'),/Unknown transferred/);
  assert.equal(f.session.active,false);assert.equal(f.session.loading,false);assert.equal(f.gltf,0);
  f.session.dispose();await assert.rejects(f.session.enter('practice'),/disposed/);
});
