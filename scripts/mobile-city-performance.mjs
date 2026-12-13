import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {basename,extname,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createStore,evolve,SAVE_KEY} from '../shanghai/cultivation-state.js';

const portrait={width:390,height:844};
const landscape={width:844,height:390};
const desktop={width:1280,height:720};
const comparisonView={width:768,height:432};
const slot='mobile-performance';
const key=SAVE_KEY+'.'+slot;
const start={x:121,y:0,z:-187};
const initial=createStore({getItem:()=>null},SAVE_KEY,{startAtEarlyQi:true,suspendTasks:true}).data;
const save=evolve(evolve(initial,{type:'leaveHome'}),{type:'cityMove',id:'school',...start});

function nightFixture(){
 let state=initial;
 for(let rest=0;rest<8;rest++)state=evolve(state,{type:'rest'});
 return evolve(evolve(state,{type:'leaveHome'}),{type:'cityMove',id:'school',...start});
}

function desktopFixture(){
 let state=initial;
 for(let rest=0;rest<8;rest++)state=evolve(state,{type:'rest'});
 return evolve(evolve(state,{type:'leaveHome'}),{type:'cityMove',id:'home',x:170.41,y:-1/6,z:-689.39});
}

function loadFixture({key,save,standard,graphics}){
 if(!location.search.includes('cultivation-slot=mobile-performance'))return;
 if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));
 if(graphics||standard)localStorage.setItem('shanghai-pearl.graphics',graphics||'standard');
 performance.setResourceTimingBufferSize(1600);
}

function installDiagnostics(){
 const marks={},tasks=[],animations=[],gaps=[],submissionGaps=[],otherCompletions=[];
 const earlyStreetFrames=[];
 const observe=(type,receive)=>{
  if(!PerformanceObserver.supportedEntryTypes.includes(type))return;
  new PerformanceObserver(list=>list.getEntries().forEach(receive)).observe({type,buffered:true});
 };
 observe('longtask',entry=>tasks.push({start:entry.startTime,duration:entry.duration}));
 observe('long-animation-frame',entry=>animations.push({start:entry.startTime,duration:entry.duration,
  blocking:entry.blockingDuration,style:entry.styleAndLayoutStart,
  scripts:entry.scripts.map(script=>({start:script.startTime,duration:script.duration,source:script.sourceURL,
   offset:script.sourceCharPosition,name:script.sourceFunctionName,invoker:script.invoker,
   layout:script.forcedStyleAndLayoutDuration}))}));
 let previous=0,previousSubmit=0,previousReady=0,world,last=-1;
 window.addEventListener('forgeax:frame-submitted',()=>{
  const now=performance.now();
  marks.firstSubmission??=now;
  if(previousSubmit&&now-previousSubmit>50)submissionGaps.push({start:previousSubmit,duration:now-previousSubmit});
  previousSubmit=now;
 },true);
 window.addEventListener('forgeax:frame-completed',({detail})=>{
  if(detail?.presentation!=='ready'){
   otherCompletions.push({time:performance.now(),presentation:detail?.presentation,frame:detail?.frameId});
   return;
  }
  if(detail.worldIdentity!==world){last=-1;previous=0;world=detail.worldIdentity;}
  if(detail.frameId<=last)return;
  last=detail.frameId;
  const now=performance.now();
  marks.firstReadyFrame??=now;
  if(marks.firstStreetReadyFrame===undefined){
   const info=document.querySelector('#native-info')?.textContent??'';
   if(document.documentElement.dataset.forgeaxInput==='open'&&info.includes('沿街步行')&&
      !info.includes('载入中')&&!info.includes('载入失败')){
    marks.firstStreetReadyFrame=now;
    marks.lastFrameBeforeStreet=previousReady;
   }
  }
  if(marks.firstStreetReadyFrame!==undefined&&earlyStreetFrames.length<32)earlyStreetFrames.push(now);
  if(previous&&now-previous>50)gaps.push({start:previous,duration:now-previous});
  previous=previousReady=now;
 },true);
 new MutationObserver(()=>{
  if(document.documentElement?.dataset.forgeaxInput==='open')marks.inputOpen??=performance.now();
 }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-forgeax-input']});
 window.mobileQaCapture={
  mark(name){marks[name]=performance.now();},
  read(){
   const resources=performance.getEntriesByType('resource').map(r=>({start:r.startTime,end:r.responseEnd,
    received:r.encodedBodySize,bytes:r.transferSize,path:new URL(r.name).pathname}));
   return {timeOrigin:performance.timeOrigin,marks,tasks,animations,gaps,submissionGaps,otherCompletions,earlyStreetFrames,resources};
  }
 };
}

function installWorkerProbe(){
 const workers=[];
 window.mobileQaCityMeshWorkers=workers;
 window.Worker=new Proxy(window.Worker,{
  construct(target,args,newTarget){
   const worker=Reflect.construct(target,args,newTarget);
   const [url,options]=args;
   if(options?.name!=='Shanghai city meshes')return worker;
   const record={url:String(url),geometry:0,errors:[]};
   workers.push(record);
   worker.addEventListener('message',({data})=>{
    if(data?.kind==='geometry')record.geometry++;
    if(data?.kind==='error')record.errors.push(data.message);
   });
   worker.addEventListener('error',event=>record.errors.push(event.message));
   return worker;
  }
 });
}

const mark=(page,label)=>page.evaluate(label=>window.mobileQaCapture?.mark(label),label);

async function writeDiagnostics(page,cdp,output,requests,profileEnabled=true){
 if(profileEnabled){
  const {profile}=await cdp.send('Profiler.stop');
  await writeFile(resolve(output,'main-thread.cpuprofile'),JSON.stringify(profile));
 }
 const phases=await page.evaluate(()=>window.mobileQaCapture.read());
 phases.http=requests.map(({start,end,...request})=>({...request,start:start-phases.timeOrigin,end:end-phases.timeOrigin}));
 await writeFile(resolve(output,'diagnostics.json'),JSON.stringify(phases,null,2)+'\n');
}

async function setPhone(page,cdp,{width,height}){
 await page.setViewportSize({width,height});
 await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:3,mobile:true,
  screenOrientation:{type:width>height?'landscapePrimary':'portraitPrimary',angle:width>height?90:0}});
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
}

