import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {SITES} from '../shanghai/city-cultivation.js';

// Run with ForgeaX project play. Read projections guide keyboard inputs. Each leg
// starts at school in its own new slot and keeps the ordinary save untouched.
export default async function pierTidePlay(play) {
  const {page} = play;
  const read = 'shanghai.player';
  const state = () => play.state(read);
  const hero = async () => (await state()).cultivation;
  const advance = seconds => play.advance(seconds,{read});
  const wait = condition => play.waitFor(condition,{read,timeoutMs:180000});
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const tap = async name => {
    await button(name).click({timeout:12000});
    await advance(.1);
  };
  const keyboard = page.keyboard;
  const held = new Set();
  let slot;
  const observations = [];
  const evidence = new URL('../artifacts/play/scripts/pier-tide-play/',import.meta.url);
  const leg = process.env.PIER_REVIEW_LEG || 'both';
  const checkpointFile=process.env.PIER_REVIEW_CHECKPOINT;
  let origin='new school slot';
  assert.ok(['both','home','detour'].includes(leg),'Choose both, home or detour');
  await mkdir(evidence,{recursive:true});
  const save = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), 'shanghai.cultivation.v1.'+slot);

  async function keys(wanted) {
    for (const key of [...held]) if (!wanted.includes(key)) {
      await keyboard.up(key);
      held.delete(key);
    }
    for (const key of wanted) if (!held.has(key)) {
      await keyboard.down(key);
      held.add(key);
    }
  }
  async function hold(wanted,seconds) {
    await keys(wanted);
    try { await advance(seconds); } finally { await keys([]); }
  }
  function direction(x,z,limit) {
    const result = [];
    if (Math.abs(x)>limit) result.push(x>0?'KeyD':'KeyA');
    if (Math.abs(z)>limit) result.push(z>0?'KeyS':'KeyW');
    return result;
  }
  async function checkpoint(name) {
    for(let attempt=1;;attempt++) {
      try {
        await play.screenshot(name);
        break;
      } catch(error) {
        if(attempt>=3||!/canvas witness|capture-timeout/i.test(String(error)))throw error;
        await advance(.15);
      }
    }
    const d = await save();
    const s = await state();
    observations.push({name,slot,origin,stage:d.stage,hours:d.hours,credits:d.credits,site:d.city?.site,
      target:s.city?.target,position:s.city?s.position:s.cultivation.position,
      waterProof:!!d.city?.proofs?.dew,waterSample:!!d.flags.pierWaterSample,
      dew:d.items.dew||0,samples:d.samples,visited:Object.keys(d.city?.known||{}),
      encounters:d.metrics.encounters.map(e=>({id:e.id,outcome:e.outcome}))});
    await writeFile(new URL('observations.json',evidence),JSON.stringify(observations,null,2));
    if(['detour-cargo-fork','reloaded-water-proof','detour-home-breakthrough'].includes(name)){
      await writeFile(new URL(name+'-save.json',evidence),JSON.stringify(d,null,2));
    }
  }
  async function reload() {
    await play.reload();
    await wait(s=>s.ready&&(s.cultivation.active||s.city));
    assert.equal(new URL(page.url()).searchParams.get('cultivation-slot'),slot);
  }
  async function startFresh(leg) {
    slot='pier-review-'+leg+'-'+randomUUID();
    await page.evaluate(id=>{
      const url=new URL(location.href);
      url.searchParams.set('play','cultivation');
      url.searchParams.set('cultivation-slot',id);
      history.replaceState(null,'',url);
    },slot);
    await reload();
    const start=await hero();
    assert.ok(start.area==='school'&&start.stage===0&&start.quest===1,'Expected an empty school slot');
    await checkpoint(leg+'-new-school');
  }
  async function importCargoFork() {
    const encoded=await readFile(checkpointFile);
    const role=JSON.parse(encoded);
    assert.ok(role.stage===1&&role.area==='cargo'&&role.flags.field&&!role.city?.known?.westpier);
    await startFresh('checkpoint');
    await tap('游戏菜单');
    const chooser=page.waitForEvent('filechooser');
    await button('导入修行存档').click();
    await (await chooser).setFiles({name:'cargo-fork.json',mimeType:'application/json',buffer:encoded});
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:180000}),button('确认载入此角色').click()]);
    await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
    await wait(s=>s.ready&&s.cultivation.active&&s.cultivation.quest===4);
    assert.equal((await save()).hours,role.hours);
    origin='imported real owner cargo settlement';
    await checkpoint('imported-cargo-fork');
  }
  async function marker() {
    for(let i=0;i<25;i++) {
      const s=await hero();
      if(s.goal<1.3)return;
      const [x,z]=s.position;
      await hold(direction(-x,-3-z,.25),Math.min(.6,s.goal/3.4));
    }
    throw Error('Activity marker unreachable');
  }
  async function contactAtArrival(site) {
    for(let i=0;i<10;i++) {
      const c=(await state()).city;
      if(c?.nearest===site&&c.distance<=2.5) {
        await keyboard.press('KeyE');
        await wait(s=>s.city?.panel==='contact'&&s.city.nearest===site);
        return;
      }
      await hold(['KeyW'],.25);
    }
    throw Error('Cannot reach contact '+site+' '+JSON.stringify((await state()).city));
  }
  async function ride(site) {
    if((await state()).city) await tap('全城线路');
    else {
      await tap('接驳地图');
      await tap('打开上海全城线路');
    }
    await page.getByRole('combobox',{name:'目的地'}).selectOption(site);
    await tap('乘车到站');
    await contactAtArrival(site);
  }
  async function enterSite(site) {
    await tap('进入现场 · '+SITES[site].label);
    await marker();
  }
  async function combat(action,id,attempt=1) {
    await tap(action);
    await page.locator('[data-encounter-action="commit"]').click();
    await advance(.1);
    await wait(s=>s.cultivation.battle?.id===id);
    try {
      for(let i=0;i<420;i++) {
        const s=await hero(), b=s.battle;
        if(b.outcome) {
          if(b.outcome==='lost'&&id==='field'&&attempt<3) {
            await keys([]);
            await tap('返回安全线');
            await marker();
            return await combat(action,id,attempt+1);
          }
          assert.ok(b.outcome==='won'||id==='duel'||id==='job-dojo',id+' '+b.outcome);
          return;
        }
        const p=b.player;
        const alive=b.enemies.filter(e=>e.hp>0).sort((a,c)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(c.x-p.x,c.z-p.z));
        const e=alive[0];
        if(!e) { await keys([]); await advance(.3); continue; }
        const x=e.x-p.x,z=e.z-p.z,d=Math.hypot(x,z);
        const melee=['armor','rat'].includes(e.kind);
        if(melee&&d<3&&e.phase==='plant'&&!b.cooldowns.dodge) {
          await keys([x*z>0?'KeyA':'KeyD']);
          await keyboard.press('KeyK');
        } else {
          await keys(d>1.65?direction(x,z,.35):['KeyJ']);
          if(melee&&!b.cooldowns.special&&!p.action&&s.mp>=10&&d<3.6) await keyboard.press('KeyQ');
          if(s.hp<48&&s.items.health>b.used.health&&!b.cooldowns.medicine&&e.phase==='recover') await keyboard.press('Digit1');
        }
        await advance(.25);
      }
      throw Error('Encounter timeout '+id);
    } finally {await keys([]);}
  }
  async function firstShift(leg) {
    await startFresh(leg);
    await marker();
    await hold(['KeyE'],2.2);
    await keyboard.press('KeyJ');await advance(.6);
    await keyboard.press('KeyK');await advance(.5);
    await marker();
    await combat('开始护具对练','duel');
    await tap('返回安全线');
    await ride('cargo');await enterSite('cargo');
    await combat('查看东侧卸货门','field');
    await tap('返回安全线');
    assert.ok((await save()).flags.field,'Field settlement must precede the fork');
    assert.ok(!(await save()).city?.known?.westpier);
    assert.ok(await button('前往七街里 · 201 室').isVisible());
    assert.ok(await button('走上街道 · 沿江步行').isVisible());
    assert.match(await page.locator('#cultivation .notice').innerText(),/七街水站广播.*低潮/);
    await checkpoint(leg+'-cargo-fork');
  }
  async function walkToPier() {
    await tap('走上街道 · 沿江步行');
    const departure=await state(),[startX,,startZ]=departure.position;
    assert.equal(departure.city.target,'home');
    assert.ok(Math.hypot(startX-SITES.cargo.x,startZ-SITES.cargo.z)<6,'Leave from cargo');
    const pierDistance=Math.hypot(startX-SITES.westpier.x,startZ-SITES.westpier.z);
    assert.ok(pierDistance>2.6&&pierDistance<13,'Approach the nearby pier on foot');
    await checkpoint('detour-street-first-view');
    const pier=SITES.westpier;
    // Walk down the aisle beside the shelter column, then turn to the attendant.
    const aisle=[[126,164.8],[122.3,165.1]];
    for(let i=0;i<60;i++) {
      const s=await state();
      assert.ok(s.city&&!s.city.panel,'Stay on the street until physically near the pier');
      if(s.city.nearest==='westpier'&&s.city.distance<=2.45) {
        await checkpoint('detour-reached-pier-on-foot');
        await contactAtArrival('westpier');
        return;
      }
      const [xGoal,zGoal]=aisle[0]||[pier.x,pier.z];
      const dx=xGoal-s.position[0],dz=zGoal-s.position[2];
      if(aisle.length&&Math.hypot(dx,dz)<1){aisle.shift();continue;}
      const x=dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw);
      const z=dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw);
      await hold(direction(x,z,.45),.25);
    }
    throw Error('The walk from cargo to westpier did not reach the attendant');
  }
  async function home(leg) {
    if(leg==='direct') {
      await tap('前往七街里 · 201 室');
      await contactAtArrival('home');
    } else await ride('home');
    await enterSite('home');
    assert.equal((await hero()).stage,1);
    const before=await save();
    await tap('打坐至当前瓶颈');await advance(6.4);
    assert.equal((await hero()).xp,100);
    const elapsed=(await save()).hours-before.hours;
    assert.ok(elapsed>=16-1e-8&&elapsed<16.25,'Home meditation took '+elapsed+' game hours');
    await tap('确认突破至炼气中期');await advance(4.4);
    assert.equal((await hero()).stage,2);
    await checkpoint(leg+'-home-breakthrough');
  }
  async function takeSample() {
    await tap('封存低潮水样');
    const d=await save();
    assert.ok(d.flags.pierWaterSample&&d.city.proofs.dew);
    assert.ok(!d.items.dew&&!d.samples.includes('dew'));
    assert.equal(await button('封存低潮水样').count(),0);
  }
  async function earnContract() {
    for(const [job,site,name] of [['research','eastport','研究站样本'],['dojo','dojo','武馆检验']]) {
      await tap(name+' · 首次 160');
      await ride(site);await enterSite(site);
      await combat('开始本次委托','job-'+job);await tap('返回安全线');
      await tap('交付'+name);
    }
    await keyboard.press('KeyC');await tap(/^✓ 贯锋/);await tap('确认装配');await tap('守元心法');await tap('装配心法');await tap('关闭');
    await ride('lab');await enterSite('lab');
    await tap('购买通脉丹 · 100');await tap('打坐至当前瓶颈');await advance(6.4);
    await tap('确认突破至炼气后期');await advance(4.4);
    await ride('cargo');await enterSite('cargo');
    await tap('练习采样与返程设备');await advance(2.4);
    await tap('研究站资助 · 药品各 2 / 免费制丹');
    assert.equal((await save()).contract,'sponsor');
  }

  await page.setViewportSize({width:1280,height:720});
  if(leg!=='detour')await play.step('direct home and next low tide',async()=>{
    await firstShift('home');
    await home('direct');
    assert.ok(!(await save()).city.known.westpier);
    await reload();
    assert.equal((await hero()).stage,2);
    assert.ok(!(await save()).city.proofs?.dew);
    await ride('westpier');
    await checkpoint('missed-window');
    const before=await save();
    assert.ok(before.hours%12<8);
    await tap(/候潮|等到.*低潮|等.*退潮/);
    const after=await save();
    assert.ok(Math.abs(after.hours-(Math.floor(before.hours/12)*12+8))<1e-8);
    assert.equal(after.credits,before.credits);
    assert.deepEqual(after.items,before.items);
    await checkpoint('next-low-tide');
    await takeSample();
    await checkpoint('next-window-sample');
  });
  if(leg!=='home')await play.step('on-foot detour and later cold-store redemption',async()=>{
    if(checkpointFile)await importCargoFork();
    else await firstShift('detour');
    await walkToPier();
    await checkpoint('first-window-contact');
    await takeSample();
    await checkpoint('water-sample');
    await tap('结束交谈');await reload();
    assert.ok((await save()).city.proofs.dew);
    await contactAtArrival('westpier');
    assert.equal(await button('封存低潮水样').count(),0);
    assert.match(await page.locator('#city-journey article').innerText(),/水样已编号.*西南岸冷库/);
    await checkpoint('reloaded-water-proof');
    await tap('结束交谈');
    await home('detour');
    await earnContract();
    await ride('cold');
    const before=await save();
    assert.ok(!before.city.known.tower&&!before.items.dew);
    await tap('制备凝露 · 0 信用点');
    const after=await save();
    assert.equal(after.items.dew,1);assert.ok(Math.abs(after.hours-before.hours-2)<1e-8);
    assert.equal(after.credits,before.credits);
    assert.deepEqual(after.samples.filter(id=>id==='dew'),['dew']);
    assert.ok(after.city.made.dew&&!after.city.known.tower);
    assert.equal(await button('制备凝露 · 0 信用点').count(),0);
    await checkpoint('cold-store-without-tower');
    await tap('结束交谈');await reload();
    assert.equal((await save()).items.dew,1);
    await checkpoint('redeemed-reloaded');
  });
  return {observations};
}
