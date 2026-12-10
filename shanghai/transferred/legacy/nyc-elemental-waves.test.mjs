import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Euler, NormalBlending, Quaternion, Scene, Vector3} from 'three';
import {authoredOpenEnd, createElementalWaveVisuals, sampleWaveEdge} from './nyc-elemental-waves.js';
import {createSwordProjectiles} from './nyc-sword-projectiles.js';
import {createWaveContact} from './nyc-wave-contact.js';

const origin = new Vector3(2, .93, 5);
const spec = element => ({element, position: origin, heading: Math.PI / 2, width: 2.4});

test('an authored upswing charges its own elemental surface along the two socket rails', () => {
  const scene = new Scene(), fx = createElementalWaveVisuals(scene);
  const tips = [new Vector3(.1,-.5,0), new Vector3(.7,.3,.25), new Vector3(-.1,1.3,.45)];
  const bases = [new Vector3(-.4,0,.1), new Vector3(.1,.3,.05), new Vector3(-.2,.7,.15)];
  const profile = {authoredTrail:true, tips, bases, times:[0,.32,1], phase:.32, reveal:.32,
    scale:1};
  const handle = fx.spawn({...spec('fire'), profile});
  const {ribbon} = handle.slot, {position,uv} = ribbon.geometry.attributes;
  const {strokeFraction,opacity} = ribbon.material.uniforms;
  assert.equal(ribbon.material.uniforms.trailMap,undefined);
  assert.equal(ribbon.material.blending,NormalBlending);
  assert.equal(strokeFraction.value,.32);
  const startOpacity=opacity.value;
  assert.ok(startOpacity>0 && startOpacity<.5);
  const vertex = (u,back) => {
    for (let i=0; i<uv.count; i++) {
      if (uv.getX(i) === u && uv.getY(i) === back) return new Vector3().fromBufferAttribute(position,i);
    }
    assert.fail('Expected ribbon vertex');
  };
  assert.ok(vertex(1,0).distanceTo(tips[1]) < 1e-6);
  assert.ok(vertex(1,.25).distanceTo(bases[1]) < 1e-6);
  const before = position.version;
  profile.reveal = 1;
  fx.move(handle,origin,0);
  assert.ok(position.version > before);
  assert.ok(vertex(1,0).distanceTo(tips[2]) < 1e-6);
  assert.ok(vertex(1,.25).distanceTo(bases[2]) < 1e-6);
  assert.ok(vertex(0,.25).distanceTo(bases[0]) < 1e-6);
  assert.equal(strokeFraction.value,1);
  assert.ok(opacity.value>startOpacity);
  fx.move(handle,origin,.03);
  assert.ok(vertex(1,0).distanceTo(tips[2]) < 1e-6);
  fx.move(handle,origin,authoredOpenEnd);
  assert.ok(vertex(1,0).distanceTo(tips[2]) < 1e-6);
  assert.equal(opacity.value,1);
  assert.equal(strokeFraction.value,1);
  fx.release(handle);
  assert.equal(fx.spawn(spec('fire')).slot.ribbon.material.blending,NormalBlending);
  fx.dispose();
});

