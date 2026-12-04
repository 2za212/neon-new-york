export default async function(play) {
  const {page}=play;
  const read='shanghai.player';
  const state=async()=>(await play.state(read)).prologue;
  const wait=(predicate)=>play.waitFor(s=>s?.ready&&predicate(s.prologue),{read,timeoutMs:120000});
  const click=(label)=>page.getByRole('button',{name:label,exact:true}).click();
  const press=(code)=>page.keyboard.press(code);
  const enter=async()=>{await press('KeyE');};
  async function capture(name){
    const frame=await page.evaluate(()=>document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0);
    await page.waitForFunction(start=>(document.querySelector('#app')?.forgeaxFrameProgress?.completed?.frameId??0)>=start+5,frame,{timeout:30000});
    await play.screenshot(name);
  }
  async function walk(){
    await page.keyboard.down('KeyW');
    try { await wait(s=>s.goal!==null&&s.goal<1.5); }
    finally { await page.keyboard.up('KeyW'); }
  }
  async function boot(){
    await page.reload();
    await page.waitForSelector('html[data-forgeax-input="open"] #native-shanghai',{timeout:120000});
    await wait(s=>s.phase==='');
    await click('上海篇 · 觉醒前夜');
  }
  async function school(outcome){
    await click('跳过片头');
    await walk();await enter();await wait(s=>s.phase==='breath');
    await page.keyboard.down('Space');await wait(s=>s.charge>=1.05);await page.keyboard.up('Space');
    await click('附锋试纸 · 长按 J');await wait(s=>s.cut);await enter();
    await click(outcome);await wait(s=>s.phase==='result');
    await page.getByText(/昨夜那枚界印/).waitFor();await press('KeyI');await wait(s=>s.phase==='ledger');if(await page.getByText('渡口停航 · 去现场',{exact:true}).count())throw Error('学校手记提前透露停航');await enter();await wait(s=>s.phase==='dismissal');
  }
  async function dock(){
    await walk();await enter();await wait(s=>s.phase==='brief');
  }
  await page.addInitScript(()=>{
    const url=new URL(location.href);
    if(sessionStorage.getItem('story-review-real')==='1')url.searchParams.delete('encounters');
    else url.searchParams.set('encounters',sessionStorage.getItem('story-review-flow')||'preview');
    if(url.searchParams.get('encounters')==='story')url.searchParams.set('edition','crossing');
    history.replaceState(null,'',url);
  });
  await play.step('学校失利也能离校，旧市有可遇见的乘客',async()=>{
    await boot();await school('失利');
    await play.screenshot('school-broadcast');
    await click('在旧市问问候车的人');await walk();await click('问问她在等什么');
    await wait(s=>s.errand==='inquiry');await play.screenshot('passenger-ticket');
    await enter();await wait(s=>s.market==='signed');await enter();
    await wait(s=>s.shards===1);await click('搭下一班接驳去渡口');await dock();
    if(await page.getByRole('button',{name:/船票/}).count())throw Error('救援途中打断父子对话');
    await page.getByText(/一收缆，它就撞桥/).waitFor();await play.screenshot('ferry-cause');
  });
  await play.step('撤回与失利均保留停航，胜利后才能捎信',async()=>{
    await enter();await click('中途返回');await wait(s=>s.phase==='brief'&&s.dock!=='done');
    await enter();await click('失利');await wait(s=>s.phase==='retry'&&s.dock!=='done');
    await enter();await click('胜利');await wait(s=>s.phase==='rescue'&&s.dock==='secured');
    await capture('father-on-pontoon');await boot();await wait(s=>s.phase==='rescue');
    await enter();await wait(s=>s.phase==='inspection'&&s.dock!=='done');await capture('staff-clearance');
    await wait(s=>s.phase==='safe'&&s.errand==='inquiry');await click('向值班员确认旧船票');await wait(s=>s.errand==='deliver');
    await play.advance(4.4);await play.screenshot('ferry-reopened');
    await boot();await wait(s=>s.phase==='safe'&&s.errand==='deliver');
    await enter();await walk();await enter();await wait(s=>s.errand==='delivered'&&s.shards===1);
    await play.screenshot('passenger-reply');
    await boot();await wait(s=>s.phase==='market'&&s.errand==='delivered'&&s.shards===1);
  });
  await play.step('直达渡口，未遇到的乘客不会托付口信',async()=>{
    await page.evaluate(()=>sessionStorage.setItem('story-review-flow','story'));
    await boot();await school('略过对练，查看记录  E');await enter();await dock();
    if(await page.getByRole('button',{name:'替阿琴问一句'}).count())throw Error('unexpected invitation');
    await enter();await click('略过遭遇，接应林师傅  E');await wait(s=>s.phase==='rescue');await enter();await wait(s=>s.phase==='safe'&&s.errand==='unknown'&&s.shards===0);
    await play.advance(4.4);await play.screenshot('direct-ferry');
  });
  const completed=await state();
  await play.step('现有战斗模块 · 通过同一入口进出',async()=>{
    await page.evaluate(()=>sessionStorage.setItem('story-review-real','1'));
    await boot();await click('跳过片头');await walk();await enter();
    await page.keyboard.down('Space');await wait(s=>s.charge>=1.05);await page.keyboard.up('Space');
    await click('附锋试纸 · 长按 J');await wait(s=>s.cut);await enter();
    await wait(s=>s.phase==='duel');await click('返回场边');await wait(s=>s.phase==='practice'&&!s.duel);
    await enter();await wait(s=>s.phase==='result'&&s.duel==='负');await enter();await wait(s=>s.phase==='dismissal');await enter();await dock();
    await enter();await wait(s=>s.phase==='beast');await click('返回场边');
    await wait(s=>s.phase==='brief'&&s.dock!=='done');await play.screenshot('combat-handback');
  });
  return completed;
}
