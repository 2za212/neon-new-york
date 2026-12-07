import residence from './residence-review.mjs';

export default async function(play){
 const page=play.page,read='shanghai.player';
 const ready=()=>play.waitFor(s=>s.ready&&s.cultivation.active,{read,timeoutMs:120000});
 await residence(play,{continueTour:true,opening:true,checkIntro:true});
 await ready();
 await play.screenshot('cultivation-school-arrival');
 await page.keyboard.down('KeyW');await play.advance(1.9);await page.keyboard.up('KeyW');
 await play.waitFor(s=>s.cultivation.goal<1.5,{read});
 await page.keyboard.down('KeyE');await play.advance(2.2);await page.keyboard.up('KeyE');
 await play.waitFor(s=>s.cultivation.stage===1,{read});
 await page.keyboard.press('KeyJ');await play.advance(.6);await page.keyboard.press('KeyK');await play.advance(.5);
 await play.screenshot('cultivation-awakened');
 const result=(await play.state(read)).cultivation;
 await play.reload();await ready();
 await play.waitFor(s=>s.cultivation.stage===1&&s.cultivation.flags.attackLesson,{read});
 return {wokeAtHome:true,eyelids:true,monologue:true,worldIntroduction:true,walkedToExit:true,walkedToSchool:true,resumedInStreet:true,reloadedAtSchool:true,stage:result.stage,attack:result.flags.attackLesson,dodge:result.flags.dodgeLesson};
}
