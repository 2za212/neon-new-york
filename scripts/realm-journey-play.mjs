import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {realmJourney} from './realm-journey-rules.mjs';
import {encounterScene} from '../shanghai/encounter-scenes.js';
import {STAGES,quest,stats} from '../shanghai/cultivation-state.js';
import {cityPracticeSchedule} from '../shanghai/city-opportunities.js';
import {BRANCHES,EXPEDITIONS} from '../shanghai/golden-route.js';
import {SITES} from '../shanghai/city-cultivation.js';

// The school segment uses an empty slot. Later imports use V1 saves made by
// the command-level school-to-golden run. Every action after import is game UI.
export default async function realmJourneyPlay(play) {
  const {page}=play,read='shanghai.player',slot='realm-review-'+randomUUID();
  const record=[],out=new URL('../artifacts/play/scripts/realm-journey-play/',import.meta.url);
  await mkdir(out,{recursive:true});
  const state=()=>play.state(read);
  const advance=seconds=>play.advance(seconds,{read});
  const wait=fn=>play.waitFor(fn,{read,timeoutMs:180000});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const tap=async name=>{await button(name).click({timeout:10000});await advance(.12);};
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),'shanghai.cultivation.v1.'+slot);
  let source='empty-slot';
  async function capture(name) {
    await play.screenshot(name);
    const d=await save();
    record.push({name,source,stage:d.stage,quest:quest(d),branch:d.branch,hp:d.hp,mp:d.mp,
      hours:d.hours,core:d.coreForm,jobs:Object.keys(d.jobs),practiceDays:d.city?.practiceDays,
      milestones:d.milestones,active:d.active?.id});
    await writeFile(new URL('observations.json',out),JSON.stringify(record,null,2));
  }
  async function forward(seconds){
    await page.keyboard.down('KeyW');
    try{await advance(seconds);}finally{await page.keyboard.up('KeyW');}
  }
  async function marker(){
    const c=(await state()).cultivation;
    if(c.goal>1.4)await forward(Math.max(.1,(c.goal-.55)/3.4));
    assert.ok((await state()).cultivation.goal<1.9);
  }
  async function talk(site){
    for(let i=0;i<10;i++){
      const city=(await state()).city;
      if(city?.nearest===site&&city.distance<=2.55){
        await page.keyboard.press('KeyE');await wait(s=>s.city?.panel==='contact'&&s.city.nearest===site);return;
      }
      await forward(.25);
    }
    throw Error('Could not approach '+site);
  }
  async function defendHarbour() {
    const pressed=new Set();
    async function input(want) {
      for(const code of [...pressed])if(!want.includes(code)){await page.keyboard.up(code);pressed.delete(code);}
      for(const code of want)if(!pressed.has(code)){await page.keyboard.down(code);pressed.add(code);}
    }
    await tap('选择本命道印');await tap('剑魄道印');
    await tap(/前往 · 金丹后的滨江守护/);await talk('eastport');await tap('进入现场 · '+SITES.eastport.label);await marker();
    for(let attempt=1;attempt<=3;attempt++){
      await tap(encounterScene('g-release').title);await page.locator('[data-encounter-action="commit"]').click();await advance(.12);
      let outcome;
      try{
        for(let i=0;i<650;i++){
          const c=(await state()).cultivation,b=c.battle;
          assert.ok(b,'Expected a live harbour encounter');
          if(b.outcome){outcome=b.outcome;break;}
          const p=b.player;
          const e=b.enemies.filter(a=>a.hp>0).sort((a,z)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(z.x-p.x,z.z-p.z))[0];
          if(!e){await input([]);await advance(.3);continue;}
          const x=e.x-p.x,z=e.z-p.z,d=Math.hypot(x,z),move=[];
          if(d>1.6){
            if(Math.abs(x)>.3)move.push(x>0?'KeyD':'KeyA');
            if(Math.abs(z)>.3)move.push(z>0?'KeyS':'KeyW');
          }else move.push('KeyJ');
          await input(move);
          if(!p.action&&d<3.6&&!b.cooldowns.divine&&p.mp>=35)await page.keyboard.press('KeyR');
          else if(!p.action&&d<3.7&&!b.cooldowns.special&&p.mp>=10)await page.keyboard.press('KeyQ');
          await advance(.28);
        }
      }finally{await input([]);}
      assert.ok(outcome,'Harbour fight did not settle');
      if(outcome==='won')return;
      await tap('返回安全线');await marker();
    }
    throw Error('Harbour defence lost after three real attempts');
  }
  async function load(role,label){
    if((await state()).city){
      if((await state()).city.panel==='contact')await tap('结束交谈');
      await tap('全城线路');
      await page.getByRole('combobox',{name:'目的地'}).selectOption('lab');
      await tap('乘车到站');await talk('lab');await tap('进入现场 · '+SITES.lab.label);
    }
    await tap('游戏菜单');
    const chooser=page.waitForEvent('filechooser');
    await button('导入修行存档').click();
    await (await chooser).setFiles({name:'rules-'+label+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(role))});
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:180000}),button('确认载入此角色').click()]);
    await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:180000});
    await wait(s=>s.ready&&s.cultivation.active&&s.cultivation.stage===role.stage);
    assert.equal((await save()).revision>=role.revision,true);
    source='state-route V1 import: '+label;
  }
  await page.setViewportSize({width:1280,height:720});
  await page.evaluate(id=>{
    const url=new URL(location.href);url.searchParams.set('play','cultivation');
    url.searchParams.set('cultivation-slot',id);history.replaceState(null,'',url);
  },slot);
  await play.reload();await wait(s=>s.ready&&s.cultivation.active);
  await marker();
  await page.keyboard.down('KeyE');try{await advance(2.2);}finally{await page.keyboard.up('KeyE');}
  assert.equal((await save()).stage,1);await capture('fresh-school-awakened');
  for(const [branch,refined] of [['east',false],['river',true]]){
    const leg=branch+(refined?'-refined':'-direct');
    const route=realmJourney(branch,refined,refined?'city':'boss');
    const cp=route.checkpoints;
    if(!refined)await play.step('one job and a returning city shift',async()=>{
      await load(cp['practice-home'],leg+'-after-missed-day');
      const {current}=cityPracticeSchedule(await save());
      await tap('修行打算');
      await capture('qi-city-shift-plan');
      await tap('去'+SITES[current.site].label+' · '+current.title);
      await talk(current.site);await tap(current.action);
      const d=await save();
      assert.equal(Object.keys(d.jobs).length,1);assert.equal(quest(d),6);
      assert.ok(Number.isInteger(d.city.practiceDays[current.id]));
      await capture('one-job-plus-one-opportunity');
    });
    for(const [to,name] of [[4,'筑基'],[7,'结晶'],[10,'金丹']]){
      await play.step(leg+' breakthrough '+name,async()=>{
        await load(cp['before-'+to],leg+'-before-'+to);
        await marker();
        await tap(to===4?'查看并确认正式筑基':'查看突破 · '+STAGES[to]);
        const normal=to===4?'确认筑基':'确认突破至'+STAGES[to];
        assert.ok(await button(normal).isEnabled());
        assert.equal(await button('确认精修'+name).isEnabled(),refined);
        await capture(leg+'-'+to+'-choice');
        const before=await save();
        await tap(refined?'确认精修'+name:normal);
        await advance(to===4?20.6:18.6);
        const actual=await save(),expected=route.result.milestones.find(m=>m.to===to);
        assert.equal(actual.stage,to);assert.equal(actual.xp,0);
        assert.deepEqual([actual.hp,actual.mp],[expected.hp,expected.mp]);
        assert.equal(!!actual.milestones[to].refined,refined);
        assert.equal(actual.milestones[to].hours,expected.hours);
        for(const id of expected.materials)assert.equal(before.items[id]-actual.items[id],1);
        assert.ok(await page.locator('#cultivation .hp').innerText().then(t=>t.includes(String(expected.hp))));
        await capture(leg+'-'+to+'-result');
      });
      if(to===4){
        await load(cp.choice,leg+'-after-independent-clear');
        await tap(BRANCHES[branch].choice);
        assert.equal((await save()).branch,branch);
        await tap('修行打算');
        const bossLabel=EXPEDITIONS['g-crystal'].label;
        assert.ok(await button(new RegExp(bossLabel+'.*建议')).isVisible());
        await capture(leg+'-foundation-open-choices');
        if(!refined){
          await tap(new RegExp(bossLabel+'.*建议'));await talk('island');await tap('进入现场 · '+SITES.island.label);
          await marker();await tap(encounterScene('g-crystal').title);await page.locator('[data-encounter-action="commit"]').click();await advance(.12);
          await wait(s=>s.cultivation.battle?.id==='g-crystal');
          assert.equal((await save()).stage,4);await capture('foundation-early-crystal-boss');
          await tap('撤回安全线');
        }else await tap('关闭');
      }
      if(to===7){
        await tap('修行打算');
        assert.ok(await button(/塔下灵脉核心.*建议/).isVisible());
        await capture(leg+'-crystal-open-choices');
        await tap('关闭');
      }
    }
    await play.reload();await wait(s=>s.ready&&s.cultivation.active&&s.cultivation.stage===10);
    const end=await save();
    assert.deepEqual([stats(end).hp,stats(end).mp],[route.result.final.hp,route.result.final.mp]);
    assert.equal(end.coreForm,route.result.final.core);
    await capture(leg+'-golden-reloaded');
    await play.step(leg+' playable golden ending',async()=>{
      await defendHarbour();
      await capture(leg+'-harbour-defended');await tap('返回安全线');
      await tap('前往研究站');await talk('lab');await tap('进入现场 · '+SITES.lab.label);
      const cash=(await save()).credits;
      await tap('交付金丹调查记录');assert.equal((await save()).credits,cash+500);
      await play.reload();await wait(s=>s.ready&&s.cultivation.active&&s.cultivation.quest===32);
      await tap('修行打算');await capture(leg+'-ending-32');await tap('关闭');
      assert.equal(quest(await save()),32);
    });
  }
  return {count:record.length,school:'new',breakthroughs:'six UI confirmations from state-route V1 saves',report:'observations.json'};
}
