import test from 'node:test';
import assert from 'node:assert/strict';
import {createArtLoadout,slotForKey} from '../combat-skills/loadout.js';
import {skillBindings} from '../combat-skills/runtime.js';

function store(value=null){
  return {getItem(){return value;},setItem(key,next){value=next;}};
}
test('all ten arts share four slots and weapon forms follow the equipped weapon',()=>{
  const bag=createArtLoadout(skillBindings,store());
  assert.equal(bag.catalogue.size,10);
  assert.deepEqual(bag.slots,['form-1','form-2','rift','thunder']);
  assert.equal(bag.title(bag.skillAt(0)),'破冰');
  bag.setWeapon('rapier');
  assert.equal(bag.title(bag.skillAt(0)),'水剑气');
  for(const id of bag.catalogue.keys()){
    bag.assign(3,id);
    assert.equal(bag.skillAt(3).id,id);
    assert.equal(new Set(bag.slots).size,4);
  }
});
test('moving a carried skill swaps slots; empty slots persist and corrupted saves recover',()=>{
  const db=store();
  const bag=createArtLoadout(skillBindings,db);
  bag.assign(0,'thunder');
  assert.deepEqual(bag.slots,['thunder','form-2','rift','form-1']);
  bag.assign(1,null);
  assert.equal(bag.assign(5,'palm'),false);
  assert.equal(bag.assign(1,'missing-skill'),false);
  assert.deepEqual(createArtLoadout(skillBindings,db).slots,bag.slots);
  assert.deepEqual(createArtLoadout(skillBindings,store('["palm","palm","removed",null]')).slots,['palm',null,null,null]);
  assert.deepEqual(createArtLoadout(skillBindings,store('{bad')).slots,['form-1','form-2','rift','thunder']);
});
test('all gameplay shortcuts resolve exclusively to four equipped slots',()=>{
  for(const [i,alias] of ['KeyQ','KeyE','KeyR'].entries()) assert.equal(slotForKey(alias),i);
  for(let i=1;i<=4;i++){
    assert.equal(slotForKey('Digit'+i),i-1);
    assert.equal(slotForKey('Numpad'+i),i-1);
  }
  for(const key of ['Digit5','Digit6','Digit7','Digit0','KeyJ'])assert.equal(slotForKey(key),-1);
});
