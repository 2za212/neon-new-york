import fs from 'node:fs/promises';
import {recordPlay} from './record-play.mjs';
import residence from './residence-review.mjs';
import street from './street-walk.mjs';
export default async function(play){
 const page=play.page, read='shanghai.player', actor=()=>play.state(read);
 const state=async()=>(await actor()).prologue;
 const until=(fn,ms=35000)=>play.waitFor(s=>s?.prologue&&fn(s.prologue),{read,timeoutMs:ms});
 const click=label=>page.getByRole('button',{name:label,exact:true}).click();
 const key=code=>page.keyboard.press(code),enter=()=>key('KeyE');
 const shot=async name=>{await page.waitForTimeout(420);await play.screenshot(name);};
 async function approach(){await page.keyboard.down('KeyW');try{await until(s=>s.goal!==null&&s.goal<1.46);}finally{await page.keyboard.up('KeyW');}}
 async function exchange(phase){
  let dodges=0,last='';
  for(const since=Date.now();Date.now()-since<90000;){
   const s=await state();if(s.phase!==phase)return;
   if(s.ai==='plant'&&last!=='plant'){
    const side=(dodges++%2)?'KeyD':'KeyA';
    await page.keyboard.down(side);await key('KeyK');await page.keyboard.up(side);
   }
   if(s.ai==='recover'||s.ai==='stagger')await key('KeyJ');
   last=s.ai;await page.waitForTimeout(38);
  }
  throw Error('对战未结算 '+phase);
 }
 await page.addInitScript(()=>{const u=new URL(location.href);u.searchParams.set('play','home');history.replaceState(null,'',u);});
 await play.reload();
 await play.waitFor(s=>s?.ready&&s.mode==='home',{read,timeoutMs:140000});
 const finish=await recordPlay(page,'七街至渡口全程');let filmStart=0,walk,ending;
 try{
  await residence(play,{continueTour:true});walk=await street(play,{fromStreet:true});
  await play.step('从街区打开上海序章，完整播放前夜',async()=>{
   await click('上海篇 · 觉醒前夜');await until(s=>s.phase==='film');
   const video=page.locator('#sh-prologue video');
   await video.evaluate(async e=>{await e.play();});
   await page.waitForFunction(()=>document.querySelector('#sh-prologue video')?.currentTime>.4);
   filmStart=await video.evaluate(e=>Date.now()/1000-e.currentTime);
   await until(s=>s.phase==='arrival'&&s.film==='ended',90000);await shot('school-arrival');
  });
  await play.step('学校觉醒，进剑道副本与林澈对练',async()=>{
   await approach();await enter();await until(s=>s.phase==='breath');
   await page.keyboard.down('Space');await until(s=>s.charge>=1.06);await page.keyboard.up('Space');await until(s=>s.phase==='practice');
   await key('KeyJ');await page.waitForTimeout(750);await page.keyboard.down('KeyJ');await until(s=>s.cut);await page.keyboard.up('KeyJ');
   await enter();await until(s=>s.instance==='duel');await play.screenshot('duel-ring');await exchange('duel');
   await until(s=>s.phase==='result');await shot('duel-score');await enter();await until(s=>s.phase==='dismissal');
  });
  await play.step('七街候车亭问阿琴，到渡口查看停航',async()=>{
   await click('在旧市问问候车的人');await approach();await shot('market-passenger');
   await click('问问她在等什么');await until(s=>s.errand==='inquiry');await enter();await until(s=>s.market==='signed');
   await enter();await until(s=>s.shards===1);await click('搭下一班接驳去渡口');
   await until(s=>s.phase==='dock');await approach();await shot('ferry-platform');await enter();await until(s=>s.phase==='brief');
  });
  await play.step('进泊位副本击退江兽，救人并完成复航',async()=>{
   for(let attempt=0;attempt<3;attempt++){
    await enter();await until(s=>s.instance==='beast');await play.screenshot('river-beast-'+(attempt+1));await exchange('beast');
    if((await state()).phase==='rescue')break;
    await until(s=>s.phase==='retry');
   }
   await until(s=>s.phase==='rescue');await enter();await until(s=>s.phase==='safe'&&s.dock==='done');await shot('ferry-cleared');
   await click('向值班员确认旧船票');await until(s=>s.errand==='deliver');await enter();await approach();await enter();
   await until(s=>s.errand==='delivered');await shot('message-delivered');ending=await state();
  });
 }finally{
  const video=await finish();await fs.writeFile('artifacts/cultivation/walkable-take.json',JSON.stringify({video,filmStart,walk,ending}));
 }
 await play.reload();await play.waitFor(s=>s?.ready&&s.mode==='home',{read,timeoutMs:140000});
 await click('上海篇 · 觉醒前夜');await until(s=>s.errand==='delivered'&&s.dock==='done'&&s.shards===1);await shot('reloaded-ledger');
 return {streetMetres:walk.walkedMetres,passed:walk.waypoints,school:ending.duel,beast:ending.dock,errand:ending.errand,reload:true};
}
