import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream,realpathSync} from 'node:fs';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {basename,extname,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createStore,evolve,SAVE_KEY} from '../shanghai/cultivation-state.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const shots=fileURLToPath(new URL('../artifacts/city-real-light/',import.meta.url));
const reportId='shanghai.player';
const desktop={width:1280,height:720};
const landscape={width:844,height:390};
const residence={id:'frontage',stop:'home',position:[170.41,-1/6,-689.39]};
const roof={id:'elevated',stop:'school',position:[151,16.125,-238.5]};
const roofFacing=-1.9;
const userAgent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function fixtureSave({stop,position}){
 let save=createStore({getItem:()=>null},SAVE_KEY,{startAtEarlyQi:true,suspendTasks:true}).data;
 for(let i=0;i<8;i++)save=evolve(save,{type:'rest'});
 const [x,y,z]=position;
 return evolve(evolve(save,{type:'leaveHome'}),{type:'cityMove',id:stop,x,y,z});
}

function configure({fixture,quality,slot}){
 const params=new URLSearchParams(location.search);
 if(params.get('cultivation-slot')!==slot)return;
 localStorage.setItem(fixture.key,JSON.stringify(fixture.save));
 if(quality==='auto')localStorage.removeItem('shanghai-pearl.graphics');
 else localStorage.setItem('shanghai-pearl.graphics',quality);
}

async function boot(page,{site,phone,play,address,quality=phone?'reduced':'standard'}){
 const slot='real-light-'+site.id;
 const key=SAVE_KEY+'.'+slot;
 const save=fixtureSave(site);
 const options={fixture:{key,save},quality,slot};
 if(play){
  await page.evaluate(({key,save,slot,quality})=>{
   const url=new URL(location.href);
   url.hash='';url.searchParams.delete('view');url.searchParams.delete('walk');
   url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
   history.replaceState(null,'',url);
   localStorage.setItem(key,JSON.stringify(save));
   if(quality==='auto')localStorage.removeItem('shanghai-pearl.graphics');
   else localStorage.setItem('shanghai-pearl.graphics',quality);
  },{key,save,slot,quality});
  await play.reload();
 }else{
  await page.addInitScript(configure,options);
  const url=new URL(address);
  url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
  await page.goto(url.href,{waitUntil:'commit'});
 }
 await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
 await page.locator(phone?'#city-journey .street-pad':'#city-journey').waitFor({state:'visible',timeout:60000});
 await page.waitForFunction(view=>{
  const text=document.getElementById('native-info')?.textContent??'';
  const canvas=document.getElementById('app');
  return text.includes('沿街步行')&&!text.includes('载入中')&&!text.includes('载入失败')&&
   innerWidth===view.width&&innerHeight===view.height&&canvas?.forgeaxFrameProgress?.completed?.presentation==='ready';
 },phone?landscape:desktop,{timeout:120000});
 if(play)await play.waitFor(s=>s.ready&&s.mode==='street'&&s.cityDetails?.districts?.nearReady,{read:reportId,timeoutMs:120000});
 const snapshot=()=>page.evaluate(key=>{
  const save=JSON.parse(localStorage.getItem(key));
  const canvas=document.querySelector('#app');
  return {position:[save.city.x,save.city.y,save.city.z],hours:save.hours,
   view:[innerWidth,innerHeight,devicePixelRatio],buffer:[canvas.width,canvas.height],
   coarse:matchMedia('(pointer:coarse)').matches};
 },key);
 return async()=>({...await snapshot(),...await play?.state(reportId)});
}

function frames(page,duration=2200){
 return page.evaluate(ms=>new Promise((resolve,reject)=>{
  const canvas=document.getElementById('app'),gaps=[];
  let first=0,previous=0,lastId=-1;
  const stop=()=>{clearTimeout(timer);window.removeEventListener('forgeax:frame-completed',completed,true);};
  function completed({detail}){
   if(detail?.presentation!=='ready'||detail.frameId<=lastId||
      canvas.forgeaxFrameProgress?.completed?.worldIdentity!==detail.worldIdentity)return;
   lastId=detail.frameId;
   const now=performance.now();
   if(first)gaps.push(now-previous);else first=now;
   previous=now;
   if(now-first<ms)return;
   stop();gaps.sort((a,b)=>a-b);
   const round=n=>Math.round(n*10)/10;
   resolve({fps:round(gaps.length*1000/(now-first)),frames:gaps.length,
    p95:round(gaps[Math.ceil(gaps.length*.95)-1]),long:gaps.filter(n=>n>50).length});
  }
  const timer=setTimeout(()=>{stop();reject(Error('No completed frame sample'));},30000);
  window.addEventListener('forgeax:frame-completed',completed,true);
 }),duration);
}

