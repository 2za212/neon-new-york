import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {createImpactFeedback,describeImpact} from './impact.js';

const hit=(overrides={})=>describeImpact({skill:'slash-1',amount:16,from:{x:0,z:0},to:{x:0,z:-2},...overrides});

test('a sweep gives individual contacts but one strongest sound and one brief slowdown',()=>{
  const heard=[],fx=createImpactFeedback({audio:{reset(){},play(event){heard.push(event);return true;}}});
  fx.record(hit());fx.record(hit({killed:true,amount:3}));fx.record(hit({amount:0}));
  fx.finishFrame(0,false);
  const first=fx.snapshot();
  assert.equal(first.enemyHits,2);assert.equal(first.accents,1);assert.equal(first.audioPlayed,1);
  assert.equal(heard[0].killed,true);assert.ok(first.hold>0&&first.hold<.06);
  assert.ok(fx.frameDelta(.016)<.016);
  fx.record(hit());fx.finishFrame(0,false);
  assert.equal(fx.snapshot().accents,1);
  fx.frameDelta(.05,.25);
  assert.equal(fx.frameDelta(.016),.016);
  assert.equal(fx.snapshot().kickTime,0);
});

test('distant magic and reduced-motion hits keep the normal camera and clock',()=>{
  const fx=createImpactFeedback();
  fx.record(hit({skill:'thunder',to:{x:6,z:0}}));fx.finishFrame(0,false);
  assert.equal(fx.frameDelta(.016),.016);assert.equal(fx.snapshot().kickTime,0);
  fx.reset();fx.record(hit({incoming:true,killed:true}));fx.finishFrame(0,true);
  assert.ok(fx.hurtLevel>0);
  assert.deepEqual(fx.hurtDirection,{x:0,z:-1});
  assert.equal(fx.frameDelta(.016),.016);assert.equal(fx.snapshot().kickTime,0);
  fx.settle();assert.equal(fx.hurtLevel,0);assert.equal(fx.snapshot().playerHits,1);
  fx.reset();assert.equal(fx.snapshot().playerHits,0);assert.equal(fx.snapshot().last,null);
});

test('hit slowdown consumes wall time equally at different frame rates',()=>{
  for(const fps of [30,60,144]){
    const fx=createImpactFeedback();
    fx.record(hit({skill:'slash-3'}));fx.finishFrame(0,false);
    const expectedLoss=fx.snapshot().hold*.85;
    let elapsed=0;
    for(let i=0;i<fps;i++)elapsed+=fx.frameDelta(1/fps);
    assert.ok(Math.abs(1-elapsed-expectedLoss)<1e-8);
  }
});

test('left and right contacts frame the hit, then restore the exact aiming camera even on draw failure',()=>{
  const camera=new PerspectiveCamera(55,16/9,.1,300);
  camera.position.set(2,1,3);
  camera.rotateY(.32);camera.zoom=1.18;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  const rest=camera.quaternion.clone(),projection=camera.projectionMatrix.clone(),position=camera.position.clone();
  const pitches=[],pans=[];
  for(const side of [-1,1]){
    const fx=createImpactFeedback();
    fx.record(hit({to:{x:side,z:0}}));fx.finishFrame(0,false);
    assert.throws(()=>fx.withCamera(camera,()=>{
      const relative=rest.clone().invert().multiply(camera.quaternion);
      pitches.push(relative.x);pans.push(relative.y);
      assert.ok(camera.zoom>1.18);assert.deepEqual(camera.position,position);
      throw Error('test');
    }),/test/);
    assert.deepEqual(camera.quaternion.toArray(),rest.toArray());
    assert.deepEqual(camera.projectionMatrix.toArray(),projection.toArray());assert.equal(camera.zoom,1.18);
  }
  assert.ok(pitches.every(x=>x>.005));assert.ok(pans[0]>0&&pans[1]<0);
});

test('finisher and incoming hits take priority over weak contacts without stacking',()=>{
  const fx=createImpactFeedback(),camera=new PerspectiveCamera();
  const zoom=()=>fx.withCamera(camera,()=>camera.zoom);
  fx.record(hit());fx.finishFrame(0,false);const light=zoom();
  fx.frameDelta(.012);for(let i=0;i<12;i++)fx.record(hit({killed:true}));
  fx.finishFrame(0,false);const heavy=zoom();assert.ok(heavy>light+.009);
  fx.frameDelta(.012);fx.record(hit({incoming:true}));fx.finishFrame(0,false);assert.ok(zoom()<1);
  assert.equal(fx.snapshot().accents,3);
  fx.record(hit({killed:true}));fx.finishFrame(0,false);assert.ok(zoom()<1);
  fx.frameDelta(.25);assert.equal(zoom(),1);
});

test('airborne sword releases add a small visual accent, while distant hits leave the simulation running',()=>{
  const fx=createImpactFeedback(),camera=new PerspectiveCamera();
  fx.release({element:'water',heading:Math.PI/2});fx.finishFrame(0,false);
  assert.equal(fx.snapshot().enemyHits,0);assert.equal(fx.snapshot().hold,0);
  const water=fx.withCamera(camera,()=>camera.zoom);assert.ok(water>1&&water<1.01);
  fx.frameDelta(.2);fx.release({element:'fire',heading:0});fx.finishFrame(0,false);
  assert.ok(fx.withCamera(camera,()=>camera.zoom)>water);
  fx.record(hit({skill:'rapier-skill-1',to:{x:0,z:11}}));fx.finishFrame(0,false);
  assert.ok(fx.snapshot().kickTime>0);assert.equal(fx.frameDelta(.016),.016);
  fx.settle();fx.release({element:'fire',heading:0});fx.finishFrame(0,true);
  assert.equal(fx.withCamera(camera,()=>camera.zoom),1);
});
