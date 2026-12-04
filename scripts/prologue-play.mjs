export default async function(play){
 const page=play.page,read='shanghai.player',state=async()=>(await play.state(read)).prologue;
 const wait=(fn,timeoutMs=30000)=>play.waitFor(s=>s?.prologue&&fn(s.prologue),{read,timeoutMs});
 const snap=async name=>{await page.waitForTimeout(350);await play.screenshot(name);};
 const click=t=>page.getByRole('button',{name:t,exact:true}).click();
 const press=k=>page.keyboard.press(k);
 async function walk(){await page.keyboard.down('KeyW');try{await wait(s=>s.goal!==null&&s.goal<1.5,40000);}finally{await page.keyboard.up('KeyW');}}
 const cue=(phase,ai)=>wait(s=>s.phase===phase&&s.ai===ai);
 async function counter(phase,right=false){
  const before=await state();
  await cue(phase,'plant');
  const side=right?'KeyD':'KeyA';await page.keyboard.down(side);await press('KeyK');await page.keyboard.up(side);
  await cue(phase,'recover');await press('KeyJ');
  await wait(s=>s.counters>before.counters,6000);
 }
 let movie,first;
 await play.step('觉醒前夜 · 完播交接',async()=>{
 await play.waitFor(s=>s?.ready&&s.mode==='home',{read,timeoutMs:120000});
 await click('上海篇 · 觉醒前夜');await wait(s=>s.phase==='film');
 const video=page.locator('#sh-prologue video');await video.evaluate(async e=>{e.muted=true;await e.play();});
 await page.waitForFunction(()=>document.querySelector('#sh-prologue video')?.currentTime>1,{},{timeout:35000});
 movie=await video.evaluate(e=>({width:e.videoWidth,height:e.videoHeight,duration:e.duration}));await snap('01-river-opening');
 await video.evaluate(e=>{e.playbackRate=4;});await wait(s=>s.phase==='arrival'&&s.received&&s.film==='ended',150000);
 });
 await play.step('体育馆 · 报到与引气',async()=>{
 await snap('02-school');await walk();await press('KeyE');await wait(s=>s.phase==='breath');
 await page.keyboard.down('Space');await wait(s=>s.charge>=1.08);await snap('03-awakening');await page.keyboard.up('Space');await wait(s=>s.awake&&s.phase==='practice');await press('KeyJ');await page.getByText(/纸带晃了晃/).waitFor();if((await state()).cut)throw Error('轻斩切断了纸带');await page.waitForTimeout(650);await page.keyboard.down('KeyJ');await wait(s=>s.cut);await page.keyboard.up('KeyJ');await snap('03-paper-cut');
 });
 await play.step('首次对练与复赛 · 两种结果',async()=>{
 await press('KeyE');await cue('duel','gather');await press('KeyK');await play.screenshot('04-lin-draw');
 await wait(s=>s.score[1]===1);await counter('duel');await counter('duel',true);
 await wait(s=>s.phase==='result');first=await state();if(first.duel!=='胜'||first.counters!==2||first.impacts!==1||first.avoided!==2)throw Error('学校时机判定 '+JSON.stringify(first));
 await snap('05-score');if(first.schoolLog.edgeHits!==0||first.schoolLog.plainHits!==2)throw Error('普通斩修行记录错误');await press('KeyI');await wait(s=>s.phase==='ledger');await click('找林澈复练');await wait(s=>s.phase==='result'&&s.score[1]===2,60000);if((await state()).duel!=='胜')throw Error('复练覆盖首次成绩');await press('KeyE');
 });
 await play.step('滨江渡口 · 击退江兽',async()=>{
 await click('等到放学  E');await wait(s=>s.phase==='dismissal');await press('KeyE');await wait(s=>s.phase==='dock'&&s.market==='open');await walk();await press('KeyE');await wait(s=>s.phase==='brief');await press('KeyE');await wait(s=>s.phase==='beast');await cue('beast','gather');await play.screenshot('06-beast-brace');await wait(s=>s.hp===2);
 await counter('beast');await counter('beast',true);await counter('beast');await wait(s=>s.phase==='rescue');await press('KeyE');await wait(s=>s.phase==='safe'&&s.dock==='done');const dock=await state();if(dock.dockLog.plainHits!==3||dock.dockLog.edgeHits!==0||dock.firstEdge!==null||dock.hp!==2||dock.counters!==3||dock.avoided!==3)throw Error('渡口时机判定 '+JSON.stringify(dock));await snap('07-ferry-safe');await press('KeyE');
 });
 await play.step('旧市留痕 · 到场领取',async()=>{
 await click('旧市留痕 · 去夜市');await wait(s=>s.phase==='market');await press('KeyE');if((await state()).market!=='accepted')throw Error('远处签到');await walk();await snap('08-old-market');await press('KeyE');await wait(s=>s.market==='signed');await press('KeyE');await wait(s=>s.shards===1&&s.market==='done');await press('KeyE');await wait(s=>s.phase==='ledger');await snap('09-local-ledger');
 });
 await play.step('检查重领、重播和续玩',async()=>{
 await click('旧市留痕 · 已领取');await walk();await press('KeyE');await wait(s=>s.phase==='ledger'&&s.shards===1);await click('重看前夜');await wait(s=>s.phase==='film');await click('返回界印');await wait(s=>s.phase==='ledger'&&s.shards===1);
 await click('离开序章');await click('上海篇 · 觉醒前夜');await wait(s=>s.phase==='market'&&s.shards===1&&s.dock==='done');});return {movie,first:first.score,final:await state()};
}
