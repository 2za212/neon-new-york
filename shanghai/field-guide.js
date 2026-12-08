import {listAcceptedNpcTasks} from './npc-tasks.js';
import {renderAdventureJournal} from './adventure-journal.js';
import {NAMES,STAGES,stats,MATERIALS} from './cultivation-state.js';
import {timeOfDay} from './journey-hud.js';
import {SITES,neededCityRecipes} from './city-cultivation.js';
import {routeRecipe} from './golden-route.js';
import {cityPracticeSchedule} from './city-opportunities.js';
import {riftById} from './secret-realms.js';
import {artifacts,bulletin,freeItem,guideTabs,jobs,offices,salePrices,supplyPrices,unreadCount,workshopRecipes} from './field-guide-rules.js';
import './field-guide.css';

const workbenches=['repair','lab'],collectors=['cargo','westfreight'];

function node(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el;
}
function row(group,title,detail='',state=''){
 const card=node('div','guide-row'),copy=node('div','guide-copy'),tools=node('div','guide-actions');
 copy.append(node('strong','',title));
 if(detail)copy.append(node('small','',detail));
 if(state)copy.append(node('small','guide-state',state));
 card.append(copy,tools);group.append(card);
 return tools;
}
function group(body,title){
 const part=node('section','guide-group');part.append(node('h3','',title));body.append(part);return part;
}
function control(parent,label,run,disabled=false){
 const button=node('button','guide-control',label);
 button.type='button';button.disabled=disabled;button.onclick=run;parent.append(button);
 return button;
}

export function renderRiftDirectory(parent,d,track){
 const known=Object.values(riftById).filter(rift=>d.discoveredRifts?.[rift.id]);
 const list=group(parent,'已探明秘境');
 if(!known.length)list.append(node('p','','施展神识发现秘境后，可在这里重新查看位置。'));
 for(const rift of known){
  const actions=row(list,rift.name,rift.enemyCount+' 只妖兽',d.wins.includes(rift.id)?'已清理':'可探索');
  control(actions,d.trackedPlace===rift.id?'正在追踪':'追踪',()=>track(rift.id),d.trackedPlace===rift.id);
 }
}

function renderMessages(body,{apply},d,inbox){
 const panel=group(body,inbox?'收到的消息':'世界与修行记录');
 if(inbox&&unreadCount(d))control(panel,'全部标为已读',()=>apply('readBulletin'));
 const rows=bulletin(d).filter(entry=>!inbox||entry.inbox).toReversed();
 for(const entry of rows){
  const unread=inbox&&entry.revision>(d.bulletinRead??0);
  row(panel,entry.title,timeOfDay(entry.hours)+(entry.detail?' · '+entry.detail:''),unread?'未读':'');
 }
 if(!rows.length)panel.append(node('p','',inbox?'暂无新消息。':'暂无新事件。'));
 const shift=d.tasksSuspended?null:cityPracticeSchedule(d);
 if(!inbox&&shift){
  const lookout=group(body,'下一班');
  row(lookout,shift.next.title,SITES[shift.next.site].label,timeOfDay(shift.endsAt));
 }
}

function renderRealm(body,{apply,plan,meditate,track,at,traits,golden},d){
 const growth=group(body,'境界进度'),cap=stats(d).cap;
 const actions=row(growth,STAGES[d.stage],cap?'修为 '+Math.floor(d.xp)+' / '+cap:'',STAGES[d.stage+1]?'下一境 · '+STAGES[d.stage+1]:'');
 if(cap){
  const progress=node('progress','guide-progress');
  progress.max=cap;progress.value=d.xp;progress.setAttribute('aria-label','当前修为');growth.append(progress);
 }
 if(!d.tasksSuspended&&d.stage>0)control(actions,'查看修行打算',plan);
 if((d.tasksSuspended?d.stage>0:d.flags.duel)&&cap&&d.xp<cap){
  if(meditate)control(actions,'打坐',meditate);
  else control(actions,'寻找静室',()=>track('lab'));
 }
 if(!d.tasksSuspended&&d.stage>0&&at(['home','lab','school','dojo','crew','workers','inland']))control(actions,'休息至换班',()=>apply('waitForShift'));
 const materials=routeRecipe(d)?.materials??(d.stage===3?MATERIALS:d.stage===2?['meridian']:[]);
 if(materials.length){
  const prep=group(body,'突破材料');
  for(const id of materials)row(prep,NAMES[id],d.items[id]>0?'已备齐':'待取得');
 }
 if(d.stage>=4){
  const fate=group(body,'境界特性与道印');
  for(const [id,[name,detail]] of Object.entries(traits))control(row(fate,name,detail),d.trait===id?'已启用':'启用',()=>apply('trait',id),d.trait===id);
  if(d.stage===10)for(const [id,[name,detail]] of Object.entries(golden))control(row(fate,name,detail),d.goldenTrait===id?'已启用':'启用',()=>apply('goldenTrait',id),d.goldenTrait===id);
 }
 const history=group(body,'突破记录');
 for(const [stage,milestone] of Object.entries(d.milestones??{}).reverse()){
  row(history,STAGES[stage],milestone.materials.map(id=>NAMES[id]).join('、'),milestone.refined?'精修':'');
 }
 if(!Object.keys(d.milestones??{}).length)row(history,STAGES[d.stage],d.stage>0?'当前境界':'尚未觉醒');
}

