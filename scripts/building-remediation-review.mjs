import assert from 'node:assert/strict';
import streetWalk from './street-walk.mjs';

const originalViews = ['bend','market','lane','quay','workshop','repair','repair-wide','repair-district'];
const reviewViews = ['repair-bench','tower-textile','tower-dispatch','east-tower-works','crew-housing',
  'west-gallery','east-terraces','inland-street','repair-lane','fish-shop','radio-shop','dye-plant','cold-depot',
  'north-cold-depot'];
const read = 'shanghai.player';

function frame() {
  return {at:performance.now(),id:document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0};
}

export default async function(play) {
  const page=play.page;
  const lookout=page.getByLabel('城市观景点');
  await play.waitFor(state=>state.ready,{read,timeoutMs:120000});
  await page.locator('[data-act=view]').click();
  const performance=[];
  for(const id of [...originalViews,...reviewViews]){
    const [label]=await lookout.selectOption(id);
    assert.equal(label,id);
    await play.advance(.3);
    const first=await page.evaluate(frame);
    const minimum=first.id+(originalViews.includes(id)?60:12);
    await page.waitForFunction(target=>(document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0)>=target,minimum,{timeout:30000});
    const last=await page.evaluate(frame);
    const details=(await play.state(read)).cityDetails;
    if(reviewViews.includes(id)) assert.ok(details.active>0,`No near building details loaded at ${id}`);
    performance.push({id,fps:(last.id-first.id)*1000/(last.at-first.at),details});
    await play.screenshot(id);
  }
  await lookout.selectOption('market');
  await page.locator('[data-act=walk]').click();
  await page.locator('[data-act=camera]').click();
  await play.keyboard.press('KeyW');
  await play.advance(.3);
  await play.screenshot('character-eye-market');
  await play.reload();
  await play.waitFor(state=>state.ready,{read,timeoutMs:120000});
  const walking=await streetWalk(play);
  return {points:[...originalViews,...reviewViews],performance,walking,tiles:(await play.state(read)).tiles};
}
