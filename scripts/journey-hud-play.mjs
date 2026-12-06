import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {realmJourney} from './realm-journey-rules.mjs';

export async function walkAndStop(play,position,key){
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const points=[await position()];
  await play.page.keyboard.down(key);
  try{for(let i=0;i<3;i++){await play.advance(.16,{read:'shanghai.player'});points.push(await position());}}
  finally{await play.page.keyboard.up(key);}
  for(let i=1;i<points.length;i++)assert.ok(distance(points[i],points[i-1])>.08,'Held movement stalled '+JSON.stringify(points));
  await play.advance(.025,{read:'shanghai.player'});const stop=await position();
  await play.advance(.4,{read:'shanghai.player'});assert.ok(distance(stop,await position())<.004,'Walk continued after release');
  return points;
}

export default async function(play){
  const {page}=play,read='shanghai.player';
  const button=name=>page.getByRole('button',{name,exact:true});
  const tap=async name=>{await button(name).click();await play.advance(.1,{read});};
  const ready=()=>play.waitFor(s=>s.ready&&s.cultivation.active,{read,timeoutMs:180000});
  const desktop={width:1920,height:1080};
  await page.setViewportSize(desktop);
  await page.evaluate(slot=>{
    const url=new URL(location.href);url.searchParams.set('play','cultivation');
    url.searchParams.set('cultivation-slot',slot);history.replaceState(null,'',url);
  },'hud-review-'+randomUUID());
  await play.reload();await ready();
  const root=page.locator('#cultivation');
  async function layout(hud){
    const boxes=await hud.evaluate(el=>['.journey-status','.nav','.hud-chart',el.id==='cultivation'?'.journey-card':'.street-hud'].map(q=>{
      const r=el.querySelector(q).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];
    }));
    for(const [x,y,r,b] of boxes)assert.ok(x>=0&&y>=0&&r>x&&b>y&&r<=page.viewportSize().width+1&&b<=page.viewportSize().height+1);
    for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))
      assert.ok(a[2]<=b[0]+1||b[2]<=a[0]+1||a[3]<=b[1]+1||b[3]<=a[1]+1,'HUD corners overlap '+JSON.stringify(boxes));
    assert.ok(await hud.locator('.realm-seal img').evaluate(el=>el.complete&&el.naturalWidth>0));
  }
  async function checkProfile(dialog){
    const profile=dialog.locator('.profile-folio');
    await profile.getByRole('img',{name:'主角全身立绘'}).evaluate(image=>image.decode());
    assert.deepEqual(await profile.getByRole('heading').allTextContents(),['境界','修为','详细属性','已装备功法与技法']);
    const [portrait,realm,progress,stats,equipment]=await profile.locator(':scope > *').evaluateAll(children=>
      children.map(el=>el.getBoundingClientRect().toJSON()));
    assert.ok(portrait.right<=realm.left+1 && portrait.right<=progress.left+1);
    assert.ok(equipment.top>=stats.bottom-1);
    if(await page.locator('#game-ui').evaluate(el=>el.clientWidth>650))assert.ok(portrait.right<=stats.left+1);
    else assert.ok(stats.top>=portrait.bottom-1);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    return profile;
  }
  async function screen(){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const [shell,canvas,ui]=await page.evaluate(()=>['#app-shell','#app','#game-ui'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()));
    assert.ok(Math.abs(shell.width/shell.height-16/9)<.003);
    for(const box of [canvas,ui])for(const key of ['x','y','width','height'])assert.ok(Math.abs(box[key]-shell[key])<1,JSON.stringify({key,shell,canvas,ui}));
  }
  const schoolPosition=async()=>(await play.state(read)).cultivation.position;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  await screen();
  await layout(root);assert.match(await root.locator('.day').innerText(),/第 1 天 · 08:00/);
  assert.equal((await play.state(read)).cultivation.stage,0);
  assert.equal(await page.locator('#cultivation video, #sh-prologue video').count(),0);
  await play.advance(.65,{read,render:true});await play.screenshot('school-opening-1920');
  await tap('人物属性');
  const sheet=root.locator('.modal'),unawakened=await checkProfile(sheet);
  assert.match(await unawakened.locator('.profile-realm strong').innerText(),/未觉醒/);
  assert.match(await unawakened.locator('.profile-progress strong').innerText(),/待引气/);
  assert.match(await unawakened.locator('.profile-equipment').innerText(),/基础招式\s*未习得/);
  await tap('关闭');
  await walkAndStop(play,schoolPosition,'ArrowRight');await walkAndStop(play,schoolPosition,'KeyA');
  const task=root.locator('.task-toggle'),expanded=await task.getAttribute('aria-expanded');
  await task.click();assert.notEqual(await task.getAttribute('aria-expanded'),expanded);await task.click();
  await page.keyboard.down('KeyW');await play.advance(1.95,{read});await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyE');await play.advance(2.2,{read});await page.keyboard.up('KeyE');
  await play.waitFor(s=>s.cultivation.stage===1,{read});
  await play.advance(.5,{read,render:true});await play.reload();await ready();await layout(root);
  assert.match(await root.locator('.xp').innerText(),/0 \/ 100/);
  await play.screenshot('school-hud');
  await tap('人物属性');const profile=await checkProfile(sheet);
  assert.match(await sheet.innerText(),/攻击\s*18/);assert.match(await sheet.innerText(),/防御\s*4/);
  assert.match(await profile.locator('.profile-equipment').innerText(),/基础招式\s*基础剑诀/);
  assert.equal(await profile.locator('progress').getAttribute('max'),'100');
  await play.screenshot('profile');await tap('关闭');
  await tap('技法');await tap('引雷诀');assert.match(await sheet.locator('.collection-detail').innerText(),/雷印/);
  assert.ok(await sheet.locator('.equip-technique').isDisabled());await tap('关闭');
  await tap('物品');await tap('回血药 × 1');assert.match(await sheet.locator('.collection-detail').innerText(),/45 点气血/);
  await tap('回灵药 × 1');assert.match(await sheet.locator('.collection-detail').innerText(),/20 点灵力/);
  await tap('免费休息 · 2 小时');await tap('关闭');
  assert.match(await root.locator('.day').innerText(),/第 1 天 · 10:00/);
  await page.setViewportSize({width:844,height:390});await play.advance(.15,{read});await screen();await layout(root);
  const touch=await page.context().newCDPSession(page);
  try{
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    const stick=root.locator('.game-stick'),rect=await stick.boundingBox();assert.ok(rect);
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    for(const end of ['touchEnd','touchCancel']){
      const start=await schoolPosition();
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+rect.width*.32,y,id:1}]});
      await play.advance(.24,{read});assert.ok(distance(start,await schoolPosition())>.2);
      await touch.send('Input.dispatchTouchEvent',{type:end,touchPoints:[]});
      await play.advance(.03,{read});const stop=await schoolPosition();
      await play.advance(.35,{read});assert.ok(distance(stop,await schoolPosition())<.004);
    }
  }finally{await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});await touch.detach();}
  await tap('人物属性');await checkProfile(sheet);
  await page.setViewportSize({width:390,height:844});await play.advance(.15,{read});await screen();await checkProfile(sheet);
  await sheet.locator('.profile-equipment dd').last().scrollIntoViewIfNeeded();
  assert.ok(await sheet.getByRole('button',{name:'关闭'}).evaluate(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }));
  await tap('关闭');
  await page.setViewportSize(desktop);await play.advance(.1,{read});
  // Import a separate V1 checkpoint made by the canonical rules, with materials and additional techniques.
  const role=realmJourney('river',false,'boss').checkpoints['before-4'];
  await tap('游戏菜单');const file=page.waitForEvent('filechooser');await button('导入修行存档').click();
  await (await file).setFiles({name:'folio-review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(role))});
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:180000}),button('确认载入此角色').click()]);
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
  await ready();await tap('技法');
  if(await button('领取雷系入门两法').isVisible())await tap('领取雷系入门两法');
  await tap('引雷诀');assert.equal((await play.state(read)).cultivation.equipped.basic,'sword');
  await tap('装配基础招式');assert.equal((await play.state(read)).cultivation.equipped.basic,'bolt');
  await tap('落雷');await tap('装配绝技');assert.equal((await play.state(read)).cultivation.equipped.special,'storm');
  await play.screenshot('techniques-1920');await tap('关闭');await play.reload();await ready();
  assert.equal((await play.state(read)).cultivation.equipped.special,'storm');
  await tap('物品');await sheet.locator('[data-entry="core"]').click();assert.match(await sheet.locator('.collection-detail').innerText(),/稳定灵核[\s\S]*筑基/);
  assert.equal(await button('免费休息 · 2 小时').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(236, 231, 216)');
  await play.screenshot('inventory-1920');await tap('关闭');
  return {school:true,profile:true,techniques:true,inventory:true,landscape:true,keyboardAndTouchRelease:true};
}
