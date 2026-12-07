import residence from './residence-review.mjs';
import {enterSchoolForTraining} from './rooftop-walk-review.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {SITES} from '../shanghai/city-cultivation.js';
import {recordFieldStrike} from './record-field-strike.mjs';

export default async function schoolCargoPlay(play) {
  const {page}=play,read='shanghai.player',events=[];
  const fieldOnly=process.env.SCHOOL_CARGO_LEG==='field';
  const root=new URL('../artifacts/play/scripts/school-cargo-play/',import.meta.url);
  await mkdir(root,{recursive:true});
  const state=()=>play.state(read);
  const hero=async()=>(await state()).cultivation;
  const advance=seconds=>play.advance(seconds,{read});
  const wait=fn=>play.waitFor(fn,{read,timeoutMs:180000});
  const byName=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const commit=page.locator('[data-encounter-action="commit"]');
  let slot;
  const held=new Set();
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),'shanghai.cultivation.v1.'+slot);

  async function keys(next){
    for(const key of [...held])if(!next.includes(key)){await page.keyboard.up(key);held.delete(key);}
    for(const key of next)if(!held.has(key)){await page.keyboard.down(key);held.add(key);}
  }
  async function hold(next,seconds){
    await keys(next);
    try{await advance(seconds);}finally{await keys([]);}
  }
  async function tap(name){await byName(name).click({timeout:12000});await advance(.1);}
  async function shot(name,extra={}){
    for(let attempt=1;;attempt++){
      try{await play.screenshot(name);break;}
      catch(error){if(attempt>=3||!/canvas witness|capture-timeout/i.test(String(error)))throw error;await advance(.05);}
    }
    const d=await save(),c=await hero(),b=c.battle;
    events.push({name,slot,stage:d.stage,quest:c.quest,site:d.city?.site,area:d.area,
      flags:d.flags,wins:d.wins,encounters:d.metrics.encounters,credits:d.credits,position:c.position,
      gate:c.cargoGate,battle:b&&{id:b.id,score:b.score,hits:b.hits,action:b.player.action,outcome:b.outcome},...extra});
    await writeFile(new URL('observations.json',root),JSON.stringify(events,null,2));
  }
  async function reload(){
    await play.reload();
    await wait(s=>s.ready&&s.cultivation.active);
    assert.equal(new URL(page.url()).searchParams.get('cultivation-slot'),slot);
  }
  async function fresh(leg){
    slot='school-cargo-'+leg+'-'+randomUUID();
    await page.evaluate(id=>{
      const url=new URL(location.href);
      url.searchParams.set('play','school');url.searchParams.set('cultivation-slot',id);
      history.replaceState(null,'',url);
    },slot);
    await play.reload();await residence(play,{continueTour:true,opening:true});await enterSchoolForTraining(play);
    assert.ok((await hero()).area==='school'&&(await hero()).flags.spiritRoot);
  }
  function direction(x,z,limit){
    const input=[];
    if(Math.abs(x)>limit)input.push(x>0?'KeyD':'KeyA');
    if(Math.abs(z)>limit)input.push(z>0?'KeyS':'KeyW');
    return input;
  }
  async function walk(x,z,radius=1){
    for(let i=0;i<36;i++){
      const c=await hero(),dx=x-c.position[0],dz=z-c.position[1],distance=Math.hypot(dx,dz);
      if(distance<radius)return;
      await hold(direction(dx*Math.cos(c.orbit)-dz*Math.sin(c.orbit),
        dx*Math.sin(c.orbit)+dz*Math.cos(c.orbit),.13),Math.min(.38,distance/3.4));
    }
    throw Error('Walking did not reach '+JSON.stringify([x,z])+' from '+JSON.stringify((await hero()).position));
  }
  async function enterFromStreet(id){
    for(let i=0;i<12;i++){
      const city=(await state()).city;
      if(city?.nearest===id&&city.distance<=2.55){
        await page.keyboard.press('KeyE');await wait(s=>s.city?.panel==='contact');
        await tap('进入现场 · '+SITES[id].label);return;
      }
      await hold(['KeyW'],.22);
    }
    throw Error('Cannot reach '+id+' attendant');
  }
  async function school(leg){
    await fresh(leg);await walk(0,-3);
    assert.equal((await save()).stage,1);
    await page.keyboard.press('KeyJ');await advance(.18);
    assert.ok((await save()).flags.attackLesson);
    if(leg==='combat')await shot('school-training-sword');
    await advance(.45);await page.keyboard.press('KeyK');await advance(.55);await walk(0,-3);
    assert.ok((await save()).flags.dodgeLesson);
    assert.ok(await byName('向周岚登记随队').isVisible());
    assert.ok(await byName('开始护具对练').isVisible());
    await shot(leg+'-school-choice');
  }
  async function cargo(){
    await tap('接驳地图');await tap('打开上海全城线路');
    await page.getByRole('combobox',{name:'目的地'}).selectOption('cargo');
    await tap('乘车到站');await enterFromStreet('cargo');
    await play.advance(.85,{read,render:true});
    assert.ok(await byName('去侧门接应工人').isVisible());
    assert.ok(await byName('查看东侧卸货门').isVisible());
  }
  async function enterEncounter(action,id){
    await tap(action);
    assert.equal((await save()).active,null);
    assert.equal((await hero()).battle,null);
    assert.equal(await commit.count(),1);
    const label=(await commit.innerText()).trim();
    assert.match(label,id==='duel'?/护具|同学/:/东门|掩护/);
    await shot(id+'-event-confirmation',{label});
    if(id==='field'){
      await tap('关闭');
      assert.ok(!(await save()).active&&!(await hero()).battle);
      assert.ok(await byName('去侧门接应工人').isVisible());
      await tap(action);
    }
    await commit.click();await advance(.1);
    await wait(s=>s.cultivation.battle?.id===id);
    assert.equal((await save()).active.id,id);
  }
  async function fight(id){
    let swung=false,hit=false;
    try{
      for(let i=0;i<480;i++){
        const b=(await hero()).battle,p=b.player;
        if(!swung&&p.action?.type==='sword'){
          swung=true;await shot(id+'-swing');
        }
        if(!hit&&(id==='duel'?b.score[0]>0:b.hits.length>0)){
          hit=true;await shot(id+'-hit');
        }
        if(b.outcome){assert.ok(swung&&hit,id+' ended without observing a sword swing and hit');return b.outcome;}
        const nearest=b.enemies.filter(e=>e.hp>0).sort((a,z)=>
          Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(z.x-p.x,z.z-p.z))[0];
        if(!nearest){await keys([]);await advance(.2);continue;}
        const x=nearest.x-p.x,z=nearest.z-p.z;
        await keys(Math.hypot(x,z)>1.65?direction(x,z,.22):['KeyJ']);
        await advance(.12);
      }
      throw Error('No settlement or verified hit in '+id);
    }finally{await keys([]);}
  }
  async function rescue(){
    await school('relief');await tap('向周岚登记随队');
    assert.ok((await save()).flags.schoolSignoff);
    assert.deepEqual((await save()).metrics.encounters,[]);
    await reload();assert.equal((await hero()).quest,3);
    await cargo();await shot('relief-cargo-choice');
    await tap('去侧门接应工人');
    assert.equal((await hero()).battle,null);assert.equal((await hero()).cargoGate.phase,'side');
    assert.ok(!(await save()).flags.field);
    await shot('relief-gate-approach');
    await hold(['KeyE'],2.2);
    assert.ok(!(await save()).flags.field,'The entrance must be too far from the side gate');
    const gate=(await hero()).cargoGate;
    assert.ok(gate&&gate.distance>1.45);
    await walk(gate.x,gate.z,.75);
    assert.ok((await hero()).cargoGate.distance<1.45);
    await hold(['KeyE'],.65);await advance(.12);
    assert.ok(!(await save()).flags.field,'A released partial hold must leave the gate closed');
    await shot('relief-interrupted-gate');
    await keys(['KeyE']);
    try{
      await advance(.85);assert.ok(!(await save()).flags.field,'The previous hold must not carry over');
      await advance(.8);
    }finally{await keys([]);}
    const d=await save();
    assert.ok(d.flags.fieldEvacuated&&d.flags.field);
    assert.deepEqual(d.metrics.encounters,[]);
    assert.equal((await hero()).cargoGate.phase,'open');
    assert.ok(await byName('跟工人回到警戒线').isVisible());
    await shot('relief-workers-evacuated');
    await advance(1.5);await shot('relief-workers-leaving');
    await reload();
    assert.equal((await hero()).quest,4);
    assert.ok((await save()).flags.schoolSignoff&&(await save()).flags.fieldEvacuated);
    await shot('relief-reloaded');
    await tap('前往七街里 · 201 室');await enterFromStreet('home');await walk(-3.1,-2.23);
    await tap('打坐至当前瓶颈');await advance(6.4);
    await tap('确认突破至炼气中期');await advance(4.5);
    assert.equal((await hero()).stage,2);assert.equal((await hero()).quest,5);
    assert.deepEqual((await save()).metrics.encounters,[]);
    await shot('relief-home-qi-middle');
  }
  async function combat(){
    if(fieldOnly){await school('field-retry');await tap('向周岚登记随队');}
    else {
      await school('combat');
      await enterEncounter('开始护具对练','duel');
      const result=await fight('duel');
      await tap('返回安全线');
      assert.ok((await save()).metrics.encounters.some(e=>e.id==='duel'&&e.outcome===result));
    }
    assert.equal((await hero()).quest,3);
    await cargo();await shot('combat-cargo-choice');
    await writeFile(new URL('before-east-gate-v1.json',root),JSON.stringify(await save(),null,2));
    await enterEncounter('查看东侧卸货门','field');
    const start=await save(),enemies=(await hero()).battle.enemies;
    assert.deepEqual(enemies.map(e=>e.kind),['rat','rat']);
    let strike,captureError;
    try{strike=await recordFieldStrike(page,async()=>{
      for(let i=0;i<60;i++){
        const b=(await hero()).battle,p=b.player;
        const target=b.enemies.reduce((a,e)=>Math.hypot(e.x-p.x,e.z-p.z)<Math.hypot(a.x-p.x,a.z-p.z)?e:a);
        const dx=target.x-p.x,dz=target.z-p.z;
        if(Math.hypot(dx,dz)<1.8&&!p.stun&&!p.action){await keys([]);return;}
        await hold(direction(dx,dz,.2),.1);
      }
      throw Error('Could not approach the two rats');
    },root);}catch(error){
      captureError=error;
      await shot('single-j-capture-diagnostic',{error:String(error)});
    }
    let outcome,attempt=1;
    try{
      for(let i=0;i<600;i++){
        const c=await hero(),b=c.battle,p=b.player;
        assert.deepEqual(b.enemies.map(e=>e.kind),['rat','rat'],'Only the two visible rats take part');
        if(b.outcome==='lost'&&attempt<3){
          await keys([]);await tap('返回安全线');await tap('查看东侧卸货门');
          await commit.click();await advance(.1);await wait(s=>s.cultivation.battle?.id==='field');
          attempt++;continue;
        }
        if(b.outcome){outcome=b.outcome;break;}
        const nearest=b.enemies.filter(e=>e.hp>0).sort((a,z)=>
          Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(z.x-p.x,z.z-p.z))[0];
        if(!nearest){await keys([]);await advance(.15);continue;}
        const dx=nearest.x-p.x,dz=nearest.z-p.z,d=Math.hypot(dx,dz);
        await keys(d>1.75?direction(dx,dz,.2):[]);
        if(!p.action&&!p.stun){
          if(p.hp<60&&c.items.health>b.used.health&&!b.cooldowns.medicine)await page.keyboard.press('Digit1');
          else if(d<3.5&&p.mp>=10&&!b.cooldowns.special)await page.keyboard.press('KeyQ');
          else if(d<1.95&&!b.cooldowns.basic)await page.keyboard.press('KeyJ');
        }
        await advance(.13);
      }
    }finally{await keys([]);}
    assert.equal(outcome,'won');
    const d=await save();
    assert.ok(d.wins.includes('field')&&d.flags.field&&!d.flags.fieldEvacuated);
    assert.equal(d.credits-start.credits,160);
    assert.equal(d.metrics.encounters.at(-1).outcome,'won');
    await shot('combat-two-rats-defeated',{strike,attempt});
    await play.advance(2,{read,render:true});
    await shot('combat-workers-east-exit');
    await tap('返回安全线');await reload();
    assert.equal((await hero()).quest,4);
    await shot('combat-victory-reloaded');
    if(captureError)throw captureError;
  }
  await page.setViewportSize({width:1280,height:720});
  if(!fieldOnly)await play.step('registration, side gate, reload and home breakthrough',rescue);
  await play.step('training sword, sparring, single strike and east gate victory',combat);
  return {newSlots:fieldOnly?1:2,screenshots:events.length,encounterResults:'real keyboard and game buttons'};
}
