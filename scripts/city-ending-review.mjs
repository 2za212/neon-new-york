import {resolve} from 'node:path';
export default async function(play){
 const page=play.page,read='shanghai.player';
 await play.waitFor(s=>s.cultivation.active&&s.ready,{read,timeoutMs:120000});
 if((await play.state(read)).cultivation.film)await page.getByRole('button',{name:'跳过片头，进入第二天'}).click();
 await page.getByRole('button',{name:'暂停',exact:true}).click();
 const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'导入修行存档'}).click();
 await (await chooser).setFiles(resolve('artifacts/全城修行验收/金丹整线完成.json'));
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.getByRole('button',{name:'确认载入此角色'}).click()]);
 await page.locator('html[data-forgeax-input="open"]').waitFor({state:'attached',timeout:120000});await play.advance(.25);
 async function verify(){await play.waitFor(s=>s.ready&&s.cultivation.active&&s.cultivation.quest===32&&s.cultivation.stage===10&&s.cultivation.flags.goldenComplete,{read,timeoutMs:120000});}
 await verify();await play.reload();await verify();await play.screenshot('golden-reloaded');return {stage:10,quest:32};
}