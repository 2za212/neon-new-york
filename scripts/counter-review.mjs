import {recordPlay} from './record-play.mjs';
export default async function(play){
 const page=play.page,read='shanghai.player';
 const wait=(fn,ms=30000)=>play.waitFor(s=>s?.ready&&fn(s.prologue),{read,timeoutMs:ms});
 const state=async()=>(await play.state(read)).prologue;
 const tap=k=>page.keyboard.press(k);
 await page.addInitScript(()=>{const u=new URL(location.href);u.searchParams.set('play','home');history.replaceState(null,'',u);});
 await play.reload();await wait(()=>true,130000);
 await page.evaluate(()=>localStorage.setItem('shanghai.prologue.v1',JSON.stringify({received:true,awake:true,cut:true})));
 await page.locator('[data-act=chapter]').click();await wait(s=>s.phase==='practice');
 const finish=await recordPlay(page,'侧闪反击双战');
 const results={};
 async function fight(phase){
  await wait(s=>s.instance===phase);
  let cycle=0,dodgeAt=0,queued=false,capturedCue=false,capturedWind=false;
  for(const start=Date.now();Date.now()-start<90000;){
   const s=await state();if(s.phase!==phase)break;
   if(s.ai==='gather'){
    dodgeAt=0;queued=false;
    if(!capturedWind){await play.screenshot(phase+'-windup');capturedWind=true;}
   }
   const trigger=phase==='duel'?s.ai==='plant'&&s.tell>.68:s.ai==='strike'&&s.tell>.06;
   if(trigger&&!dodgeAt){
    const side=(cycle++%2)?'KeyD':'KeyA';await page.keyboard.down(side);await tap('KeyK');await page.keyboard.up(side);dodgeAt=Date.now();
   }
   if(dodgeAt&&!queued&&s.evadeRemaining>0&&s.evadeRemaining<.16){
    await tap('KeyJ');queued=true;
   }else if(s.ai==='recover'&&s.evadeRemaining===0&&(!queued||Date.now()-dodgeAt>770)){await tap('KeyJ');}
   if(!capturedCue&&s.landedChains>0){await play.screenshot(phase+'-counter');capturedCue=true;}
   await page.waitForTimeout(16);
  }
  const end=await state();if(!end.landedChains||end.phase===phase)throw Error('Buffered counter did not land '+phase+' '+JSON.stringify(end));
  results[phase]={bufferedHits:end.landedChains,counters:end.counters,avoided:end.avoided,phase:end.phase};
 }
 try{
  await play.step('林澈侧闪接剑',async()=>{await tap('KeyE');await fight('duel');await wait(s=>s.phase==='result'&&s.duel==='胜');await play.screenshot('school-score');});
  await tap('KeyE');await wait(s=>s.phase==='dismissal');await tap('KeyE');await wait(s=>s.phase==='dock');
  await page.keyboard.down('KeyW');try{await wait(s=>s.goal<1.4);}finally{await page.keyboard.up('KeyW');}
  await tap('KeyE');await wait(s=>s.phase==='brief');
  await play.step('江兽侧闪接剑',async()=>{await tap('KeyE');await fight('beast');await wait(s=>s.phase==='rescue');await tap('KeyE');await wait(s=>s.dock==='done');await play.screenshot('ferry-clear');});
 }finally{results.video=await finish();}
 await play.reload();await wait(()=>true,120000);await page.locator('[data-act=chapter]').click();await wait(s=>s.dock==='done'&&s.duel==='胜');return results;
}
