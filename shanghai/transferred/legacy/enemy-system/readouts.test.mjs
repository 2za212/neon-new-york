import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createEnemyReadout} from './readouts.js';

test('actual damage totals float at contact, pause cleanly and share a five-number crowd limit',t=>{
  const original=globalThis.document;
  globalThis.document={createElement(){
    const context={clearRect(){},fillRect(){},strokeText(){},fillText(value){this.text=value;}};
    return {getContext:()=>context};
  }};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const scene=new Scene(),units=[];
  const health={position:{x:3,y:0,z:2},hp:17,maxHP:28};
  for(let i=0;i<6;i++)units.push(createEnemyReadout(scene,'鼠'+i,.9,{crowd:true}));
  const hit=amount=>({kind:'blade',amount});
  for(const unit of units){unit.hit(hit(5.1));unit.update(health,.016);}
  const numbers=scene.children.map(group=>group.getObjectByName('Damage number'));
  assert.equal(numbers.filter(n=>n.visible).length,5);assert.equal(numbers[0].visible,false);
  const final=units.at(-1),sprite=numbers.at(-1);
  final.hit(hit(3.3));final.update(health,0);
  assert.equal(sprite.material.map.image.getContext().text,'−8.4');
  const pinned=sprite.position.clone();
  final.update({...health,position:{x:42,y:0,z:0}},0);
  assert.deepEqual(sprite.position.toArray(),pinned.toArray());
  final.update({...health,hp:0},.4);
  assert.ok(sprite.position.y>pinned.y);assert.equal(sprite.visible,true);
  final.hit(hit(4));assert.equal(sprite.material.map.image.getContext().text,'−4');
  final.update(health,.8);assert.equal(sprite.visible,false);
  for(const unit of units){unit.dispose();unit.dispose();}
  assert.equal(scene.children.length,0);
});