test('the luminous strip matches the recorded 3D sword sweep from release to full span', () => {
  const tips = [new Vector3(-.7,.4,.6), new Vector3(-.05,.9,.1), new Vector3(.6,0,0),
    new Vector3(.85,-.2,-.9), new Vector3(-.18,.1,-1.2)];
  const bases = tips.map(p => p.clone().multiplyScalar(.37));
  const profile = {tips, bases, times: [0,.08,.46,.72,1], phase: .46,
    center: new Vector3(.09,.28,-.3), scale: 1.3, up: new Vector3(0,0,1)};
  const out = new Vector3();
  assert.ok(sampleWaveEdge(out,profile,1,0).distanceTo(tips[2]) < 1e-8);
  assert.ok(sampleWaveEdge(out,profile,.36,.7).distanceTo(
    tips[1].clone().lerp(tips[2],(.36-.08)/(.46-.08)).sub(profile.center).multiplyScalar(1.3)) < 1e-8);
  const scene = new Scene(), fx = createElementalWaveVisuals(scene);
  for (const element of ['water','fire']) {
    const handle = fx.spawn({...spec(element), profile});
    const {group,ribbon,flecks} = handle.slot;
    const {position,uv} = ribbon.geometry.attributes;
    assert.equal(ribbon.material.uniforms.traced.value,1);
    for (const flight of [0,.06,.5]) {
      fx.move(handle,origin,flight);
      assert.equal(group.scale.x,1);
      for (let i=0; i<uv.count; i++) {
        const back = uv.getY(i);
        if (back > .25) continue;
        const expected = sampleWaveEdge(out,profile,uv.getX(i),flight,back/.25);
        assert.ok(new Vector3().fromBufferAttribute(position,i).distanceTo(expected) < 1e-6);
      }
    }
    const version = position.version;
    const direction = new Vector3(1,0,0);
    fx.move(handle,origin,.75,undefined,direction);
    assert.equal(position.version,version);
    assert.ok(ribbon.material.uniforms.flightDirection.value.equals(direction));
    assert.ok(ribbon.material.uniforms.gravityUp.value.equals(profile.up));
    fx.update(.2);
    // The projectile turns into aim after release. Stream particles behind
    // its new heading while leaving the authored, fixed cutting plane intact.
    for (let i=0; i<flecks.count; i++) {
      const u = (i*.618034 + handle.slot.id*.17) % 1;
      const life = (i*.381966 + .2*(element === 'fire' ? 2.6 : 1.8)) % 1;
      const extent = .1 + life*(element === 'fire' ? 1.23 : 1.04);
      const height = element === 'fire' ? .48*life : .38*life-.70*life*life;
      const anchor = sampleWaveEdge(out,profile,u,.75,1);
      const particle = new Vector3().fromArray(flecks.instanceMatrix.array,16*i+12);
      assert.ok(Math.abs(particle.x-anchor.x+extent) < 1e-6);
      assert.ok(Math.abs(particle.z-anchor.z-height) < 1e-6);
    }
    fx.release(handle);
    const plain = fx.spawn(spec(element));
    assert.equal(plain.slot.ribbon.material.uniforms.traced.value,0);
    assert.notEqual(plain.slot.ribbon.geometry.attributes.position,position);
    fx.release(plain);
    const reused = fx.spawn({...spec(element), profile});
    assert.equal(reused.slot.ribbon.geometry.attributes.position,position);
  }
  fx.dispose();
});

test('a wide elemental edge and its spray fade by their own signed distance to the range plane', () => {
  const scene = new Scene(), fx = createElementalWaveVisuals(scene);
  const tips = [new Vector3(-1,0,0),new Vector3(0,.2,.1),new Vector3(1,0,0)];
  const profile = {authoredTrail:true,tips,bases:tips.map(p=>p.clone().add(new Vector3(0,-.4,0))),
    reveal:1,localAim:new Vector3(1,0,0),rangeFromOrigin:5,scale:1};
  const handle=fx.spawn({...spec('fire'),profile}),{ribbon,flecks}=handle.slot;
  fx.move(handle,origin,.98,undefined,new Vector3(0,0,1),5);
  fx.update(.11);
  const {rangeLeft,rangeDirection,opacity}=ribbon.material.uniforms;
  assert.equal(opacity.value,1);
  assert.equal(rangeLeft.value,0);
  assert.ok(rangeDirection.value.equals(profile.localAim));
  let beyond=0, inside=0;
  for(let i=0;i<flecks.count;i++){
    const m=flecks.instanceMatrix.array, k=i*16, x=m[k+12],scale=Math.hypot(m[k],m[k+1],m[k+2]);
    if(x>0){assert.equal(scale,0);beyond++;}
    if(x<-.4){assert.ok(scale>0);inside++;}
  }
  assert.ok(beyond&&inside);
  fx.clear();
  const reuse=fx.spawn({...spec('fire'),profile:{...profile,localAim:undefined,rangeFromOrigin:undefined}});
  assert.equal(rangeLeft.value,1);
  assert.ok(rangeDirection.value.lengthSq()===0);
  fx.release(reuse);
  fx.dispose();
});