async function waitForLayout(page,{width,height}){
 await page.waitForFunction(({width,height})=>{
  if(innerWidth!==width||innerHeight!==height)return false;
  const canvas=document.querySelector('#app'),ui=document.querySelector('#game-ui');
  const view=canvas?.getBoundingClientRect(),overlay=ui?.getBoundingClientRect();
  if(!view?.width||!overlay?.width||!canvas.height)return false;
  return Math.abs(overlay.width-view.width)<1&&Math.abs(overlay.height-view.height)<1&&
   Math.abs(canvas.width/canvas.height-view.width/view.height)<.025;
 },{width,height},{timeout:15000});
}

function measure(page,ms,label){
 return page.evaluate(({ms,label})=>new Promise((resolve,reject)=>{
  const canvas=document.querySelector('#app');
  const gaps=[];
  const buffers=new Set();
  if(label)window.mobileQaCapture?.mark(label+'Start');
  let start=0,previous=0,latest=-1;
  function finish(){
   clearTimeout(timer);
   window.removeEventListener('forgeax:frame-completed',completed,true);
  }
  function completed({detail}){
   if(detail?.presentation!=='ready'||detail.frameId<=latest||
      canvas.forgeaxFrameProgress?.completed?.worldIdentity!==detail.worldIdentity)return;
   latest=detail.frameId;
   buffers.add(`${canvas.width}×${canvas.height}`);
   const now=performance.now();
   if(start)gaps.push(now-previous);else start=now;
   previous=now;
   if(now-start<ms)return;
   finish();
   if(label)window.mobileQaCapture?.mark(label+'End');
   let cursor=0,quietStart=0,firstQuiet2s=null;
   for(const gap of gaps){
    cursor+=gap;
    if(gap>100)quietStart=cursor;
    if(firstQuiet2s===null&&cursor-quietStart>=2000)firstQuiet2s=Math.round(cursor);
   }
   gaps.sort((a,b)=>a-b);
   const percentile=q=>Math.round(gaps[Math.ceil(gaps.length*q)-1]*10)/10;
   resolve({fps:Math.round(gaps.length*10000/(now-start))/10,frames:gaps.length,viewport:[innerWidth,innerHeight],
    sampleStartMs:Math.round(start),firstQuiet2sAtMs:firstQuiet2s===null?null:Math.round(start+firstQuiet2s),
    p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),worst:percentile(1),
    long:gaps.filter(t=>t>50).length,long100:gaps.filter(t=>t>100).length,firstQuiet2s,buffers:[...buffers]});
  }
  const timer=setTimeout(()=>{finish();reject(Error('No completed mobile sample'));},30000);
  window.addEventListener('forgeax:frame-completed',completed,true);
 }),{ms,label});
}

async function dimensions(page){
 return page.evaluate(()=>{
  const canvas=document.querySelector('#app'),rect=canvas.getBoundingClientRect();
  const stick=document.querySelector('#city-journey .street-pad')?.getBoundingClientRect();
  const assets=performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/assets/bundles/'));
  const drawable=assets.filter(r=>r.transferSize>0);
  return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,
   bounds:[rect.width,rect.height],buffer:[canvas.width,canvas.height],stick:[stick?.width,stick?.height],
   limits:[Number(canvas.getAttribute('data-forgeax-render-width-limit')),Number(canvas.getAttribute('data-forgeax-render-height-limit'))],
   mode:localStorage.getItem('shanghai-pearl.graphics')??'auto',
   bundles:drawable.length,bundleMB:Math.round(drawable.reduce((total,r)=>total+r.transferSize,0)/100000)/10};
 });
}

async function readyStreet(page,touch=true){
 await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
 await page.locator(touch?'#city-journey .street-pad':'#city-journey').waitFor({state:'visible',timeout:120000});
 await page.waitForFunction(()=>{
  const info=document.querySelector('#native-info')?.textContent??'';
  return info.includes('沿街步行')&&!info.includes('载入中')&&!info.includes('载入失败');
 },{},{timeout:120000});
}

