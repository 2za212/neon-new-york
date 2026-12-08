import {SITES} from './city-cultivation.js';
import {riftById} from './secret-realms.js';

export const guideTabs={tasks:'任务',inbox:'消息',events:'大事件',realm:'修行',craft:'技艺',gear:'法宝',trade:'交易',offices:'委托处'};
export const realmTraits={blade:['剑意留锋','满层贯锋保留一层剑气，射程延长一米。'],
 chain:['雷印传导','落雷消耗雷印时，向附近一名敌人传导一次伤害。'],
 breath:['游身回息','避开命中后恢复 8 灵力，间隔 6 秒。']};
export const goldenTraits={blade:['剑魄道印','剑诀与贯锋伤害提高 12%。'],
 thunder:['雷心道印','引雷诀与落雷伤害提高 12%。'],
 guard:['守城道印','防御提高 8。']};
export const jobs={
 research:{title:'研究站样本',site:'eastport',office:'lab'},
 dojo:{title:'武馆检验',site:'dojo',office:'dojo'},
 freelance:{title:'民间清场',site:'westfreight',office:'westfreight'}
};
export const offices=Object.fromEntries(Object.entries(jobs).map(([id,job])=>[job.office,id]));
export const artifacts={
 wardCharm:{name:'护身符',effect:'防御 +3',def:3,mp:0},
 spiritCharm:{name:'回灵坠',effect:'灵力上限 +12',def:0,mp:12}
};
export const workshopRecipes={
 health:{scrap:1,credits:12,hours:1},
 mana:{scrap:1,credits:12,hours:1},
 wardCharm:{scrap:2,credits:50,hours:2},
 spiritCharm:{scrap:2,credits:50,hours:2}
};
export const supplyPrices={health:30,mana:30,meridian:100};
export const salePrices={health:10,mana:10,scrap:15};
export const battleSupplies=['health','mana'];
export const studyTechniques=['sword','bolt','edge','storm'];
export const insightNames={power:'强化威力',tempo:'缩短冷却'};
export const quickItem=(state,index)=>state.quickItems?.[index]===undefined?battleSupplies[index]??null:state.quickItems[index];
export const freeItem=(state,id)=>(state.items[id]||0)-(state.bound[id]||0);

export function atDesk(state,sites){
 if(state.active||state.city?.roofWalk||state.city?.mode==='rooftop')return false;
 if(state.city?.mode==='street')return sites.includes(state.city.contact);
 return sites.includes(state.city?.site??state.area);
}
export function safeStudy(state){
 return !state.active&&state.city?.mode!=='rooftop'&&!state.city?.roofWalk&&
  (state.city?.mode==='street'||['home','school','lab','dojo'].includes(state.area));
}
export function trackedPlace(state){
 const id=state.trackedPlace;
 return SITES[id]??(state.discoveredRifts?.[id]&&riftById[id]?{...riftById[id],label:riftById[id].name}:null);
}
export function bulletin(state){
 return state.bulletin??[];
}
export function unreadCount(state){
 return bulletin(state).filter(row=>row.inbox&&row.revision>(state.bulletinRead??0)).length;
}
export function addBulletin(state,{title,detail='',inbox=false}){
 state.bulletin=[...bulletin(state),{revision:state.revision+1,hours:state.hours,title,detail,inbox}].slice(-36);
}