test('spray fades next to the caster, stays on the outer wings, and reappears downrange', () => {
  const fx = createElementalWaveVisuals(new Scene());
  const aim = new Vector3(0,0,1), side = new Vector3(1,0,0);
  const tips = [new Vector3(-1.9,.1,0),new Vector3(1.9,.1,0)];
  const position = new Vector3(-4,2,5);
  const clearance = {aim,side,front:position.z+.90,centerSide:position.x,halfWidth:.80};
  const profile = {authoredTrail:true,tips,bases:tips,reveal:1,localAim:aim,localSide:side,
    clearance,rangeFromOrigin:12};
  for (const element of ['water','fire']) {
    const handle = fx.spawn({...spec(element),position,heading:0,profile});
    const {ribbon,flecks} = handle.slot, {uniforms} = ribbon.material;
    const instances = flecks.instanceMatrix.array;
    const radiusX = i => Math.hypot(...instances.subarray(i*16,i*16+3));
    fx.move(handle,position,.2,undefined,aim);
    fx.update(.11);
    let hidden = 0, lit = 0;
    for (let i=0; i<flecks.count; i++) {
      const lateral = Math.abs(instances[i*16+12]);
      if (lateral<.8) { assert.equal(radiusX(i),0); hidden++; }
      if (lateral>1.2) { assert.ok(radiusX(i)>0); lit++; }
    }
    assert.ok(hidden && lit);
    fx.move(handle,position.clone().addScaledVector(aim,3),.35,undefined,aim,3);
    fx.update(.01);
    for (let i=0; i<flecks.count; i++) assert.ok(radiusX(i)>0);
    fx.release(handle);
    fx.spawn({...spec(element),profile:{...profile,clearance:undefined,localSide:undefined}});
    assert.ok(uniforms.casterFront.value < -10);
    assert.equal(uniforms.sideDirection.value.lengthSq(),0);
  }
  fx.dispose();
});

test('each elemental edge faces its travel direction and spans the supplied contact width', () => {
  const world = new Scene(), fx = createElementalWaveVisuals(world);
  const water = fx.spawn(spec('water')), fire = fx.spawn(spec('fire'));
  const waterGroup = world.getObjectByName('水属性剑气'), fireGroup = world.getObjectByName('火属性剑气');
  const waterRibbon = waterGroup.children[0], fireRibbon = fireGroup.children[0];
  assert.ok(water && fire);
  world.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(waterRibbon, true);
  assert.ok(Math.abs(bounds.max.z - bounds.min.z - 2.4) < 1e-5);
  assert.ok(Math.abs(bounds.max.x - origin.x) < 1e-5);
  assert.notDeepEqual(waterRibbon.geometry.attributes.position.array, fireRibbon.geometry.attributes.position.array);
  assert.ok(waterRibbon.material.uniforms.body.value.b > waterRibbon.material.uniforms.body.value.r);
  assert.ok(fireRibbon.material.uniforms.body.value.r > fireRibbon.material.uniforms.body.value.b);
  assert.notEqual(waterGroup.children[1].count, fireGroup.children[1].count);
  fx.move(water, new Vector3(3, 1, 9), .94);
  assert.deepEqual(waterGroup.position.toArray(), [3, 1, 9]);
  assert.deepEqual(fireGroup.position.toArray(), origin.toArray());
  assert.ok(waterRibbon.material.uniforms.opacity.value > 0 && waterRibbon.material.uniforms.opacity.value < .5);
  const droplets = waterGroup.children[1].instanceMatrix;
  const version = droplets.version, pose = droplets.array.slice();
  fx.update(0);assert.equal(droplets.version, version);
  fx.update(.1);assert.notDeepEqual(droplets.array, pose);
  fx.dispose();
});

test('wave recycling stays bounded and stale releases cannot remove a newer wave', () => {
  const scene = new Scene(), fx = createElementalWaveVisuals(scene), root = scene.children[0];
  const old = fx.spawn(spec('water'));
  for (let i = 0; i < 12; i++) fx.spawn(spec('water'));
  for (let i = 0; i < 12; i++) fx.spawn(spec('fire'));
  assert.equal(root.children.length, 8);
  assert.equal(new Set(root.children.map(g => g.children[0].geometry)).size, 2);
  fx.release(old);fx.move(old, new Vector3(-99, 0, 0), 1);
  assert.ok(root.children.every(g => g.visible && g.position.x === origin.x));
  fx.clear();assert.ok(root.children.every(g => !g.visible));
  const reused = fx.spawn(spec('fire'));
  assert.equal(root.children.length, 8);
  assert.equal(root.children.filter(g => g.visible).length, 1);
  fx.release(reused);assert.ok(root.children.every(g => !g.visible));
  fx.dispose();fx.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(fx.spawn(spec('fire')), null);
});

