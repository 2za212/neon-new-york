import {recordPlay} from './record-play.mjs';
import {writeFile} from 'node:fs/promises';

export default async function(play){
 const page=play.page, read='shanghai.player', state=()=>play.state(read);
 const wait=(fn,ms=35000)=>play.waitFor(fn,{read,timeoutMs:ms});
 const tap=k=>page.keyboard.press(k), sleep=ms=>page.waitForTimeout(ms);
 const only=process.env.SHANGHAI_FIGHT;
 const result={};
 await page.addInitScript(()=>{const url=new URL(location.href);url.searchParams.set('play',sessionStorage.getItem('review-fight')||'grid');history.replaceState(null,'',url);});
 async function enter(id){
  await page.evaluate(id=>sessionStorage.setItem('review-fight',id),id);await play.reload();
  await page.waitForFunction(id=>id==='grid'?document.querySelector('#cultivation .modal h2')?.textContent.includes('进入副本'):document.querySelector('#native-site')?.textContent.includes('塔顶空域'),id,{timeout:180000});
  await wait(s=>s?.ready&&(id==='grid'?s.cultivation.modal==='entry':s.mode==='sky'),30000);
 }
 if(only!=='tower'){
 await enter('grid');const finish=await recordPlay(page,'变电站断流');
 const keys=new Set();
 async function input(wanted){
  for(const k of [...keys])if(!wanted.includes(k)){await page.keyboard.up(k);keys.delete(k);}
  for(const k of wanted)if(!keys.has(k)){await page.keyboard.down(k);keys.add(k);}
 }
 try{
  await page.getByRole('button',{name:'确认进入副本',exact:true}).click();
  let maxTells=0,gotShot=false,firstDodge=false,lastAbility=-10;
  for(let start=Date.now();Date.now()-start<155000;){
   const s=(await state()).cultivation,b=s.battle;
   if(!b){await sleep(30);continue;}
   if(b.outcome){await input([]);if(b.outcome!=='won'||!b.dodgeCasts||!b.hits.includes('storm'))throw Error('Grid outcome '+JSON.stringify(b));result.grid={outcome:b.outcome,dodgeCasts:b.dodgeCasts,hits:b.hits,seconds:b.time,maxTells};break;}
   const live=b.enemies.filter(e=>e.hp>0),threats=live.filter(e=>['gather','plant','strike'].includes(e.phase));maxTells=Math.max(maxTells,threats.length);
   if(threats.length>1&&!gotShot){gotShot=true;await play.screenshot('grid-two-tells');}
   const p=b.player,nearest=live.sort((a,c)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(p.x-c.x,p.z-c.z))[0];
   if(!nearest){await input([]);await sleep(50);continue;}
   const dx=nearest.x-p.x,dz=nearest.z-p.z,d=Math.hypot(dx,dz);
   if(!b.dodgeCasts){
    if(p.dodge>.13&&p.dodge<.31&&!firstDodge){await tap('KeyQ');firstDodge=true;}
    else if(!p.dodge&&!b.cooldowns.dodge&&!b.cooldowns.special&&d<6.5){
     firstDodge=true;await input([p.x>=0?'KeyA':'KeyD']);await tap('KeyK');await input([]);await sleep(168);await tap('KeyQ');await tap('KeyJ');
    }else if(!p.dodge)await input(d>6?['KeyW']:[]);
    await sleep(12);continue;
   }
   const move=[];
   if(d>6.3){if(Math.abs(dx)>.5)move.push(dx>0?'KeyD':'KeyA');if(Math.abs(dz)>.5)move.push(dz>0?'KeyS':'KeyW');}
   const nearHit=threats.some(e=>e.phase==='plant'||e.phase==='strike');
   if(nearHit&&!p.dodge&&!b.cooldowns.dodge){
    await input([p.x>=0?'KeyA':'KeyD']);await tap('KeyK');await input([]);await sleep(55);continue;
   }
   if(!p.action&&!p.dodge&&d<7&&!b.cooldowns.special&&b.time-lastAbility>.5){
    await input([]);await tap('KeyQ');lastAbility=b.time;
   }else if(!p.action&&d<3&&!b.cooldowns.divine){await input([]);await tap('KeyR');}
   else{
    if(d<4.9){
     const choices=[['KeyA',-1,0],['KeyD',1,0],['KeyW',0,-1],['KeyS',0,1]];
     const rank=([,x,z])=>{const a=p.x+2.5*x,b=p.z+2.5*z;return Math.min(...live.map(e=>Math.hypot(e.x-a,e.z-b)))-5*Math.max(0,Math.abs(a)-8,Math.abs(b)-8);};
     move.push(choices.sort((a,b)=>rank(b)-rank(a))[0][0]);
    }else if(d<7.4)move.push('KeyJ');
    await input(move);
   }
   await sleep(40);
  }
  if(!result.grid)throw Error('Grid fight timed out '+JSON.stringify((await state()).cultivation.battle));
  await sleep(700);await play.screenshot('grid-cleared');
 }finally{await input([]);result.gridVideo=await finish();}
 }
 if(only!=='grid'){
 await enter('tower');const finish=await recordPlay(page,'塔顶巡检机');
 try{
  let lastCast=0,lastDodge=-5000,wind=false,skillDamage={};
  for(let start=Date.now();Date.now()-start<95000;){
   const s=await state(),c=s.combat;if(!c||!c.playerHP)throw Error('Tower encounter ended '+JSON.stringify(c));
   if(c.mystic?.hits?.length)skillDamage[c.mystic.id]=Math.max(skillDamage[c.mystic.id]||0,c.mystic.hits.reduce((a,b)=>a+b,0));
   if(!c.npcHP){if(!c.dodgeCasts)throw Error('No tower follow-up');result.tower={victory:s.victories,hp:c.playerHP,dodgeCasts:c.dodgeCasts,casts:s.history,wind,skillDamage};break;}
   if(c.npcPhase==='windup')wind=true;
   if(!c.dodgeCasts){
    if(wind&&!c.role&&Date.now()-lastDodge>1400){await page.keyboard.down('KeyD');await tap('KeyK');await page.keyboard.up('KeyD');lastDodge=Date.now();}
    if(c.dodgeRemaining>.035&&c.dodgeRemaining<.21&&Date.now()-lastCast>400){await tap('Digit7');lastCast=Date.now();}
   }else if(!c.role&&Date.now()-lastCast>250){
    const dx=c.npcPosition[0]-s.position[0],dz=c.npcPosition[2]-s.position[2];
    const delta=Math.atan2(Math.sin(Math.atan2(-dx,-dz)-s.yaw),Math.cos(Math.atan2(-dx,-dz)-s.yaw));
    if(Math.abs(delta)>.38){const key=delta>0?'ArrowLeft':'ArrowRight';await page.keyboard.down(key);await sleep(Math.min(380,Math.abs(delta)*440));await page.keyboard.up(key);}
    const attacks=['Digit6','Digit2','Digit3','Digit7'];await tap(attacks[(s.history.length-1)%attacks.length]||'Digit6');lastCast=Date.now();
   }
   await sleep(16);
  }
  if(!result.tower)throw Error('Tower fight timed out '+JSON.stringify((await state()).combat));
  await sleep(800);await play.screenshot('tower-clear');
 }finally{result.towerVideo=await finish();}
 }
 await writeFile('artifacts/cultivation/verification-'+(only||'both')+'.json',JSON.stringify(result,null,2));return result;
}
