import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewCity} from './city-components-art-play.mjs';

const read='shanghai.player';
const night=JSON.parse(readFileSync(new URL('../shanghai/night-views.json',import.meta.url),'utf8'));
const views=[
 {id:'lamp-market',name:'lamp-market',label:'夜市灯箱与路面',eye:night.market.eye,target:night.market.target},
 {id:'lamp-river',name:'lamp-river',label:'滨江灯带与水面',eye:night.quay.eye,target:night.quay.target},
];

function measure(page, duration=6000){
 return page.evaluate(duration=>new Promise((resolve,reject)=>{
  const canvas=document.querySelector('#app');
  const gaps=[];
  let previous=0,lastId=-1,start=0;
  function close(){
   window.removeEventListener('forgeax:frame-completed',completed,true);
   clearTimeout(timer);
  }
  function completed({detail}){
   if(detail?.presentation!=='ready'||detail.frameId<=lastId||
      canvas.forgeaxFrameProgress?.completed?.worldIdentity!==detail.worldIdentity)return;
   const now=performance.now();
   lastId=detail.frameId;
   if(!start){start=previous=now;return;}
   gaps.push(now-previous);previous=now;
   if(now-start<duration)return;
   close();
   gaps.sort((a,b)=>a-b);
   const rounded=n=>Math.round(n*10)/10;
   const percentile=n=>rounded(gaps[Math.ceil(gaps.length*n)-1]);
   resolve({fps:rounded(gaps.length*1000/(now-start)),frames:gaps.length,
    p50:percentile(.5),p95:percentile(.95),long:gaps.filter(n=>n>50).length});
  }
  const timer=setTimeout(()=>{close();reject(Error('没有收到可用的实机帧'));},30000);
  window.addEventListener('forgeax:frame-completed',completed,true);
 }),duration);
}

async function lightingView(play, name, results){
 results[name]=[await measure(play.page),await measure(play.page)];
 for(const [i,seconds] of [2.25,2.25,2.25].entries()){
  await play.advance(seconds);
  await play.screenshot(name+'-phase-'+(i+1));
 }
}

export default async function(play){
 const {page}=play;
 const state=()=>play.state(read);
 const timings={};
 await page.evaluate(()=>localStorage.setItem('shanghai-pearl.graphics','standard'));
 const fixed=await reviewCity(play,{street:['residence','market'],extraStreet:views,roofs:[]},{
  onView:async view=>{
   assert.ok(!view.reason,view.reason);
   await lightingView(play,view.shot,timings);
  }
 });
 assert.equal(fixed.views.length,4);
 // Enter through the game's normal walking route with the same yaw each time.
 await page.evaluate(()=>{
  const url=new URL(location.href);
  url.hash='';url.searchParams.set('play','free');url.searchParams.set('walk','market');
  history.replaceState(null,'',url);
 });
 await play.reload();
 await play.waitFor(s=>s.ready&&s.mode==='street'&&s.cityDetails?.districts?.nearReady,{read,timeoutMs:120000});
 await page.locator('html[data-forgeax-input="open"]').waitFor();
 await play.advance(.6);
 const used=await state();
 await play.screenshot('market-walk-start');
 await page.keyboard.down('KeyW');
 try{timings.walk=[await measure(page)];}
 finally{await page.keyboard.up('KeyW');}
 const end=await state();
 const walked=Math.hypot(end.position[0]-used.position[0],end.position[2]-used.position[2]);
 assert.ok(walked>3,'夜市步行未走完 '+JSON.stringify({start:used.position,end:end.position}));
 await play.screenshot('market-walk-end');
 // Exercise the same material inputs with the game's existing low-quality setting.
 if(process.env.CITY_LIGHT_REDUCED==='1'){
  await page.evaluate(()=>{
   const url=new URL(location.href);
   url.searchParams.delete('walk');
   history.replaceState(null,'',url);
   localStorage.setItem('shanghai-pearl.graphics','reduced');
  });
  await reviewCity(play,{street:['market'],roofs:[]},{
   onView:async view=>{
    assert.ok(!view.reason,view.reason);
    await play.screenshot('market-reduced-1');
    await play.advance(3.1);
    await play.screenshot('market-reduced-2');
   }
  });
 }
 return {timings,walked,viewport:await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]),
  walkingStart:used.position,walkingEnd:end.position,walkingYaw:used.yaw,
  districts:used.cityDetails.districts.resident};
}