function renderCraft(body,{apply,at,track},d){
 const tradingOpen=d.tasksSuspended?d.stage>0:d.flags.field;
 const gather=group(body,'回收');
 for(const site of collectors){
  const today=d.reclaimed?.[site]===Math.floor(d.hours/24);
  const actions=row(gather,SITES[site].label,'碎灵材 ×1 · 用时 1 小时',today?'今日已回收':'');
  if(tradingOpen&&at([site]))control(actions,'回收',()=>apply('reclaimScrap'),today);
  else control(actions,'追踪',()=>track(site));
 }
 const craft=group(body,'制备');
 if(!tradingOpen)craft.append(node('p','',d.tasksSuspended?'觉醒后可制备补给。':'货场见习后，可在研究站和社区工坊制备补给。'));
 for(const [id,recipe] of Object.entries(workshopRecipes)){
  const actions=row(craft,NAMES[id],recipe.scrap+' 碎灵材 · '+recipe.credits+' 信用点 · '+recipe.hours+' 小时',artifacts[id]?.effect);
  const owned=!!artifacts[id]&&d.items[id]>0;
  if(tradingOpen&&at(workbenches))control(actions,owned?'已持有':'制备',()=>apply('workshopCraft',id),owned||freeItem(d,'scrap')<recipe.scrap||d.credits<recipe.credits);
 }
 if(tradingOpen&&!at(workbenches))control(craft,'追踪社区工坊',()=>track('repair'));
 const recipes=d.tasksSuspended?[]:neededCityRecipes(d);
 if(recipes.length){
  const milestones=group(body,'突破材料制备');
  for(const recipe of recipes){
   const proof=d.city?.proofs?.[recipe.id],site=proof?recipe.at:recipe.from;
   const actions=row(milestones,NAMES[recipe.id],SITES[site].label+' · '+(proof?'制备':'取得'+recipe.proof));
   control(actions,'追踪',()=>track(site));
  }
 }
}

function renderGear(body,{apply,track},d){
 const inventory=group(body,'法宝装备');
 for(const [id,item] of Object.entries(artifacts)){
  const owned=d.items[id]>0,active=d.artifact===id,actions=row(inventory,item.name,item.effect,active?'已装备':owned?'已制备':'工坊可制备');
  if(owned)control(actions,active?'卸下':'装备',()=>apply('equipArtifact',active?null:id));
  else control(actions,'追踪工坊',()=>track('repair'));
 }
}
function renderTrade(body,{apply,track,at},d){
 const buying=group(body,'补给采购'),selling=group(body,'出售');
 const canTrade=(d.tasksSuspended?d.stage>0:d.flags.field)&&at(workbenches);
 buying.append(node('p','guide-balance',d.credits+' 信用点'));
 if(!canTrade)control(buying,'追踪补给点',()=>track('lab'));
 for(const [id,price] of Object.entries(supplyPrices)){
  const actions=row(buying,NAMES[id],price+' 信用点 · 持有 '+(d.items[id]||0));
  if(canTrade)control(actions,'购买',()=>apply('tradeSupply',id),d.credits<price);
 }
 for(const [id,price] of Object.entries(salePrices)){
  const actions=row(selling,NAMES[id],price+' 信用点 · 可售 '+Math.max(0,freeItem(d,id)));
  if(canTrade)control(actions,'出售',()=>apply('tradeSupply',id,{sell:true}),freeItem(d,id)<=0);
 }
}
function renderOffices(body,{apply,track,at},d){
 const locations=group(body,'作业与贡献');
 for(const [site,job] of Object.entries(offices)){
  const active=d.office===site,points=d.officePoints?.[site]??0;
  const actions=row(locations,SITES[site].label,jobs[job].title,active?'已登记 · '+points+' 贡献':d.flags.field?'现场登记':'货场见习后开放');
  if(d.flags.field&&at([site])){
   if(active)control(actions,'兑换补给 · 2 贡献',()=>apply('officeReward',site),points<2);
   else control(actions,'登记',()=>apply('registerOffice',site));
  }else control(actions,'追踪',()=>track(site));
 }
 locations.append(node('p','','完成登记处的委托，每次获得 1 点贡献。'));
}

export function renderFieldGuide(box,tab,context){
 const {d,open}=context;
 const frame=node('div','field-guide');
 if(tab==='tasks'){
  if(context.feedback)frame.append(node('output','guide-feedback',context.feedback));
  box.append(frame);
  if(d.tasksSuspended){
   const journal=node('div','adventure-journal');
   const tasks=listAcceptedNpcTasks(d);
   if(!tasks.length)journal.append(node('p','','暂无任务'));
   for(const task of tasks){
    const card=node('section','journal-card');
    card.append(node('h3','',task.title),node('p','',SITES[task.site].person));
    journal.append(card);
   }
   frame.append(journal);
  }else renderAdventureJournal(frame,d,context);
  return;
 }
 if(d.tasksSuspended&&tab==='offices')tab='realm';
 const tabs=node('nav','guide-tabs');
 tabs.setAttribute('aria-label','修行手册分类');
 for(const [id,label] of Object.entries(guideTabs)){
  if(d.tasksSuspended&&id==='offices')continue;
  const count=id==='inbox'?unreadCount(d):0;
  const button=control(tabs,label+(count?' '+count:''),()=>open(id));
  button.setAttribute('aria-pressed',String(id===tab));
 }
 const body=node('div','guide-body');
 if(context.feedback)body.append(node('output','guide-feedback',context.feedback));
 frame.append(tabs,body);box.append(frame);
 const render={inbox:(...args)=>renderMessages(...args,true),
  events:(...args)=>renderMessages(...args,false),realm:renderRealm,craft:renderCraft,gear:renderGear,trade:renderTrade,offices:renderOffices};
 render[tab](body,context,d);
}