async function runMobile({page,cdp,screenshot,read,strict,maxBuffer=[864,486],expectedGraphics}){
 if(strict)await waitForLayout(page,portrait);
 const original=await dimensions(page);
 assert.equal(original.dpr,3);
 assert.ok(original.coarse);
 await screenshot('portrait-street');
 const portraitIdle=await measure(page,3500,'portrait');
 assert.deepEqual(portraitIdle.viewport,[portrait.width,portrait.height]);
 await setPhone(page,cdp,landscape);
 await page.waitForFunction(()=>innerWidth>innerHeight&&document.querySelector('#app').clientWidth>600);
 const landscapeIdle=await measure(page,3500,'landscape');
 assert.deepEqual(landscapeIdle.viewport,[landscape.width,landscape.height]);
 const horizontal=await dimensions(page);
 await screenshot('landscape-street');
 const stick=page.locator('#city-journey .street-pad');
 const previous=await read();
 const rect=await stick.boundingBox();
 assert.ok(rect);
 const origin={id:1,x:rect.x+rect.width*.5,y:rect.y+rect.height*.5};
 const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',[origin]);
 let motion;
 try{
  assert.equal(await stick.getAttribute('data-held'),'');
  const stride={...origin,y:origin.y-rect.height*.31};
  await send('touchMove',[stride]);
  motion=await measure(page,3500,'walk');
 }finally{await send('touchEnd',[]);}
 assert.deepEqual(motion.viewport,[landscape.width,landscape.height],'Walking performance must use the landscape phone viewport');
 let next=await read();
 // Published play exposes the saved street position. Let its autosave record
 // the just-finished motion even if slow frames advanced less simulation time.
 if(!Number.isFinite(next.yaw)){
  await page.waitForFunction(({key,x,z})=>{
   const current=JSON.parse(localStorage.getItem(key)||'null')?.city;
   return current&&Math.hypot(current.x-x,current.z-z)>.65;
  },{key,x:previous.x,z:previous.z},{timeout:10000});
  next=await read();
 }
 const walkingMeters=Math.hypot(next.x-previous.x,next.z-previous.z);
 assert.ok(walkingMeters>.65,'Touch joystick must move the player, measured '+walkingMeters);
 await screenshot('landscape-walked');
 const canvas=await page.locator('#app').boundingBox();
 assert.ok(canvas);
 const look={id:2,x:canvas.x+canvas.width*.55,y:canvas.y+canvas.height*.54};
 const yaw=next.yaw;
 await send('touchStart',[origin]);
 try{
  await send('touchStart',[origin,look]);
  await send('touchMove',[origin,{...look,x:look.x+85}]);
  assert.equal(await stick.getAttribute('data-held'),'','The first thumb retains the joystick while turning');
 }finally{await send('touchCancel',[]);}
 assert.equal(await stick.getAttribute('data-held'),null,'Cancelling releases the joystick');
 const afterLook=await read();
 if(Number.isFinite(yaw))assert.ok(Math.abs(afterLook.yaw-yaw)>.20,'Touch drag must rotate the camera');
 await screenshot('landscape-looked');
 await setPhone(page,cdp,portrait);
 await page.waitForFunction(()=>innerWidth<innerHeight);
 if(strict)await waitForLayout(page,portrait);
 const rotated=await dimensions(page);
 await screenshot('portrait-rotated');
 if(strict){
  assert.ok(original.bounds[1]>440,'Portrait leaves enough space for a street view and usable HUD');
  for(const geometry of [original,horizontal,rotated]){
   assert.ok(geometry.stick[0]>=44&&geometry.stick[1]>=44,'Joystick must stay touch-sized');
   const [width,height]=geometry.viewport[0]>=geometry.viewport[1]?maxBuffer:[...maxBuffer].reverse();
   assert.ok(geometry.buffer[0]<=width&&geometry.buffer[1]<=height,'Mobile canvas must stay within the pixel budget');
  }
 }
 if(expectedGraphics)for(const display of [original,horizontal,rotated]){
  assert.equal(display.mode,expectedGraphics.mode);
  assert.deepEqual(display.limits,expectedGraphics.limits,'Render limits should survive gameplay and rotation');
 }
 return {portrait:original,landscape:horizontal,rotated,portraitIdle,landscapeIdle,walking:motion,walkingMeters,
  turnRadians:Number.isFinite(yaw)?afterLook.yaw-yaw:undefined};
}

async function tap(cdp,locator){
 // Use Playwright's stability and hit-target check, then send actual touch.
 await locator.click({trial:true,timeout:7000});
 const point=await locator.evaluate(button=>{
  const rect=button.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const hit=document.elementFromPoint(x,y);
  return {x,y,receivesTouch:button.contains(hit),hit:hit?.textContent?.trim().slice(0,40)};
 });
 assert.ok(point.receivesTouch,'Touch center is blocked by '+point.hit);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:point.x,y:point.y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}

async function checkGraphics(play,cdp){
 const {page}=play,read='shanghai.player';
 const mode=async (mode,reduced)=>play.waitFor(s=>s.graphics?.mode===mode&&s.graphics.mobile&&s.graphics.reduced===reduced,{read,timeoutMs:10000});
 await mode('auto',true);
 await tap(cdp,page.getByRole('button',{name:'街道菜单',exact:true}));
 const options=page.locator('#city-journey article');
 await options.waitFor({state:'visible'});
 await tap(cdp,options.getByRole('button',{name:'画质 · 自动（流畅）',exact:true}));
 await mode('standard',false);
 await tap(cdp,options.getByRole('button',{name:'画质 · 标准',exact:true}));
 await mode('reduced',true);
 await tap(cdp,options.getByRole('button',{name:'画质 · 流畅',exact:true}));
 await mode('auto',true);
 await play.screenshot('portrait-graphics');
 await tap(cdp,options.getByRole('button',{name:'继续游戏',exact:true}));
 await options.waitFor({state:'hidden'});
}

async function checkFlight(play,cdp){
 const {page}=play,read='shanghai.player';
 await setPhone(page,cdp,landscape);
 await waitForLayout(page,landscape);
 const flight=page.getByRole('button',{name:'身法',exact:true});
 await page.waitForFunction(()=>document.querySelector('#city-journey [data-flight]')?.disabled===false,{},{timeout:90000});
 const initial=await play.state(read);
 await tap(cdp,flight);
 await page.waitForFunction(()=>document.querySelector('#city-journey')?.hasAttribute('data-flying')||
  document.querySelector('#city-journey .flight-notice')?.hidden===false,null,{timeout:24000});
 const notice=await page.locator('#city-journey .flight-notice').textContent();
 const active=await page.locator('#city-journey').evaluate(hud=>hud.hasAttribute('data-flying'));
 assert.ok(active,notice||'Touch did not begin takeoff');
 await play.advance(1.25);
 await play.waitFor(s=>s.city?.flight==='flight'&&s.position[1]>initial.position[1]+5,{read,timeoutMs:15000});
 await play.screenshot('landscape-flight');
 await tap(cdp,page.getByRole('button',{name:'收起',exact:true}));
 const landing=await play.waitFor(s=>s.city&&!s.city.flight&&Math.abs(s.position[1]-initial.position[1])<1,{read,timeoutMs:30000});
 await play.screenshot('landscape-landed');
 return {start:initial.position,landing:landing.position};
}