function lightSample(state,max,receiver){
 const {limit,active}=state.localLights??{};
 assert.ok(Number.isInteger(limit)&&limit>0&&limit<=max,'Unexpected real-light budget '+limit);
 assert.ok(active.length<=limit,'Exceeded real-light budget');
 const nearby=active.map(light=>({...light,distance:Math.hypot(light.x-state.position[0],
  light.y-state.position[1]-1.04,light.z-state.position[2])}));
 assert.ok(nearby.every(light=>light.candela>0&&light.range>0));
 if(receiver)assert.ok(nearby.some(light=>light.distance<light.range),
  'No active lamp reaches the character '+JSON.stringify({position:state.position,nearby}));
 return {limit,active:nearby};
}

async function turn(page,cdp,phone,radians){
 const canvas=await page.locator('#app').boundingBox();
 const x=canvas.x+canvas.width*.50,y=canvas.y+canvas.height*.46;
 const move=-radians/.006;
 const steps=Math.ceil(Math.abs(move)/(canvas.width*.29));
 for(let i=0;i<steps;i++){
  if(phone){
   const start={id:1,x,y};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
   try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...start,x:x+move/steps}]});}
   finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }else{
   await page.mouse.move(x,y);await page.mouse.down();
   try{await page.mouse.move(x+move/steps,y);}finally{await page.mouse.up();}
  }
 }
}

