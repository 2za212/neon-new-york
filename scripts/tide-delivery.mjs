import {mkdir,writeFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import riverFlight from './river-flight-review.mjs';
import {recordTour} from './record-city-tour.mjs';
import residence from './residence-review.mjs';
import city,{bootDistrictWalk} from './city-real-light-play.mjs';
import regression from './merged-scene-regression.mjs';
import boss from './transferred-boss-playthrough.mjs';
import {reviewCity} from './city-components-art-play.mjs';

export default async function(play){
 const {page}=play,read='shanghai.player';
 const out=new URL('../artifacts/play/scripts/tide-delivery/',import.meta.url);
 await mkdir(out,{recursive:true});
 const report={passed:[],errors:[],browser:[],districts:[],checks:{}};
 const save=()=>writeFile(new URL('route.json',out),JSON.stringify(report,null,2));
 const areas=process.env.SHANGHAI_ROUTE?.split(',');
 page.on('pageerror',e=>report.browser.push(e.message.slice(0,400)));
 async function run(name,fn){
  if(areas&&!areas.includes(name))return;
  try{report.checks[name]=await fn();report.passed.push(name);}
  catch(e){report.errors.push([name,String(e.stack??e).slice(0,800)]);}
  await save();
 }
 const local=(u,y,v)=>[123.937+.98768834*u-.15643447*v,y,-193.078+.15643447*u+.98768834*v];
 const marketViews=[
  ['seventh-avenue','七街夜市 · 换乘口',local(19.25,4.34,-.58),local(-32,13.35,.3)],
  ['seventh-on-foot','七街夜市 · 路边',local(13.2,1.68,5.13),local(-16,5.46,-2.48)],
  ['seventh-rail','七街站 · 车窗',local(-15.7,2.15,-.53),local(-35,5.4,0)],
  ['seventh-return','七街夜市 · 回望',local(-17.05,1.76,-3.71),local(16,5.23,1.3)],
 ].map(([id,label,eye,target])=>({id,name:id,label,eye,target,settleSeconds:.41}));
 if(areas?.includes('lantern'))await run('lantern',()=>reviewCity(play,{street:['market','arcade'],extraStreet:marketViews,roofs:[]}));
 await run('home',async()=>{
  const result=await residence(play,{continueTour:true,opening:true});
  assert.ok(result.animated&&result.exitReached);
  return result;
 });
 await run('city',()=>city(play));
 await run('island',()=>boss(play));
 await run('combat',()=>regression(play));
 await run('freight',async()=>{
  await page.evaluate(()=>history.replaceState(null,'','?play=dungeon-1'));await play.reload();
  await play.waitFor(s=>s?.transferred?.active&&!s.transferred.loading&&s.transferred.arena?.mode==='dungeon',{read,timeoutMs:90000});
  const photograph=async name=>{
   const start=await page.evaluate(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0);
   await page.waitForFunction(f=>(document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0)>f+8,start,{timeout:35000});
   await page.evaluate(tag=>{document.documentElement.dataset.forgeaxCaptureReady=tag;},name);
   const preview=await page.evaluate(()=>{
    const canvas=document.querySelector('#app'),css=getComputedStyle(canvas),parent=getComputedStyle(canvas.parentElement);
    return {now:performance.now(),opacity:css.opacity,visibility:css.visibility,parent:parent.opacity,
     frame:canvas.forgeaxFrameProgress?.completed?.frameId,ready:canvas.forgeaxFrameProgress?.completed?.presentation,
     layers:document.elementsFromPoint(innerWidth/2,innerHeight/2).map(n=>n.id||n.tagName)};
   });
   const n=(await play.state(read)).transferred;
   (report.docks??=[]).push({name,preview,camera:n.camera,position:n.position,objects:n.native.meshes,frame:n.native.frame});
   await save();
   await play.screenshot(name);
  };
  await photograph('freight-entry');
  const first=(await play.state(read)).transferred;
  assert.equal(report.docks[0].preview.ready,'ready','Freight loading panel closed before the world was presented');
  assert.equal(first.native.active,true);assert.ok(first.native.nativeActors>0);
  const initial=first.position;
  // Capture the displacement while the key is down. PNG encoding can take
  // seconds on a loaded machine, during which the enemies can push us back.
  let final=initial;
  await page.keyboard.down('KeyD');
  try{
   for(let i=0;i<12&&final[0]-initial[0]<.72;i++){
    await play.advance(.10,{read,render:true});
    final=(await play.state(read)).transferred.position;
   }
  }finally{await page.keyboard.up('KeyD');}
  assert.ok(final[0]-initial[0]>.55,'Freight strafe missing '+JSON.stringify({initial,final}));
  await photograph('freight-docks');
  await play.advance(.32,{read,render:true});await photograph('freight-checkpoint');
  return {initial,final,camera:first.camera,scene:first.native};
 });
 await run('views',async()=>{
  const night=JSON.parse(readFileSync(new URL('../shanghai/night-views.json',import.meta.url)));
  const extraStreet=['bend','lane','quay','repair','fish-shop','east-terraces','radio-shop','freight-west'].map(name=>({id:name,name,roof:name==='bend',...night[name]}));
  extraStreet.push(
   {id:'gate-detail',name:'gate-detail',label:'七街里 · 门廊',eye:[175.16,1.53,-690.36],target:[175.16,1.42,-681.12]},
   {id:'crane-roof',name:'crane-roof',label:'七街 · 天台',eye:[129.53,41.12,-155.04],target:[124.97,32.15,-145.33],roof:true},
   {id:'lane-ridge',name:'lane-ridge',label:'里弄 · 陶瓦脊',eye:[88,22.3,-593],target:[102.5,15.4,-582],roof:true},
   {id:'bund-crown',name:'bund-crown',label:'江湾 · 铜灯塔冠',eye:[-69,127,540],target:[-102,113,565],roof:true},
   {id:'signal-spire',name:'signal-spire',label:'东岸 · 中继塔院',eye:[840,34,941],target:[864,24,916],roof:true},
   {id:'sawtooth',name:'sawtooth',label:'染厂 · 北向采光廊',eye:[1039,21,-939],target:[1020,12,-919],roof:true},
   {id:'terraced-market',name:'terraced-market',label:'七街 · 退台商楼',eye:[167,46,-258],target:[128,28,-295],roof:true},
   {id:'river-towers',name:'river-towers',label:'浦江 · 金融街',eye:[50,122,439],target:[-65,72,619],roof:true},
   {id:'gate-neighbours',name:'gate-neighbours',label:'七街里 · 灯下邻谈',eye:[176.88,1.33,-686.22],target:[178.19,1.03,-683.03]},
   {id:'evening-shift',name:'evening-shift',label:'修缮工坊 · 夜班交接',eye:[-531.70,1.92,649.40],target:[-531.36,1.48,645.67]},
   {id:'late-tea',name:'late-tea',label:'面馆 · 夜茶',eye:[-1099.65,1.88,502.55],target:[-1101.67,1.46,505.67]},
   {id:'market-wait',name:'market-wait',label:'七街 · 等车',eye:[118.61,1.56,-186.79],target:[114.08,1.14,-189.61]},
   {id:'lane-paint',name:'lane-paint',label:'里弄 · 临江车道',eye:[145.08,1.69,-624.22],target:[157.42,.36,-618.67]},
   {id:'stone-and-drains',name:'stone-and-drains',label:'东路 · 雨后石板',eye:[238.34,1.47,-571.31],target:[247.44,.24,-561.94]}
  );
  const crossings=[
   ['junction-east','七街东侧 · 分岔口',[345.3,3.04,-294.9],[335.8,.04,-295.65]],
   ['junction-curb','路缘 · 眺望七街',[344.5,2.9,-294],[325,1.44,-291.5]],
   ['junction-above','分岔口 · 上空',[347.4,26.3,-293.4],[342.4,0,-293.4],true],
   ['low-rooftops','七街 · 低空',[160,44,-241],[93,23,-191],true],
  ].map(([id,label,eye,target,roof=false])=>({id,name:id,label,eye,target,roof,settleSeconds:.42}));
  const focus={street:['shikumen','arcade','market','food','workshop','warehouse','cold','communications','civic','setback-apartment'],extraStreet:[...extraStreet,...marketViews,...crossings],roofs:['pearl-skyline','west-gallery-roofs','cold-chain-roofs']};
  await reviewCity(play,focus,{onView:async v=>{report.districts.push(v);await save();}});
  assert.deepEqual(report.districts.filter(v=>v.reason),[]);
  return report.districts.length;
 });
 await run('flight',()=>riverFlight(play));
 await run('ramble',async()=>{
  const enter=async(early=false)=>{
   await page.evaluate(()=>{const url=new URL(location.href);url.hash='';url.search='?walk=market';history.replaceState(null,'',url.href);});
   await play.reload();
   if(early){
    await play.waitFor(s=>s.ready&&s.mode==='street',{read,timeoutMs:140000});
    await page.locator('html[data-forgeax-input="open"]').waitFor();
    return play.state(read);
   }
   await play.waitFor(s=>s.ready&&s.mode==='street'&&s.cityDetails?.festival?.active&&s.cityDetails.districts.nearReady,{read,timeoutMs:140000});
   await page.locator('html[data-forgeax-input="open"]').waitFor();
   await play.advance(.53,{read,render:true});
   return play.state(read);
  };
  const views=[];
  async function changeView(){
   // Measure this separately. A HUD label can change while a previous
   // presentation is still visible. Wait for the lens, not just its flag.
   await page.evaluate(()=>{
    window.switchLens=new Promise((resolve,reject)=>{
     const pressed=e=>{
      if(e.code!=='KeyV')return;
      window.removeEventListener('keydown',pressed,true);
      const start=performance.now();let pending=0,ready=0,first=0;
      const frame=({detail})=>{
       if(detail?.presentation!=='ready'){pending++;return;}
       const elapsed=performance.now()-start;
       if(!ready)first=elapsed;
       if(++ready<3)return;
       window.removeEventListener('forgeax:frame-completed',frame,true);
       clearTimeout(timer);
       resolve({firstMs:Math.round(first),threeMs:Math.round(elapsed),pending});
      };
      const timer=setTimeout(()=>reject(Error('No eye level presentation')),25000);
      window.addEventListener('forgeax:frame-completed',frame,true);
     };
     window.addEventListener('keydown',pressed,true);
    });
   });
   await page.keyboard.press('KeyV');
   views.push(await page.evaluate(()=>window.switchLens));
   await play.waitFor(s=>s.eyeLevel===true,{read,timeoutMs:18000});
   await play.advance(.45,{read,render:true});
  }
  const first=await enter(true);
  const inputMs=await page.evaluate(()=>Math.round(performance.now()));
  const earlyWalk=await stride();
  const played=await play.state(read);
  const early={inputMs,startup:first.startup,arrival:first.streetArrival,street:first.cityDetails.street,festival:first.cityDetails.festival,walk:earlyWalk,coverage:played.cityDetails.districts.coverage,
   metres:Math.hypot(first.position[0]-played.position[0],first.position[2]-played.position[2])};
  report.checks.firstSteps=early;await save();
  assert.equal(early.coverage.footMissing,0);
  assert.ok(first.startup.reserve>0&&first.startup.reserveDone>0&&first.startup.firstBlock>0);
  assert.ok(first.startup.firstBlock<=early.inputMs&&first.startup.reserveDone<=early.inputMs);
  assert.ok(early.arrival.baseMs!==null&&early.metres>1);
  const start=await enter();
  const snap=async n=>{await page.evaluate(n=>{document.documentElement.dataset.forgeaxCaptureReady=n},n);await play.screenshot(n);};
  assert.equal(start.eyeLevel,false);
  assert.ok(start.cityDetails.festival.lanterns>0);
  assert.equal(start.cityDetails.districts.failures,0);
  await snap('market-arrival');
  await changeView();
  const eye=await play.state(read);
  await snap('market-eyes');
  async function stride(){
  await page.keyboard.down('KeyW');
  let walk;
  try{
   walk=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const gaps=[],counts={},spikes=[];let prior=performance.now(),begin=prior,previous=-1;
    const frame=({detail:d})=>{
     if(!d||d.frameId===previous)return;
     previous=d.frameId;
     counts[d.presentation]=(counts[d.presentation]||0)+1;
     if(d.presentation!=='ready')return;
     const now=performance.now();if(now-prior>50)spikes.push({ms:Math.round(now-prior),at:Math.round(now-begin)});
     gaps.push(now-prior);prior=now;
     if(now-begin>4850){
      clearTimeout(timer);window.removeEventListener('forgeax:frame-completed',frame,true);
      gaps.sort((a,b)=>a-b);
      const round=x=>Math.round(10*x)/10;
      resolve({counts,spikes,duration:round(now-begin),frames:gaps.length,fps:round(1000*gaps.length/(now-begin)),p95:round(gaps[Math.ceil(gaps.length*.95)-1]),worst:round(gaps.at(-1)),long:gaps.filter(x=>x>50).length});
     }
    };
    const timer=setTimeout(()=>reject(Error('No night market frames')),35000);
    window.addEventListener('forgeax:frame-completed',frame,true);
   }));
  }finally{await page.keyboard.up('KeyW');}
  return walk;
  }
  const walk=await stride();
  const end=await play.state(read),metres=Math.hypot(end.position[0]-start.position[0],end.position[2]-start.position[2]);
  assert.ok(metres>1&&metres<24,'Unable to walk through the seventh street shortcut '+metres);
  await snap('market-walk');
  await page.keyboard.press('KeyV');await play.waitFor(s=>s.eyeLevel===false,{read,timeoutMs:18000});
  await play.advance(.34,{read,render:true});await snap('market-follow');
  const reloaded=await enter();
  assert.equal(reloaded.eyeLevel,false);assert.ok(Math.hypot(reloaded.position[0]-start.position[0],reloaded.position[2]-start.position[2])<.65);
  await snap('market-after-reload');
  await changeView();
  const repeat=await stride(),again=await play.state(read);
  const secondDistance=Math.hypot(again.position[0]-reloaded.position[0],again.position[2]-reloaded.position[2]);
  assert.ok(secondDistance>1&&secondDistance<24);
  await page.keyboard.press('KeyV');await play.waitFor(s=>s.eyeLevel===false,{read,timeoutMs:18000});
  if(process.env.SHANGHAI_RECORD_CACHE){
   await enter();
   await recordTour(page,'market',async()=>{
    await play.advance(.74,{read,render:true});
    await changeView();
    await stride();
    await page.keyboard.press('KeyV');
    await play.waitFor(s=>s.eyeLevel===false,{read,timeoutMs:18000});
    await play.advance(.88,{read,render:true});
   });
  }
  return {views,startup:start.startup,startupAgain:reloaded.startup,arrival:start.marketArrival,arrivalAgain:reloaded.marketArrival,spawn:start.position,buffer:start.buffer,graphics:start.graphics,metres,walk,repeat,secondDistance,festival:eye.cityDetails.festival,motion:end.cityDetails.festival,reloaded:reloaded.position};
 });
 if(areas?.includes('sidewalks'))await run('sidewalks',async()=>{
  const districts=[];
  const drag=async(dx,dy,steps=12)=>{
   await page.mouse.move(585,324);await page.mouse.down();
   try{await page.mouse.move(585+dx,324+dy,{steps});}finally{await page.mouse.up();}
  };
  // Start on surveyed walks, out of the carriageway. Hold a strafe so
  // the shop stays in view while ordinary road traffic passes between.
  for(const [id,position,yaw,turn,key] of [
    ['east-radio',[565.35,.25,680.75],-3.037,42,'KeyD'],
    ['west-shift',[-530.22,.25,656.5],-.134,24,'KeyA'],
  ]){
   const get=await bootDistrictWalk(play,id,position);
   const initial=await get();
   const diff=yaw-initial.yaw;
   await drag(-Math.atan2(Math.sin(diff),Math.cos(diff))/.006,-62);
   await play.advance(1.53,{read,render:true});
   const start=await get();
   const walk=async()=>{
    await play.advance(.59,{read,render:true});
    await page.keyboard.down(key);
    try{
     for(let step=0;step<13;step++){
      await play.advance(.35,{read,render:true});
      const s=await get();
      if(Math.hypot(s.position[0]-start.position[0],s.position[2]-start.position[2])>3.8)break;
     }
    }finally{await page.keyboard.up(key);}
    await play.advance(.29,{read,render:true});
    await drag(turn,-13,54);
    await play.advance(1.7,{read,render:true});
   };
   if(process.env.SHANGHAI_RECORD_CACHE)await recordTour(page,id,walk);else await walk();
   const end=await get();
   const metres=Math.hypot(end.position[0]-start.position[0],end.position[2]-start.position[2]);
   const item={id,position,from:start.position,to:end.position,metres,mode:end.mode,vehicles:end.cityDetails.festival.road,coverage:end.cityDetails.districts.coverage,arrival:end.streetArrival};
   districts.push(item);
   report.streetWalks=districts;await save();
   assert.equal(end.mode,'street');
   assert.equal(item.coverage.footMissing,0);
   assert.ok(metres>2.5,'No local movement in '+id);
   await page.evaluate(id=>{document.documentElement.dataset.forgeaxCaptureReady=id;},id);
   await play.screenshot(id);
  }
  return districts;
 });
 await save();
 assert.deepEqual(report.errors,[]);
 assert.deepEqual(report.browser,[]);
 return {passed:report.passed,views:report.districts.length};
}