export default async function(play){
 const {page}=play;
 const cdp=await page.context().newCDPSession(page);
 try{
  await setPhone(page,cdp,portrait);
  await page.evaluate(fixture=>{
   const url=new URL(location.href);url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot','mobile-performance');
   history.replaceState(null,'',url);localStorage.setItem(fixture.key,JSON.stringify(fixture.save));localStorage.removeItem('shanghai-pearl.graphics');
  },{key,save});
  await play.reload();
  await readyStreet(page);
  const read=async()=>{
   const s=await play.state('shanghai.player');
   return {x:s.position[0],z:s.position[2],yaw:s.yaw};
  };
  const result=await runMobile({page,cdp,read,screenshot:name=>play.screenshot(name),strict:true});
  await checkGraphics(play,cdp);
  const flight=await checkFlight(play,cdp);
  await setPhone(page,cdp,portrait);
  return {...result,graphicsToggle:true,flight};
 }finally{await cdp.detach();}
}

const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png'};

async function serve(root,ranges,override,diagnostics){
 const totals={responses:0,bytes:0,assetResponses:0,assetBytes:0,partialResponses:0};
 const requests=[];
 const server=createServer(async (req,res)=>{
  const started=diagnostics?Date.now():0;
  try{
   const publicPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   const path=resolve(root,'.'+(publicPath==='/'?'/index.html':publicPath));
   if(!path.startsWith(root+sep))throw Error('Invalid file');
   const replacement=override?.path===path?override.bytes:undefined;
   const size=replacement?.length??(await stat(path)).size;
   const headers={'Content-Type':mime[extname(path)]??'application/octet-stream'};
   if(ranges){
    headers['Cross-Origin-Opener-Policy']='same-origin';
    headers['Cross-Origin-Embedder-Policy']='require-corp';
    headers['Cross-Origin-Resource-Policy']='cross-origin';
    headers['Accept-Ranges']='bytes';
   }
   const requestRange=ranges&&req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
   const start=requestRange?Number(requestRange[1]):0;
   const end=requestRange&&requestRange[2]?Math.min(Number(requestRange[2]),size-1):size-1;
   if(requestRange&&(start>=size||end<start)){
    res.writeHead(416,{...headers,'Content-Range':`bytes */${size}`}).end();
    return;
   }
   const responseBytes=end-start+1;
   headers['Content-Length']=responseBytes;
   if(requestRange)headers['Content-Range']=`bytes ${start}-${end}/${size}`;
   res.writeHead(requestRange?206:200,headers);
   if(req.method==='HEAD'||!responseBytes){res.end();return;}
   res.on('finish',()=>{
    totals.responses++;
    totals.bytes+=responseBytes;
    if(requestRange)totals.partialResponses++;
    if(publicPath.startsWith('/assets/bundles/')){
     totals.assetResponses++;
     totals.assetBytes+=responseBytes;
    }
    if(diagnostics)requests.push({path:publicPath,start:started,end:Date.now(),bytes:responseBytes,
     status:res.statusCode,range:headers['Content-Range']});
   });
   if(replacement)res.end(replacement.subarray(start,end+1));
   else createReadStream(path,{start,end}).pipe(res);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
 return {server,requests,sent:()=>({...totals})};
}

async function packagedFlight(page,cdp,screenshot,read,longRoute){
 await setPhone(page,cdp,landscape);
 await waitForLayout(page,landscape);
 const hud=page.locator('#city-journey');
 const flight=hud.locator('[data-flight]');
 await page.waitForFunction(()=>document.querySelector('#city-journey [data-flight]')?.disabled===false,{},{timeout:40000});
 const start=await read();
 const completedFrame=()=>page.evaluate(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??null);
 const completedBeforeTakeoff=await completedFrame();
 const requestedAt=Date.now();
 await tap(cdp,flight);
 const preparing=await flight.getAttribute('aria-busy')==='true';
 await page.waitForFunction(()=>{
  const hud=document.querySelector('#city-journey');
  return hud.hasAttribute('data-flying')||hud.querySelector('.flight-notice').hidden===false;
 },null,{timeout:30000});
 const requestToTakeoffMs=Date.now()-requestedAt;
 const completedAtTakeoff=await completedFrame();
 const framesDuringTakeoffRequest=completedBeforeTakeoff!==null&&completedAtTakeoff!==null?completedAtTakeoff-completedBeforeTakeoff:undefined;
 const notice=await hud.locator('.flight-notice').textContent();
 assert.ok(await hud.evaluate(element=>element.hasAttribute('data-flying')),notice||'Takeoff did not start');
 await hud.locator('[data-boost]').waitFor({state:'visible',timeout:20000});
 await screenshot('landscape-flight-acquired');
 const stick=hud.locator('.street-pad');
 const rect=await stick.boundingBox();
 assert.ok(rect);
 const center={id:1,x:rect.x+rect.width*.5,y:rect.y+rect.height*.5};
 const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 if(longRoute){
  const view=await page.locator('#app').boundingBox();
  assert.ok(view);
  // Turn toward the clear eastbound corridor and raise the camera before
  // using the normal flight joystick. Keeping the gesture fixed makes the
  // route repeatable without inserting movement through private state.
  const look={id:1,x:view.x+view.width*.46,y:view.y+view.height*.53};
  await send('touchStart',[look]);
  try{await send('touchMove',[{...look,x:look.x+247,y:look.y-94}]);}
  finally{await send('touchEnd',[]);}
 }
 await send('touchStart',[center]);
 let motion;
 try{
  assert.equal(await stick.getAttribute('data-held'),'');
  await send('touchMove',[{...center,y:center.y-rect.height*(longRoute ? .45 : .34)}]);
  motion=await measure(page,longRoute?11000:5000,'flight');
 }finally{await send('touchEnd',[]);}
 await screenshot('landscape-flight-moved');
 await tap(cdp,flight);
 const touchdown=await page.waitForFunction(()=>{
  const hud=document.querySelector('#city-journey');
  if(!hud.hasAttribute('data-flying'))return {landed:true};
  const notice=hud.querySelector('.flight-notice');
  if(!notice.hidden&&notice.textContent)return {notice:notice.textContent};
 },null,{timeout:30000}).then(handle=>handle.jsonValue(),error=>{
  throw Error('Landing did not complete after measured flight '+JSON.stringify({motion,requestToTakeoffMs})+' '+error.message);
 });
 assert.ok(touchdown.landed,'Landing refused after measured flight '+JSON.stringify({notice:touchdown.notice,motion,requestToTakeoffMs}));
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const canvas=document.querySelector('#app');
  let last=canvas.forgeaxFrameProgress?.completed?.frameId??-1;
  let remaining=3;
  const remove=()=>window.removeEventListener('forgeax:frame-completed',completed,true);
  const timer=setTimeout(()=>{remove();reject(Error('No new grounded presentations after flight HUD cleared'));},15000);
  function completed({detail}){
   if(detail?.presentation!=='ready'||detail.frameId<=last||
      canvas.forgeaxFrameProgress?.completed?.worldIdentity!==detail.worldIdentity)return;
   last=detail.frameId;
   if(--remaining!==0)return;
   clearTimeout(timer);remove();
   requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()));
  }
  window.addEventListener('forgeax:frame-completed',completed,true);
 }));
 const landing=await read();
 await screenshot('landscape-flight-landed');
 const meters=Math.hypot(landing.x-start.x,landing.z-start.z);
 assert.ok(meters>(longRoute?70:1),'Touch flight must move before landing, measured '+meters);
 return {motion,meters,preparing,requestToTakeoffMs,framesDuringTakeoffRequest,start:{x:start.x,y:start.y,z:start.z},landing:{x:landing.x,y:landing.y,z:landing.z}};
}

