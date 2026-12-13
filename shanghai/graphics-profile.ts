const preferenceKey='shanghai-pearl.graphics';
const widthLimit='data-forgeax-render-width-limit';
const heightLimit='data-forgeax-render-height-limit';
const modes=['auto','standard','reduced'] as const;
type Mode=typeof modes[number];
type PresentedFrame={presentation?:string;frameId?:number;worldIdentity?:string};
const frameCompleted='forgeax:frame-completed';

// Keep the same pixel budget in a portrait or square window. The host fits
// both limits to the current canvas; neither dimension forces a letterbox.
export function cityBuffer(width:number,aspect:number){
 if(width===0)return [0,0] as const;
 const fit=Number.isFinite(aspect)&&aspect>0?aspect:16/9;
 const edge=Math.min(width,Math.sqrt(width*width*(9/16)*fit));
 return [Math.max(1,Math.floor(edge+.0001)),Math.max(1,Math.floor(edge/fit+.0001))] as const;
}

export function isMobileDisplay(){
 return globalThis.matchMedia?.('(pointer: coarse) and (hover: none)').matches===true||
  /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent??'');
}

export function createGraphicsProfile(canvas:Element|null){
 const mobile=isMobileDisplay();
 const flowWidths=mobile?[720,608,480]:[1088,912,768];
 // On desktop keep all detail and effects in Auto. Only scale the pixel budget
 // after three sustained slow intervals. Size from the display, never the
 // already downscaled render target, so a recovery has a stable reference.
 const autoWidths=[1,.86,.74,.64];
 function autoLimit(){
  const display=(canvas?.clientWidth||globalThis.innerWidth||1280)*(globalThis.devicePixelRatio||1);
  const ceiling=Math.min(display,1680);
  if(tier===0&&display<=1680)return 0;
  return Math.min(Math.floor(ceiling/16)*16,Math.max(864,Math.round(ceiling*autoWidths[tier]!/16)*16));
 }
 const desktopAuto=()=>!mobile&&mode==='auto';
 let tier=0,currentWidth=-1,currentHeight=-1;
 let previous=0,first=0,samples=0,slow=0,busyWindows=0,clearWindows=0;
 let world:string|undefined,lastFrame=-1;
 let mode:Mode='auto';
 try{
  const saved=localStorage.getItem(preferenceKey);
  if(saved==='standard'||saved==='reduced')mode=saved;
 }catch{}
 const fullPresentation=()=>mode!=='reduced';
 const pacedStreaming=()=>mode!=='standard';
 function applyBudget(){
  const budget=desktopAuto()?autoLimit():fullPresentation()?(mobile?(mode==='auto'?864:1280):0):flowWidths[tier]!;
  const aspect=canvas?.clientHeight?canvas.clientWidth/canvas.clientHeight:16/9;
  const [width,height]=cityBuffer(budget,aspect);
  if(width===currentWidth&&height===currentHeight)return;
  currentWidth=width;currentHeight=height;
  if(width){
   canvas?.setAttribute(widthLimit,String(width));
   canvas?.setAttribute(heightLimit,String(height));
  }else{
   canvas?.removeAttribute(widthLimit);
   canvas?.removeAttribute(heightLimit);
  }
 }
 function clearSamples(){
  previous=first=samples=slow=busyWindows=clearWindows=0;
 }
 function observeFrame(event:Event){
  const adaptive=desktopAuto();
  if(!adaptive&&fullPresentation())return;
  const frame=(event as CustomEvent<PresentedFrame>).detail;
  if(frame?.presentation!=='ready'||frame.frameId===undefined)return;
  if(frame.worldIdentity!==world){
   clearSamples();world=frame.worldIdentity;lastFrame=-1;
  }
  if(frame.frameId<=lastFrame)return;
  lastFrame=frame.frameId;
  if(globalThis.document?.hidden){clearSamples();return;}
  const now=event.timeStamp;
  const gap=now-previous;
  if(previous===0||gap>250){
   // A background tab or a large load stall does not justify a permanent blur.
   clearSamples();first=previous=now;return;
  }
  previous=now;
  samples++;
  if(gap>(adaptive?22:23))slow++;
  const elapsed=now-first;
  if(elapsed<750)return;
  const average=elapsed/samples;
  busyWindows=average>(adaptive?21:20.5)&&slow>samples*.22?busyWindows+1:0;
  clearWindows=average<17.7&&slow<samples*.08?clearWindows+1:0;
  if(busyWindows>=(adaptive?3:2)&&tier<(adaptive?autoWidths:flowWidths).length-1){
   tier++;clearSamples();applyBudget();
  }else if(clearWindows>=(adaptive?14:8)&&tier>0){
   tier--;clearSamples();applyBudget();
  }
  first=now;samples=slow=0;
 }
 const resize=()=>{clearSamples();applyBudget();};
 globalThis.addEventListener?.('resize',resize);
 applyBudget();
 canvas?.addEventListener(frameCompleted,observeFrame);
 return {
  mobile,get mode(){return mode;},get reduced(){return !fullPresentation();},
  get pacedStreaming(){return pacedStreaming();},
  get fullPresentation(){return fullPresentation();},get renderLimit(){return currentWidth;},
  get label(){
   if(mode==='auto')return mobile?'画质 · 自动（标准画质）':'画质 · 自动（标准）';
   return mode==='standard'?'画质 · 标准':'画质 · 流畅（降低画质）';
  },
  cycle(){
   mode=modes[(modes.indexOf(mode)+1)%modes.length]!;
   tier=0;world=undefined;lastFrame=-1;clearSamples();
   applyBudget();
   try{localStorage.setItem(preferenceKey,mode);}catch{}
  },
  dispose(){globalThis.removeEventListener?.('resize',resize);canvas?.removeEventListener(frameCompleted,observeFrame);canvas?.removeAttribute(widthLimit);canvas?.removeAttribute(heightLimit);}
 };
}