async function nightRoute({page,cdp,phone,play,address,screenshot}){
 const prefix=phone?'flow':'standard';
 const press=async name=>{
  const button=page.getByRole('button',{name,exact:true});
  if(!phone){await button.click({timeout:18000});return;}
  await button.click({trial:true,timeout:18000});
  const point=await button.evaluate(node=>{
   const {x,y,width,height}=node.getBoundingClientRect();
   const target={x:x+width/2,y:y+height/2};
   if(!node.contains(document.elementFromPoint(target.x,target.y)))throw Error('Flight control is obscured');
   return target;
  });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,...point}]});
  await page.waitForTimeout(85);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 const record=async(read,name)=>{
  const s=await read();
  const streaming=s.cityDetails?.districts;
  const world=s.mode?{yaw:s.yaw,heading:s.heading,flight:s.city?.flight,graphics:s.graphics,streaming,
   localLights:lightSample(s,phone?2:6,name==='street'||name==='hover')}:{};
  if(streaming){
   assert.equal(streaming.failures,0,'A city district or sign failed to stream');
   if(phone&&name==='street'){
    assert.ok(streaming.lodResidents>0,'Flow should load a compact variant on the residence route');
    assert.ok(streaming.lodSavedTriangles>0,'Compact districts should save triangle submissions');
   }else if(!phone)assert.equal(streaming.lodResidents,0,'Standard quality should use the original districts');
  }
  if(phone){
   assert.ok(s.buffer[0]*s.buffer[1]<=(play?720*405:864*486),'Flow mode exceeded mobile canvas budget');
   assert.ok(s.coarse&&s.view[2]===3,'Phone profile needs DPR 3 and coarse input');
   if(world.graphics)assert.ok(world.graphics.mobile&&world.graphics.reduced);
  }
  await screenshot(prefix+'-'+name);
  return {position:s.position,positionSource:play?'live':'save',hours:s.hours,view:s.view,buffer:s.buffer,coarse:s.coarse,...world};
 };
 const getStreet=await boot(page,{site:residence,phone,play,address});
 const streetTiming=await frames(page);
 const street=await record(getStreet,'street');
 let lightingMotion;
 if(play){
  const initial=new Map(street.localLights.active.map(light=>[light.key,light.candela]));
  const varying=s=>s.localLights?.active.find(light=>initial.has(light.key)&&
   Math.abs(light.candela-initial.get(light.key))>=1);
  await play.waitFor(s=>!!varying(s),{read:reportId,timeoutMs:12000});
  const changed=varying(await play.state(reportId));
  lightingMotion={key:changed.key,from:initial.get(changed.key),to:changed.candela};
  await screenshot(prefix+'-street-light-shift');
 }
 let walk;
 if(phone){
  const pad=page.locator('#city-journey .street-pad');
  const {x,y,width,height}=await pad.boundingBox();
  const origin={id:1,x:x+width/2,y:y+height/2};
  const drag={...origin,y:origin.y-height*.26};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});
  try{
   assert.equal(await pad.getAttribute('data-held'),'','Movement stick must accept touch');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[drag]});
   walk=await frames(page);
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 }else{
  await page.keyboard.down('KeyW');
  try{walk=await frames(page);}finally{await page.keyboard.up('KeyW');}
 }
 if(!play)await page.waitForFunction(({slot,x,z})=>{
  const city=JSON.parse(localStorage.getItem(slot))?.city;
  return city&&Math.hypot(city.x-x,city.z-z)>.65;
 },{slot:SAVE_KEY+'.real-light-'+residence.id,x:street.position[0],z:street.position[2]},{timeout:10000});
 const end=await record(getStreet,'walk');
 const walkMeters=Math.hypot(street.position[0]-end.position[0],street.position[2]-end.position[2]);
 assert.ok(walkMeters>.65,'Walk travel '+walkMeters+' m');

 const getRoof=await boot(page,{site:roof,phone,play,address});
 // Look toward the elevated east façade from a verified lower roof. The city
 // restores yaw from the save's stop, then resets to facing at takeoff.
 const arrivalYaw=Math.atan2(roof.position[0]-115.35,roof.position[2]+204.8);
 await turn(page,cdp,phone,Math.PI*2+roofFacing-arrivalYaw);
 await frames(page,1000);
 const deck=await record(getRoof,'roof');
 const hud=page.locator('#city-journey');
 for(let attempt=0;attempt<(phone?3:1);attempt++){
  await press('身法');
  const started=await page.waitForFunction(()=>document.querySelector('#city-journey')?.hasAttribute('data-flying')||
   document.querySelector('#city-journey .flight-notice')?.hidden===false,{},{timeout:24000}).then(()=>true,()=>false);
  if(started)break;
 }
 const notice=await hud.locator('.flight-notice').evaluate(node=>node.hidden?'':node.textContent);
 assert.equal(await hud.getAttribute('data-flying'),'', 'Takeoff did not start '+JSON.stringify({notice,deck}));
 if(play)await play.waitFor(s=>s.city?.flight==='flight'&&s.position[1]>deck.position[1]+5,{read:reportId,timeoutMs:18000});
 else await frames(page,1500);
 await turn(page,cdp,phone,roofFacing);
 const hoverTiming=await frames(page);
 const hover=await record(getRoof,'hover');
 if(play)assert.equal(hover.flight,'flight');
 await press('收起');
 await page.locator('#city-journey[data-flying]').waitFor({state:'detached',timeout:24000});
 if(play)await play.waitFor(s=>s.city&&!s.city.flight&&Math.abs(s.position[1]-deck.position[1])<.5,
  {read:reportId,timeoutMs:20000});
 const landing=await record(getRoof,'landing');
 assert.ok(Math.abs(landing.position[1]-deck.position[1])<.5,'Landing did not return to the roof');
 return {street,streetTiming,walk,walkMeters,deck,hover,hoverTiming,landing,lightingMotion};
}

export default async function(play){
 const page=play.page;
 await page.emulateMedia({reducedMotion:'no-preference'});
 const view=await page.evaluate(()=>[innerWidth,innerHeight]);
 const phone=view[0]<1000;
 const cdp=await page.context().newCDPSession(page);
 const configurePhone=async()=>{
  await cdp.send('Emulation.setDeviceMetricsOverride',{...landscape,deviceScaleFactor:3,mobile:true,
   screenOrientation:{type:'landscapePrimary',angle:90}});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 };
 if(phone){
  await page.setViewportSize(landscape);
  await configurePhone();
 }
 try{return await nightRoute({page,cdp,phone,play,screenshot:async name=>{
  await play.screenshot(name);
  // Owner capture restores its viewport settings. Restore touch and DPR before
  // continuing the manual mobile route.
  if(phone)await configurePhone();
 }});}
 finally{await cdp.detach();}
}

