export default async function(play){
 const read='shanghai.player',p=play.page,state=()=>play.state(read),wait=(fn,timeoutMs=30000)=>play.waitFor(fn,{read,timeoutMs});
 await wait(s=>s?.mode==='home'&&s.ready,110000);
 const ui=p.locator('#native-shanghai'),canvas=p.locator('canvas#app');
 if(await p.locator('canvas[data-engine*="three" i]').count())throw Error('Legacy renderer present');
 await play.screenshot('01-bedroom');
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
 await play.step('穿过住宅与真实楼梯',async()=>{for(const [x,z] of [[-2.73,-1.73],[-2.73,-.16],[-1.3,.23],[2.78,.43],[5.8,.45],[6.65,.43],[6.65,-1.75],[7.77,-1.75],[7.77,4.9]])await walk(x,z);await play.screenshot('02-stair');await play.keyboard.press('KeyE');await wait(s=>s.mode==='street');const door=(await state()).position;await walk(door[0],door[2]-2.9);await captureLocation('03-estate');await walk(door[0],door[2]);});
 await play.step('乘接驳并登塔',async()=>{await ui.locator('[data-act=transfer]').click();await captureLocation('04-gate');await play.keyboard.press('KeyE');await wait(s=>s.mode==='sky');await captureLocation('05-tower');});
 const castIds=['rift','flare','fist','gravity','palm','sword','thunder'],hits=[];
 for(const [i,id] of castIds.entries()){await play.step('施放 '+id,async()=>{if(i){await play.keyboard.press('KeyE');await play.keyboard.press('KeyE');}if(id==='fist'||id==='gravity')await p.keyboard.down('KeyW');if(id==='fist'||id==='gravity'){await p.waitForTimeout(500);await p.keyboard.up('KeyW');}
 await play.keyboard.press('Digit'+(i+1));await wait(s=>s.history.includes(id));await p.waitForTimeout(id==='gravity'?1000:420);await play.screenshot('skill-'+id);await p.waitForTimeout(1300);hits.push((await state()).combat?.npcHP);});}
 if((await state()).skillMask!==127)throw Error('七招不齐');
 await play.step('闪避、升降、连击与胜利',async()=>{await play.keyboard.press('KeyE');await play.keyboard.press('KeyE');await play.keyboard.press('KeyK');await wait(s=>s.combat?.role?.startsWith('dodge'));await play.keyboard.hold('KeyR',s=>s.position[1]>1.3,{read,timeoutMs:8000});await play.keyboard.hold('KeyF',s=>s.position[1]<.18,{read,timeoutMs:8000});
 for(let i=0;i<95&&(await state()).combat.npcHP>0;i++){const c=i===0?'Digit7':i===34?'Digit6':i===60?'Digit2':'KeyJ';await play.keyboard.press(c);await p.waitForTimeout(100);}await wait(s=>s.victories>0&&s.combat.npcHP===0);await captureLocation('06-victory');});
 await play.keyboard.press('KeyE');await ui.locator('[data-act=transfer]').click();await play.keyboard.press('KeyE');await wait(s=>s.mode==='home');await ui.locator('[data-act=view]').click();await wait(s=>s.mode==='panorama');await captureLocation('07-bay');await ui.locator('[data-act=view]').click();await wait(s=>s.mode==='home');
 if(!animated)throw Error('步行动画未驱动原生手臂骨骼');
 const result=await state();await play.reload();await wait(s=>s.mode==='home'&&s.ready,100000);return {hits,animated,victories:result.victories,skillMask:result.skillMask,casts:result.casts,nativeClips:result.nativeClips,tiles:result.tiles};
}
