import {recordPlay} from './record-play.mjs';
import {writeFile} from 'node:fs/promises';
export default async function(play){
 const page=play.page,result={};
 const state=()=>play.state('shanghai.player'),sleep=ms=>page.waitForTimeout(ms),tap=k=>page.keyboard.press(k);
 await page.addInitScript(()=>{const url=new URL(location.href);url.searchParams.set('play',sessionStorage.getItem('tempo-fight')||'grid');history.replaceState(null,'',url);});
 for(const id of ['grid','rail','crown']){
  await page.evaluate(value=>sessionStorage.setItem('tempo-fight',value),id);await play.reload();
  const start=page.getByRole('button',{name:'确认进入副本',exact:true});await start.waitFor({timeout:180000});
  const finish=await recordPlay(page,'节奏-'+id,{fps:24});
  if(id==='grid'){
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
  }else{
   let prepared=false,dodged=false,cast=false,release=false,skillAt=0;
   try{
    await start.click();await page.keyboard.down('KeyW');await sleep(800);await page.keyboard.up('KeyW');
    for(const begin=Date.now();Date.now()-begin<40000;){
     const b=(await state()).cultivation.battle;
     if(!b){await sleep(25);continue;}
     const live=b.enemies.filter(e=>e.hp>0),e=live.find(v=>v.phase==='plant')||live[0];
     if(!e)break;
     if(e.phase==='gather'&&!prepared){prepared=true;await play.screenshot(id+'-windup');}
     if(e.phase==='strike')release=true;
     if(!dodged&&((e.phase==='plant'&&e.duration-e.time<.20)||e.phase==='strike')){
      await page.keyboard.down('KeyA');await tap('KeyK');await page.keyboard.up('KeyA');dodged=true;
     }
     if(dodged&&!cast&&b.player.dodge>.14){await tap('KeyQ');cast=true;skillAt=b.time;}
     if(cast&&b.dodgeCasts&&b.time>skillAt+2.4){await play.screenshot(id+'-counter');result[id]={casts:b.dodgeCasts,hits:b.hits,release};break;}
     if(cast&&!b.player.dodge)await tap('KeyJ');
     await sleep(15);
    }
    if(!result[id])throw Error(id+' exchange incomplete '+JSON.stringify({prepared,dodged,cast,release,battle:(await state()).cultivation.battle}));
   }finally{result[id+'Video']=await finish();}
  }
  await writeFile('artifacts/cultivation/tempo.json',JSON.stringify(result,null,2));
 }
 return result;
}
