import {walkToRooftop} from './rooftop-walk-review.mjs';
import {recordPlay} from './record-play.mjs';
export default async function(play,{continueTour=false,opening=false,checkIntro=false,guidedRoof=true}={}){
 const read='shanghai.player',p=play.page,state=()=>play.state(read),wait=(fn,timeoutMs=30000)=>play.waitFor(fn,{read,timeoutMs});
 await wait(s=>s?.mode==='home'&&s.ready,110000);
 const ui=p.locator('#native-shanghai'),canvas=p.locator('canvas#app');
 if(await p.locator('canvas[data-engine*="three" i]').count())throw Error('Legacy renderer present');
 const finishRecording=continueTour?null:await recordPlay(p,'七街里201室');
 if(opening){
  if((await state()).cultivation.active)throw Error('新档在起床前进入了学校');
  const world=p.getByRole('dialog',{name:'【占位】',exact:true});
  if(checkIntro){
   const lids=ui.locator('.home-lids');
   await lids.waitFor();
   await p.waitForFunction(()=>{
    const path=document.querySelector('.home-lids path')?.getAttribute('d')||'';
    const upperEdge=Number.parseFloat(path.split('V')[1]);
    return upperEdge>15&&upperEdge<54;
   });
   if(await world.isVisible()||await ui.locator('.place').isVisible()||await ui.locator('.actions').isVisible())throw Error('睁眼时出现了额外界面');
   await captureLocation('opening-eyes');
   const thoughtLine=(await state()).cultivation.stage
    ?'先出门看看，找个地方练练基础剑诀。':'去七街大厦的天台，静下心来练一会儿。';
   const thought=p.getByText(thoughtLine,{exact:true});
   await thought.waitFor();
   if(await lids.isVisible()||await world.isVisible())throw Error('独白没有接在睁眼之后');
   await captureLocation('bedroom-monologue');
  }
  await world.waitFor();
  if(await ui.locator('.home-thought').isVisible())throw Error('占位界面叠在了独白上');
  if((await world.innerText()).trim()!=='【占位】'||await world.getByRole('button').count()!==1)throw Error('占位界面出现了额外内容');
  await captureLocation('opening-placeholder');
  const position=(await state()).position;
  await p.keyboard.down('KeyW');
  await play.advance(.3);
  await p.keyboard.up('KeyW');
  if((await state()).position.some((value,index)=>value!==position[index]))throw Error('占位界面打开时角色移动了');
  if(checkIntro){
   await p.keyboard.press('KeyE');
   await world.waitFor({state:'hidden'});
   if(await ui.getAttribute('data-opening')!=='leave')throw Error('按 E 未进入住宅行走');
   await play.reload();
   await world.waitFor();
  }
  await world.getByRole('button',{name:'【占位】，继续游戏',exact:true}).click();
  await world.waitFor({state:'hidden'});
  if(await ui.locator('.hint').isVisible()||await p.locator('#forgeax-status').isVisible())throw Error('卧室仍显示常驻操作或调试文字');
 }
 await captureLocation('bedroom-door');await p.waitForTimeout(1400);
 await canvas.hover({position:{x:140,y:155}});await p.mouse.down();await p.mouse.move(182,155);await p.mouse.up();
 let current=await state();if(Math.abs(current.yaw)>.03)throw Error('Camera cursor rotation '+current.yaw);
 async function captureLocation(name){
  const frame=await p.evaluate(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0);
  await p.waitForFunction(first=>(document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0)>=first+5,frame,{timeout:30000});
  await play.screenshot(name);
 }
 const keys=new Set();let firstPose,animated=false;
 async function release(){for(const k of keys)await p.keyboard.up(k);keys.clear();}
 async function walk(x,z){
 let before=await state(),stallFrames=0,lastMovement=Date.now();
 for(const started=Date.now();Date.now()-started<30000;){
  let [px,,pz]=before.position,dx=x-px,dz=z-pz;if(Math.hypot(dx,dz)<.115){await release();return;}
  let needed=new Set();if(Math.abs(dx)>.068)needed.add(dx>0?'KeyD':'KeyA');if(Math.abs(dz)>.068)needed.add(dz>0?'KeyS':'KeyW');
  for(const k of keys)if(!needed.has(k))await p.keyboard.up(k);for(const k of needed)if(!keys.has(k))await p.keyboard.down(k);
  keys.clear();for(const k of needed)keys.add(k);
  await p.waitForTimeout(40);let next=await state();const sample=next.nativePose;
  if(sample?.clip==='Walking'){if(!firstPose)firstPose=sample;else if(Math.abs(sample.time-firstPose.time)>.05&&sample.arm.some((x,j)=>Math.abs(x-firstPose.arm[j])>.006))animated=true;}
  // A repeated read during a district transition is the same sample, not a blocked movement step.
  if(next.frames===before.frames)continue;
  const distance=Math.hypot(next.position[0]-px,next.position[2]-pz);
  if(distance<.0005)stallFrames+=Math.max(0,next.frames-before.frames);
  else{stallFrames=0;lastMovement=Date.now();}
  if(stallFrames>45&&Date.now()-lastMovement>3000)throw Error('原生角色被挡住 '+JSON.stringify({at:next.position,want:[x,z]}));before=next;
 }await release();throw Error('步行未到达 '+[x,z]+' '+before.position);
 }

 await play.step('卧室门口步行到客厅',async()=>{
   for(const [x,z] of [[-2.73,-1.73],[-2.73,-.16],[-1.3,.23]])await walk(x,z);
   await canvas.hover({position:{x:180,y:210}});await p.mouse.down();await p.mouse.move(704,210);await p.mouse.up();
   await captureLocation('living-room');await p.waitForTimeout(1600);
   await p.mouse.down();await p.mouse.move(180,210);await p.mouse.up();
 });
 await play.step('从住宅走到单元出口',async()=>{
   for(const [x,z] of [[2.78,.43],[5.8,.45],[6.65,.43],[6.65,-1.75],[7.77,-1.75],[7.77,4.9]])await walk(x,z);
   await captureLocation('stair-landing');
   if(await p.getByRole('button',{name:'出门',exact:true}).isVisible())throw Error('单元门仍有出门按钮');
   await p.keyboard.down('KeyS');
   try{await wait(s=>s.mode==='street'&&!s.cultivation.active);}finally{await p.keyboard.up('KeyS');}
 });
 if(opening&&(await state()).cultivation.stage===0){
  await play.step('沿街走到大厦，乘梯上楼并在天台觉醒',()=>walkToRooftop(play,{guided:guidedRoof}));
 }
 if(continueTour)return {animated,exitReached:true};
 const tour=await finishRecording();
 await play.reload();await wait(s=>s.mode==='home'&&s.ready,110000);await captureLocation('reloaded');
 return {tour,animated,exitReached:true,modeAfterReload:(await state()).mode};
}
