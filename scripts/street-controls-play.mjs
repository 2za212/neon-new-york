import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve} from '../shanghai/cultivation-state.js';
import {realmJourney} from './realm-journey-rules.mjs';
import {walkAndStop} from './journey-hud-play.mjs';

export default async function testStreet(play){
  const {page}=play,read='shanghai.player';
  const button=name=>page.getByRole('button',{name,exact:true});
  const advance=(duration=.1)=>play.advance(duration,{read});
  const tap=async name=>{await button(name).click();await advance();};
  const state=()=>play.state(read);
  const position=async()=>{const [x,,z]=(await state()).position;return [x,z];};
  let role=realmJourney('river',false,'boss').checkpoints['before-4'];
  role=evolve(role,{type:'claimLightning',tx:'street-review-learn'});
  role=evolve(role,{type:'equip',id:'bolt',tx:'street-review-equip'});
  const slot='street-controls-'+randomUUID();
  await page.evaluate(({slot,role})=>{
    const url=new URL(location.href);
    url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
    history.replaceState(null,'',url);
    localStorage.setItem('shanghai.cultivation.v1.'+slot,JSON.stringify(role));
  },{slot,role});
  await play.reload();
  await play.waitFor(s=>s.ready&&s.cultivation.active,{read,timeoutMs:180000});
  await tap('探索');await tap('打开上海全城线路');
  const choices=page.getByRole('combobox',{name:'目的地'});
  await choices.selectOption('school');await tap('乘车到站');
  await play.waitFor(s=>s.ready&&s.cityAssets==='ready'&&s.city?.target==='school',{read,timeoutMs:180000});
  const street=page.locator('#city-journey'),dialog=street.locator('article');
  assert.equal(await street.locator('.street-route').isVisible(),false);
  const forward=await walkAndStop(play,position,'ArrowUp');
  const back=await walkAndStop(play,position,'KeyS');
  assert.ok(forward[0].every((n,i)=>Math.abs(n-back.at(-1)[i])<.25),'Opposite keys return near the same position');
  await page.keyboard.down('KeyW');
  try{
    await advance(.15);await tap('物品');await tap('关闭');const stop=await position();
    await page.keyboard.down('KeyW');await advance(.25);assert.deepEqual(await position(),stop,'Held key repeat restarted walking after closing the bag');
  }finally{await page.keyboard.up('KeyW');}
  await walkAndStop(play,position,'KeyW');
  await tap('技法');assert.match(await dialog.locator('.collection-detail').innerText(),/引雷诀/);
  await tap('基础剑诀');await tap('装配基础招式');
  assert.equal((await state()).cultivation.equipped.basic,'sword');
  await play.screenshot('street-techniques');await tap('关闭');
  await tap('物品');await tap('回血药 × 3');
  assert.match(await dialog.locator('.collection-detail').innerText(),/45 点气血/);
  await play.screenshot('street-inventory');await tap('关闭');
  return {keyboard:true,released:true,noMovementAfterClosingBag:true,equip:true,inventory:true};
}