export async function reviewUtilityRoofCamera(play){
 const page=play.page,site={id:'utility-roof',stop:'school',position:[290.005,41.5625,-261.616]};
 const read=await boot(page,{site,phone:false,play});
 const before=await read(),turnTo=-1.482;
 const angle=Math.atan2(Math.sin(turnTo-before.yaw),Math.cos(turnTo-before.yaw));
 await turn(page,null,false,angle);
 const canvas=await page.locator('#app').boundingBox();
 const x=canvas.x+canvas.width*.5,y=canvas.y+canvas.height*.46;
 await page.mouse.move(x,y);await page.mouse.down();
 try{await page.mouse.move(x,y-94);}finally{await page.mouse.up();}
 await frames(page,700);
 const close=await read();
 function boom(state){
  const [x,y,z]=state.position,[cx,cy,cz]=state.cameraPosition;
  return Math.hypot(cx-x,cy-y-1.12,cz-z);
 }
 assert.ok(Math.abs(close.position[1]-site.position[1])<.3,'Roof seat must remain grounded');
 const near=boom(close);
 assert.ok(near>1.25&&near<2.3,'Camera should clear the roof housing: '+near+' m');
 await play.screenshot('utility-roof-camera-clearance');
 await turn(page,null,false,Math.PI);
 await frames(page,800);
 const open=boom(await read());
 assert.ok(open>3.3,'Camera should recover its normal distance after turning: '+open+' m');
 await play.screenshot('utility-roof-open-angle');
 return {near,open,position:close.position};
}

export async function reviewStreetLandingCamera(play){
 const page=play.page,site={id:'street-landing-camera',stop:'school',position:[296.903,1/12,-266.281]};
 const read=await boot(page,{site,phone:false,play});
 const before=await read(),wantedYaw=-1.17;
 await turn(page,null,false,Math.atan2(Math.sin(wantedYaw-before.yaw),Math.cos(wantedYaw-before.yaw)));
 const canvas=await page.locator('#app').boundingBox();
 const x=canvas.x+canvas.width*.5,y=canvas.y+canvas.height*.46;
 await page.mouse.move(x,y);await page.mouse.down();
 try{await page.mouse.move(x,y-94);}finally{await page.mouse.up();}
 await frames(page,900);
 const {position,cameraPosition}=await read();
 assert.ok(Math.hypot(position[0]-site.position[0],position[2]-site.position[2])<.1);
 assert.ok(Math.abs(position[1]-site.position[1])<.15);
 const boom=Math.hypot(cameraPosition[0]-position[0],cameraPosition[1]-position[1]-1.12,cameraPosition[2]-position[2]);
 assert.ok(boom>.67,'Camera must leave the landed character visible');
 await play.screenshot('street-landing-camera-clearance');
 return {position,cameraPosition,boom};
}

export async function reviewMobileAuto(play){
 const page=play.page,viewport=page.viewportSize();
 const cdp=await page.context().newCDPSession(page);
 try{
  await page.setViewportSize(landscape);
  await cdp.send('Emulation.setDeviceMetricsOverride',{...landscape,deviceScaleFactor:3,mobile:true,
   screenOrientation:{type:'landscapePrimary',angle:90}});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const read=await boot(page,{site:residence,phone:true,quality:'auto',play});
  const before=await read();
  assert.deepEqual(before.graphics,{mode:'auto',mobile:true,reduced:false,fullPresentation:true,renderLimit:864});
  assert.equal(before.localLights.limit,6);
  assert.equal(before.cityDetails.districts.lodResidents,0);
  assert.ok(before.coarse&&before.view[2]===3&&before.buffer[0]>=850&&before.buffer[1]>=480);
  const pad=page.locator('#city-journey .street-pad');
  const {x,y,width,height}=await pad.boundingBox();
  const center={id:1,x:x+width/2,y:y+height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});
  let timing;
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...center,y:center.y-height*.26}]});
   timing=await frames(page,1600);
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  const after=await read();
  const distance=Math.hypot(after.position[0]-before.position[0],after.position[2]-before.position[2]);
  assert.ok(distance>.45,'Mobile Auto touch walk '+distance+'m');
  assert.deepEqual(after.buffer,before.buffer);
  await play.screenshot('mobile-auto-street-walk');
  return {graphics:after.graphics,lights:after.localLights.limit,buffer:after.buffer,distance,timing};
 }finally{
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await cdp.detach();
  if(viewport)await page.setViewportSize(viewport);
 }
}

const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png'};