async function packagedEntryTail(page,cdp,read,sent,screenshot){
 const idle=await measure(page,8000,'entryIdle');
 const transferredByIdle=sent();
 const before=await read();
 const stick=page.locator('#city-journey .street-pad');
 const rect=await stick.boundingBox();
 assert.ok(rect);
 const center={id:1,x:rect.x+rect.width*.5,y:rect.y+rect.height*.5};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});
 let walking;
 try{
  assert.equal(await stick.getAttribute('data-held'),'');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...center,y:center.y-rect.height*.31}]});
  walking=await measure(page,3500,'firstControl');
 }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 await page.waitForFunction(({key,x,z})=>{
  const current=JSON.parse(localStorage.getItem(key)||'null')?.city;
  return current&&Math.hypot(current.x-x,current.z-z)>.65;
 },{key,x:before.x,z:before.z},{timeout:10000});
 const after=await read();
 await screenshot('portrait-entry-first-control');
 return {idle,transferredByIdle,walking,walkingMeters:Math.hypot(after.x-before.x,after.z-before.z)};
}

async function packagedDesktop(page,boot,sent,read,screenshot){
 await readyStreet(page,false);
 const streetReadyMs=Date.now()-boot;
 const transferredByReady=sent();
 console.error(JSON.stringify({streetReadyMs,transferredByReady}));
 await mark(page,'streetReady');
 const idle=await measure(page,6000,'desktopEntry');
 const before=await read();
 await page.keyboard.down('KeyW');
 let walking;
 try{walking=await measure(page,3500,'desktopFirstWalk');}
 finally{await page.keyboard.up('KeyW');}
 await page.waitForFunction(({key,x,z})=>{
  const current=JSON.parse(localStorage.getItem(key)||'null')?.city;
  return current&&Math.hypot(current.x-x,current.z-z)>.65;
 },{key,x:before.x,z:before.z},{timeout:10000});
 const after=await read();
 const phases=await page.evaluate(()=>window.mobileQaCapture.read());
 await screenshot('desktop-after-first-walk');
 const display=await dimensions(page);
 assert.equal(display.dpr,1);
 assert.equal(display.coarse,false);
 assert.deepEqual(display.viewport,[desktop.width,desktop.height]);
 const ready=phases.marks.firstStreetReadyFrame;
 return {streetReadyMs,transferredByReady,display,entryIdle:idle,walking,
  walkingMeters:Math.hypot(after.x-before.x,after.z-before.z),firstStreetFrameMs:ready,
  gapToStreetFrameMs:ready-phases.marks.lastFrameBeforeStreet,
  firstStreetFrameGapsMs:phases.earlyStreetFrames.slice(1).map((time,index)=>Math.round((time-phases.earlyStreetFrames[index])*10)/10),
  phases};
}

async function packagedFresh(page,cdp,screenshot,boot,sent,keyboard=false,skipIntro=false){
 await page.waitForFunction(()=>{
  const canvas=document.querySelector('#app');
  return document.documentElement.dataset.forgeaxInput==='open'&&document.querySelector('#native-shanghai[data-opening]')&&
   canvas?.forgeaxFrameProgress?.completed?.presentation==='ready';
 },null,{timeout:180000});
 const firstFrameMs=Date.now()-boot;
 await mark(page,'homeReady');
 const transferredByFrame=sent();
 const dismiss=page.getByRole('button',{name:skipIntro?'跳过开场':'起身探索',exact:true});
 await dismiss.waitFor({state:'visible',timeout:120000});
 const introDialogMs=Date.now()-boot;
 await mark(page,skipIntro?'homeSkipAvailable':'homeDialog');
 if(keyboard)await dismiss.click();
 else await tap(cdp,dismiss);
 const controls=page.locator(keyboard?'#native-shanghai[data-opening="leave"]':'#native-shanghai .home-pad');
 await controls.waitFor({state:'visible',timeout:20000});
 const controlsMs=Date.now()-boot;
 await mark(page,'homeControls');
 const transferredByControls=sent();
 await screenshot(keyboard?'desktop-home-first-steps':'portrait-home-first-steps');
 const timing=await measure(page,3500,'homeIdle');
 return {firstFrameMs,transferredByFrame,...(skipIntro?{skipAvailableMs:introDialogMs}:{introDialogMs}),controlsMs,transferredByControls,timing};
}

