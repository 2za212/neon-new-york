import {bootFlightSurvey,bootWalkingSurvey} from './city-real-light-play.mjs';
import {recordTour} from './record-city-tour.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out=new URL('../artifacts/play/scripts/tide-delivery/',import.meta.url);
export default async function riverFlight(play) {
 const {page}=play,read='shanghai.player';
 await mkdir(out,{recursive:true});
 let get=await bootFlightSurvey(play);
 const checkpoints=[];
 const log=async(name,shoot=false)=>{
  const s=await get();
  const v={name,mode:s.mode,position:s.position,eye:s.cameraPosition,angle:[s.yaw,s.pitch],buffer:s.buffer,flight:s.city?.flight,graphics:s.graphics,workerReads:s.cityMeshWorkerReads,tiles:s.cityDetails?.districts};
  v.arrival=s.streetArrival;
  v.vehicles=s.cityDetails?.festival?.road;
  checkpoints.push(v);
  if(shoot){
   await page.evaluate(name=>{document.documentElement.dataset.forgeaxCaptureReady=name},name);
   await play.screenshot(name);
  }
  return v;
 };
 const look=async(dx,dy)=>{
  await page.mouse.move(698,306);await page.mouse.down();
  try{await page.mouse.move(698+dx,306+dy,{steps:8});}finally{await page.mouse.up();}
 };
 const sample=async(ms)=>page.evaluate(ms=>new Promise((resolve,reject)=>{
  const start=performance.now(),gaps=[],long=[],counts={};
  const tasks=[];
  const note=entries=>{for(const e of entries)tasks.push({at:Math.round(e.startTime-start),duration:Math.round(e.duration)});};
  let observer;
  if(globalThis.PerformanceObserver?.supportedEntryTypes.includes('longtask')){
   observer=new PerformanceObserver(batch=>note(batch.getEntries()));
   observer.observe({type:'longtask'});
  }
  let previous=start,end=start,last=-1;
  function frame(e){
   const d=e.detail;
   if(!d||last===d.frameId)return;
   last=d.frameId;
   counts[d.presentation]=(counts[d.presentation]||0)+1;
   if(d.presentation!=='ready')return;
   end=performance.now();
   const gap=end-previous;gaps.push(gap);
   if(gap>50)long.push({ms:Math.round(gap),at:Math.round(end-start)});
   previous=end;
   if(end-start>=ms)finish();
  }
  function finish(){
   clearTimeout(timer);window.removeEventListener('forgeax:frame-completed',frame,true);
   if(observer){note(observer.takeRecords());observer.disconnect();}
   if(!gaps.length||end-start<ms-20)return reject(Error('no rendered frames for flight sample'));
   gaps.sort((a,b)=>a-b);
   const round=n=>Math.round(n*10)/10,pc=n=>round(gaps[Math.ceil(gaps.length*n)-1]);
   resolve({duration:round(end-start),fps:round(gaps.length*1000/(end-start)),frames:gaps.length,p50:pc(.5),p95:pc(.95),p99:pc(.99),worst:pc(1),long,counts,tasks});
  }
  const timer=setTimeout(finish,ms+20000);
  window.addEventListener('forgeax:frame-completed',frame,true);
 }),ms);
 const report={checkpoints,windows:[]};
 const save=()=>writeFile(new URL('flight.json',out),JSON.stringify(report,null,2));
 const fitWindow=async(width,height,name)=>{
  const initial=page.viewportSize();
  try{
   await page.setViewportSize({width,height});
   await play.advance(.75,{read,render:true});
   const sizes=await page.evaluate(tag=>{
    const rect=sel=>{
     const b=document.querySelector(sel)?.getBoundingClientRect();
     return b&&{x:b.left,y:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height};
    };
    document.documentElement.dataset.forgeaxCaptureReady=tag;
    return {width:innerWidth,height:innerHeight,app:rect('#app'),shell:rect('#app-shell'),
     info:rect('#city-journey .journey-status'),menu:rect('#city-journey .nav')};
   },name);
   const s=await get();
   report.windows.push({name,...sizes,buffer:s.buffer,position:s.position,eye:s.cameraPosition});
   await save();
   await play.screenshot(name);
   assert.equal(sizes.width,width);assert.equal(sizes.height,height);
   for(const box of [sizes.app,sizes.shell]){
    assert.ok(Math.abs(box.width-width)<1&&Math.abs(box.height-height)<1&&Math.abs(box.y)<1&&Math.abs(box.x)<1,'Letterbox at '+name);
   }
   const {info,menu}=sizes;
   assert.ok(info.width>0&&menu.width>0&&info.right<=menu.x&&info.x>=-1&&menu.right<=width+1&&Math.min(info.y,menu.y)>=-1,'HUD at '+name);
  }finally{
   if(initial)await page.setViewportSize(initial);
   await play.advance(.44,{read,render:true});
  }
 };
 await log('roof-survey');
 // Include the first activation itself. The steady-state sample deliberately
 // starts later so a blocked first presentation cannot hide inside a mean.
 await page.evaluate(()=>{
  const button=document.querySelector('#city-journey [data-flight]');
  button.addEventListener('click',()=>{
   const start=performance.now();
   let prior=start,count=0,worst=0,first=0,pending=0,long=0;
   const frame=({detail})=>{
    if(detail.presentation!=='ready'){pending++;return;}
    const now=performance.now(),gap=now-prior;
    if(!count)first=gap;
    if(gap>50)long++;
    worst=Math.max(worst,gap);
    prior=now;count++;
   };
   window.addEventListener('forgeax:frame-completed',frame,true);
   window.flightStartReading=()=>{
    window.removeEventListener('forgeax:frame-completed',frame,true);
    return {first,worst,count,pending,long,duration:prior-start};
   };
  },{capture:true,once:true});
 });
 await page.getByRole('button',{name:'身法',exact:true}).click({timeout:60000});
 await play.waitFor(s=>s.city?.flight==='flight',{read,timeoutMs:40000});
 report.launch=await page.evaluate(()=>window.flightStartReading());
 assert.ok(report.launch.count>0,'Takeoff produced no completed frame');
 await play.advance(.5,{read,render:true});
 await log('lift-clear',true);
 // Keep screenshots out of timed sections. Each sample spans real displayed
 // frames, including the gaps spent waiting for pending graphics pipelines.
 await look(0,-123);
 await page.keyboard.down('KeyW');await page.keyboard.down('ShiftLeft');
 try{
  report.climb=await sample(4600);
  await log('climb');
  await look(0,119);
  report.crossing=await sample(5500);
  await log('cross');
  await look(-198,3);
  report.turn=await sample(4600);
  await log('turn');
  await look(-314,36);
  report.return=await sample(5200);
 }finally{
  await page.keyboard.up('ShiftLeft');await page.keyboard.up('KeyW');
  await save();
 }
 // Record the busy handoff when the full meshes resume after a sprint.
 report.slowdown=await sample(2800);
 await save();
 await play.advance(.52,{read,render:true});await log('city-flight',true);
 await look(53,116);await play.advance(.58,{read,render:true});await log('roof-overview',true);
 await look(-186,-253);await play.advance(.64,{read,render:true});await log('cloud-rim',true);
 await look(70,158);
 await fitWindow(854,471,'flight-window');
 await save();
 if(process.env.SHANGHAI_RECORD_CACHE){
  const ride=await bootFlightSurvey(play);
  const before=await ride();
  // Repeat the route with a separate recording. Keep normal input and the
  // compositor clock, including steering, braking and hovering at the end.
  await recordTour(page,'flight',async()=>{
   await sample(560);
   await page.getByRole('button',{name:'身法',exact:true}).click({timeout:15000});
   await play.waitFor(s=>s.city?.flight==='flight',{read,timeoutMs:40000});
   await look(0,-123);
   await page.keyboard.down('KeyW');
   try{
    await sample(560);
    await page.keyboard.down('ShiftLeft');
    try{
     await sample(4220);
     await look(0,120);
     await sample(4560);
     await look(-198,4);
     await sample(3800);
     await look(-314,36);
     await sample(4300);
    }finally{await page.keyboard.up('ShiftLeft');}
    await sample(1640);
   }finally{await page.keyboard.up('KeyW');}
   await sample(1180);
   await look(-110,67);
   await sample(1300);
  });
  const after=await ride();
  report.ride={from:before.position,to:after.position,mode:after.city?.flight,coverage:after.cityDetails.districts.coverage};
  await save();
  assert.equal(after.city?.flight,'flight');
  assert.ok(Math.hypot(before.position[0]-after.position[0],before.position[2]-after.position[2])>60);
 }
 get=await bootWalkingSurvey(play);
 const start=await log('door');
 // At the saved street position the camera faces the front door. Walk
 // away while looking at the facade. Test entering on a fresh pass.
 await page.keyboard.down('KeyS');
 try{report.walk=await sample(5500);}finally{await page.keyboard.up('KeyS');}
 const end=await log('door-walk',true);
 assert.equal(end.mode,'street','Walk crossed the doorway');
 report.walk.metres=Math.hypot(end.position[0]-start.position[0],end.position[2]-start.position[2]);
 await save();
 assert.ok(report.walk.metres>.65&&report.walk.metres<48,'No street traversal');
 // Measure a continuous camera sweep while the street is still streaming.
 const pan=sample(2300);
 await look(259,18);
 await look(-298,-25);
 await look(39,7);
 report.pan=await pan;
 // Repeat the same motion with no screenshot touching the sample. Retain
 // the whole first sample, including any pending presentation on its boundary.
 const again=sample(2300);
 await look(259,18);
 await look(-298,-25);
 await look(39,7);
 report.steadyPan=await again;
 await save();
 await fitWindow(926,848,'street-window');
 get=await bootWalkingSurvey(play);
 await page.keyboard.down('KeyW');
 try{report.enter=await sample(5900);}finally{await page.keyboard.up('KeyW');}
 const indoors=await log('door-transfer',true);
 await save();
 assert.equal(indoors.mode,'home','Forward movement did not cross the entrance');
 assert.ok(checkpoints.every(c=>c.tiles?.failures===0),'City tile failed during movement');
 for(const c of checkpoints.filter(c=>c.mode==='street')){
  assert.equal(c.tiles.coverage?.footMissing,0,'No active ground under the player at '+c.name);
  assert.deepEqual(c.tiles.missing,[],'Missing both proxy and full representation at '+c.name);
 }
 assert.ok(start.arrival&&start.arrival.baseMs!==null,'Missing save-restore street presentation');
 assert.ok(checkpoints.find(c=>c.name==='cloud-rim').tiles.coverage.flightFrames>0,'No flight coverage samples');
 const a=checkpoints[1].position;
 const travel=Math.max(...checkpoints.slice(2,-3).map(c=>Math.hypot(c.position[0]-a[0],c.position[2]-a[2])));
 assert.ok(travel>100,'Flight route did not cover the neighbouring blocks');
 return {travel,frames:report.climb.frames+report.crossing.frames+report.turn.frames+report.return.frames};
}
