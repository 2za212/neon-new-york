import {expect,it} from 'vitest';
import {World} from '@forgeax/engine/ecs';
import {installShanghai} from '../session.ts';
it('tracks travel, position, seven distinct casts, damage and one victory per encounter',()=>{
  const world=new World();
  const game=installShanghai(world);
  game.travel('home');game.position(-2,3,5);
  expect(game.inspect()).toMatchObject({area:'home',position:[-2,3,5]});
  game.travel('street');game.travel('sky');game.reset(100,96);
  for(const id of ['rift','flare','fist','gravity','palm','sword','thunder'])game.cast(id);
  game.hurtPlayer(17);game.hitEnemy(99);game.hitEnemy(1);
  expect(game.inspect()).toMatchObject({area:'sky',skillMask:127,casts:7,playerHP:83,npcHP:0,victories:1});
  game.reset(100,96);game.travel('home');
  expect(game.inspect()).toMatchObject({area:'home',victories:1,npcHP:96,playerHP:100});
  game.dispose();
});
