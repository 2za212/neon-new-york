import assert from 'node:assert/strict';
export default async function(play){
 const page=play.page,read='shanghai.player';
 const url=new URL(page.url());url.searchParams.set('play','free');url.searchParams.set('view','freight-west');
 await page.evaluate(href=>history.replaceState(null,'',href),url.href);await play.reload();
 await play.waitFor(s=>s.ready,{read,timeoutMs:180000});
 const button=k=>page.locator('[data-act='+k+']');
 await button('walk').click();await button('interact').click();await button('camera').click();
 await play.waitFor(s=>s.position[1]>31.8,{read,timeoutMs:15000});
 const start=(await play.state(read)).position;
 await play.screenshot('west-lift-32m');
 await page.keyboard.down('ShiftLeft');await page.keyboard.down('KeyW');
 await play.waitFor(s=>s.position[2]<-202,{read,timeoutMs:60000});
 const middle=(await play.state(read)).position;assert.ok(Math.abs(middle[1]-32)<.13);
 await play.screenshot('freight-deck-midspan');
 await play.waitFor(s=>s.position[2]<-240.3,{read,timeoutMs:60000});
 await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');
 const end=(await play.state(read)).position;assert.ok(Math.abs(end[1]-32)<.13);assert.ok(Math.hypot(end[0]-start[0],end[2]-start[2])>70);
 await button('interact').click();
 await play.waitFor(s=>s.position[1]<2&&s.position[0]>63,{read,timeoutMs:10000});
 await play.screenshot('east-lift-street');
 await play.reload();await play.waitFor(s=>s.ready,{read,timeoutMs:180000});
 return {start,middle,end};
}
