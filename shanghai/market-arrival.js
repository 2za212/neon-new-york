import {riverHorizon} from './arrival-horizon.js';

// A saved street, a portal and a normal walk out of the lobby all need an
// actual frame of the destination. Renderer residency alone is insufficient:
// frame-completed can still refer to the camera that just left the building.
export function streetArrival(ui,render,{kind='street',x,z,journey,failed,retry}){
 const market=kind==='market',doorway=kind==='doorway';
 const sheet=document.createElement('div');
 sheet.className='sh-street-arrival';
 sheet.innerHTML=`${riverHorizon()}<section>
  <div><b>${market?'七街夜市':doorway?'七街里':'上海街道'}</b><span>沪　◆　${market?'07':'上海篇'}</span></div>
  <div class="sh-track"><i></i></div>
  <div><span role="status">正在准备街道</span><button hidden type="button">重试</button></div>
 </section>
 <style>
 .sh-street-arrival{position:absolute;inset:0;z-index:65;display:grid;place-items:center;color:#ffeac8;pointer-events:auto;background:radial-gradient(ellipse at 50% 78%,#3d284e 0%,#142542 42%,#080f20 83%);font:14px/1.4 system-ui,"Microsoft YaHei",sans-serif}
 .sh-street-arrival{overflow:hidden;isolation:isolate;align-items:start;background:#10142e}
 .sh-horizon{position:absolute;bottom:0;width:100%;height:min(65%,46vw);z-index:-1}
 .sh-street-arrival>section{width:min(390px,76%);margin-top:clamp(12px,7vh,88px);padding:16px 20px 13px;background:#0b1630db;border-top:2px solid #ffad76;box-shadow:0 6px 30px #050b2960}
 .sh-street-arrival>section>div{display:flex;align-items:center;justify-content:space-between;min-height:29px}
 .sh-street-arrival b{font-size:19px;letter-spacing:2px}
 .sh-street-arrival b+span{color:#6ce5fa;letter-spacing:2px;font-size:11px}
 .sh-street-arrival>section>div.sh-track{min-height:0;height:3px;background:#263e55;margin:12px 0}
 .sh-track i{display:block;height:100%;width:8%;background:linear-gradient(90deg,#54d6e3,#ffca8f);transition:width .25s}
 .sh-street-arrival [role=status]{font-size:13px}
 .sh-street-arrival button{cursor:pointer;padding:4px 10px;background:#16324c;color:#c5f6ff;border:1px solid #356385}
 .sh-street-arrival button[hidden]{display:none}
 .sh-street-arrival.short{background:#0e1a2a}
 .sh-street-arrival.short>section{visibility:hidden}
 .sh-street-arrival:is(.short,.preview)>.sh-horizon{display:none}
 .sh-street-arrival.preview{background:linear-gradient(transparent 65%,#06091cc9);align-items:end;padding-bottom:7vh}
 </style>`;
 if(doorway)sheet.classList.add('short');
 // The journey HUD is a sibling of the apartment HUD, with its own z-index.
 (ui.parentElement??ui).append(sheet);
 const button=sheet.querySelector('button'),label=sheet.querySelector('[role=status]'),bar=sheet.querySelector('i');
 const targets=[ui.querySelector('.actions'),journey].filter(Boolean);
 const inert=targets.map(t=>t.inert);
 for(const t of targets)t.inert=true;
 const began=performance.now();
 render.setArrivalCovered(true);
 const report={kind,status:'preparing',ms:0,baseMs:null,firstViewMs:null,pending:0,ready:0,retries:0,stages:[]};
 let preview=market,finished=false,base=false,consecutive=0,skipped=false,attempt=began;
 let lastId=-1,timeout,ensembleFrames=0,previewAt;
 let lastEvent=began;
 const loadFailed=()=>failed()||render.reserveFailed;
 function finish(status){
  if(finished)return;
  report.status=status;report.ms=Math.round(performance.now()-began);
  finished=true;
  render.setArrivalCovered(false);
  window.removeEventListener('forgeax:frame-completed',sample,{capture:true});
  clearTimeout(timeout);
  targets.forEach((t,i)=>{t.inert=inert[i];});
  sheet.remove();
 }
 function request(){
  if(finished)return;
  report.retries++;report.status='preparing';attempt=performance.now();
  button.hidden=true;label.textContent='正在重新接入街区';
  retry();
 }
 function offerRetry(){
  if(report.status==='retry')return;
  sheet.classList.remove('short','preview');
  report.status='retry';
  button.hidden=false;button.textContent='重试';button.onclick=request;
  label.textContent=loadFailed()?'街道载入失败':'街道仍在载入';
 }
 function watch(){
  if(finished)return;
  const now=performance.now();
  if(now-began>=360)sheet.classList.remove('short');
  if(!base){
   const floor=render.streetReadyAt(x,z);
   if(loadFailed()&&!report.retries)request();
   else if(loadFailed()||!floor&&now-attempt>=45000)offerRetry();
   else if(report.status!=='retry'){
    // Milestones reflect loaded content. A slow first pipeline is not a
    // failed asset request and must not start a second download.
    const phase=render.detailStats;
    const actors=phase.festival.active&&phase.festival.road>0;
    const stage=!floor?0:market&&!actors?1:render.reserveReady===false?2:3;
    const elapsed=Math.floor((now-began)/1000);
    label.textContent=['正在接入街区','正在点亮沿街店铺','正在准备可进入的场所','正在准备首帧画面'][stage]+(elapsed>=3?'　·　'+elapsed+' 秒':'');
    bar.style.width=['14%','36%','51%','63%'][stage];
   }
  }
  timeout=setTimeout(watch,300);
 }
 function sample(event){
  const frame=event.detail;
  if(!frame||finished)return;
  if(frame.frameId!==undefined){
   if(frame.frameId<=lastId)return;
   lastId=frame.frameId;
  }
  if(!base){
   const at=performance.now(),reason=frame.presentationPendingReason;
   const stage=frame.presentation==='ready'?'ready':[reason?.code||'other',reason?.pass,reason?.shader?.slice?.(0,18)].filter(Boolean).join('/');
   const previous=report.stages.at(-1);
   if(previous&&previous.stage===stage){
    previous.frames++;previous.end=Math.round(at-began);previous.peak=Math.max(previous.peak,Math.round(at-lastEvent));
   }else if(report.stages.length<48)report.stages.push({stage,frames:1,start:Math.round(lastEvent-began),end:Math.round(at-began),peak:Math.round(at-lastEvent)});
   lastEvent=at;
  }
  if(frame.presentation!=='ready'){consecutive=ensembleFrames=0;report.pending++;return;}
  report.ready++;
  const now=performance.now();
  if(!render.streetReadyAt(x,z)||render.reserveReady===false){
   if(base)sheet.classList.remove('preview');
   base=false;consecutive=ensembleFrames=0;
   return;
  }
  if(!base){
   // Wait for a second actual presentation. Installation may have happened
   // while this first completed frame was already in the render queue.
   if(++consecutive<2)return;
   base=true;report.baseMs=Math.round(now-began);consecutive=0;
   report.status='preparing';button.hidden=true;
   label.textContent=market?'正在点亮夜市':'正在进入街区';
   bar.style.width='65%';
   return;
  }
  if(!market){finish('settled');return;}
  if(preview){
   if(++consecutive<3)return;
   if(!sheet.classList.contains('preview')){
    sheet.classList.add('preview');previewAt=now;
    button.hidden=false;button.textContent='先逛逛';
    button.onclick=()=>{skipped=true;button.hidden=true;};
   }
   // Optional posters and peripheral buildings must not gate movement.
   // Exercise both real camera settings while the street is warming up.
   const {festival,street}=render.detailStats;
   // A ready flag for simulation can precede the first visible fish and
   // headlights. Count the actual submissions, even on a slow first launch.
   if(festival.active&&festival.road>0&&festival.lanterns>0)ensembleFrames++;
   else ensembleFrames=0;
   const close=street.loaded>=Math.min(2,street.wanted);
   if(!skipped&&(!close||ensembleFrames<3)&&now-previewAt<6000)return;
   report.localSurveys=street.loaded;
   report.ensembleReady=ensembleFrames>=3;
   preview=false;report.firstViewMs=Math.round(now-began);consecutive=0;
   bar.style.width='90%';label.textContent='正在切换跟随视角';button.hidden=true;
   return;
  }
  if(++consecutive>=4)finish(skipped?'skipped':report.ensembleReady?'settled':'streaming');
 }
 window.addEventListener('forgeax:frame-completed',sample,{capture:true});
 timeout=setTimeout(watch,360);
 return {report,get active(){return !finished;},get preview(){return !finished&&preview;},get canPopulate(){return finished||base;},finish};
}
