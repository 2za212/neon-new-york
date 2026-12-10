import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getCaveWave, getCaveEnemyDefinition} from './memory-cave-encounters.js';
import {createEnemyAgent} from './ai.js';

test('cave trial waves come from both sides and sentries are separate from the shore group', () => {
  for (const [index, expected] of [3,4,5].entries()) {
    const batch=getCaveWave('rats-'+(index+1));
    assert.equal(batch.length,expected);
    assert.ok(batch.some(b=>b.position.x<0)&&batch.some(b=>b.position.x>0));
    assert.ok(batch.every(b=>b.role==='rat'&&b.id==='CyberRat'));
  }
  assert.ok(getCaveWave('ranged').every(b=>b.role==='ranged'&&b.position.y>1));
  assert.deepEqual(getCaveWave('shore').map(b=>b.id),['CyberRat','Patrol','CyberRat']);
});

function shoot({sidestep=false,jump=false}={}){
  const spawn=getCaveWave('ranged')[0],position={...spawn.position};
  const player={position:{x:position.x+8,y:.1,z:position.z},hp:100};
  const damage=[];
  const agent=createEnemyAgent({definition:getCaveEnemyDefinition(spawn.id,spawn.role),
    position,player,events:e=>{if(e.type==='damage')damage.push(e);}});
  agent.alertToTarget();
  const step=n=>{for(let i=0;i<n;i++)agent.update(1/60);};
  step(74);
  const flight=agent.getState();
  assert.equal(flight.state,'Active');
  assert.ok(flight.projectile.travel>0&&flight.projectile.slope<0);
  assert.equal(damage.length,0);
  if(sidestep)player.position.z+=1.3;
  if(jump)player.position.y+=1.1;
  step(80);
  assert.deepEqual(position,spawn.position);
  return damage.map(e=>e.amount);
}
test('a single side-platform bolt travels across a height difference and can be dodged after launch',()=>{
  assert.deepEqual(shoot(),[4]);
  assert.deepEqual(shoot({sidestep:true}),[]);
  assert.deepEqual(shoot({jump:true}),[]);
});
