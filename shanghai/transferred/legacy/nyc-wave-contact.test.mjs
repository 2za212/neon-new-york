import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion, Vector3} from 'three';
import {createWaveContact} from './nyc-wave-contact.js';

// A vertical ribbon from y=.4 to y=1.2, swept two metres in one time step.
function straightCast(yaw = 0) {
  const contact = createWaveContact(), q = new Quaternion().setFromAxisAngle(new Vector3(0,1,0), yaw);
  const origin = new Vector3(17,.2,-6);
  const world = (x,y,z) => new Vector3(x,y,z).applyQuaternion(q).add(origin);
  const aim = new Vector3(0,0,1).applyQuaternion(q), side = new Vector3(1,0,0).applyQuaternion(q);
  const clearance = {aim,side,front:origin.dot(aim)+.95,centerSide:origin.dot(side),halfWidth:.64};
  const profile = {authoredTrail:true, reveal:1, tips:[new Vector3(-1,1.2,0),new Vector3(1,1.2,0)],
    bases:[new Vector3(-1,.4,0),new Vector3(1,.4,0)]};
  const prepare = gate => contact.prepare(world(0,0,0),q,.3,world(0,0,2),q,.6,'fire',.8,2,profile,gate);
  prepare(clearance);
  const body = (x,y,z,radius=.01,height=.02) => ({actor:{position:world(x,y,z)},radius,height});
  return {contact,clearance,body,prepare,world};
}

test('only the front and two clear wings of a sword wave can hit, independent of cast heading', () => {
  for (const yaw of [0,.73,Math.PI/2]) {
    const {contact,clearance,body,prepare}=straightCast(yaw), out=new Vector3();
    const hidden=body(.10,.7,.4);
    assert.equal(contact.pointFor(hidden,out),false);
    for (const [x,z] of [[0,1.3],[-.76,.4],[.78,.4]]) {
      assert.ok(contact.pointFor(body(x,.7,z),out));
      assert.ok(out.dot(clearance.aim)>clearance.front ||
        Math.abs(out.dot(clearance.side)-clearance.centerSide)>clearance.halfWidth);
    }
    prepare(); // A different projectile can reuse the contact tester with no caster clearance.
    assert.ok(contact.pointFor(hidden,out));
  }
});

test('the contact polygon returns the exposed sliver of a box straddling the front plane or a wing', () => {
  const {contact,clearance,body}=straightCast(), out=new Vector3();
  // These boxes touch the actual top surface. Their centres and almost all
  // of the contact polygon lie in the protected region.
  assert.ok(contact.pointFor(body(0,1.19,.921,.031),out));
  assert.ok(out.dot(clearance.aim)>clearance.front);
  for (const sign of [-1,1]) {
    assert.ok(contact.pointFor(body(sign*.61,1.19,.4,.032),out));
    assert.ok(sign*(out.dot(clearance.side)-clearance.centerSide)>clearance.halfWidth);
  }
  assert.equal(contact.pointFor(body(.62,1.19,.4,.02),out),false,'zero-opacity plane itself');
});

test('a tiny partially exposed target wholly inside a fast moving ribbon can receive contact', () => {
  const {contact,clearance,body}=straightCast(), out=new Vector3();
  const tiny=body(.013,.752,.946,.008,.008);
  assert.ok(tiny.actor.position.dot(clearance.aim)<clearance.front);
  assert.ok(contact.pointFor(tiny,out));
  assert.ok(out.dot(clearance.aim)>clearance.front);
  assert.equal(contact.pointFor(body(.013,.752,.93,.008,.008),out),false);
});

test('an obstructed front contact can still resolve on the exposed wing of the same target', () => {
  const {contact,clearance,body}=straightCast(.39), out=new Vector3();
  const corner=body(.616,1.19,.929,.058,.02);
  const accessibleWing=p=>p.dot(clearance.side)>clearance.centerSide+clearance.halfWidth &&
    p.dot(clearance.aim)<clearance.front;
  assert.ok(contact.pointFor(corner,out,accessibleWing));
  assert.ok(accessibleWing(out));
});

test('the swept end face of each exposed wing can touch a target beyond the last sample', () => {
  const {contact,body,world}=straightCast(), out=new Vector3();
  for (const sign of [-1,1]) {
    assert.ok(contact.pointFor(body(sign*1.005,.75,.40,.01,.02),out));
    assert.ok(Math.abs(out.x-world(sign,.75,.40).x)<1e-8);
    assert.equal(contact.pointFor(body(sign*1.02,.75,.40,.01,.02),out),false);
  }
});
