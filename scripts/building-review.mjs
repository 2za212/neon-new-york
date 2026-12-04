export default async function(play){
 const p=play.page,read='shanghai.player';const entry=new URL(p.url());entry.searchParams.set('play','free');await p.evaluate(href=>history.replaceState(null,'',href),entry.href);await play.reload();await play.waitFor(s=>s.ready,{read,timeoutMs:120000});
 await p.locator('[data-act=view]').click();const performance=[];const points=['market','c07-eye','s08-eye','h01-eye','n06-eye','k01-eye','AUX-0013-door','repair-wide'];
 for(const id of points){await p.getByLabel('城市观景点').selectOption(id);await play.advance(.3);const first=await p.evaluate(()=>({at:performance.now(),frame:document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0}));await p.waitForFunction(frame=>(document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0)>=frame+60,first.frame,{timeout:30000});const last=await p.evaluate(()=>({at:performance.now(),frame:document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0}));performance.push({id,fps:(last.frame-first.frame)*1000/(last.at-first.at),details:(await play.state(read)).cityDetails});await play.screenshot(id);}
 await p.getByLabel('城市观景点').selectOption('market');await p.locator('[data-act=walk]').click();await p.locator('[data-act=camera]').click();const before=(await play.state(read)).position;
 let moved=false;
 for(const key of ['KeyW','KeyD','KeyS','KeyA']){
  await p.keyboard.down(key);await play.advance(.3);await p.keyboard.up(key);
  const after=(await play.state(read)).position;
  if(Math.hypot(after[0]-before[0],after[2]-before[2])>.04){moved=true;break;}
 }
 if(!moved)throw Error('Market movement did not change the player position');
 await play.screenshot('character-eye-market');
 await play.reload();await play.waitFor(s=>s.ready,{read,timeoutMs:120000});return {points,performance,tiles:(await play.state(read)).tiles};
}
