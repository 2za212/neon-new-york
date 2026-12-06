import {CITY_RECIPES,FIELD_SITES} from '../shanghai/city-cultivation.js';
import {NAMES} from '../shanghai/cultivation-state.js';
import foundation from './cultivation-play.mjs';
import {encounterScene} from '../shanghai/encounter-scenes.js';
import {BRANCHES,routeRecipe,routeMissions,EXPEDITIONS} from '../shanghai/golden-route.js';
import {PLACES} from '../shanghai/cultivation-set.js';
import {STAGES} from '../shanghai/cultivation-state.js';
export default function runGolden(play,options={}){
 const capture=async label=>{
  // Keep the school, decisions, costs, sites and ending. Other combat captures belong to the foundation audit.
  if(/^(telegraph-|combat-|boss-second-phase|isolated-trait-training)/.test(label))return;
  for(let attempt=1;;attempt++){
   try{return await play.screenshot(label);}
   catch(error){if(attempt===3||!/canvas witness|capture-timeout/i.test(String(error)))throw error;await play.advance(.1);}
  }
 };
 const owner=Object.create(play,{screenshot:{value:capture}});
 return foundation(owner,{coop:true,...options,afterFoundation:async a=>{
 const {page,readPlayer,state,click,walk,go,investigate,meditate,settle,close,saveSnapshot}=a,results=[];
 const branch=options.branch||(options.coop===false?'east':'river');
 await go(PLACES.lab.label);
 if(options.coop!==false&&(!(await state()).flags.chenHired||!await page.getByRole('button',{name:BRANCHES.river.choice,exact:true}).isVisible()||!await page.getByRole('button',{name:BRANCHES.east.choice,exact:true}).isVisible()))throw Error('协战后没有开放两种传承');
 await play.screenshot('foundation-choice');await click(BRANCHES[branch].choice);
 if((await state()).branch!==branch)throw Error('传承未登记');
 if(branch==='east')await play.step('江湾抄录与东岸相谱校准',async()=>{
  await investigate('nav','抄录守兽潮声');await play.screenshot('east-echo');
  await investigate('station','对齐潮声与电网波形');await play.screenshot('east-spectrum');
  await investigate('lab');if(!(await state()).flags.weaknessRead)throw Error('相谱未解锁');
 });
 const selected={branch};
 for(const [ids,next] of [[routeMissions(selected,15),5],[['g-grid'],6],[[...routeMissions(selected,19),'g-crystal'],7],[routeMissions(selected,22),8],[['g-clinic'],9],[[...routeMissions(selected,26),'g-golden'],10]]){
  for(const id of ids)await play.step(EXPEDITIONS[id].label,async()=>{
   const recipe=options.cityMaterials&&CITY_RECIPES.find(row=>row.id===EXPEDITIONS[id].reward);
   if(recipe){await investigate(recipe.from,'领取'+recipe.proof);await investigate(recipe.at,'制备'+NAMES[recipe.id]+' · '+recipe.fee+' 信用点');results.push({id,item:recipe.id,source:recipe.at});return;}
   if((await readPlayer()).city)await investigate(FIELD_SITES[id]);
   else await go(PLACES[EXPEDITIONS[id].area].label);
   await click('背包');await click('免费休息 · 2 小时');await close();
   await walk();await play.screenshot('arrival-'+id);await click(encounterScene(id).title);const outcome=await settle();results.push({id,seconds:outcome.time,outcome:outcome.outcome,branchHits:outcome.branchHits});
   if(['g-crystal','g-golden'].includes(id)&&(!options.lightning||branch==='east')&&!outcome.branchHits[branch==='river'?'returningBlade':'weakness'])throw Error('首领战没有实际触发传承 '+id);
   if(!(await state()).wins.includes(id))throw Error('Missing victory '+id);
  });
  await play.step('突破至'+STAGES[next],async()=>{
   await go(PLACES.lab.label);await meditate();const before=await state(),recipe=routeRecipe(before);
   await click('查看突破 · '+STAGES[next]);await play.screenshot('realm-cost-'+next);await click('确认突破至'+STAGES[next]);await play.advance([7,10].includes(next)?18.3:6.3);
   const after=await state();
   if(after.stage!==next||before.xp!==before.realmCap||after.xp!==0||before.credits!==after.credits||recipe.materials.some(id=>before.items[id]-after.items[id]!==1))throw Error('突破结算有误 '+STAGES[next]);
   await saveSnapshot(STAGES[next]);
  });
 }
 await click('选择本命道印');await click(options.lightning?'雷心道印':'剑魄道印');await go(PLACES.cargo.label);await click(encounterScene('g-release').title);const result=await settle();results.push({id:'g-release',seconds:result.time,outcome:result.outcome});
 await go(PLACES.lab.label);await click('交付金丹调查记录');await click('修炼路线');await play.screenshot('golden-route-complete');await close();await saveSnapshot('金丹整线完成');
 await play.reload();await play.waitFor(s=>s.ready,{read:'shanghai.player',timeoutMs:120000});await play.waitFor(s=>s.cultivation.active,{read:'shanghai.player',timeoutMs:120000});const end=await state();if(end.stage!==10||end.quest!==32||end.branch!==branch||end.coreForm!==(branch==='river'?'潮剑金丹':'定相金丹'))throw Error('Golden ending did not persist');await play.screenshot('golden-reloaded');return {end,results};
}});

}
