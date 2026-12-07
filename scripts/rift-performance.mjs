import tour from './rift-exploration-play.mjs';
export default async function(play){
 const timings={};
 const sample=async label=>{
  timings[label]=await play.page.evaluate(()=>new Promise((resolve,reject)=>{
   const times=[];let first=0,last=0;
   const stop=()=>window.removeEventListener('forgeax:frame-completed',frame,true);
   const timer=setTimeout(()=>{stop();reject(Error('Frame sample timed out'));},30000);
   function frame(e){
    if(e.detail?.presentation!=='ready')return;
    const now=performance.now();
    if(!last)first=now;else times.push(now-last);
    last=now;
    if(now-first<3000)return;
    stop();clearTimeout(timer);times.sort((a,b)=>a-b);
    resolve({fps:Math.round(times.length*10000/(now-first))/10,p95ms:Math.round(times[Math.ceil(.95*times.length)-1]),frames:times.length});
   }
   window.addEventListener('forgeax:frame-completed',frame,true);
  }));
 };
 const proxy=Object.create(play);
 proxy.screenshot=async name=>{
  if(['front-sector','physical-entrance','realm-monsters'].includes(name))await sample(name);
  return play.screenshot(name);
 };
 return {...await tour(proxy),timings};
}
