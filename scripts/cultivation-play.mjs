// A complete playthrough using game buttons and keyboard inputs only.
// Read projections observe the same positions, telegraphs and health rendered in the game.
import {recordPlay} from './record-play.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {enterSchoolForTraining} from './rooftop-walk-review.mjs';
import residence from './residence-review.mjs';
export default async function(play,{recording=false,lightning=false,coop=false,independent=false,cityMaterials=false,continueFile=null,inputAuditOnly=false,afterFoundation=null,recordLabel=null}={}){
 let finishRecord;
 const page=play.page,read='shanghai.player';
 async function readPlayer(){
  for(let attempt=1;;attempt++){
   try{return await play.state(read);}
   catch(error){if(attempt===3||!/evaluation exceeded|state-unavailable/i.test(String(error)))throw error;}
  }
 }
 const state=async()=>(await readPlayer()).cultivation;
 const wait=(fn,t=30000)=>play.waitFor(s=>s.cultivation&&fn(s.cultivation),{read,timeoutMs:t});
 async function arrive(){
  const city=(await readPlayer()).city;if(!city)return;
  await page.keyboard.down('KeyW');await play.advance(2.2);await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');await play.advance(.1);
  await page.getByRole('button',{name:/^进入现场 · /}).click();await play.advance(.1);await walk();
 }
 const click=async text=>{
  if(text==='上海篇 · 开始修行'&&(await state()).active)return;
  await page.getByRole('button',{name:text,exact:true}).click();await play.advance(.1);
  if((await readPlayer()).city){await arrive();if(text==='开始本次委托'){await page.getByRole('button',{name:text,exact:true}).click();await play.advance(.1);}}
  const confirm=page.locator('[data-encounter-action="commit"]');if(await confirm.isVisible()){await confirm.click();await play.advance(.1);if(!(await state()).instance)throw Error('Missing battle instance');}};
 const press=k=>page.keyboard.press(k);const keys=new Set();
 async function input(wanted){for(const k of [...keys])if(!wanted.includes(k)){await page.keyboard.up(k);keys.delete(k);}for(const k of wanted)if(!keys.has(k)){await page.keyboard.down(k);keys.add(k);}}
 async function walk(){for(let n=0;n<70;n++){const s=await state();if(s.goal<1.45){await input([]);return;}const [x,z]=s.position;await input([...(Math.abs(x)>.5?[x>0?'KeyA':'KeyD']:[]),...(Math.abs(z+3)>.7?[z>-3?'KeyW':'KeyS']:[])]);await play.advance(.15);}await input([]);throw Error('Could not reach visible interaction marker');}
 async function investigate(site,action){
  if(!(await readPlayer()).city)await page.getByRole('button',{name:'走上街道',exact:true}).click();
  await page.getByRole('button',{name:'全城线路 M',exact:true}).click();
  await page.getByRole('combobox',{name:'目的地'}).selectOption(site);
  await page.getByRole('button',{name:'乘车到站',exact:true}).click();await play.advance(.15);
  await page.keyboard.down('KeyW');await play.advance(2.2);await page.keyboard.up('KeyW');await page.keyboard.press('KeyE');await play.advance(.1);
  const box=page.locator('#city-journey article');if(action){await box.getByRole('button',{name:action,exact:true}).click();await play.advance(.1);await box.getByRole('button',{name:'结束交谈'}).click();}
  else{await box.getByRole('button',{name:/^进入现场 · /}).click();await play.advance(.1);await walk();}
 }
 async function close(){const el=page.getByRole('button',{name:'关闭',exact:true});if(await el.isVisible())await click('关闭');}
 async function go(place){await click('接驳地图');await click(place);await walk();}
 async function fight(allowLoss=false){
  if((await state()).modal==='entry'){await page.locator('[data-encounter-action="commit"]').click();await play.advance(.1);}await wait(s=>s.battle&&s.instance);let dodged=-9,photographed=false,phaseTwo=false;
  for(let i=0;i<3500;i++){
   const s=await state(),b=s.battle;if(b.outcome){await input([]);return b;}
   if(!recording&&!photographed&&b.time>4&&b.enemies.some(e=>e.hp>0&&e.phase==='gather')){photographed=true;await play.screenshot('telegraph-'+s.quest);}if(!recording&&!phaseTwo&&s.quest===9&&b.enemies[0]?.hp<720){phaseTwo=true;await play.screenshot('boss-second-phase');}
   const p=b.player,e=b.enemies.filter(e=>e.hp>0).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];if(!e){await play.advance(.2);continue;}
   const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz),ranged=s.equipped.basic==='bolt';
   if(e.kind==='boss'&&b.enemies.filter(enemy=>enemy.hp>0).length===1){
    const dangerous=e.phase==='strike'||(['gather','plant'].includes(e.phase)&&e.duration-e.time<(e.attack==='lunge'?.48:.87));
    const direction=n=>Math.abs(n)<.18?0:Math.sign(n);
    let x=0,z=0,ability='',strike=false;
    if(dangerous&&e.attack==='lunge'&&d<5){
     const side=(p.x*Math.cos(e.yaw)-p.z*Math.sin(e.yaw))>2?-1:1;x=direction(Math.cos(e.yaw)*side);z=direction(-Math.sin(e.yaw)*side);
     if(e.phase==='plant'&&!b.cooldowns.dodge&&!p.action)ability='KeyK';
    }else if(dangerous&&d<4.1&&e.attack!=='lunge'){
     x=-direction(dx);z=-direction(dz);if(e.phase==='plant'&&!b.cooldowns.dodge)ability='KeyK';
    }else if(s.hp<145&&!b.cooldowns.medicine&&b.used.health<Math.min(3,s.items.health||0)&&!p.action&&(!dangerous||d>5))ability='Digit1';
    else if(s.mp<10&&!b.cooldowns.medicine&&b.used.mana<Math.min(3,s.items.mana||0)&&!p.action&&!dangerous)ability='Digit2';
    else{
     if(d>(ranged?6.5:1.5)){x=direction(dx);z=direction(dz);}
     else if(ranged&&d<3.6&&!p.action){x=-direction(dx);z=-direction(dz);}
     if(!dangerous&&(!s.flags.returningBlade||s.equipped.special!=='edge'||p.sword>=2)&&!b.cooldowns.special&&s.mp>=10&&d<(ranged?7.5:3.7)&&!p.action)ability='KeyQ';
     strike=d<(ranged?7.6:1.9)&&!dangerous&&!ability;
    }
    await input([...(x?[x>0?'KeyD':'KeyA']:[]),...(z?[z>0?'KeyS':'KeyW']:[]),...(strike?['KeyJ']:[])]);
    if(ability)await press(ability);await play.advance(.1);continue;
   }
   const desired=ranged?5:1.5,threat=['gather','plant'].includes(e.phase)&&e.time>(e.duration||1)-.24&&d<(e.kind==='boss'?8:5);
   if(threat&&b.time-dodged>2.1){const radial=e.kind==='armor'||e.kind==='boss'&&e.duration!==1.4&&e.duration!==.65;const side=radial?(Math.abs(dx)>Math.abs(dz)?(dx>0?'KeyA':'KeyD'):(dz>0?'KeyW':'KeyS')):Math.abs(dx)>Math.abs(dz)?(p.z>0?'KeyW':'KeyS'):(p.x>0?'KeyA':'KeyD');await input([side]);await press('KeyK');dodged=b.time;await play.advance(.33);continue;}
   const move=[];if((e.kind==='armor'||e.kind==='boss'&&e.duration!==1.4&&e.duration!==.65)&&['gather','plant','strike'].includes(e.phase)&&d<4){if(Math.abs(dx)>.1)move.push(dx>0?'KeyA':'KeyD');if(Math.abs(dz)>.1)move.push(dz>0?'KeyW':'KeyS');await input(move);await play.advance(.1);continue;}if(d>desired+.2){if(Math.abs(dx)>.25)move.push(dx>0?'KeyD':'KeyA');if(Math.abs(dz)>.25)move.push(dz>0?'KeyS':'KeyW');}else if(ranged&&d<3){move.push(dx>0?'KeyA':'KeyD');}
   const healing=s.hp<85&&(b.cooldowns?.medicine||0)<=0&&(b.used?.health||0)<Math.min(3,s.items.health||0)&&e.phase==='recover';if(d<(ranged?7.5:1.9)&&(!['plant','strike'].includes(e.phase)||d>4)&&!healing)move.push('KeyJ');await input(move);
   if(i%10===0&&e.phase==='recover'&&d<(ranged?7:4))await press('KeyQ');if(s.stage>=4&&i%40===0)await press('KeyR');if(healing){await input([]);await play.advance(.55);await press('Digit1');await play.advance(.7);}if(s.mp<11&&(b.cooldowns?.medicine||0)<=0&&(b.used?.mana||0)<Math.min(3,s.items.mana||0)&&i%30===0)await press('Digit2');
   await play.advance(.07);
  }
  await input([]);throw Error('Battle pacing exceeded 270 simulation seconds');
 }
 async function settle(allowLoss=false){for(let attempt=0;attempt<3;attempt++){const b=await fight(allowLoss);if(b.outcome==='won'||allowLoss){await play.screenshot('combat-'+String((await state()).quest)+'-'+Math.round(b.time));await click('返回安全线');return b;}retries++;await click('返回安全线');await walk();if((await state()).quest===9)await click(coop?'雇陈岑协战 · 胜利后支付 200':'独自争取核心');else await page.locator('#cultivation .choices button.primary:not(:disabled)').first().click();}throw Error('Three real attempts failed; inspect balance and input timing');}
 async function meditate(){await click('打坐至当前瓶颈');await play.advance(6.3);}
 async function saveSnapshot(name){const text=await page.evaluate(()=>localStorage.getItem('shanghai.cultivation.v1'));await mkdir('artifacts/cultivation/saves',{recursive:true});await writeFile('artifacts/cultivation/saves/'+name+'.json',text||'{}');}
 const encounters=[];let retries=0;
 await play.waitFor(s=>s.ready,{read,timeoutMs:120000});
 if(recording)finishRecord=await recordPlay(page,recordLabel||(lightning?'雷系':'剑系')+(coop?'协战':'独战'));
 if(await page.locator('#native-shanghai[data-opening]').isVisible()){await residence(play,{continueTour:true,opening:true});await enterSchoolForTraining(play);}
 await play.waitFor(s=>s.cultivation.active,{read:'shanghai.player',timeoutMs:120000});
 if(continueFile){
  await click('暂停');const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'导入修行存档',exact:true}).click();await (await chooser).setFiles(continueFile);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.getByRole('button',{name:'确认载入此角色',exact:true}).click()]);
  await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});await play.advance(.15);
  await wait(s=>s.active&&s.stage===4&&s.quest===12,120000);
 }else{
 await play.step('觉醒后的学校对练',async()=>{await walk();await press('KeyJ');await play.advance(.6);await press('KeyK');await play.advance(.5);await walk();await click('开始护具对练');encounters.push(await settle(true));await wait(s=>s.quest===3);await play.screenshot('school-complete');});

 if(inputAuditOnly){
  await go('滨江货场 · 调查警戒线');await click('查看东侧卸货门');await play.advance(1);await page.keyboard.down('KeyQ');await page.mouse.move(710,310);await play.advance(1);const before=await state();if(!before.aiming)throw Error('Missing manual preview');await play.screenshot('manual-direction-preview');await page.mouse.click(710,310,{button:'right'});await page.keyboard.up('KeyQ');await play.advance(.2);if((await state()).mp<before.mp||(await state()).aiming)throw Error('Cancel spent spirit');await page.keyboard.down('KeyQ');await page.mouse.move(560,320);await page.keyboard.up('KeyQ');await play.advance(.1);if((await state()).mp>before.mp-9)throw Error('Manual cast did not consume its cost');await play.screenshot('manual-cast');await click('撤回安全线');await click('暂停');await click('关闭音效');await click('开启音效');await click('继续游戏');await play.reload();await play.waitFor(s=>s.ready,{read,timeoutMs:120000});await play.waitFor(s=>s.cultivation.active,{read:'shanghai.player',timeoutMs:120000});await wait(s=>s.quest===3&&s.stage===1);await play.screenshot('input-audit-reloaded');return {manualAim:true,cancelWithoutCost:true,castCost:true,withdrawAndReload:true};
 }
 await play.step('现场见习与第一次突破',async()=>{await go('滨江货场 · 调查警戒线');await click('查看东侧卸货门');encounters.push(await settle());await go('七街里 · 201 室');await meditate();await click('确认突破至炼气中期');await play.advance(4.3);await wait(s=>s.stage===2);await play.screenshot('qi-middle');});
 await play.step('两类委托与配招',async()=>{
  await click('研究站样本 · 首次 160');await go('滨江货场 · 调查警戒线');await click('开始本次委托');encounters.push(await settle());await click('交付研究站样本');
  await click('民间清场 · 首次 160');await walk();await click('开始本次委托');encounters.push(await settle());await click('交付民间清场');
  await click('功法 C');await page.getByRole('button',{name:/^✓ 贯锋/}).click();await click('确认装配');await click('守元心法');await click('装配心法');await close();if(lightning){await click('功法 C');await click('领取雷系入门两法');await page.getByRole('button',{name:/^引雷诀/}).click();await click('装配基础招式');await page.getByRole('button',{name:/^落雷/}).click();await click('装配绝技');await close();}await wait(s=>s.quest===6);
 });
 await play.step('炼气后期与登岛',async()=>{await go('滨江研究站 · 监护静室');await click('购买通脉丹 · 100');await meditate();await click('确认突破至炼气后期');await play.advance(4.3);await go('滨江货场 · 调查警戒线');await click('练习采样与返程设备');await play.advance(2.3);await click(independent?'独立调查 · 报告报酬 240 / 制丹 240':'研究站资助 · 药品各 2 / 免费制丹');await walk();});
 await play.step('三处勘察与捷径',async()=>{
  if(cityMaterials){
   for(const [from,at,proof,item] of [['fish','northcold','装货记录','灵化薄叶'],['westport','eastport','矿片货单','灵化矿片'],['tower','cold','水样编号','凝露']]){
    await investigate(from,'领取'+proof);await investigate(at,'制备'+item+' · 0 信用点');
   }await investigate('island');
  }else for(const [fightName,sample] of [['清除灵植点','采集灵化薄叶'],['清除设施入口',null],['进入矿物设备区','采集灵化矿片'],['清除水样设备区','采集凝露']]){await walk();await click(fightName);encounters.push(await settle());await walk();if(sample){await click(sample);await play.advance(2.3);}}
  await click('打开营地捷径');await wait(s=>s.quest===9);await play.screenshot('island-samples');
 });
 await play.step(coop?'雇陈岑协战核心守兽':'独战核心首领',async()=>{
  await click('背包');await click('免费休息 · 2 小时');await close();
  const before=await state();await saveSnapshot('核心守兽战前');
  await click(coop?'雇陈岑协战 · 胜利后支付 200':'独自争取核心');
  const entered=await state(),run=await page.evaluate(()=>JSON.parse(localStorage.getItem('shanghai.cultivation.v1')).active);
  if(run?.id!=='boss'||run.coop!==coop||entered.battle.enemies[0].hp!==1800||entered.credits!==before.credits)throw Error('核心守兽入场条件、气血或费用有误');
  await play.screenshot('core-entrance');encounters.push(await settle());await wait(s=>s.quest===10);
  const after=await state();
  if(!!after.flags.chenHired!==coop||after.credits-before.credits!==(coop?200:400)||after.items.core!==(before.items.core||0)+1)throw Error('核心守兽奖励或协战费用结算有误');
  await saveSnapshot('核心守兽战后');
 });
 await play.step('准备与正式筑基',async()=>{await go('滨江研究站 · 监护静室');await click('交回调查报告');await click(independent?'制备筑基丹 · 240 信用点':'制备筑基丹 · 资助免费');await meditate();await click('核对并确认筑基准备');await saveSnapshot('筑基准备');await click('查看并确认正式筑基');await click('确认筑基');await play.screenshot('foundation-ceremony');await play.advance(20.3);await wait(s=>s.stage===4);await saveSnapshot('筑基完成待教学');});
 }
 await play.step('新能力与独立清场',async()=>{await click('选择境界特性');await click(lightning?'雷印传导':'剑意留锋');if(coop){const original=await state();await click('进入特性试用场');await walk();await page.keyboard.down('KeyQ');await page.mouse.move(670,340);await play.advance(.1);if(!(await state()).aiming)throw Error('Q preview did not open');const beforeCancel=await state();await page.mouse.click(670,340,{button:'right'});await page.keyboard.up('KeyQ');await play.advance(.2);if((await state()).aiming||(await state()).mp<beforeCancel.mp)throw Error('Cancel consumed spirit');await page.mouse.move(800,300);await page.mouse.down({button:'right'});await page.mouse.move(850,300);await page.mouse.up({button:'right'});await play.advance(.1);if(Math.abs((await state()).orbit)<.1)throw Error('Camera did not orbit');await page.mouse.down({button:'right'});await page.mouse.move(800,300);await page.mouse.up({button:'right'});await press('KeyQ');await play.advance(1.2);await press('KeyR');await play.advance(.7);await play.screenshot('isolated-trait-training');await click('结束试用');const restored=await state();if(restored.hp!==original.hp||restored.mp!==original.mp||JSON.stringify(restored.items)!==JSON.stringify(original.items))throw Error('Training leaked resources');}await walk();await press('KeyR');await play.advance(1.3);await wait(s=>s.quest===13);await go('滨江货场 · 调查警戒线');await click('开始独立清场');encounters.push(await settle());await walk();await click('交付清场记录 · 240 信用点');await wait(s=>s.quest===14);await play.screenshot('chapter-complete');});
 const end=await state();await saveSnapshot('本章完成');await play.reload();await play.waitFor(s=>s.ready,{read,timeoutMs:120000});await play.waitFor(s=>s.cultivation.active,{read:'shanghai.player',timeoutMs:120000});await wait(s=>s.quest===14&&s.stage===4);await play.screenshot('chapter-reloaded');
 await mkdir('artifacts/cultivation',{recursive:true});await writeFile('artifacts/cultivation/play-balance-'+(lightning?'lightning':'sword')+'-'+(coop?'partner':'solo')+'.json',JSON.stringify({encounters:encounters.map(b=>({seconds:b.time,outcome:b.outcome})),final:end},null,2));
 const extension=afterFoundation?await afterFoundation({play,page,readPlayer,state,wait,click,walk,go,investigate,meditate,settle,close,saveSnapshot,encounters}):null;
 const recordingResult=finishRecord?await finishRecord():null;
 return {extension,recording:recordingResult,retries,stage:extension?.end?.stage??end.stage,quest:extension?.end?.quest??end.quest,encounters:encounters.map(b=>({seconds:b.time,outcome:b.outcome})),credits:end.credits};
}
