export default async function(play){
 const page=play.page, read='shanghai.player';
 const wait=fn=>play.waitFor(fn,{read,timeoutMs:120000});
 const click=label=>page.getByRole('button',{name:label,exact:true}).click();
 // Resume at the existing story checkpoints in this isolated browser.
 async function boot(progress){
   await page.evaluate(data=>localStorage.setItem('shanghai.prologue.v1',JSON.stringify(data)),progress);
   await play.reload();await wait(s=>s.ready);await click('上海篇 · 觉醒前夜');
 }
 await wait(s=>s.ready);
 await boot({received:true,awake:true,cut:true});
 await wait(s=>s.prologue.phase==='practice');await page.keyboard.press('KeyE');
 await wait(s=>s.prologue.instance==='duel');await play.advance(.5);await play.screenshot('lin-duel-instance');
 await click('返回场边');await wait(s=>s.prologue.phase==='practice'&&!s.prologue.instance);
 await boot({received:true,awake:true,duel:'胜',resume:'dock'});
 await wait(s=>s.prologue.phase==='dock');await page.keyboard.down('KeyW');
 try{await wait(s=>s.prologue.goal<1.5);}finally{await page.keyboard.up('KeyW');}
 await page.keyboard.press('KeyE');await wait(s=>s.prologue.phase==='brief');
 await page.keyboard.press('KeyE');await wait(s=>s.prologue.instance==='beast');
 await play.advance(.5);await play.screenshot('ferry-beast-instance');
 await click('返回场边');await wait(s=>s.prologue.phase==='brief'&&!s.prologue.instance);
 await play.screenshot('ferry-entrance');return {schoolReturn:true,ferryReturn:true};
}
