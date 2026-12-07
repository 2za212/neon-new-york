import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import tour from './rift-exploration-play.mjs';
export default async function(play){
 const timings={},transitions={};
 async function watchInput(type){
  await play.page.evaluate(type=>{
   window.perfTransition=new Promise(resolve=>{
    window.addEventListener(type,()=>{
     const start=performance.now(),gaps=[],input=document.documentElement.dataset.forgeaxInput;let last=start;
     function frame(e){
      if(e.detail?.presentation!=='ready')return;
      const now=performance.now();gaps.push(now-last);last=now;
      if(now-start<2000)return;
      window.removeEventListener('forgeax:frame-completed',frame,true);
      const first=gaps[0];gaps.sort((a,b)=>a-b);
      resolve({input,firstMs:Math.round(first),p95ms:Math.round(gaps[Math.ceil(gaps.length*.95)-1]),maxMs:Math.round(gaps.at(-1)),over50ms:gaps.filter(t=>t>50).length});
     }
     window.addEventListener('forgeax:frame-completed',frame,true);
    },{capture:true,once:true});
   });
  },type);
 }
 let save=evolve(fresh(),{type:'leaveHome'});
 save=evolve(save,{type:'cityVisit',id:'home',x:save.city.x,z:save.city.z});save=evolve(save,{type:'returnHome'});
 await play.page.evaluate(({save,slot,key})=>{
  const u=new URL(location.href);u.searchParams.set('play','cultivation');u.searchParams.set('cultivation-slot',slot);
  history.replaceState(null,'',u);localStorage.setItem(key+'.'+slot,JSON.stringify(save));
 },{save,slot:randomUUID(),key:SAVE_KEY});
 await play.reload();await play.page.getByRole('button',{name:'出门',exact:true}).waitFor();
 await watchInput('keydown');await play.keyboard.press('KeyE');
 transitions.door=await play.page.evaluate(()=>window.perfTransition);
 await play.waitFor(s=>s.ready&&s.mode==='street',{read:'shanghai.player',timeoutMs:120000});
 // The same doorway after the street is resident distinguishes cold startup from a normal return.
 await play.keyboard.press('KeyE');await play.page.getByRole('button',{name:'出门',exact:true}).waitFor();
 await watchInput('keydown');await play.keyboard.press('KeyE');
 transitions.returnDoor=await play.page.evaluate(()=>window.perfTransition);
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
  if(['world-rift-markers','physical-entrance','realm-monsters'].includes(name))await sample(name);
  const result=await play.screenshot(name);
  if(name==='physical-entrance')await watchInput('click');
  if(name==='realm-monsters')transitions.rift=await play.page.evaluate(()=>window.perfTransition);
  return result;
 };
 return {...await tour(proxy),timings,transitions};
}
