import assert from 'node:assert/strict';
import residence from './residence-review.mjs';

export default async function streetPerformance(play) {
  const page = play.page, read = 'shanghai.player';
  const result = {};
  async function measure(name, key) {
    if (key) await page.keyboard.down(key);
    try {
      result[name] = await page.evaluate(() => new Promise((resolve, reject) => {
        const times = [], canvas = document.querySelector('#app');
        let previous = performance.now(), lastFrame = -1;
        const start = previous;
        function completed(event) {
          const detail = event.detail;
          if (detail.presentation !== 'ready' || detail.frameId <= lastFrame ||
              canvas.forgeaxFrameProgress?.completed?.worldIdentity !== detail.worldIdentity) return;
          lastFrame = detail.frameId;
          const now = performance.now();
          times.push(now - previous);
          previous = now;
          if (now - start < 6000) return;
          window.removeEventListener('forgeax:frame-completed', completed, true);
          clearTimeout(timer);
          times.sort((a,b) => a-b);
          resolve({fps: Math.round(times.length*10000/(now-start))/10,
            p95ms: Math.round(times[Math.ceil(times.length*.95)-1]), worstMs: Math.round(times.at(-1)),
            frames: times.length, longFrames: times.filter(t=>t>50).length});
        }
        const timer = setTimeout(() => {
          window.removeEventListener('forgeax:frame-completed', completed, true);
          reject(Error('No completed frame window'));
        },30000);
        window.addEventListener('forgeax:frame-completed', completed, true);
      }));
    } finally {
      if (key) await page.keyboard.up(key);
    }
    console.log(name+' '+JSON.stringify(result[name]));
  }
  await play.waitFor(s => s.ready && s.mode === 'home', {read, timeoutMs:150000});
  const dialog = page.getByRole('dialog',{name:'赛博修仙传上海篇',exact:true});
  await dialog.waitFor();
  await measure('bedroom');
  await dialog.getByRole('button').click();
  await measure('afterGettingUp');
  // Cover the transition too, including asynchronous district uploads during the walk downstairs.
  await page.evaluate(() => {
    let previous = performance.now();
    const groups = {};
    function frame(event) {
      if (event.detail.presentation !== 'ready') return;
      const now = performance.now(), elapsed = now-previous;
      previous = now;
      const outside = document.querySelector('#city-journey');
      const label = outside && !outside.hidden ? 'doorToStreet' : 'downstairs';
      (groups[label] ??= []).push(elapsed);
    }
    window.addEventListener('forgeax:frame-completed', frame, true);
    window.finishStreetCapture = () => {
      window.removeEventListener('forgeax:frame-completed', frame, true);
      return Object.fromEntries(Object.entries(groups).map(([label,frames]) => {
        frames.sort((a,b)=>a-b);
        return [label,{frames:frames.length,p95ms:Math.round(frames[Math.ceil(frames.length*.95)-1]),
          worstMs:Math.round(frames.at(-1)),over250ms:frames.filter(t=>t>250).length}];
      }));
    };
  });
  await residence(play,{continueTour:true});
  await play.waitFor(s => s.ready && s.mode === 'street',{read,timeoutMs:180000});
  await page.waitForTimeout(2400);
  result.transition = await page.evaluate(() => window.finishStreetCapture());
  console.log('transition '+JSON.stringify(result.transition));
  await play.screenshot('doorstep');
  const before = (await play.state(read)).position;
  await measure('streetWalking','KeyW');
  const after = (await play.state(read)).position;
  const walked = Math.hypot(after[0]-before[0],after[2]-before[2]);
  assert.ok(walked > 1,'Street walk did not move');
  await play.screenshot('street-walking');
  return { ...result, walked, tiles:(await play.state(read)).tiles, details:(await play.state(read)).cityDetails };
}
