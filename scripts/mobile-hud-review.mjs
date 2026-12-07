import assert from 'node:assert/strict';
import {enterSchoolReview} from './school-review-entry.mjs';

export default async function(play) {
  const page = play.page;
  const read = 'shanghai.player';
  const state = async () => (await play.state(read)).cultivation;
  const ready = () => play.waitFor(s => s.ready && s.cultivation.active, {read, timeoutMs:100000});
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:true, maxTouchPoints:5});
  const root = page.locator('#cultivation');
  const points = new Map();

  async function contact(type, id, position) {
    if (type === 'touchEnd') points.delete(id);
    else points.set(id, {id,...position});
    await cdp.send('Input.dispatchTouchEvent', {type, touchPoints:[...points.values()]});
  }
  async function center(locator) {
    const box = await locator.boundingBox();
    assert.ok(box, 'Control must be visible');
    return {x:box.x+box.width/2,y:box.y+box.height/2};
  }
  async function tap(locator) {
    await contact('touchStart', 1, await center(locator));
    await contact('touchEnd', 1);
  }
  async function walkToMarker() {
    const stick = root.locator('.game-stick');
    const origin = await center(stick);
    const {position:[x,z]} = await state();
    const distance = Math.hypot(x,z+3);
    if (distance < .6) return;
    await contact('touchStart',1,origin);
    await contact('touchMove',1,{x:origin.x-42*x/distance,y:origin.y-42*(z+3)/distance});
    await play.advance(distance/3.4);
    await contact('touchEnd',1);
    assert.ok((await state()).goal < 1.5,'Joystick reached the training marker');
  }
  async function checkControls() {
    const errors = await root.evaluate(hud => {
      const targets = [...hud.querySelectorAll('.orb,.nav button,.game-stick,.task-toggle')].filter(el => el.getClientRects().length);
      return targets.filter(el => {
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        return rect.width < 44 || rect.height < 44 || rect.x < 0 || rect.y < 0 ||
          rect.right > innerWidth || rect.bottom > innerHeight || !el.contains(hit);
      }).map(el => el.textContent.trim() || el.getAttribute('aria-label'));
    });
    const hasRoom = await root.locator('.journey-status').evaluate(status => {
      const frame = status.getBoundingClientRect();
      const stage = status.querySelector('.stage');
      const title = stage.getBoundingClientRect();
      const mana = status.querySelector('.mp').getBoundingClientRect();
      return title.height <= parseFloat(getComputedStyle(stage).lineHeight) + 1 &&
        mana.bottom <= frame.bottom && title.right <= frame.right &&
        title.top >= status.querySelector('.day').getBoundingClientRect().bottom-.5;
    });
    assert.ok(hasRoom,'Realm title and both gauges fit the status panel');
    assert.deepEqual(errors,[], 'All visible touch targets must fit and receive input');
  }

  try {
    await page.setViewportSize({width:844,height:390});
    await enterSchoolReview(play);
    await ready();

    await play.advance(.2);
    await checkControls();
    await play.screenshot('landscape-exploration');

    const stick = root.locator('.game-stick');
    await contact('touchStart',1,await center(stick));
    const before = (await state()).orbit;
    await contact('touchStart',2,{x:440,y:185});
    await contact('touchMove',2,{x:482,y:185});
    assert.ok(Math.abs((await state()).orbit-before)>.1,'Second thumb rotated the camera');
    await contact('touchMove',2,{x:440,y:185});
    assert.equal(await stick.getAttribute('data-held'),'','Joystick retains first thumb while turning');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    points.clear();

    await walkToMarker();
    const interact = root.locator('.touch-interact');
    await contact('touchStart',1,await center(interact));
    await play.advance(.8);
    assert.ok(await root.locator('.hold i').evaluate(el => parseInt(el.style.width)>20));
    await play.screenshot('hold-to-awaken');
    await play.advance(1.5);
    await contact('touchEnd',1);
    await play.waitFor(s=>s.cultivation.stage===1,{read});
    await tap(root.locator('[data-code=KeyJ]'));
    await tap(root.locator('[data-code=KeyK]'));
    await play.waitFor(s=>s.cultivation.flags.attackLesson&&s.cultivation.flags.dodgeLesson,{read});
    await walkToMarker();
    const sparring = root.getByRole('button',{name:'开始护具对练',exact:true});
    if (!await sparring.isVisible()) await tap(root.locator('.task-toggle'));
    await sparring.scrollIntoViewIfNeeded();
    await tap(sparring);
    await tap(page.locator('[data-encounter-action="commit"]'));
    await play.waitFor(s=>!!s.cultivation.battle,{read});
    await checkControls();
    await play.screenshot('landscape-combat');

    await page.setViewportSize({width:390,height:844});
    await play.advance(.2);
    await checkControls();
    await play.screenshot('portrait-combat');
    await page.setViewportSize({width:320,height:568});
    await checkControls();
    await page.setViewportSize({width:390,height:844});
    assert.ok(await root.locator('[data-code=KeyQ]').isHidden(),'Duel only offers permitted skills');
    await tap(root.locator('[data-code=KeyK]'));
    assert.ok((await state()).battle.cooldowns.dodge>0,'Tapping the dodge starts its cooldown');
    await contact('touchStart',1,await center(stick));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    points.clear();
    assert.equal(await stick.getAttribute('data-held'),null,'Cancel releases the stick');

    await play.reload();
    await ready();
    assert.equal((await state()).stage,1);
    await checkControls();
    await tap(root.locator('.task-toggle'));
    assert.equal(await root.locator('.task-toggle').getAttribute('aria-expanded'),'true');
    await play.screenshot('portrait-task');
    await tap(root.getByRole('button',{name:'游戏菜单'}));
    await tap(root.getByRole('button',{name:'功法',exact:true}));
    await root.getByRole('heading',{name:'功法与配招'}).waitFor();
    await play.screenshot('portrait-skills');
    await tap(root.getByRole('button',{name:'关闭',exact:true}));
    await tap(root.getByRole('button',{name:'接驳地图'}));
    await tap(root.getByRole('button',{name:'打开上海全城线路'}));
    const search = page.getByRole('searchbox',{name:'搜索站点'});
    await search.fill('七街中学');
    assert.equal(await page.getByRole('button',{name:'乘车到站'}).isEnabled(),true);
    await play.screenshot('portrait-city-map');
    await tap(page.getByRole('button',{name:'合上线路图'}));
    await tap(root.getByRole('button',{name:'关闭',exact:true}));
    return {landscape:true,portrait:true,multiTouch:true,awakening:true,combat:true,panels:true};
  } finally {
    await cdp.detach();
  }
}
