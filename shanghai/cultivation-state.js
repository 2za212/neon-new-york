import {addBulletin,artifacts,atDesk,battleSupplies,freeItem,insightNames,jobs,offices,safeStudy,salePrices,studyTechniques,supplyPrices,workshopRecipes} from './field-guide-rules.js';
import {npcTasks,withinNpcReach} from './npc-tasks.js';
import {riftById,scanRifts,scanRadius,entranceReach,newRiftLoot} from './secret-realms.js';
import {roofSite,onRoof,atCushion} from './rooftop-site.js';
import {REALMS,GOLDEN_NAMES,BRANCHES,routeRecipe,EXPEDITIONS,goldenQuest,requireExpedition,areaOpenStage} from './golden-route.js';
import {SITES,CITY_RECIPES,cityRecipeAvailable} from './city-cultivation.js';
import {canVisitTide,pierTide} from './pier-tide.js';
import {cityPracticeSchedule,completeCityPractice,practiceCount} from './city-opportunities.js';
import {applyPracticeBonuses,breakthroughPractice} from './breakthrough-practice.js';
// Authoritative chapter rules. Rendering and inputs may request commands, never grant rewards.
export const SAVE_KEY='shanghai.cultivation.v1';
export const NAMES={sword:'基础剑诀',bolt:'引雷诀',edge:'贯锋',storm:'落雷',attack:'锋息心法',guard:'守元心法',leaf:'灵化薄叶',ore:'灵化矿片',dew:'凝露',core:'稳定灵核',pill:'筑基丹',...GOLDEN_NAMES,meridian:'通脉丹',health:'回血药',mana:'回灵药',scrap:'碎灵材',...Object.fromEntries(Object.entries(artifacts).map(([id,item])=>[id,item.name]))};
export const STAGES=['未觉醒','炼气前期','炼气中期','炼气后期',...REALMS.map(r=>r.name)];
export const BASE=[{hp:100,mp:0,atk:0,def:0,cap:0},{hp:100,mp:30,atk:18,def:4,cap:100},{hp:135,mp:40,atk:24,def:6,cap:200},{hp:180,mp:55,atk:32,def:9,cap:300},...REALMS.map(({name,...r})=>r)];
export const MATERIALS=['leaf','ore','dew','core','pill'];
export function fresh(){return {version:1,revision:0,stage:0,xp:0,hp:100,mp:0,credits:0,hours:8,area:'home',film:false,flags:{},items:{},bound:{health:0,mana:0},learned:[],equipped:{basic:'sword',special:'edge',heart:null},mastery:{},jobs:{},daily:{},contract:null,trait:null,settled:[],samples:[],wins:[],active:null,metrics:{seconds:0,combat:0,travel:0,menu:0,deaths:0,encounters:[]}};}
export function stats(s){
 const a={...BASE[s.stage]};
 applyPracticeBonuses(s,a);
 if(s.equipped.heart==='guard')a.hp+=20;
 if(s.goldenTrait==='guard')a.def+=8;
 const artifact=artifacts[s.artifact];
 if(artifact&&s.items[s.artifact]>0){a.def+=artifact.def;a.mp+=artifact.mp;}
 return a;
}
export function damage(s,coef,def,skill){return Math.max(1,Math.round(stats(s).atk*coef*(s.goldenTrait==='blade'&&['sword','edge'].includes(skill)||s.goldenTrait==='thunder'&&['bolt','storm'].includes(skill)?1.12:1)*(s.equipped.heart==='attack'?1.08:1)*(skill?(s.mastery[skill]>=90?1.1:s.mastery[skill]>=30?1.05:1):1)*(s.insights?.[skill]==='power'?1.06:1)*100/(100+def*5)));}
export function earlyTrainingCount(s){
 const jobs=['research','dojo','freelance'].filter(id=>s.jobs[id]).length;
 if(!jobs)return 0;
 if(s.stage>=4||jobs>=2)return 2;
 return practiceCount(s)>0?2:1;
}
export function quest(s){const f=s.flags;
 if(!f.awake)return 1;if(!f.duel)return 2;if(!f.field)return 3;if(s.stage<2)return 4;
 if(s.stage<4&&(earlyTrainingCount(s)<2||!f.equipSpecial||!f.equipHeart))return 5;
 if(s.stage<3)return 6;
 if(!s.contract)return 7;if(s.samples.length<3||!f.shortcut)return 8;if(!s.wins.includes('boss'))return 9;
 if(!f.ready)return 10;if(!f.foundation)return 11;if(!s.trait||!f.divineLesson)return 12;if(!f.chapter)return 13;return goldenQuest(s);}