test('a released wave keeps the blade plane while flying straight in the facing direction at any frame rate', () => {
  const bladeAxis = new Vector3(1, 0, 0);
  const sweep = new Vector3(0, .5, Math.sqrt(.75));
  const previous = sweep.clone().multiplyScalar(.12);
  const base = new Vector3(-.4, .65, 1), tip = base.clone().addScaledVector(bladeAxis, .8);
  const blade = {base, tip, previousBase: base.clone().sub(previous), previousTip: tip.clone().sub(previous)};
  function fire() {
    const scene = new Scene();
    const projectiles = createSwordProjectiles({scene, world: {colliders: []}, targets: []});
    projectiles.launch('rapier-skill-2', 0, new Vector3(), blade, new Set(), 8);
    return {projectiles, wave: scene.getObjectByName('火属性剑气')};
  }
  const a = fire(), b = fire();
  const center = base.clone().lerp(tip, .5);
  const aim = new Vector3(0,0,1);
  const releaseOrientation = a.wave.quaternion.clone();
  assert.ok(a.wave.position.distanceTo(center) < 1e-8);
  assert.ok(new Vector3(1,0,0).applyQuaternion(a.wave.quaternion).distanceTo(bladeAxis) < 1e-8);
  assert.ok(new Vector3(0,0,1).applyQuaternion(a.wave.quaternion).distanceTo(sweep) < 1e-8);
  a.projectiles.update(.0001);
  assert.ok(a.wave.position.clone().sub(center).normalize().angleTo(aim) < 1e-6);
  a.projectiles.update(.2 - .0001);
  for (let i=0;i<12;i++) b.projectiles.update(1/60);
  assert.ok(a.wave.position.distanceTo(b.wave.position) < 1e-8);
  assert.ok(a.wave.quaternion.angleTo(b.wave.quaternion) < 1e-6);
  assert.ok(a.wave.position.clone().sub(center).normalize().angleTo(aim) < 1e-6);
  assert.ok(a.wave.quaternion.angleTo(releaseOrientation) < 1e-6);
});

test('the first displayed wave touches the sword, then recovers the fraction of the release frame', () => {
  const elapsedSinceRelease = .012;
  const build = exactFrame => {
    const scene = new Scene(), shot = createSwordProjectiles({scene, world: {colliders: []}, targets: []});
    const center = new Vector3(.1, .7, .35);
    shot.launch('rapier-skill-1', 0, new Vector3(), center, new Set(), 8, elapsedSinceRelease, exactFrame);
    const wave = scene.getObjectByName('水属性剑气');
    shot.update(1/60);
    return {shot, wave, center};
  };
  const aligned = build(true), reference = build(false);
  assert.ok(aligned.wave.position.equals(aligned.center));
  assert.ok(reference.wave.position.z > aligned.wave.position.z);
  for (const dt of [.01, .023, .016, .042]) {
    aligned.shot.update(dt);
    reference.shot.update(dt);
  }
  assert.ok(aligned.wave.position.distanceTo(reference.wave.position) < 1e-8);
});

test('each crest starts on the full animated blade and expands in its release plane', () => {
  for (const element of ['water', 'fire']) {
    const scene = new Scene(), fx = createElementalWaveVisuals(scene);
    const rotation = new Quaternion().setFromEuler(new Euler(.63, -.51, 1.17));
    const bladeAxis = new Vector3(1, 0, 0).applyQuaternion(rotation);
    const travel = new Vector3(0, 0, 1).applyQuaternion(rotation);
    const shot = fx.spawn({...spec(element), orientation: rotation, bladeLength: .86});
    rotation.identity(); // The weapon is free to turn after release.
    const group = shot.slot.group, ribbon = group.children[0];
    const {position, uv} = ribbon.geometry.attributes;
    scene.updateMatrixWorld(true);
    for (let i = 0; i < uv.count; i++) {
      if (uv.getY(i) !== 0) continue;
      const actual = ribbon.localToWorld(new Vector3().fromBufferAttribute(position, i));
      const expected = origin.clone().addScaledVector(bladeAxis, (uv.getX(i) - .5) * .86);
      assert.ok(expected.distanceTo(actual) < 1e-6);
    }
    const flight = origin.clone().addScaledVector(travel, 1.1);
    fx.move(shot, flight, .08);
    assert.ok(Math.abs(group.scale.x - (.86 + 2.4) / 2) < 1e-6);
    const steered = new Quaternion().setFromAxisAngle(bladeAxis, .28).multiply(group.quaternion);
    fx.move(shot, flight, .16, steered);
    assert.equal(group.scale.x, 2.4);
    assert.ok(group.quaternion.angleTo(steered) < 1e-7);
    fx.release(shot);
    const reused = fx.spawn(spec(element));
    assert.equal(reused.slot.group, group);
    assert.ok(new Vector3(0, 0, 1).applyQuaternion(group.quaternion).distanceTo(new Vector3(1, 0, 0)) < 1e-8);
    assert.equal(group.scale.x, 2.4);
    fx.dispose();
  }
});