async function walkFreshResidence(page,screenshot){
 const canvas=await page.locator('#app').boundingBox();
 assert.ok(canvas);
 const x=canvas.x+canvas.width*.46,y=canvas.y+canvas.height*.57;
 await page.mouse.move(x,y);
 await page.mouse.down();
 try{await page.mouse.move(x+42,y);}
 finally{await page.mouse.up();}
 const route=[
  ['bedroom-threshold',[['KeyD',340],['KeyS',2070]]],
  ['hall-to-apartment-door',[['KeyD',7060]]],
  ['stair-head',[['KeyW',1620],['KeyD',890]]],
  ['lower-stair',[['KeyS',4300]]],
  ['outside-threshold',[['KeyS',1150]]]
 ];
 const checkpoints=[];
 const street=page.locator('#city-journey');
 const keyHold=async(key,ms)=>{
  await page.keyboard.down(key);
  try{await page.waitForTimeout(ms);}
  finally{await page.keyboard.up(key);}
 };
 for(const [name,steps] of route){
  await mark(page,'walk-'+name);
  for(const [key,ms] of steps)await keyHold(key,ms);
  const state=await page.evaluate(()=>({opening:document.querySelector('#native-shanghai')?.dataset.opening??null,
   site:document.querySelector('#native-site')?.textContent??'',info:document.querySelector('#native-info')?.textContent??''}));
  checkpoints.push({name,...state});
  await screenshot(name);
 }
 const exitStarted=Date.now();
 let exited=await street.isVisible();
 if(!exited){
  // Reapproach the threshold so a slow walk can line up with the door's
  // opening before waiting for the real street route to become available.
  await keyHold('KeyW',420);
  await page.keyboard.down('KeyS');
  try{exited=await street.waitFor({state:'visible',timeout:24000}).then(()=>true,()=>false);}
  finally{await page.keyboard.up('KeyS');}
 }
 const exitAttemptMs=Date.now()-exitStarted;
 let firstStreetIdle;
 if(exited){
  await mark(page,'freshStreetTransition');
  await screenshot('residence-handoff');
  await readyStreet(page,false);
  await mark(page,'freshStreetReady');
  firstStreetIdle=await measure(page,3500,'freshStreetIdle');
  await screenshot('residence-exit');
 }else await screenshot('threshold-reapproach-blocked');
 return {checkpoints,exited,exitAttemptMs,firstStreetIdle};
}

async function compareAnchoredViews(page,address,screenshot,profile,hour,selection){
 const cameraViews=JSON.parse(await readFile(new URL('../shanghai/night-views.json',import.meta.url),'utf8'));
 // Keep the rendered footprint at 768 × 432 even in the lowest desktop tier.
 // Camera anchors are supplied through the normal in-game survey URL.
 let views=[
  {name:'market-street',...cameraViews.market},
  {name:'pearl-flight',label:'东方明珠与沿江天际线',eye:[240,78,628],target:[34,85,381]}
 ];
 if(selection){
  const {builtViews,surveyViews,sites}=await import('./full-scene-catalog.mjs');
  const school=sites.find(site=>site.id==='school');
  const schoolView={name:'school-gate',label:school.label,eye:[school.x+.3,1.72,school.z+12],target:[school.x,2.20,school.z]};
  views=selection.split(',').map(name=>[schoolView,...builtViews,...surveyViews].find(view=>view.name===name));
  assert.ok(views.every(Boolean),'Unknown catalogue camera in MOBILE_VISUAL_SCENES='+selection);
 }
 const results=[];
 for(const view of views){
  const fragment=new URLSearchParams({tour:[...view.eye,...view.target].join(','),site:view.label}).toString();
  if(!results.length){
   const url=new URL(address);
   url.searchParams.set('play','free');url.hash=fragment;
   await page.goto(url.href,{waitUntil:'commit'});
  }else await page.evaluate(hash=>{location.hash=hash;},fragment);
  await page.waitForFunction(({label,altitude})=>{
   const ui=document.querySelector('#native-shanghai');
   return document.documentElement.dataset.forgeaxInput==='open'&&
    document.querySelector('#native-site')?.textContent===label&&ui?.dataset.streetDetail==='ready'&&
    (altitude<20||ui.dataset.panoramaDetail==='ready')&&
    document.querySelector('#app')?.forgeaxFrameProgress?.completed?.presentation==='ready';
  },{label:view.label,altitude:view.eye[1]},{timeout:120000});
  await mark(page,view.name+'Ready');
  const state=await page.evaluate(key=>({hour:JSON.parse(localStorage.getItem(key))?.hours,
   profile:localStorage.getItem('shanghai-pearl.graphics')}),key);
  const display=await dimensions(page);
  assert.deepEqual(state,{hour,profile});
  assert.equal(display.dpr,1);
  assert.deepEqual(display.viewport,[comparisonView.width,comparisonView.height]);
  assert.deepEqual(display.buffer,display.viewport);
  const phases=[];
  for(let i=0;i<3;i++){
   const timing=await measure(page,1550,view.name+'-'+(i+1));
   const name=view.name+'-'+(i+1);
   await screenshot(name);
   assert.deepEqual(timing.buffers,[`${comparisonView.width}×${comparisonView.height}`]);
   phases.push({capture:name+'.png',timing});
  }
  results.push({...view,state,display,phases});
  console.error(JSON.stringify({completedView:view.name,profile,frameP95:phases.map(sample=>sample.timing.p95)}));
 }
 return results;
}

