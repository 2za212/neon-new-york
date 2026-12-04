import {writeFile} from 'node:fs/promises';
export default async function(play){
 const page=play.page,read='shanghai.player',results={};
 await page.addInitScript(()=>{const url=new URL(location.href);url.searchParams.set('play',sessionStorage.getItem('art-review')||'grid');history.replaceState(null,'',url);});
 for(const [entry,rank] of [['wild','earth'],['grid','foundation'],['rail','crystal'],['crystal','crystal'],['crown','crown']]){
  await page.evaluate(value=>sessionStorage.setItem('art-review',value),entry);
  await play.reload();
  await page.getByRole('button',{name:'确认进入副本',exact:true}).waitFor({timeout:150000});
  await page.getByRole('button',{name:'确认进入副本',exact:true}).click();
  await play.waitFor(s=>s.cultivation.battle?.enemies.some(e=>e.rank===rank),{read,timeoutMs:30000});
  const hide=await page.addStyleTag({content:'#cultivation{visibility:hidden!important}'});
  await page.keyboard.down('KeyW');await play.advance(.85);await page.keyboard.up('KeyW');
  await page.waitForTimeout(260);
  await play.screenshot('silhouette-'+entry);
  const start=Date.now();let wind,launched;
  while(Date.now()-start<22000){
   const b=(await play.state(read)).cultivation.battle, e=b.enemies[0];
   if(e.phase==='gather'||e.phase==='plant'){wind=true;if(!results[entry]){await play.screenshot('charge-'+entry);results[entry]={rank:e.rank,kind:e.kind};}}
   if(e.phase==='strike'&&wind){launched=true;await play.screenshot('strike-'+entry);break;}
   await page.waitForTimeout(20);
  }
  if(!launched)throw Error('Missing attack sequence in '+entry);
  await hide.evaluate(el=>el.remove());
  await page.keyboard.press('KeyK');await page.waitForTimeout(180);await page.keyboard.press('KeyQ');
 }
 await writeFile('artifacts/realm-visual-review.json',JSON.stringify(results,null,2));return results;
}
