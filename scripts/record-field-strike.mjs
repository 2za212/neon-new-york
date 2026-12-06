import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

// Collect the owner's presented frames without waiting for a screenshot mid-strike.
// Both the compositor and the read projection timestamps use the browser epoch.
export async function recordFieldStrike(page,approach,directory) {
  const cdp=await page.context().newCDPSession(page);
  const frames=[];
  cdp.on('Page.screencastFrame',event=>{
    cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
    frames.push({wall:event.metadata.timestamp*1000,data:event.data});
    if(frames.length>100)frames.shift();
  });
  let trace;
  try {
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:91,maxWidth:1280,maxHeight:720,everyNthFrame:1});
    await approach();
    // Run the read callback beside rendering. Only a real Playwright key press
    // starts the action. The projection never receives a command from this test.
    await page.evaluate(async()=>{
      const samples=[],input=[],wall=()=>performance.timeOrigin+performance.now();
      const key=e=>{if(e.code==='KeyJ')input.push({type:e.type,wall:wall(),repeat:e.repeat});};
      window.addEventListener('keydown',key,true);window.addEventListener('keyup',key,true);
      let active=true,frame;
      window.__schoolStrikeObservation=()=>{
        active=false;cancelAnimationFrame(frame);
        window.removeEventListener('keydown',key,true);window.removeEventListener('keyup',key,true);
        delete window.__schoolStrikeObservation;
        return {samples,input};
      };
      async function sample(){
          const s=await globalThis.__forgeaxGameInspection.read('shanghai.player'),c=s.cultivation,b=c.battle;
          if(!active||!b)return;
          const p=b.player,a=p.action;
          samples.push({wall:wall(),time:b.time,orbit:c.orbit,hp:p.hp,position:[p.x,p.z],yaw:p.yaw,
            action:a?{type:a.type,timer:p.timer,at:a.at,end:a.end,done:a.done}:null,
            hits:b.hits,enemies:b.enemies.map(e=>({kind:e.kind,hp:e.hp,x:e.x,z:e.z,phase:e.phase}))});
          frame=requestAnimationFrame(sample);
      }
      // Caller cannot press J until the listeners and the baseline sample exist.
      await sample();
    });
    try{
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(800);
    }finally{trace=await page.evaluate(()=>window.__schoolStrikeObservation());}
  }finally{
    await cdp.send('Page.stopScreencast').catch(()=>{});await cdp.detach();
  }
  const before=trace.samples[0].enemies.map(e=>e.hp);
  const attacks=trace.samples.filter(s=>s.action?.type==='sword');
  const impact=attacks.find(s=>s.action.done&&s.hits.includes('sword')&&s.enemies.some((e,i)=>e.hp<before[i]));
  const after=trace.samples.at(-1).enemies.map(e=>e.hp);
  await writeFile(new URL('single-j-trace.json',directory),JSON.stringify({before,after,...trace,
    frameTimes:frames.map(f=>f.wall)},null,2));
  assert.deepEqual(trace.input.map(e=>e.type),['keydown','keyup']);
  assert.ok(trace.input.every(e=>!e.repeat));
  assert.ok(impact,'One press must damage a visible enemy');
  assert.ok(after.every(hp=>hp>0),'Keep both enemies alive for the whole demonstrated strike');
  assert.deepEqual(after,impact.enemies.map(e=>e.hp),'Only the recorded strike may change enemy HP');
  const paired=frames.map(frame=>{
    const sample=trace.samples.reduce((best,s)=>Math.abs(s.wall-frame.wall)<Math.abs(best.wall-frame.wall)?s:best);
    return {frame,sample,offset:Math.abs(frame.wall-sample.wall)};
  }).filter(p=>p.offset<55&&p.sample.action?.type==='sword');
  const selections=[
    ['windup',p=>!p.sample.action.done,p=>Math.abs(p.sample.action.timer-.08)],
    ['impact',p=>p.sample.action.done&&p.sample.hits.includes('sword'),p=>Math.abs(p.sample.wall-impact.wall-18)],
    ['recovery',p=>p.sample.action.done&&p.sample.action.timer>p.sample.action.at+.10,
      p=>Math.abs(p.sample.action.timer-(p.sample.action.end-.085))]
  ];
  const photos=[];
  for(const [phase,accept,rank] of selections){
    const chosen=paired.filter(p=>accept(p)&&(!photos.length||p.frame.wall>photos.at(-1).frameWall))
      .sort((a,b)=>rank(a)-rank(b))[0];
    assert.ok(chosen,'No presented compositor frame for '+phase);
    // Lossless PNG container for delivery. Decode the original browser JPEG without cropping or annotations.
    const encoded=await page.evaluate(async data=>{
      const blob=await (await fetch('data:image/jpeg;base64,'+data)).blob();
      const bitmap=await createImageBitmap(blob);
      const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
      canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();return canvas.toDataURL('image/png').split(',')[1];
    },chosen.frame.data);
    const name='single-j-'+phase+'.png';
    await writeFile(new URL(name,directory),Buffer.from(encoded,'base64'));
    photos.push({name,frameWall:chosen.frame.wall,sample:chosen.sample,offsetMs:chosen.offset});
  }
  await writeFile(new URL('single-j-frames.json',directory),JSON.stringify({source:'owner compositor screencast',
    before,after,press:trace.input,photos},null,2));
  return {before,after,photos:photos.map(p=>p.name)};
}
