// Record a running preview for visual review. For the project gate use
// scripts/island-complete-play.mjs. Only real key and mouse events drive play.
// node scripts/island-art-reel.mjs 8996 26 clasp
// node scripts/island-art-reel.mjs 8996 26 tide
import {createBrowserCapture} from '@forgeax/engine/devkit';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';

const [port,version,route,mode]=process.argv.slice(2);
const profile=mode==='profile';
if(!/^\d{1,5}$/.test(port??'')||+port<1||+port>65535||
   !/^[a-zA-Z0-9_-]+$/.test(version??'')||!['clasp','tide'].includes(route)){
  throw Error('Usage: node scripts/island-art-reel.mjs <port> <version> <clasp|tide>');
}
const dir='.forgeax/diag/island-art-'+version+'-'+route,folder=dir+'/frames/';
const clash=route==='clasp';
const serverUrl='http://localhost:'+port+'/?play=combat-lab&scene=memory-cave-boss';

// Tap the final combat bus once, before the first keyboard event unlocks
// Web Audio. Leave the original destination and all gain settings intact.
function attachRecorder(){
  const connect=AudioNode.prototype.connect;
  let tap,source,recorder,started;
  const chunks=[];
  function mirror(destination,...rest){
    const result=connect.call(this,destination,...rest);
    if(!tap&&destination===this.context.destination&&
       this instanceof DynamicsCompressorNode&&this.threshold.value===-15){
      tap=this.context.createMediaStreamDestination();
      source=this;
      connect.call(this,tap);
      AudioNode.prototype.connect=connect;
    }
    return result;
  }
  AudioNode.prototype.connect=mirror;
  const clock=()=>(performance.timeOrigin+performance.now())*.001;
  return {
    start(){
      if(!tap)throw Error('No live island audio bus after running into the arena');
      recorder=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:160000});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      started=clock();
      recorder.start();
    },
    async finish(){
      try{
        if(!recorder)return null;
        await new Promise((resolve,reject)=>{
          const guard=setTimeout(()=>reject(Error('Audio recorder did not stop')),6000);
          recorder.onstop=()=>{clearTimeout(guard);resolve();};
          recorder.onerror=e=>{clearTimeout(guard);reject(e.error);};
          recorder.stop();
        });
        const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
        let data='';
        for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return {started,data:btoa(data)};
      }finally{
        if(AudioNode.prototype.connect===mirror)AudioNode.prototype.connect=connect;
        if(tap){
          try{source.disconnect(tap);}catch{}
          for(const track of tap.stream.getTracks())track.stop();
        }
      }
    }
  };
}