const need=(ok,why)=>{if(!ok)throw Error(why);};
const add=(s,id,n=1)=>s.items[id]=(s.items[id]||0)+n;
const consume=(s,id,n=1)=>{need((s.items[id]||0)>=n,'缺少'+NAMES[id]);s.items[id]-=n;};
const learn=(s,id)=>{if(!s.learned.includes(id))s.learned.push(id);};
const refill=s=>{const a=stats(s);s.hp=a.hp;s.mp=a.mp;};
function beginCultivation(s){
 s.stage=1;s.flags.awake=true;s.flags.spiritRoot=true;
 s.credits+=200;learn(s,'sword');add(s,'health');add(s,'mana');refill(s);
}
function atActivitySite(s,site){
 return s.area===site && s.city?.mode!=='street' && (!s.city?.site || s.city.site===site);
}
function completeSchool(s){
 s.flags.duel=true;
 learn(s,'edge');
 refill(s);
}
function completeField(s){
 if(s.flags.field)return;
 s.flags.field=true;
 s.credits+=160;
}
export function ready(s){return s.stage===3&&s.xp===300&&MATERIALS.every(k=>s.items[k]>=1);}
function finishBreakthrough(s,event,to,materials,hours){
 const milestone={tx:event.tx,materials:[...materials],hours};
 if(event.refined===true){
  const practice=breakthroughPractice(s);
  need(practice.eligible,'精修须在大境突破时完成本境两种不同的城市机缘');
  Object.assign(milestone,{refined:true,practiceCount:practice.count,extraHours:practice.extraHours,hp:practice.hp,mp:practice.mp});
  milestone.hours+=practice.extraHours;
 }
 for(const item of materials)consume(s,item);
 s.milestones={...s.milestones,[to]:milestone};
 s.hours+=milestone.hours;
 s.stage=to;
 s.xp=0;
 refill(s);
}
const retiredTaskCommands=new Set(['schoolSignoff','fieldEvacuate','cityPractice','waitForShift','accept','job','registerOffice','officeReward','contract','sample','shortcut','report','pill','ready','chapter','goldenBrief','goldenComplete','pierSample','waitForPierTide','readEcho','decodeEcho','cityProof','cityMake']);
const retiredBulletins=new Set(['委托结算','城市委托结算','城市换班','委托处登记']);

