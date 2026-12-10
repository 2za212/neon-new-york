import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {createAttackTelegraph} from './attack-telegraph.js';
import {enemyDefinitions, getDungeonEnemyDefinition} from './definitions.js';
import {getCaveEnemyDefinition} from './memory-cave-encounters.js';

const origin={x:2,y:1.8,z:-4},direction={x:1,z:0};
function fixture() {
  const root=new Group(), fx=createAttackTelegraph(root), mesh=root.children[0];
  const show=(spec,extra={})=>fx.update({hp:12,scale:1,position:{x:20,y:0,z:20},
    telegraph:{...spec,origin,direction,phase:'windup',remaining:.75,total:1,...extra}});
  return {root,fx,mesh,uniforms:mesh.material.uniforms,show};
}
test('ground projection retains the locked origin, safe centre and actual phase duration',()=>{
  const {root,mesh,uniforms,fx,show}=fixture();
  const sweep=enemyDefinitions.Executioner.attacks.find(a=>a.kind==='ArmSweep');
  show(sweep);
  assert.deepEqual(mesh.position.toArray(),[2,1.85,-4]);
  assert.equal(mesh.rotation.y,Math.PI/2);
  assert.deepEqual(uniforms.dimensions.value.toArray(),[sweep.range,sweep.width,1.05,150*Math.PI/360]);
  assert.equal(uniforms.shape.value,1);
  assert.equal(uniforms.progress.value,.25);
  show(sweep,{remaining:.05,total:.5});
  assert.equal(uniforms.progress.value,.9);
  show(sweep,{phase:'active',remaining:.1});
  assert.equal(uniforms.isActive.value,1);
  const {geometry,material}=mesh;
  show(enemyDefinitions.Executioner.attacks[0]);
  assert.equal(uniforms.shape.value,0);
  assert.equal(mesh.geometry,geometry);assert.equal(mesh.material,material);
  fx.update({hp:0,position:origin,telegraph:sweep});
  assert.equal(mesh.visible,false);
  fx.dispose();assert.equal(root.children.length,0);
});
test('projected burst lanes use the projectile variant, real half-width and elevated flight slope',()=>{
  const {uniforms,show}=fixture();
  const shot=getCaveEnemyDefinition('Patrol','ranged').attacks[0];
  show(shot,{projectileSlope:-.22});
  assert.equal(uniforms.shape.value,2);
  assert.equal(uniforms.shots.value,1);
  assert.equal(uniforms.slope.value,-.22);
  assert.equal(uniforms.dimensions.value.x,shot.range);
  assert.equal(uniforms.dimensions.value.y,shot.width+.18);
  const burst=getDungeonEnemyDefinition('Patrol').attacks.find(a=>a.kind==='BurstShot');
  show(burst);
  assert.equal(uniforms.shots.value,3);
  assert.equal(uniforms.slope.value,0);
  assert.equal(uniforms.dimensions.value.y,burst.width);
});
test('support casts have local signal glyphs and a sensor keeps its independent bearing',()=>{
  const {mesh,uniforms,fx,show}=fixture();
  const support=['Reinforce','Deposit','Beam','DivineExecution'];
  const markers=new Set();
  for(const def of Object.values(enemyDefinitions)) for(const spec of def.attacks) {
    if(!support.includes(spec.kind))continue;
    show(spec);markers.add(uniforms.glyph.value);
    assert.ok(uniforms.dimensions.value.x<=1.6);
  }
  assert.equal(markers.size,4);
  const scan={shape:'cone',origin,direction:{x:-1,z:0},range:14,angle:84,detected:true};
  const state={position:origin,hp:4,heading:0,scan};
  fx.update(state);
  assert.equal(mesh.rotation.y,-Math.PI/2);
  assert.equal(uniforms.dimensions.value.x,14);
  assert.equal(uniforms.detected.value,1);
  fx.update(state,false);assert.equal(mesh.visible,false);
  fx.update({position:origin,hp:4});assert.equal(mesh.visible,false);
});