// Run a packaged before/after benchmark without changing the preview listener:
// MOBILE_PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/mobile-city-performance.mjs dist-city-light-motion
async function packaged(directory){
 const browserModule=process.env.MOBILE_PLAYWRIGHT_MODULE;
 const {chromium}=await import(browserModule?pathToFileURL(resolve(browserModule)).href:'playwright');
 const target=resolve(directory);
 const ranges=process.env.MOBILE_RANGE==='1';
 const night=process.env.MOBILE_NIGHT==='1';
 const residenceWalk=process.env.MOBILE_FRESH_WALK==='1';
 const skipIntro=process.env.MOBILE_SKIP_INTRO==='1';
 const fresh=residenceWalk||skipIntro||process.env.MOBILE_FRESH==='1';
 const diagnostics=process.env.MOBILE_DIAG==='1';
 const desktopEntry=residenceWalk||process.env.MOBILE_DESKTOP_ENTRY==='1';
 const workerProbe=process.env.MOBILE_WORKER_PROBE==='1';
 const visualProfile=process.env.MOBILE_VISUAL_PROFILE;
 const gameplayProfile=process.env.MOBILE_GAMEPLAY_PROFILE;
 const longRoute=process.env.MOBILE_LONG_ROUTE==='1';
 const entryTail=process.env.MOBILE_ENTRY_TAIL==='1';
 const fixture=desktopEntry||visualProfile?desktopFixture():night?nightFixture():save;
 const cpuRate=Number(process.env.MOBILE_CPU_RATE||1);
 const maxBuffer=process.env.MOBILE_MAX_BUFFER?.split('x').map(Number);
 const expectedLimits=process.env.MOBILE_EXPECT_RENDER_LIMIT?.split('x').map(Number);
 const expectedGraphics=expectedLimits?{mode:gameplayProfile??'auto',limits:expectedLimits}:undefined;
 const graphicsLabel=process.env.MOBILE_EXPECT_GRAPHICS_LABEL;
 const label=process.env.MOBILE_RUN_LABEL||'';
 const hostPath=process.env.MOBILE_HOST_OVERRIDE;
 const assetWitness=process.env.MOBILE_ASSET_WITNESS;
 assert.ok(Number.isFinite(cpuRate)&&cpuRate>=1,'Use MOBILE_CPU_RATE=1 or higher');
 if(maxBuffer)assert.ok(maxBuffer.length===2&&maxBuffer.every(x=>Number.isInteger(x)&&x>0),'Use MOBILE_MAX_BUFFER=720x405');
 if(expectedLimits)assert.ok(expectedLimits.length===2&&expectedLimits.every(x=>Number.isInteger(x)&&x>0),'Use MOBILE_EXPECT_RENDER_LIMIT=864x486');
 assert.ok(/^[a-z0-9-]*$/.test(label),'Use an alphanumeric run label');
 if(visualProfile)assert.ok(['standard','reduced'].includes(visualProfile)&&!fresh,'Visual mode uses a seeded Standard or Flow camera');
 if(gameplayProfile)assert.ok(['standard','reduced'].includes(gameplayProfile)&&!desktopEntry&&!visualProfile&&!fresh,
  'Gameplay profile overrides are for saved game touch routes');
 if(hostPath)assert.ok(label,'Use MOBILE_RUN_LABEL to keep diagnostic overlays separate from exact package results');
 const output=resolve('artifacts/mobile-city-performance',basename(target)+(ranges?'-range':'')+(cpuRate>1?`-cpu${cpuRate}`:'')+
  (night?'-night':'')+(fresh?'-fresh':'')+(diagnostics?'-diag':'')+(workerProbe?'-workers':'')+(assetWitness?'-asset':'')+(desktopEntry?'-desktop-entry':'')+
  (longRoute?'-long':'')+(entryTail?'-entry':'')+(residenceWalk?'-residence-walk':'')+(skipIntro?'-skip-intro':'')+
  (visualProfile?'-visual-'+visualProfile:'')+(gameplayProfile?'-mobile-'+gameplayProfile:'')+(label?'-'+label:''));
 await mkdir(output,{recursive:true});
 const digest=createHash('sha256').update(await readFile(resolve(target,'forgeax-dist.json'))).digest('hex');
 const override=hostPath?{path:resolve(target,'assets',basename(hostPath)),bytes:await readFile(resolve(hostPath))}:undefined;
 if(override)await stat(override.path);
 const hostOverride=override?{path:'assets/'+basename(override.path),digest:createHash('sha256').update(override.bytes).digest('hex')}:undefined;
 const {server,sent,requests}=await serve(target,ranges,override,diagnostics||residenceWalk||skipIntro||Boolean(assetWitness));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist',
   '--disable-gpu-driver-bug-workarounds','--disable-dawn-features=tiered_adapter_limits','--force-color-profile=srgb']});
  const context=await browser.newContext(desktopEntry||visualProfile?{viewport:visualProfile?comparisonView:desktop,deviceScaleFactor:1}:{viewport:portrait,isMobile:true,deviceScaleFactor:3,hasTouch:true,
   userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'});
  const page=await context.newPage();
  const errors=[];
  const consoleErrors=[];
  const workers=new Set();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
   if(message.type()==='error')consoleErrors.push({text:message.text(),location:message.location()});
  });
  page.on('worker',worker=>workers.add(worker.url()));
  if(!fresh)await page.addInitScript(loadFixture,{key,save:fixture,standard:desktopEntry,graphics:visualProfile??gameplayProfile});
  if(diagnostics||desktopEntry||skipIntro)await page.addInitScript(installDiagnostics);
  if(workerProbe)await page.addInitScript(installWorkerProbe);
  const cdp=await context.newCDPSession(page);
  if(cpuRate>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuRate});
  if(diagnostics){
   await cdp.send('Profiler.enable');
   await cdp.send('Profiler.setSamplingInterval',{interval:2500});
   await cdp.send('Profiler.start');
  }
  if(!desktopEntry&&!visualProfile)await setPhone(page,cdp,portrait);
  const boot=Date.now();
  const assetResponses=()=>requests.filter(request=>request.path.includes(assetWitness)).map(({start,end,...request})=>
   ({...request,startMs:start-boot,endMs:end-boot}));
  const url='http://localhost:'+server.address().port+'/?play=cultivation&cultivation-slot='+slot;
  const screenshot=name=>page.screenshot({path:resolve(output,name+'.png'),scale:'css'});
  if(visualProfile){
   const views=await compareAnchoredViews(page,url,screenshot,visualProfile,fixture.hours,process.env.MOBILE_VISUAL_SCENES);
   if(diagnostics)await writeDiagnostics(page,cdp,output,requests);
   const report={directory,digest,ranges,cpuRate,profile:visualProfile,hour:fixture.hours,errors,consoleErrors,views};
   await writeFile(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n');
   console.log(JSON.stringify(report));
   assert.deepEqual(errors,[]);
   assert.deepEqual(consoleErrors,[]);
   return;
  }
  await page.goto(url,{waitUntil:'commit'});
  const read=()=>page.evaluate(key=>{
   const envelope=JSON.parse(localStorage.getItem(key)||'null');
   if(!envelope?.city)throw Error('No street position in the current save');
   return envelope.city;
  },key);
  if(desktopEntry&&!fresh){
   const {phases,...entry}=await packagedDesktop(page,boot,sent,read,screenshot);
   const adapter=await page.evaluate(async()=>{
    const info=(await navigator.gpu?.requestAdapter())?.info;
    return {vendor:info?.vendor,architecture:info?.architecture,fallback:info?.isFallbackAdapter};
   });
   const report={directory,digest,ranges,cpuRate,hour:fixture.hours,mode:'standard',adapter,errors,consoleErrors,...entry};
   await writeFile(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n');
   await writeFile(resolve(output,'diagnostics.json'),JSON.stringify(phases,null,2)+'\n');
   console.log(JSON.stringify(report));
   assert.deepEqual(errors,[]);
   return;
  }
  if(fresh){
   const opening=await packagedFresh(page,cdp,screenshot,boot,sent,desktopEntry,skipIntro);
   console.error(JSON.stringify({directory,opening}));
   const walking=residenceWalk?await walkFreshResidence(page,screenshot):undefined;
   if(diagnostics||residenceWalk||skipIntro)await writeDiagnostics(page,cdp,output,requests,diagnostics);
   const report={directory,digest,hostOverride,ranges,cpuRate,errors,consoleErrors,opening,walking};
   await writeFile(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n');
   console.log(JSON.stringify(report));
   assert.deepEqual(errors,[]);
   if(residenceWalk)assert.ok(walking.exited,'Timed residence route reached no active street after doorway reapproach');
   return;
  }
  await readyStreet(page);
  const bootMs=Date.now()-boot;
  if(diagnostics)await mark(page,'streetReady');
  const transferredByReady=sent();
  console.error(JSON.stringify({directory,bootMs,transferredByReady}));
  const meshWorkersByReady=workerProbe?await page.evaluate(()=>window.mobileQaCityMeshWorkers):undefined;
  if(meshWorkersByReady)console.error(JSON.stringify({directory,meshWorkersByReady}));
  const witnessedAssetsByReady=assetWitness?assetResponses():undefined;
  if(witnessedAssetsByReady)console.error(JSON.stringify({directory,witnessedAssetsByReady}));
  const entry=entryTail?await packagedEntryTail(page,cdp,read,sent,screenshot):undefined;
  const result=entry&&!longRoute?{}:await runMobile({page,cdp,read,screenshot,strict:process.env.MOBILE_REQUIRE_FIX==='1',maxBuffer,expectedGraphics});
  const transferredByWalk=sent();
  console.error(JSON.stringify({directory,entry,walking:result.walking,transferredByWalk}));
  let flight,flightError;
  if(!entry||longRoute){
   try{flight=await packagedFlight(page,cdp,screenshot,read,longRoute);}
   catch(error){flightError=error.message;await screenshot('landscape-flight-failed');}
  }
  const transferredByFlight=sent();
  if(graphicsLabel&&!flightError){
   await tap(cdp,page.getByRole('button',{name:'街道菜单',exact:true}));
   await page.getByRole('button',{name:graphicsLabel,exact:true}).waitFor({state:'visible',timeout:12000});
   await screenshot('landscape-graphics-menu');
  }
  if(diagnostics)await writeDiagnostics(page,cdp,output,requests);
  const adapter=await page.evaluate(async()=>{
   const gpu=await navigator.gpu?.requestAdapter();
   const info=gpu?.info;
   return {vendor:info?.vendor,architecture:info?.architecture,fallback:info?.isFallbackAdapter};
  });
  const isolated=await page.evaluate(()=>crossOriginIsolated);
  const meshWorkers=workerProbe?await page.evaluate(()=>window.mobileQaCityMeshWorkers):undefined;
  const witnessedAssets=assetWitness?assetResponses():undefined;
  const report={directory,digest,hostOverride,bootMs,adapter,ranges,cpuRate,isolated,hour:fixture.hours,errors,consoleErrors,workers:[...workers],
   meshWorkersByReady,meshWorkers,witnessedAssetsByReady,witnessedAssets,transferredByReady,transferredByWalk,transferredByFlight,
   graphicsLabel,entry,...result,flight,flightError};
  await writeFile(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
  assert.deepEqual(errors,[]);
  assert.equal(flightError,undefined);
  if(workerProbe)assert.ok(meshWorkers.some(worker=>/\/city-mesh-reader\.worker-[\w-]+\.js$/.test(new URL(worker.url).pathname)&&worker.geometry>0),
   'Expected the shipped city mesh Worker to return geometry: '+JSON.stringify(meshWorkers));
  if(assetWitness)assert.ok(witnessedAssets.length,'Expected a response for '+assetWitness);
 }finally{await browser?.close();await new Promise(done=>server.close(done));}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 assert.ok(process.argv[2],'Pass the packaged dist directory');
 await packaged(process.argv[2]);
}