export function evolve(input,event){
 const s=structuredClone(input),{type,id}=event;
 if(event.tx&&s.settled.includes(event.tx))return s;
 const freeRoam=!!s.tasksSuspended;
 const canStudy=freeRoam?s.stage>0:s.flags.duel,canTrade=freeRoam?s.stage>0:s.flags.field;
 if(freeRoam)need(!retiredTaskCommands.has(type)&&(type!=='enter'||Object.hasOwn(riftById,id)),'当前没有开放的任务');
 switch(type){
 case 'flightScanRifts':
 case 'scanRifts':{
  const {x,z,radius=scanRadius}=event;
  need(!s.active&&Number.isFinite(x)&&Number.isFinite(z),'当前不能施展神识');
  need(Number.isFinite(radius)&&radius>=0&&radius<=scanRadius,'神识范围无效');
  const inCity=['street','rooftop'].includes(s.city?.mode);
  if(type==='flightScanRifts'){
   need(inCity&&s.stage>0&&Math.abs(x)<=2200&&z>=-1350&&z<=1550,'空中神识起点无效');
  }else if(inCity){
   need(Math.hypot(x-s.city.x,z-s.city.z)<.11,'神识起点已改变');
  }else{
   const anchor=SITES[id];
   need(anchor&&(s.city?.site?anchor.id===s.city.site:anchor.area===s.area)&&Math.hypot(x-anchor.x,z-anchor.z)<=68,'请在所在街区施展神识');
  }
  s.discoveredRifts={...s.discoveredRifts};
  for(const {rift} of scanRifts(x,z,radius))s.discoveredRifts[rift.id]=true;
  break;
 }
 case 'cityPractice':completeCityPractice(s,id);break;
 case 'cityMove': {
  need(!s.active&&s.city?.mode!=='rooftop'&&SITES[id],'当前不能进入街道');
  const {x,z}=event;need(Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=2200&&z>=-1350&&z<=1550,'街面位置无效');
  const {y}=event;
  need(y===undefined||Number.isFinite(y)&&y>=-2&&y<=274,'街面高度无效');
  s.city={...s.city,mode:'street',contact:null,target:id,x,z,y};delete s.city.contactPoint;break;
 }
 case 'cityVisit': {
  need(!s.active&&SITES[id]&&s.city?.mode==='street'&&Math.hypot(s.city.x-event.x,s.city.z-event.z)<3,'请走到现场');
  // The interaction supplies the resolved doorstep (survey coordinates may sit inside a wall).
  need(Math.hypot(SITES[id].x-event.x,SITES[id].z-event.z)<58,'不在现场');
  s.city={...s.city,site:id,contact:id,contactPoint:{x:event.x,y:event.y,z:event.z},known:{...s.city.known,[id]:true}};break;
 }
 case 'acceptNpcTask':{
  const task=npcTasks.find(task=>task.id===id);
  need(task,'该任务未开放');
  const city=s.city;
  need(!s.active&&city?.mode==='street'&&city.contact===task.site&&city.site===task.site&&
   city.contactPoint&&withinNpcReach(city,city.contactPoint),'请先走到任务发布人面前交谈');
  need(s.acceptedNpcTasks?.[id]!==true,'已经接取');
  s.acceptedNpcTasks={...s.acceptedNpcTasks,[id]:true};break;
 }
 case 'pierSample':case 'waitForPierTide': {
  need(!s.active && s.city?.mode==='street' && s.city.site==='westpier' && s.city.contact==='westpier','请先在七街水站与值班员交谈');
  need(canVisitTide(s),'仅供完成货场见习、尚未取得凝露或水样编号的炼气修士办理');
  const tide=pierTide(s.hours);
  if(type==='pierSample'){
   need(tide.low,'低潮时才能取水样');
   s.city.proofs={...s.city.proofs,dew:true};
   s.flags.pierWaterSample=true;
  }else{
   need(!tide.low,'当前已是低潮');
   s.hours+=tide.waitHours;
  }
  break;
 }
 case 'readEcho':case 'decodeEcho': {
  const scan=type==='readEcho',site=scan?'nav':'station';
  need(s.branch==='east'&&quest(s)===15&&!s.active&&s.city?.mode==='street'&&s.city.contact===site&&s.city.site===site,'请到调查工位交谈');
  if(scan){need(!s.flags.tideEcho,'已抄录潮声');s.flags.tideEcho=true;}
  else {need(s.flags.tideEcho&&!s.flags.weaknessRead,'先取得江湾潮声记录');s.flags.weaknessRead=true;add(s,'phaseChart');add(s,'veinSand');}
  s.hours++;break;
 }
 case 'cityProof':case 'cityMake': {
  const r=CITY_RECIPES.find(row=>row.id===id);
  need(s.city?.mode==='street'&&!s.active,'请到街面工位办理');
  need(cityRecipeAvailable(s,r),'当前境界、传承或登记资格不符');
  const proof=type==='cityProof',at=proof?r.from:r.at;
  need(s.city.site===at&&s.city.contact===at,'请在对应工位办理');
  need(!s.items[id]&&!s.city.made?.[id]&&!s.samples.includes(id),'已有此材料');
  if(proof){need(!s.city.proofs?.[id],'已经取得记录');s.city.proofs={...s.city.proofs,[id]:true};}
  else {need(s.city.proofs?.[id],'缺少制备记录');need(s.credits>=r.fee,'信用点不足');s.credits-=r.fee;s.hours+=2;add(s,id);if(r.stage===3)s.samples.push(id);s.city.made={...s.city.made,[id]:true};}
  break;
 }
 case 'film':s.film=true;break;
 case 'leaveHome':{
  need(!s.active&&(s.city?.mode==='doorway'||!s.city&&s.area==='home'&&!s.flags.leftHome),'请从住宅单元门出发');
  const {x=SITES.home.x,z=SITES.home.z,y}=event;
  need(Number.isFinite(x)&&Number.isFinite(z)&&Math.hypot(x-SITES.home.x,z-SITES.home.z)<2&&
   (y===undefined||Number.isFinite(y)&&Math.abs(y)<2),'单元门位置无效');
  s.flags.leftHome=true;
  s.city={...s.city,mode:'street',roofWalk:!freeRoam&&!s.stage||undefined,site:'home',target:s.stage?(s.city?.target??'home'):'terrace',contact:null,x,y,z};
  break;
 }
 case 'returnHome':{
  need(!s.active&&s.city?.mode==='street'&&s.city.contact==='home','请先走到单元门');
  s.city.mode='doorway';break;
 }
 case 'elapsed':{need(!s.active&&Number.isFinite(event.seconds)&&event.seconds>0&&event.seconds<=30,'非安全行动时间');s.hours+=event.seconds/720;s.metrics.seconds+=event.seconds;s.mp=Math.min(stats(s).mp,s.mp+3*Math.max(0,Math.min(event.seconds,event.recovery||0)));break;}
 case 'ascendRoof':{
  need(!s.active&&s.city?.mode==='street'&&s.city.contact==='terrace'&&Math.hypot(s.city.x-roofSite.lift[0],s.city.z-roofSite.lift[1])<3,'请先走到七街大厦外梯');
  const {x=roofSite.lift[0],z=roofSite.lift[1]}=event;
  need(onRoof(x,z)&&Math.hypot(x-s.city.x,z-s.city.z)<3,'请站上天台外梯');
  Object.assign(s.city,{mode:'rooftop',site:'terrace',x,y:roofSite.deckY,z,meditating:false});break;
 }
 case 'roofMove':{
  need(s.city?.mode==='rooftop'&&!s.city.meditating&&onRoof(event.x,event.z),'请在天台内行走');
  s.city.x=event.x;s.city.z=event.z;break;
 }
 case 'sitOnRoof':{
  need(s.stage===0&&s.city?.mode==='rooftop'&&atCushion(s.city.x,s.city.z),'请走到天台坐垫');
  s.city.meditating=true;[s.city.x,s.city.z]=roofSite.cushion;break;
 }
 case 'descendRoof':{
  need(s.city?.mode==='rooftop'&&!s.city.meditating&&Math.hypot(s.city.x-roofSite.lift[0],s.city.z-roofSite.lift[1])<2,'请回到天台外梯');
  const {x=s.city.x,z=s.city.z,y}=event;
  need(Math.hypot(x-s.city.x,z-s.city.z)<.1&&(y===undefined||Number.isFinite(y)&&Math.abs(y)<2),'请站在外梯内');
  Object.assign(s.city,{mode:'street',x,y,z,target:s.stage?'school':'terrace',contact:null});break;
 }
 case 'flightLand':{
  const {x,z,y,roof}=event;
  need(!s.active&&s.stage>0&&['street','rooftop'].includes(s.city?.mode),'当前不能飞行');
  need(Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=2200&&z>=-1350&&z<=1550,'降落位置无效');
  need(!roof||onRoof(x,z),'请落在天台内');
  need(y===undefined||Number.isFinite(y)&&y>=-2&&y<=274,'落地高度无效');
  Object.assign(s.city,{mode:roof?'rooftop':'street',x,z,y,contact:null,meditating:false});
  if(roof)s.city.site='terrace';
  break;
 }
 case 'awake':need(!s.flags.awake&&s.stage===0,'已经觉醒');
  need(s.city?.mode==='rooftop'&&s.city.meditating&&atCushion(s.city.x,s.city.z),'请在楼顶入定');
  delete s.city.roofWalk;delete s.city.meditating;
  beginCultivation(s);break;
 case 'schoolSignoff':{
  need(!s.active&&atActivitySite(s,'school'),'请在学校现场向周岚登记');
  need(s.stage>0&&s.flags.awake&&s.flags.attackLesson&&s.flags.dodgeLesson,'先完成觉醒、基础攻击和身法练习');
  need(!s.flags.duel,'已经完成学校入门');
  completeSchool(s);
  s.flags.schoolSignoff=true;
  break;
 }
 case 'fieldEvacuate':{
  need(!s.active&&atActivitySite(s,'cargo'),'请在滨江货场现场开启侧门');
  need(s.stage>0&&s.flags.awake&&s.flags.duel,'请先完成学校入门');
  need(!s.flags.field&&!s.wins.includes('field'),'货场见习已经完成');
  completeField(s);
  s.flags.fieldEvacuated=true;
  break;
 }
 case 'lesson':need(s.stage>0,'尚未觉醒');need(['attackLesson','dodgeLesson','divineLesson','sampling','counterLesson'].includes(id),'未知教学');if(id==='divineLesson')need(s.stage>=4,'筑基后开放');s.flags[id]=true;break;
 case 'trackPlace':
  need(id===null||Object.hasOwn(SITES,id)||Object.hasOwn(riftById,id)&&s.discoveredRifts?.[id],'此地点尚未探明');
  s.trackedPlace=id;break;
 case 'readBulletin':s.bulletinRead=s.revision;break;
 case 'waitForShift':{
  const atRest=atDesk(s,['home','lab','school','dojo','crew','workers','inland']);
  need(s.stage>0&&atRest,'请在住处或静室候班');
  s.hours=(Math.floor(s.hours/8)+1)*8;break;
 }
 case 'setQuickItem':
  need(!s.active&&Number.isInteger(event.slot)&&event.slot>=0&&event.slot<5,'当前不能调整道具位');
  need(id===null||battleSupplies.includes(id)&&s.items[id]>0,'请装配已有补给');
  s.quickItems={...s.quickItems,[event.slot]:id};break;
 case 'studyTechnique':
  need(canStudy&&safeStudy(s)&&studyTechniques.includes(id)&&s.learned.includes(id),'请先完成学校入门并习得此招');
  need(s.credits>=20&&(s.mastery[id]??0)<90,'需要 20 信用点且熟练度尚未练满');
  s.credits-=20;s.hours+=2;s.mastery[id]=Math.min(90,(s.mastery[id]||0)+8);break;
 case 'improveTechnique':
  need(canStudy&&safeStudy(s)&&studyTechniques.includes(id)&&s.learned.includes(id),'请先习得此招');
  need(s.mastery[id]>=45&&s.credits>=35&&Object.hasOwn(insightNames,event.insight)&&s.insights?.[id]!==event.insight,'需熟练度 45 和 35 信用点');
  s.credits-=35;s.hours+=2;s.insights={...s.insights,[id]:event.insight};break;
 case 'workshopCraft':{
  const recipe=Object.hasOwn(workshopRecipes,id)&&workshopRecipes[id];
  need(canTrade&&atDesk(s,['repair','lab'])&&recipe,'请到研究站或社区工坊制备');
  need(s.credits>=recipe.credits&&freeItem(s,'scrap')>=recipe.scrap,'材料或信用点不足');
  need(!artifacts[id]||!s.items[id],'已有这件法宝');
  s.credits-=recipe.credits;s.hours+=recipe.hours;consume(s,'scrap',recipe.scrap);add(s,id);break;
 }
 case 'reclaimScrap':{
  const today=Math.floor(s.hours/24);
  need(canTrade&&s.city?.mode==='street'&&atDesk(s,['cargo','westfreight']),'请到货场或西旧货运街回收');
  need(s.reclaimed?.[s.city.contact]!==today,'今天已回收');
  s.reclaimed={...s.reclaimed,[s.city.contact]:today};s.hours++;add(s,'scrap');break;
 }
 case 'equipArtifact':{
  need(safeStudy(s)&&!s.active&&(id===null||Object.hasOwn(artifacts,id)&&s.items[id]>0),'当前不能装配此法宝');
  const oldMax=stats(s).mp;
  s.artifact=id;s.mp=oldMax>0?Math.round(s.mp/oldMax*stats(s).mp):s.mp;break;
 }
 case 'tradeSupply':
  need(canTrade&&atDesk(s,['repair','lab']),'请到社区工坊或研究站交易');
  if(event.sell){
   need(Object.hasOwn(salePrices,id)&&freeItem(s,id)>0,'没有可出售的物品');
   consume(s,id);s.credits+=salePrices[id];
  }else{
   need(Object.hasOwn(supplyPrices,id)&&s.credits>=supplyPrices[id],'信用点不足');
   s.credits-=supplyPrices[id];add(s,id);
  }
  break;
 case 'registerOffice':
  need(s.flags.field&&Object.hasOwn(offices,id)&&atDesk(s,[id]),'请到委托处登记');
  s.office=id;break;
 case 'officeReward':
  need(s.office===id&&Object.hasOwn(offices,id)&&atDesk(s,[id]),'请到已登记的委托处兑换');
  need((s.officePoints?.[id]||0)>=2,'需要 2 点贡献');
  s.officePoints[id]-=2;add(s,'health');add(s,'mana');break;
 case 'equip':need(s.learned.includes(id),'尚未学会');need(!s.active,'请在安全处换招');if(['sword','bolt'].includes(id))s.equipped.basic=id;else if(['edge','storm'].includes(id)){s.equipped.special=id;s.flags.equipSpecial=true;}else if(['attack','guard'].includes(id)){const ratio=s.hp/stats(s).hp;s.equipped.heart=id;s.hp=Math.round(ratio*stats(s).hp);s.flags.equipHeart=true;}break;
 case 'claimLightning':need(s.flags.field,'见习后开放');learn(s,'bolt');learn(s,'storm');break;
 case 'meditate':{need(!s.active&&canStudy,freeRoam?'请在觉醒后到安全处修炼':'请先完成学校入门并回到安全处');const a=stats(s);need(a.cap>0&&s.xp<a.cap,'已达本阶段瓶颈');const rate=s.stage>=7?50:s.stage>=4?25:event.advanced?12.5:6.25;need(!event.advanced||!!s.jobs.research||s.samples.length>0,'高效静室尚未开放');const gain=Math.min(a.cap-s.xp,event.hours==='cap'?a.cap:Number(event.hours)*rate);need(gain>0&&Number.isFinite(gain),'修炼时长无效');s.xp+=gain;s.hours+=gain/rate;break;}
 case 'rest':need(!s.active,'先撤回安全点');s.hours+=2;refill(s);break;
 case 'break':{
  need(!s.active&&s.xp===stats(s).cap&&[1,2].includes(s.stage),'修为尚未圆满');
  if(s.stage===2){
   need(freeRoam||earlyTrainingCount(s)===2&&s.flags.equipSpecial&&s.flags.equipHeart,'先完成两次历练并装备绝技与心法');
   consume(s,'meridian');
  }
  s.stage++;s.xp=0;refill(s);break;
 }
 case 'buy':{need(canTrade&&!s.active,'请在安全处购买');const prices={health:30,mana:30,meridian:100};need(id in prices,'无法购买');need(s.credits>=prices[id],'信用点不足');s.credits-=prices[id];add(s,id);break;}
 case 'supply':need(!s.active,'先撤回安全点');for(const k of ['health','mana'])if(!(s.items[k]>0)){add(s,k);s.bound[k]++;}break;
 case 'sell':need(!s.active,'先撤回安全点');need(['health','mana','scrap'].includes(id),'任务材料不能出售');need((s.items[id]||0)>(s.bound[id]||0),'教学物资不可出售');consume(s,id);s.credits+=id==='scrap'?15:10;break;
 case 'accept':need(s.flags.field&&!s.active,'见习后开放委托');need(['research','dojo','freelance'].includes(id),'未知委托');need(!s.jobs[id]||s.daily[id]!==Math.floor(s.hours/24),'明日刷新');s.flags.accepted=id;break;
 case 'job':{need(s.flags.accepted===id&&s.flags['jobwin:'+id],'先完成本次委托');const first=!s.jobs[id];s.credits+=first?160:120;if(first){learn(s,id==='dojo'?'attack':'guard');s.jobs[id]=true;}if(id==='dojo'){if(first){add(s,'health');add(s,'mana');}}else if(id==='freelance')add(s,'scrap',2);else if(!first)add(s,event.medicine==='mana'?'mana':'health');s.daily[id]=Math.floor(s.hours/24);
  const office=jobs[id].office;
  if(s.office===office)s.officePoints={...s.officePoints,[office]:(s.officePoints?.[office]||0)+1};
  delete s.flags.accepted;delete s.flags['jobwin:'+id];break;}
 case 'contract':need(quest(s)===7&&!s.contract&&s.flags.sampling,'完成修炼与码头采样教学');need(['sponsor','independent'].includes(id),'请选择合同');s.contract=id;if(id==='sponsor')for(const k of ['health','mana']){add(s,k,2);s.bound[k]+=2;}break;
 case 'sample':need(s.contract&&['leaf','ore','dew'].includes(id),'尚未开放采样');need(s.wins.includes({leaf:'island-a',ore:'facility-a',dew:'facility-b'}[id]),'先清除采样点的敌人');need(!s.samples.includes(id),'已采集');s.samples.push(id);add(s,id);break;
 case 'shortcut':need(s.samples.length===3,'完成三处采样');s.flags.shortcut=true;break;
 case 'report':need(s.wins.includes('boss'),'调查尚未完成');if(!s.flags.report){s.flags.report=true;if(s.contract==='independent')s.credits+=240;}break;
 case 'pill':need(s.flags.report&&!s.flags.pill,'先交报告，筑基丹仅制备一次');if(s.contract==='independent'){need(s.credits>=240,'制备需要 240 信用点');s.credits-=240;}add(s,'pill');s.flags.pill=true;break;
 case 'ready':need(ready(s),'修为或材料尚未齐全');s.flags.ready=true;break;
 case 'foundation':{
  need((freeRoam||s.flags.ready)&&ready(s)&&!s.flags.foundation&&!s.active,'筑基条件不符');
  finishBreakthrough(s,event,4,MATERIALS,6);
  s.consumed=MATERIALS.slice();s.breakthroughId=event.tx;s.flags.foundation=true;break;
 }
 case 'trait':need(s.stage>=4&&!s.active,'筑基后在安全处选择');need(['blade','chain','breath'].includes(id),'请选择境界特性');s.trait=id;break;
 case 'chapter':need(s.wins.includes('final'),'先完成独立清场');if(!s.flags.chapter){s.flags.chapter=true;s.credits+=240;}break;
 case 'travel':{
  need(!s.active,'战斗中不能接驳');
  need(['school','home','lab','dojo','cargo','island','station','viaduct','clinic','tower'].includes(id),'未知地点');
  if(!freeRoam&&id==='island')need(s.contract,'请先准备出发');
  const min=areaOpenStage(id);
  if(!freeRoam&&min)need(s.flags.goldenBrief&&s.stage>=min,'先完成修炼路线的前置阶段');
  need(!s.city?.roofWalk&&s.city?.mode!=='rooftop','请先完成天台修炼并乘梯下楼');
  s.area=id;if(s.city)s.city.mode='activity';
  s.hours+=id==='island'||input.area==='island'?.5:.25;break;
 }
 case 'enter':if(id.startsWith('g-'))requireExpedition(s,id);need(!s.active,'遭遇尚未结束');need(s.stage>0,'请先觉醒');
  if(riftById[id]){
   const rift=riftById[id];
   need(s.city?.mode==='street'&&s.discoveredRifts?.[id]&&Math.hypot(s.city.x-rift.x,s.city.z-rift.z)<=entranceReach,'请走到已发现的秘境入口');
  }
  if(id==='duel')need(s.flags.attackLesson&&s.flags.dodgeLesson,'先练习基础攻击和身法');
  if(id==='field')need(s.flags.duel,'先完成学校入门');
  if(id.startsWith('job-'))need(s.flags.accepted===id.slice(4),'先接取对应委托');if(id.startsWith('island')||id.startsWith('facility'))need(s.contract,'先签订调查合同');if(id==='island-b')need(s.samples.includes('leaf'),'先取得灵植样本');if(id==='facility-a')need(s.wins.includes('island-b'),'先清除设施入口');if(id==='facility-b')need(s.samples.includes('ore'),'先取得矿物样本');if(id==='boss')need(s.stage===3&&s.contract,'炼气后期签订调查合同后可挑战核心守兽');if(id==='final')need(quest(s)===13,'先完成新能力教学');need(!s.wins.includes(id)||riftById[id]||id.startsWith('job-'),'本场已完成');s.active={id,instance:event.tx,coop:!!event.coop,entrance:event.entrance};break;
 case 'riftDefeats':{
  const run=s.active,rift=riftById[run?.id],count=event.count,previous=run?.defeated||0;
  need(rift&&run.instance===event.instance,'秘境挑战已经结束');
  need(Number.isInteger(count)&&count>=previous&&count<=rift.enemyCount,'击败数量无效');
  const earned=n=>Math.floor(rift.xp*n/rift.enemyCount);
  s.xp+=earned(count)-earned(previous);run.defeated=count;
  if(s.stage===1&&s.xp>=BASE[1].cap){s.xp-=BASE[1].cap;s.stage=2;refill(s);}
  s.xp=Math.min(stats(s).cap,s.xp);
  break;
 }
 case 'finish':{need(s.active&&s.active.instance===event.instance,'遭遇已经失效');const run=s.active;s.active=null;
  const win=event.outcome==='won',duel=run.id==='duel';
  s.metrics.encounters.push({id:run.id,seconds:event.seconds||0,outcome:event.outcome});
  s.metrics.combat+=event.seconds||0;
  if(event.outcome==='withdrawn'||(!win&&!duel&&!(run.id==='job-dojo'&&!s.jobs.dojo))){s.metrics.deaths+=event.outcome==='lost'?1:0;refill(s);break;}
  if(duel){completeSchool(s);break;}
  for(const [k,n] of Object.entries(event.used||{})){consume(s,k,n);s.bound[k]=Math.max(0,(s.bound[k]||0)-n);}
  s.hp=Math.max(1,Math.min(stats(s).hp,event.hp));s.mp=Math.max(0,Math.min(stats(s).mp,event.mp));
  if(!s.wins.includes(run.id))s.wins.push(run.id);
  const rift=riftById[run.id];
  if(rift){
   need(run.defeated===rift.enemyCount,'秘境中仍有妖兽');
   const loot=newRiftLoot(s,run.id);
   if(loot){
    s.credits+=loot.credits;
    for(const [id,count] of Object.entries(loot.items))add(s,id,count);
    s.riftLoot={...s.riftLoot,[run.id]:true};
   }
   if(s.trackedPlace===run.id)s.trackedPlace=null;
  }
  if(run.id==='field')completeField(s);
  if(run.id.startsWith('job-'))s.flags['jobwin:'+run.id.slice(4)]=true;
  if(EXPEDITIONS[run.id]){const e=EXPEDITIONS[run.id];if(e.reward)add(s,e.reward);if(e.keepsake)add(s,e.keepsake);
   if(run.id==='g-sunken')s.flags.returningBlade=true;
   if(s.branch==='east'&&run.id==='g-viaduct')add(s,'phaseLens');
   s.credits+=e.credits;}
  if(run.id==='boss'){if(run.coop)s.flags.chenHired=true;add(s,'core');s.credits+=run.coop?200:400;}
  const mastery=EXPEDITIONS[run.id]?18:run.id==='boss'?30:run.id==='final'||run.id==='field'?18:['facility-b','job-freelance'].includes(run.id)?12:run.id==='job-dojo'?0:6;
  for(const k of event.hits||[])if(['sword','bolt','edge','storm'].includes(k))s.mastery[k]=Math.min(90,(s.mastery[k]||0)+mastery);
  break;}
 case 'goldenBrief':
  need(s.flags.chapter&&!s.active&&!s.flags.goldenBrief&&s.stage===4,'先完成筑基后的独立清场，每人可登记一次');
  need(Object.hasOwn(BRANCHES,id)&&(id!=='river'||s.flags.chenHired),'陈岑只邀曾同他并肩击败核心守兽的人');
  s.branch=id;s.flags.goldenBrief=true;break;
 case 'advanceRealm':{
  const recipe=routeRecipe(s);
  need(recipe&&!s.active&&(freeRoam||s.flags.goldenBrief)&&s.xp===stats(s).cap,freeRoam?'请修满当前境界':'先修满当前境界并完成调查');
  need(recipe.materials.every(k=>(s.items[k]||0)>=1),'突破材料不齐，请查看修炼路线中的来源');
  finishBreakthrough(s,event,recipe.to,recipe.materials,recipe.hours);
  if(s.stage===10&&s.branch)s.coreForm=s.branch==='river'?'潮剑金丹':'定相金丹';
  break;
 }
 case 'goldenTrait':need(s.stage===10&&!s.active,'金丹后在安全处选择');need(['blade','thunder','guard'].includes(id),'请选择本命道印');s.goldenTrait=id;break;
 case 'goldenComplete':need(s.stage===10&&s.wins.includes('g-release'),'先完成金丹后的滨江守护');if(!s.flags.goldenComplete){s.flags.goldenComplete=true;s.credits+=500;}break;
 case 'recover':if(s.active){s.active=null;refill(s);}break;
 default:throw Error('未知操作 '+type);
 }
 if(s.stage!==input.stage)addBulletin(s,{title:s.stage===1?'灵根觉醒':'突破至'+STAGES[s.stage],detail:STAGES[s.stage],inbox:true});
 if(type==='job')addBulletin(s,{title:'委托结算',detail:jobs[id].title,inbox:true});
 if(type==='cityPractice')addBulletin(s,{title:'城市委托结算',detail:SITES[s.city.site].label,inbox:true});
 if(!freeRoam&&['waitForShift','rest','meditate','studyTechnique','cityPractice','foundation','advanceRealm','workshopCraft'].includes(type)&&
    s.stage>0&&Math.floor(s.hours/8)!==Math.floor(input.hours/8)){
  const next=cityPracticeSchedule(s)?.current;
  if(next)addBulletin(s,{title:'城市换班',detail:SITES[next.site].label+' · '+next.title});
 }
 if(type==='registerOffice')addBulletin(s,{title:'委托处登记',detail:SITES[id].label,inbox:true});
 if(type==='finish'&&event.outcome==='won'&&riftById[input.active?.id])addBulletin(s,{title:'秘境清理',detail:riftById[input.active.id].name});
 if(event.tx)s.settled.push(event.tx);s.revision++;return s;
}
function migrateOpening(data){
 if(data.stage>0&&data.flags.awake){data.flags.spiritRoot=true;return data;}
 if(data.stage!==0||data.active)return data;
 if(data.city?.schoolWalk){delete data.city.schoolWalk;data.city.roofWalk=true;data.city.target='terrace';}
 else if(data.flags.leftHome&&data.area==='school'&&(!data.city||data.city.mode==='activity')){
   data.city={...data.city,mode:'street',roofWalk:true,site:'school',target:'terrace',contact:null,x:SITES.school.x,z:SITES.school.z};
 }
 return data;
}
function suspendLegacyTasks(data){
 if(!data.tasksSuspended)delete data.trackedPlace;
 data.tasksSuspended=true;
 delete data.flags.accepted;
 for(const flag of Object.keys(data.flags))if(flag.startsWith('jobwin:'))delete data.flags[flag];
 delete data.office;
 data.contract=null;
 if(data.active&&!Object.hasOwn(riftById,data.active.id))data.active=null;
 if(data.city){
  delete data.city.schoolWalk;
  delete data.city.roofWalk;
 }
 if(data.bulletin)data.bulletin=data.bulletin.filter(row=>!retiredBulletins.has(row.title));
 return data;
}
export function createStore(storage,key=SAVE_KEY,{suspendTasks=false,startAtEarlyQi=false}={}){
 function readSave(save){
  const migrated=migrateOpening(save);
  if(suspendTasks)suspendLegacyTasks(migrated);
  if(startAtEarlyQi&&migrated.stage===0&&!migrated.active){
   beginCultivation(migrated);
   if(migrated.city){
    delete migrated.city.meditating;
    delete migrated.city.roofWalk;
   }
  }
  return migrated;
 }
 let data=readSave(fresh()),error='';
 function valid(x){return x?.version===1&&Number.isInteger(x.stage)&&BASE[x.stage]&&x.items&&x.flags&&x.equipped&&Array.isArray(x.settled);}
 try {const text=storage.getItem(key);if(text){const parsed=JSON.parse(text);if(!valid(parsed))throw Error('存档格式不符');data=readSave(parsed);}}
 catch(e){error='主存档读取失败，尝试上一成功备份';try{const b=JSON.parse(storage.getItem(key+'.backup'));if(!valid(b))throw Error();data=readSave(b);}catch{error='存档无法读取，已保留原文件。请导出后恢复备份';}}
 const owner=globalThis.crypto?.randomUUID?.()||String(Math.random());let count=0;
 function apply(event){
  const raw=storage.getItem(key);if(raw){let live;try{live=JSON.parse(raw);}catch{throw Error('存档损坏，请先导出并恢复');}need(live.revision===data.revision,'另一页面已更新存档，请重新载入');}
  const next=evolve(data,{...event,tx:event.tx||`${owner}:${++count}`});
  if(raw)storage.setItem(key+'.backup',raw);
  storage.setItem(key,JSON.stringify(next));data=next;return data;
 }
 function importSave(text){
  let incoming;try{incoming=JSON.parse(text);}catch{throw Error('文件不是有效的 JSON 存档');}
  const lists=['wins','samples','learned','settled'],records=['flags','items','equipped','mastery','jobs','daily','bound','metrics'];
  need(valid(incoming)&&lists.every(k=>Array.isArray(incoming[k]))&&records.every(k=>incoming[k]&&typeof incoming[k]==='object')&&Array.isArray(incoming.metrics.encounters)&&
   ['credits','hours','xp','hp','mp','revision'].every(k=>Number.isFinite(incoming[k])&&incoming[k]>=0)&&
   ['school','home','dojo','lab','cargo','island','clinic','station','tower','viaduct'].includes(incoming.area),'请选择完整的上海篇 V1 修行存档');
  const old=storage.getItem(key);if(old){need(JSON.parse(old).revision===data.revision,'另一页面已更新存档，请重新载入');storage.setItem(key+'.backup',old);}
  readSave(incoming);
  incoming.revision=Math.max(data.revision,incoming.revision)+1;
  storage.setItem(key,JSON.stringify(incoming));data=incoming;error='';
 }
 function restore(){
  const backup=storage.getItem(key+'.backup');let candidate;try{candidate=JSON.parse(backup);}catch{throw Error('没有可恢复的完整备份');}need(valid(candidate),'没有可恢复的完整备份');
  const original=storage.getItem(key);if(original)storage.setItem(key+'.recovery-original.'+Date.now(),original);
  readSave(candidate);storage.setItem(key,JSON.stringify(candidate));data=candidate;error='';return data;
 }
 return {get data(){return data;},get error(){return error;},apply,restore,importSave,export:()=>JSON.stringify(data,null,2)};
}
