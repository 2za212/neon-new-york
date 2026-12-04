import {writeFile} from 'node:fs/promises';
import {recordPlay} from './record-play.mjs';

export default async function(play){
 const page=play.page, results={};
 await page.addInitScript(()=>{const url=new URL(location.href);url.searchParams.set('play',sessionStorage.getItem('fx-review')||'grid');history.replaceState(null,'',url);});
 for(const entry of ['grid','rail','crown']){
  await page.evaluate(value=>sessionStorage.setItem('fx-review',value),entry);await play.reload();
  const start=page.getByRole('button',{name:'确认进入副本',exact:true});await start.waitFor({timeout:160000});
  const finish=await recordPlay(page,'术法-'+entry,{fps:24});
  let strikeAt=null,charged=false,ended=false;
  try{
   await start.click();
   await page.addStyleTag({content:'#cultivation{visibility:hidden!important}'});
   await page.keyboard.down('KeyW');await page.waitForTimeout(720);await page.keyboard.up('KeyW');
   for(const begin=Date.now();Date.now()-begin<30000;){
    const b=(await play.state('shanghai.player')).cultivation.battle,e=b?.enemies[0];if(!e)continue;
    if(!strikeAt&&(e.phase==='gather'||e.phase==='plant'))charged=true;
    if(charged&&!strikeAt&&e.phase==='strike')strikeAt=Date.now()/1000-e.time;
    if(strikeAt&&Date.now()/1000-strikeAt>1.24){ended=true;break;}
    await page.waitForTimeout(15);
   }
   if(!ended)throw Error('Missing charge / release / recovery for '+entry);
   await play.screenshot(entry+'-recovery');
   await page.keyboard.press('KeyK');
  }finally{
   const capture=await finish();results[entry]={...capture,strikeAt};
   await writeFile('artifacts/cultivation/realm-fx-times.json',JSON.stringify(results,null,2));
  }
 }
 return results;
}
