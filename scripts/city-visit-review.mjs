import {CITY_SITES} from '../shanghai/city-cultivation.js';
import {enterSchoolReview} from './school-review-entry.mjs';
export default async function(play){
 const page=play.page,read='shanghai.player',state=()=>play.state(read);
 const button=name=>page.getByRole('button',{name,exact:true}).click();
 const next=()=>play.advance(.12);
 await enterSchoolReview(play);
 await play.waitFor(s=>s.cultivation.active&&s.ready,{read,timeoutMs:120000});
 await button('走上街道');await next();const visited=[];
 for(const s of CITY_SITES){
  await button('全城线路 M');await page.getByRole('combobox',{name:'目的地'}).selectOption(s.id);
  await button('乘车到站');await next();
  const before=await state();if(before.city.target!==s.id)throw Error('目的地未更新 '+s.label);
  await page.keyboard.down('KeyW');await play.advance(2.2);await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');await next();
  const after=await state();
  if(after.city.panel!=='contact'||after.city.nearest!==s.id)throw Error('步行交互失败 '+s.label+' '+JSON.stringify(after.city));
  visited.push({site:s.id,label:s.label,position:after.position,distance:after.city.distance});
  if(['eastport','tide','fire','westport','crew'].includes(s.id))await play.screenshot('onsite-'+s.id);
  if(s.id==='westpier'){await button('搭东金渡线去对岸');await next();if((await state()).city.target!=='eastpier')throw Error('渡线未到对岸');}
  else await button('结束交谈');
 }
 const before=await state();await play.reload();await play.waitFor(s=>s.ready&&!!s.city,{read,timeoutMs:120000});
 const after=await state();if(after.city.target!==before.city.target||Math.hypot(after.position[0]-before.position[0],after.position[2]-before.position[2])>.85)throw Error('街面续档位置不符');
 await play.screenshot('street-reloaded');return {visited,reload:after.position};
}