async function film(page){
  const cdp=await page.context().newCDPSession(page);
  const frames=[],jobs=[],events=[],errors=[];
  let recording=false,recorder,sampler;
  const host=page.locator('[data-transferred-host]'),bar=host.locator('.enemy[data-spirit=true]');
  const counter=host.locator('.duel-response'),result=host.locator('.enemy[data-result="won"],.enemy[data-result="lost"]');
  const keys=page.keyboard,held=new Set();
  const dirs={'↑':'W','↗':'WD','→':'D','↘':'SD','↓':'S','↙':'SA','←':'A','↖':'WA'};
  const log=label=>{
    const t=Date.now()/1000;
    label=label.replace(/\s+/g,' ').trim();
    events.push({t,label});
    console.log(frames.length?(t-frames[0].t).toFixed(2):'intro',label);
  };
  const press=async code=>{await keys.press(code);log(code);};
  async function steer(direction=''){
    const next=new Set(direction?['ShiftLeft',...Array.from(direction,k=>'Key'+k)]:[]);
    for(const key of held)if(!next.has(key)){await keys.up(key);held.delete(key);}
    for(const key of next)if(!held.has(key)){await keys.down(key);held.add(key);}
  }
  async function cue(pattern,timeout=8500){
    const label=await bar.evaluate(async(el,[source,limit])=>{
      const end=performance.now()+limit,re=new RegExp(source);
      while(!re.test(el.innerText)){
        if(performance.now()>end)throw Error('Missed '+source+' during '+el.innerText);
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
      return el.innerText;
    },[pattern.source,timeout]);
    log(label);
  }
  async function opening(){
    await press('KeyQ');await sleep(1250);await press('KeyE');
    for(let i=0;i<2;i++){
      // Wait for a genuine counter window, not a particular projectile index.
      await counter.evaluate(async el=>{
        const end=performance.now()+14000;
        while(el.hidden){
          if(performance.now()>end)throw Error('No return pearl window');
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
      });
      await page.mouse.click(638,340);log('返心珠 '+(i+1));await sleep(310);
    }
    await cue(/可追击/);await press('KeyR');
    await cue(/镇灵印|引掌入阵/);
    if(clash){
      await press('Digit4');await cue(/可追击/);await press('KeyR');
      await cue(/三叩星阵/);await sleep(390);
      await keys.down('KeyA');
      try{
        await press('ControlLeft');await sleep(1660);
        await press('ControlLeft');await sleep(420);
      }finally{await keys.up('KeyA');}
      await sleep(650);
    }else{
      await cue(/掌印已定/);await keys.down('KeyD');
      try{await press('ControlLeft');await sleep(95);}finally{await keys.up('KeyD');}
      await cue(/锁腕/);await sleep(320);await press('KeyQ');
      await cue(/入玉/);await sleep(830);await press('KeyE');
      await cue(/提防低扫/);await cue(/起跳/);await sleep(115);await press('Space');await sleep(1200);
    }
  }
  async function ritual(){
    await cue(clash?/寂灭合掌/:/血海覆岛/);
    if(clash)await sleep(640);
    let prior='',sent=0;
    const deadline=performance.now()+20000;
    while(performance.now()<deadline){
      const text=await bar.innerText({timeout:1000});
      const note=text.split('\n').filter(Boolean)[1]??'';
      if(note!==prior){prior=note;log(text);}
      if(/追击心口/.test(text)){
        await steer();await press('KeyR');await sleep(270);await press('KeyR');
        return;
      }
      if(/引燃下一颗|借潮反击/.test(text)){
        await steer();
        if(performance.now()-sent>=840){sent=performance.now();await press('KeyQ');}
      }else if(/火种飞向心口|引火入阵|金印逆流|逆潮攻心|火种归心|结印 \d|合掌已破/.test(text)){
        await steer();
      }else await steer(dirs[text.match(/[↑↗→↘↓↙←↖]/)?.[0]]);
      await sleep(45);
    }
    throw Error('No pursuit after ritual');
  }
  async function finishFight(){
    await sleep(1250);
    if(clash){
      await press('KeyQ');await sleep(1025);await press('KeyE');await sleep(950);
      await press('KeyQ');await sleep(1070);await press('KeyE');await sleep(920);
    }else{await press('KeyE');await sleep(1440);}
    const deadline=performance.now()+45000;
    let prior='',attack=0,nextAttack=0,nextJump=0,lastRite=false,side='D',turn=performance.now()+2280;
    while(performance.now()<deadline){
      const text=await bar.innerText({timeout:320}).catch(()=>'');
      if(!text||/消散|　0 \/ 30000/.test(text))break;
      const note=text.split('\n').filter(Boolean)[1]??'';
      if(note!==prior){prior=note;log(text);}
      const now=performance.now();
      if(/血海覆岛|血潮将至/.test(note)){
        lastRite=true;await steer(dirs[text.match(/[↑↗→↘↓↙←↖]/)?.[0]]);
      }else if(/借潮反击/.test(note)){
        await steer();await press('KeyQ');await sleep(960);
      }else if(/追击心口/.test(note)){
        await steer();await press('KeyR');await sleep(940);
      }else if(/守住金环|逆潮攻心|金印逆流/.test(note)){
        await steer();
      }else if(lastRite||!clash){
        await steer();
        if(now>=nextAttack){
          if(/移步|追击　余震/.test(note)&&attack>0){
            await keys.down('KeyD');
            try{await press('ControlLeft');await sleep(445);}finally{await keys.up('KeyD');}
          }
          await press(['Digit4','KeyQ','KeyE'][attack++%3]);nextAttack=performance.now()+1080;
        }
      }else{
        if(now>turn){side=side==='D'?'A':'D';turn=now+3200;}
        await steer(side);
        if(/空格起跳/.test(note)&&now>nextJump){await press('Space');nextJump=now+550;}
      }
      await sleep(55);
    }
    await steer();await sleep(3350);
    log(await result.innerText({timeout:2200}));
    if(await result.getAttribute('data-result')!=='won')throw Error('Defeat after pursuit');
  }

  cdp.on('Page.screencastFrame',ev=>{
    cdp.send('Page.screencastFrameAck',{sessionId:ev.sessionId}).catch(()=>{});
    if(!recording)return;
    const file=String(frames.length).padStart(6,'0')+'.jpg';
    frames.push({t:ev.metadata.timestamp,file});
    jobs.push(writeFile(folder+file,Buffer.from(ev.data,'base64')).catch(error=>errors.push(error)));
  });
  try{
    page.setDefaultTimeout(12000);
    await page.waitForFunction(()=>document.documentElement.dataset.forgeaxInput==='open',null,{timeout:90000});
    await host.locator('#loading').waitFor({state:'hidden',timeout:90000});
    if(!profile)recorder=await page.evaluateHandle(attachRecorder);
    await sleep(520);
    if(!clash){
      await press('Escape');
      await host.locator('[data-transfer=weapon]').click();
      await host.locator('#resume').click();
      await sleep(200);
    }
    await steer('W');
    await bar.waitFor({state:'visible',timeout:60000});
    await steer();
    const entrance=mode==='arrival';
    if(entrance)await host.locator('.enemy[data-arrival="rise"]').waitFor({state:'attached',timeout:80000});
    else await cue(/返心珠/,78000);
    if(profile){
      // Keep JPEG readback, frame writes and audio recording out of this
      // measurement. Browser callback intervals aren't GPU present times.
      sampler=await page.evaluateHandle(()=>{
        const ticks=[];
        let frame;
        const sample=t=>{ticks.push(performance.timeOrigin+t);frame=requestAnimationFrame(sample);};
        frame=requestAnimationFrame(sample);
        return ()=>{cancelAnimationFrame(frame);return ticks;};
      });
    }else{
      await recorder.evaluate(r=>r.start());
      recording=true;
      await cdp.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:1280,maxHeight:720,everyNthFrame:1});
    }
    if(entrance)await cue(/返心珠/,78000);
    await opening();await ritual();await finishFight();
  }finally{
    await steer().catch(()=>{});
    if(sampler){
      const ticks=await sampler.evaluate(stop=>stop());
      await sampler.dispose();
      const spans=ticks.slice(1).map((v,i)=>v-ticks[i]).sort((a,b)=>a-b);
      const pct=p=>Number(spans[Math.floor(spans.length*p)]?.toFixed(2));
      const stats={frames:ticks.length,hz:+(1000*spans.length/(ticks.at(-1)-ticks[0])).toFixed(1),
        median:pct(.5),p95:pct(.95),p99:pct(.99),over50:spans.filter(d=>d>50.5).length};
      console.log('rAF',stats);
      await writeFile(folder+'profile.json',JSON.stringify({stats,ticks,events}));
    }
    if(recording)await cdp.send('Page.stopScreencast').catch(()=>{});
    recording=false;
    await cdp.detach().catch(()=>{});
    const audio=await recorder?.evaluate(r=>r.finish()).catch(error=>{errors.push(error);return null;});
    await recorder?.dispose();
    await Promise.all(jobs);
    if(frames.length){
      const first=frames[0].t;
      await writeFile(folder+'frames.json',JSON.stringify(frames));
      await writeFile(folder+'events.json',JSON.stringify(events.map(({t,label})=>({t:+(t-first).toFixed(3),label})),null,2));
      if(!audio?.data)throw Error('No captured audio stream');
      await writeFile(folder+'live.webm',Buffer.from(audio.data,'base64'));
      await writeFile(folder+'offset.txt',String(first-audio.started));
      console.log('frames',frames.length,'duration',frames.at(-1).t-first,'offset',first-audio.started);
    }
    if(errors.length)throw new AggregateError(errors,'Capture failed');
  }
}

await mkdir(folder,{recursive:true});
const browser=createBrowserCapture(process.cwd());
try{
  const session=await browser.open({serverUrl,backend:'hardware',headless:true,width:1280,height:720,deterministic:false,outputDir:dir});
  try{await film(session.page);}finally{await session.close();}
}finally{await browser.close();}
