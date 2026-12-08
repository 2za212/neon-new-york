import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {sitOnTerrace} from './rooftop-checkpoints.mjs';

export default async function(play){
 const page=play.page,read='shanghai.player',state=()=>play.state(read);
 const button=name=>page.getByRole('button',{name,exact:true});
 const timing={};
 let save=fresh();
 for(const event of [...sitOnTerrace,{type:'awake'},{type:'roofMove',x:170,z:-671}])save=evolve(save,event);
 await page.evaluate(({slot,key,save})=>{
  const url=new URL(location.href);
  url.searchParams.set('play','cultivation');
  url.searchParams.set('cultivation-slot',slot);
  history.replaceState(null,'',url);
  localStorage.setItem(key+'.'+slot,JSON.stringify(save));
 },{slot:randomUUID(),key:SAVE_KEY,save});
 await play.reload();
 await play.waitFor(s=>s.ready&&s.city?.roof==='roof',{read,timeoutMs:120000});
 async function measure(label,event,ms,action){
  await page.evaluate(({event,ms})=>{
   window.flightSamples=new Promise((resolve,reject)=>{
    let last=0,start=0,lastId=-1;
    const gaps=[];
    const timeout=setTimeout(()=>{stop();reject(Error('Flight frame sample timed out'));},30000);
    const stop=()=>{clearTimeout(timeout);window.removeEventListener(event,begin,true);window.removeEventListener('forgeax:frame-completed',frame,true);};
    function begin(){start=last=performance.now();window.addEventListener('forgeax:frame-completed',frame,true);}
    function frame(e){
     if(e.detail?.presentation!=='ready'||e.detail.frameId<=lastId)return;
     const now=performance.now();lastId=e.detail.frameId;gaps.push(now-last);last=now;
     if(now-start<ms)return;
     stop();const sorted=gaps.slice().sort((a,b)=>a-b);
     resolve({fps:Math.round(gaps.length*10000/(now-start))/10,firstMs:Math.round(gaps[0]),
      p95Ms:Math.round(sorted[Math.ceil(sorted.length*.95)-1]),maxMs:Math.round(sorted.at(-1)),
      over50Ms:gaps.filter(ms=>ms>50).length});
    }
    window.addEventListener(event,begin,{once:true,capture:true});
   });
  },{event,ms});
  await action();
  timing[label]={...await page.evaluate(()=>window.flightSamples),tiles:(await state()).tiles,details:(await state()).cityDetails};
 }
 await measure('takeoff','click',3200,()=>button('身法').click());
 await play.waitFor(s=>s.city.flight==='flight',{read,timeoutMs:20000});
 const before=(await state()).position;
 await page.keyboard.down('ShiftLeft');
 try{
  await measure('glide','keydown',3600,()=>page.keyboard.down('KeyW'));
  await play.screenshot('fast-flight');
 }finally{
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
 }
 assert.ok((await state()).position[0]-before[0]>25);
 await measure('dash','click',2000,()=>button('遁').click());
 await play.screenshot('after-dash');
 return timing;
}
