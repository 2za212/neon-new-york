import assert from 'node:assert/strict';
import {landings} from '../shanghai/freight-deck.js';
export default async function(play,{picture=name=>play.screenshot(name)}={}){
 const page=play.page,read='shanghai.player';
 const state=()=>play.state(read);
 const wait=(fn,timeoutMs=60000)=>play.waitFor(fn,{read,timeoutMs});
 const url=new URL(page.url());url.searchParams.set('play','free');url.searchParams.set('view','freight-west');
 url.hash='';
 await page.evaluate(href=>history.replaceState(null,'',href),url.href);await play.reload();
 await wait(s=>s.ready&&s.mode==='panorama',180000);
 const button=k=>page.locator('[data-act='+k+']');
 await button('walk').click();await wait(s=>s.ready&&s.mode==='street',120000);
 async function hold(key,seconds){
  await page.keyboard.down(key);
  try{await play.advance(seconds,{render:true});}finally{await page.keyboard.up(key);}
 }
 const west=landings[0].street;
 // The lift arms after leaving its pad and boards as soon as the player walks back onto it.
 await hold('KeyS',1.02);
 const offPad=(await state()).position;
 assert.ok(Math.max(Math.abs(offPad[0]-west[0]),Math.abs(offPad[2]-west[2]))>.84);
 await page.keyboard.down('KeyW');
 try{await wait(s=>s.position[1]>.14,12000);}finally{await page.keyboard.up('KeyW');}
 await wait(s=>s.position[1]>31.96,35000);
 const start=(await state()).position,east=landings[1].deck;
 const heading=Math.atan2(start[0]-east[0],start[2]-east[2]);
 const bounds=await page.locator('canvas#app').boundingBox();
 const x=bounds.x+bounds.width*.50,y=bounds.y+bounds.height*.56;
 for(let attempt=0;attempt<7;attempt++){
  const yaw=(await state()).yaw,angle=heading-yaw;
  const diff=Math.atan2(Math.sin(angle),Math.cos(angle));
  if(Math.abs(diff)<.006)break;
  const max=bounds.width*.27;
  await page.mouse.move(x,y);await page.mouse.down();
  try{await page.mouse.move(x+Math.max(-max,Math.min(max,-diff/.006)),y);}finally{await page.mouse.up();}
 }
 await picture('west-lift-arrival-raw','西货运梯默认出梯视角');
 await page.keyboard.down('KeyW');
 try{await wait(s=>s.position[2]<-172.60,12000);}finally{await page.keyboard.up('KeyW');}
 await picture('west-lift-32m','西货运梯走入连桥');
 const westExit=(await state()).position;
 assert.ok(Math.abs(westExit[1]-32)<.18);
 await page.keyboard.down('ShiftLeft');await page.keyboard.down('KeyW');
 let middle,end;
 try{
  await wait(s=>s.position[2]<-202);
  middle=(await state()).position;assert.ok(Math.abs(middle[1]-32)<.17);
  await picture('freight-deck-midspan','连桥中段奔跑');
  await wait(s=>s.position[2]<east[2]+.5||s.position[2]<east[2]+1.1&&s.position[1]<31.8);
  end=(await state()).position;assert.ok(Math.hypot(end[0]-start[0],end[2]-start[2])>70);
 }finally{await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');}
 const ground=landings[1].street;
 await wait(s=>s.position[1]<=ground[1]+.19&&s.position[0]>63,35000);
 await picture('east-lift-street','东货运梯落地');
 await play.reload();await wait(s=>s.ready,180000);
 return {start,westExit,middle,end};
}