test('only the swept crescent can hit a body, including the curved tips behind its centre', () => {
  const arc = createWaveContact(), q = new Quaternion(), out = new Vector3();
  const body = (x, y, z, height = .06) => ({actor: {position: new Vector3(x,y,z)}, height, radius: .02});
  for (const element of ['water', 'fire']) {
    arc.prepare(new Vector3(0,.9,.4),q,.5,new Vector3(0,.9,.8),q,.6,element,.8,2.25);
    assert.ok(arc.pointFor(body(1,.88,.19),out), element + ' tip');
    assert.ok(Math.abs(out.x - 1) <= .020001 && Math.abs(out.z - .19) <= .020001);
    assert.ok(Math.abs(out.y - .9) < .00001);
    assert.equal(arc.pointFor(body(1,.88,.70),out), false);
    assert.equal(arc.pointFor(body(0,0,.65,.35),out), false);
    assert.equal(arc.pointFor(body(0,1.05,.65),out), false);
  }
});

test('the visible band of a near-circular cut hits through its thickness while leaving the hollow centre open', () => {
  const tips = Array.from({length: 33}, (_, i) => {
    const angle = i / 32 * Math.PI * 1.85;
    return new Vector3(Math.cos(angle), Math.sin(angle), .14 * Math.sin(angle * 2));
  });
  const profile = {tips, bases: tips.map(p => p.clone().multiplyScalar(.22)), phase: .4, scale: 1.2};
  const contact = createWaveContact(), orientation = new Quaternion();
  const center = new Vector3(-2, 1.6, 4), travel = new Vector3(0, 0, .35);
  contact.prepare(center, orientation, .4, center.clone().add(travel), orientation, .48, 'water', .8, 2.9, profile);
  const tinyTarget = position => ({actor: {position}, height: .045, radius: .022});
  const inside = sampleWaveEdge(new Vector3(), profile, .54, .4, .75).add(center).addScaledVector(travel,.5);
  assert.ok(contact.pointFor(tinyTarget(inside), new Vector3()));
  assert.equal(contact.pointFor(tinyTarget(center.clone().addScaledVector(travel,.5)), new Vector3()), false);
});

test('a vertical cut has a narrow sideways hit area and reaches below the blade midpoint', () => {
  const arc = createWaveContact(), out = new Vector3();
  const q = new Quaternion().setFromAxisAngle(new Vector3(0,0,1), Math.PI / 2);
  const body = (x,y,z,height) => ({actor: {position:new Vector3(x,y,z)},height,radius:.05});
  arc.prepare(new Vector3(0,1,0),q,.4,new Vector3(0,1,.28),q,.43,'fire',.8,2);
  assert.ok(arc.pointFor(body(0,.10,-.18,.35),out));
  assert.ok(Math.abs(out.x) < 1e-6 && out.y >= .10 && out.y <= .45);
  assert.equal(arc.pointFor(body(.38,0,.12,1.75),out), false);
  arc.prepare(new Vector3(0,1,0),q,0,new Vector3(0,1,.01),q,.001,'fire',.8,2);
  assert.equal(arc.pointFor(body(0,0,0,.5),out), false);
});

test('each wake grows during travel, freezes with the projectile and clears at a barrier', () => {
  for (const [role, name] of [['rapier-skill-1', '水属性剑气'], ['rapier-skill-2', '火属性剑气']]) {
    const scene = new Scene();
    const wall = new Box3(new Vector3(-2, 0, 3), new Vector3(2, 2, 3.1));
    const shot = createSwordProjectiles({scene, world: {colliders: [wall]}, targets: []});
    const launch = () => shot.launch(role, 0, new Vector3(), new Vector3(0, .9, .1), new Set(), 8);
    launch();
    const group = scene.getObjectByName(name);
    const {clock, spread, opacity} = group.children[0].material.uniforms;
    assert.equal(spread.value, 0);
    shot.update(.03);
    assert.ok(spread.value > 0 && spread.value < 1);
    shot.update(.11);
    assert.equal(spread.value, 1);
    const time = clock.value, pos = group.position.clone(), version = group.children[1].instanceMatrix.version;
    shot.update(0);
    assert.equal(clock.value, time);
    assert.deepEqual(group.position, pos);
    assert.equal(group.children[1].instanceMatrix.version, version);
    shot.update(.20);
    assert.equal(group.visible, false);
    launch();
    assert.equal(group.visible, true);
    assert.equal(spread.value, 0);
    assert.equal(opacity.value, 1);
    shot.clear();
    assert.equal(group.visible, false);
  }
});