async function serve(directory,override){
 const server=createServer(async(req,res)=>{
  try{
   const request=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   const path=resolve(directory,'.'+(request==='/'?'/index.html':request));
   if(!path.startsWith(directory+sep))throw Error('Path is outside package');
   const patched=override?.path===path?override.body:undefined;
   const size=patched?patched.length:(await stat(path)).size;
   res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Content-Length':size});
   if(patched)res.end(patched);else createReadStream(path).pipe(res);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
 return server;
}

async function packaged(chromium,directory,suffix='',override){
 const output=resolve(shots,basename(directory)+suffix);
 await mkdir(output,{recursive:true});
 const manifest=resolve(directory,'forgeax-dist.json');
 const hashManifest=async()=>createHash('sha256').update(await readFile(manifest)).digest('hex');
 const digest=await hashManifest();
 const server=await serve(directory,override);
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist',
   '--disable-gpu-driver-bug-workarounds','--disable-dawn-features=tiered_adapter_limits','--force-color-profile=srgb']});
  const result={directory,digest,errors:[],profiles:{},override:override?.path};
  const receipt=resolve(output,'report.json');
  const selected=process.env.CITY_LIGHT_PROFILE;
  if(selected&&!override){
   const previous=await readFile(receipt,'utf8').then(JSON.parse).catch(()=>null);
   if(previous?.digest===digest)result.profiles=previous.profiles;
  }
  const saveReport=()=>writeFile(receipt,JSON.stringify(result,null,2)+'\n');
  const profiles=override||selected==='standard'?[false]:selected==='flow'?[true]:[false,true];
  for(const phone of profiles){
   const context=await browser.newContext({viewport:phone?landscape:desktop,isMobile:phone,hasTouch:phone,
    deviceScaleFactor:phone?3:1,userAgent:phone?userAgent:undefined,reducedMotion:'reduce'});
   try{
    const page=await context.newPage(),cdp=await context.newCDPSession(page);
    if(phone)await cdp.send('Emulation.setDeviceMetricsOverride',{...landscape,deviceScaleFactor:3,mobile:true,
     screenOrientation:{type:'landscapePrimary',angle:90}});
    page.on('pageerror',error=>result.errors.push(error.message));
    const screenshot=name=>page.screenshot({path:resolve(output,name+'.png'),scale:'css'});
    const address='http://localhost:'+server.address().port+'/';
    result.profiles[phone?'flow':'standard']=await nightRoute({page,cdp,phone,address,screenshot});
    result.adapter??=await page.evaluate(async()=>{
     const gpu=await navigator.gpu?.requestAdapter();
     const info=gpu?.info;
     return {vendor:info?.vendor,architecture:info?.architecture,fallback:info?.isFallbackAdapter};
    });
    await saveReport();
   }catch(error){
    result.failed=phone?'flow':'standard';
    result.errors.push(String(error.message??error));
    await saveReport();
    throw error;
   }finally{await context.close();}
  }
  assert.equal(await hashManifest(),digest,'Package changed while collecting its screenshots');
  assert.deepEqual(result.errors,[]);
  console.log(JSON.stringify(result));
 }finally{await browser?.close();await new Promise(done=>server.close(done));}
}

async function main(before,after){
 assert.ok(before,'Pass the previous package and optionally the candidate package');
 const require=createRequire(realpathSync(resolve(root,'node_modules/@forgeax/engine/package.json')));
 const {chromium}=require('playwright');
  if(process.env.CITY_LIGHT_SKIP_BEFORE!=='1')await packaged(chromium,resolve(before));
 if(!after)return;
 const candidate=resolve(after);
 await packaged(chromium,candidate);
 const {CITY_LIGHT_OFF_FILE:file,CITY_LIGHT_OFF_MATCH:match,CITY_LIGHT_OFF_VALUE:value}=process.env;
 if(!file)return;
 assert.ok(match&&value!==undefined,'Set CITY_LIGHT_OFF_MATCH and CITY_LIGHT_OFF_VALUE');
 const path=resolve(candidate,file);
 assert.ok(path.startsWith(candidate+sep),'OFF comparison must target a package file');
 const source=await readFile(path,'utf8');
 assert.equal(source.split(match).length,2,'OFF comparison must replace exactly one expression');
 await packaged(chromium,candidate,'-lights-off',{path,body:Buffer.from(source.replace(match,value))});
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 await main(process.argv[2],process.argv[3]);
}

// Owner-only, isolated save for the real-time traversal regression.
export const bootFlightSurvey=(play)=>boot(play.page,{site:roof,phone:false,play,quality:'auto'});

// Start on the centre line of the gate, clear of the kerb bollard.
export const bootWalkingSurvey=(play)=>boot(play.page,{site:{...residence,id:'front-gate',position:[175.16,-1/6,-686.1]},phone:false,play,quality:'auto'});

// A private fixture slot per street, using the same ordinary save and reload
// path as the home and rooftop routes. No teleport in the measured walks.
export const bootDistrictWalk=(play,id,position)=>boot(play.page,{
 site:{stop:'home',id,position},phone:false,play,quality:'auto'
});
