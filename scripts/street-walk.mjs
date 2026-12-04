import fs from 'node:fs';
import path from 'node:path';
const dir=path.resolve('验收/沿街步行');
const route=JSON.parse(fs.readFileSync(path.join(dir,'步行路线.json'),'utf8'));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export default async function(play,{fromStreet=false}={}){
 const read='shanghai.player',page=play.page,state=()=>play.state(read),trail=[],checks=[];
 await play.waitFor(s=>s?.ready&&s.mode===(fromStreet?'street':'home'),{read,timeoutMs:120000});
 await page.locator('[data-act=view]').click();
 await play.waitFor(s=>s.mode==='panorama',{read});
 await page.waitForTimeout(2600);
 await page.locator('[data-act=walk]').click();
 await play.waitFor(s=>s.mode==='street',{read});
 async function face(angle){
  let diff=wrap(angle-(await state()).yaw);
  while(Math.abs(diff)>.012){
   const dx=Math.max(-290,Math.min(290,-diff/.006));
   await page.mouse.move(440,300);await page.mouse.down();await page.mouse.move(440+dx,300);await page.mouse.up();
   diff+=dx*.006;
  }
 }
 const stop=async()=>{await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');};
 async function checkpoint(label,angle){
  await stop();await face(angle);await page.waitForTimeout(1150);
  checks.push({label,position:(await state()).position});await play.screenshot(label);
 }
 async function leg(i){
  const goal=route.points[i];let lastGood=Date.now(),best=1e6,turned=0;
  while(true){
   const s=await state();if(s.mode!=='street')throw Error('离开街道 '+i);
   const [x,y,z]=s.position,dx=goal[0]-x,dz=goal[1]-z,dist=Math.hypot(dx,dz);
   trail.push([Date.now(),+x.toFixed(2),+y.toFixed(2),+z.toFixed(2),i]);
   if(dist<.57){await stop();return;}
   if(dist<best-.07){lastGood=Date.now();best=dist;}
   if(Date.now()-lastGood>5500)throw Error('步行卡住 '+JSON.stringify({i,goal,at:[x,y,z],best}));
   const angle=Math.atan2(-dx,-dz);
   if(Math.abs(wrap(angle-s.yaw))>.15||!turned){await stop();await face(angle);turned++;}
   if(dist>2.8)await page.keyboard.down('ShiftLeft');else await page.keyboard.up('ShiftLeft');
   await page.keyboard.down('KeyW');await page.waitForTimeout(dist>3?135:65);
  }
 }
 try{
  await checkpoint('market',1.302);
  await play.step('穿过夜市到收货巷',async()=>{for(let i=1;i<=route.lane;i++)await leg(i);await checkpoint('receiving',-1.95);});
  await play.step('经滨江街区步行到码头',async()=>{for(let i=route.lane+1;i<route.points.length;i++){await leg(i);if(i===19||i===22){await page.waitForTimeout(600);await play.screenshot(i===19?'connector':'embankment');}}await play.keyboard.press('KeyV');await play.waitFor(s=>s.eyeLevel,{read});
    await page.mouse.move(440,300);await page.mouse.down();await page.mouse.move(440,268);await page.mouse.up();
    await checkpoint('quay',2.70);
    await play.keyboard.press('KeyV');await play.waitFor(s=>!s.eyeLevel,{read});});
  const distance=trail.reduce((d,p,i)=>i?d+Math.hypot(p[1]-trail[i-1][1],p[3]-trail[i-1][3]):0,0);
  return {walkedMetres:Math.round(distance),waypoints:route.points.length,checkpoints:checks};
 }finally{await stop();fs.writeFileSync(path.join(dir,'连续步行实测.json'),JSON.stringify({checks,trail}));}
}