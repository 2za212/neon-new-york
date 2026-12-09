import {rooftopWalk} from '../shanghai/school-walk.js';

export async function walkToRooftop(play,{guided=true,awakening=true,returnThroughDoor=true}={}){
 const page=play.page,read='shanghai.player',state=()=>play.state(read);
 const street=()=>play.waitFor(s=>s.ready&&s.mode==='street'&&s.city?.target==='terrace'&&!s.cultivation.active,{read,timeoutMs:150000});
 const frame=page.locator('canvas#app');
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const distance=(p,[x,z])=>Math.hypot(p[0]-x,p[2]-z);
 async function turn(angle){
  const rect=await frame.boundingBox();
  for(let i=0;i<5;i++){
   const diff=wrap(angle-(await state()).yaw);
   if(Math.abs(diff)<.008)return;
   const cx=rect.x+rect.width*.50,cy=rect.y+rect.height*.53;
   const dx=Math.max(-rect.width*.28,Math.min(rect.width*.28,-diff/.006));
   await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+dx,cy);await page.mouse.up();
  }
 }
 async function walk(goal){
  for(let i=0;i<22;i++){
   const s=await state(),p=s.position,dist=distance(p,goal);
   if(['ascending','descending'].includes(s.city?.roof))return;
   if(!s.city||s.mode!=='street'||s.cultivation.active)throw Error('步行途中离开街道');
   if(dist<.32)return;
   await turn(Math.atan2(p[0]-goal[0],p[2]-goal[1]));
   const run=dist>4;
   if(run)await page.keyboard.down('ShiftLeft');
   await page.keyboard.down('KeyW');
   try{await play.advance(Math.max(.05,(dist-(run?1.4:.16))/(run?6.6:1.35)),{stepSeconds:.05});}
   finally{await page.keyboard.up('KeyW');if(run)await page.keyboard.up('ShiftLeft');}
  }
  throw Error('街道行走受阻 '+JSON.stringify({goal,at:(await state()).position}));
 }
 await street();
 const hud=page.locator('#city-journey');
 const prompt=name=>hud.getByRole('button',{name,exact:true});
 if(distance((await state()).position,rooftopWalk[0])>1.1)throw Error('出门位置与住宅不符');
 if(guided){
  await prompt('全城线路').click();
  await page.getByRole('dialog',{name:'天台路线'}).waitFor();
  await prompt('收起地图').click();
 }
 await play.screenshot('apartment-street');
 if(returnThroughDoor){
  await turn(Math.PI);
  await page.keyboard.down('KeyW');
  try{await play.waitFor(s=>s.mode==='home'&&!s.city,{read});}finally{await page.keyboard.up('KeyW');}
  await turn(Math.PI);
  await page.keyboard.down('KeyW');
  try{await street();}finally{await page.keyboard.up('KeyW');}
 }
 await walk(rooftopWalk[1]);await play.screenshot('tower-entrance');
 await walk(rooftopWalk.at(-1));
 await play.waitFor(s=>s.city?.roof==='ascending',{read});
 if(await prompt('乘梯上天台').isVisible())throw Error('外梯仍依赖按钮');
 await play.advance(1.8);
 const midway=await state();
 if(midway.position[1]<3||midway.position[1]>28)throw Error('外梯没有沿大厦立面上升');
 await play.screenshot('tower-lift');
 await play.waitFor(s=>s.city?.roof==='roof',{read});
 await play.reload();await play.waitFor(s=>s.ready&&s.city?.roof==='roof',{read,timeoutMs:180000});
 if((await state()).position[1]<30)throw Error('读档没有回到天台');
 await play.screenshot('rooftop-deck');
 if(!awakening)return {position:(await state()).position};
 await turn(-Math.PI/2);
 await page.keyboard.down('KeyW');
 try{for(let i=0;i<26&&(await state()).city?.roof==='roof';i++)await play.advance(.35);}
 finally{await page.keyboard.up('KeyW');}
 await play.waitFor(s=>s.city?.roof==='seated'&&s.nativePose.clip.startsWith('meditate-')&&s.cultivation.stage===0,{read});
 await play.advance(1.9);await play.screenshot('rooftop-meditation');
 await play.waitFor(s=>s.city?.roof==='omen'&&s.nativePose.clip==='meditate-idle'&&s.cultivation.stage===0,{read});
 await play.advance(2.4);await play.screenshot('rooftop-sky-omen');
 await play.waitFor(s=>s.city?.roof==='awakened'&&s.cultivation.stage===1&&s.cultivation.flags.spiritRoot,{read});
 await hud.getByText('灵根觉醒 · 炼气前期',{exact:true}).waitFor();
 await play.screenshot('spirit-root-awakening');
 await play.reload();await play.waitFor(s=>s.ready&&s.city?.roof==='roof'&&s.cultivation.stage===1&&s.cultivation.flags.spiritRoot,{read,timeoutMs:180000});
 await walk(rooftopWalk.at(-1));
 await play.waitFor(s=>s.city?.roof==='descending',{read});
 await play.waitFor(s=>s.city&&!s.city.roof&&s.position[1]<2,{read});
}

export async function enterSchoolForTraining(play){
 const page=play.page,read='shanghai.player',hud=page.locator('#city-journey');
 await hud.getByRole('button',{name:'全城线路'}).click();
 await page.getByLabel('目的地').selectOption('school');
 await page.getByRole('button',{name:'乘车到站'}).click();
 await page.keyboard.down('KeyW');await play.advance(2.5);await page.keyboard.up('KeyW');
 await play.keyboard.press('KeyE');
 await page.getByRole('button',{name:/进入现场 · 市立七街中学/}).click();
 await play.waitFor(s=>s.cultivation.active&&s.cultivation.flags.spiritRoot&&s.cultivation.area==='school',{read});
}
