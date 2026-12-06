import audit from './cultivation-input-audit.mjs';
import {encounterScene} from '../shanghai/encounter-scenes.js';
import {readFile} from 'node:fs/promises';

export default async function(play){
 const early=await audit(play);
 const page=play.page;
 const wait=fn=>play.waitFor(fn,{read:'shanghai.player',timeoutMs:120000});
 const click=text=>page.getByRole('button',{name:text,exact:true}).click();
 // Restore an earned checkpoint in the isolated play browser to cover a later doorway.
 const saved=await readFile('artifacts/cultivation/saves/筑基中期.json','utf8');
 await page.evaluate(save=>localStorage.setItem('shanghai.cultivation.v1',save),saved);
 await play.reload();await wait(s=>s.ready);await click('上海篇 · 开始修行');
 await click('前往 · 变电站断流');
 await page.keyboard.down('KeyW');try{await wait(s=>s.cultivation.goal<1.3);}finally{await page.keyboard.up('KeyW');}
 const before=(await play.state('shanghai.player')).cultivation;
 await click(encounterScene('g-grid').title);await click('关闭');await wait(s=>!s.cultivation.modal&&!s.cultivation.battle);
 await click(encounterScene('g-grid').title);await page.locator('[data-encounter-action="commit"]').click();await wait(s=>s.cultivation.instance==='变电站断流');
 await play.screenshot('substation-instance');
 await play.reload();await wait(s=>s.ready);await click('上海篇 · 开始修行');
 const restored=await play.waitFor(s=>s.cultivation.active&&!s.cultivation.battle,{read:'shanghai.player',timeoutMs:30000});
 const after=(await play.state('shanghai.player')).cultivation;
 if(after.area!==before.area||Math.hypot(after.position[0]-before.position[0],after.position[1]-before.position[1])>.35||after.quest!==before.quest)throw Error('Interrupted encounter lost its entrance or quest');
 await play.screenshot('substation-return');
 return {early,cancelledEntry:true,restoredEntrance:after.position,area:after.area,quest:after.quest};
}
