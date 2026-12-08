import {artifacts,battleSupplies,insightNames,quickItem,studyTechniques} from './field-guide-rules.js';
import {NAMES,STAGES,MATERIALS} from './cultivation-state.js';
import {EXPEDITIONS,routeRecipe} from './golden-route.js';
import {CITY_RECIPES,SITES} from './city-cultivation.js';
import './cultivation-folios.css';

const slots={basic:'基础招式',special:'绝技',heart:'心法'};
const techniques={
  sword:{slot:'basic',icon:0,effect:'近身挥剑。每次命中积一层剑气，最多四层，八秒内再次命中可续时。',cost:'无灵力消耗',cooldown:'0.5 秒',source:'在七街大厦天台觉醒灵根。'},
  bolt:{slot:'basic',icon:1,effect:'向前发出雷矢。命中为目标附加一层雷印，最多三层，持续六秒。',cost:'无灵力消耗',cooldown:'0.65 秒',source:'货场见习结束后领取雷系入门两法。'},
  edge:{slot:'special',icon:2,effect:'向前贯刺，消耗积攒的剑气。剑气层数越多，本次贯锋伤害越高。',cost:'10 灵力',cooldown:'6 秒',source:'在学校完成护具对练或登记随队。'},
  storm:{slot:'special',icon:3,effect:'在落点形成雷域，连续落雷三次。首次击中目标时消耗其雷印，追加伤害。',cost:'10 灵力',cooldown:'6 秒',source:'货场见习结束后领取雷系入门两法。'},
  attack:{slot:'heart',icon:4,effect:'装配后，造成的伤害提高 8%。',source:'首次交付武馆委托。'},
  guard:{slot:'heart',icon:5,effect:'装配后，气血上限增加 20 点。切换心法时保留当前气血比例。',source:'首次交付研究站或民间清场委托。'}
};
const itemIcons={health:6,mana:7,meridian:8,pill:8,leaf:9,ore:10,dew:11,core:12,scrap:13,
  swordTrace:15,phaseChart:15,swordMarrow:14,phaseLens:14,veinSand:13,voltStone:10,tideEssence:11,
  coilEssence:12,crystalCore:12,clearJade:14,redMarrow:13,danFire:12,starCopper:10,pureDew:11,danEmbryo:12};
const supplies={
  health:'战斗中恢复 45 点气血。每场最多使用三份，与回灵药共用二十秒冷却。',
  mana:'战斗中恢复 20 点灵力。每场最多使用三份，与回血药共用二十秒冷却。',
  meridian:'从炼气中期突破到炼气后期时消耗一枚。',
  scrap:'民间清场的报酬，可出售换取 15 信用点。'
};
function itemInfo(id,d){
  if(artifacts[id])return {category:'法宝',use:artifacts[id].effect,source:'研究站或社区工坊制备'};
  const uses=new Set(),sources=new Set();
  if(MATERIALS.includes(id))uses.add('第一次筑基时消耗一份。');
  for(const stage of [4,5,6,7,8,9]){
    const recipe=routeRecipe(d,stage);
    if(recipe.materials.includes(id))uses.add('突破至'+STAGES[recipe.to]+'时消耗一份。');
  }
  for(const encounter of Object.values(EXPEDITIONS)){
    if(encounter.reward===id||encounter.keepsake===id)sources.add(encounter.label);
  }
  const city=CITY_RECIPES.find(row=>row.id===id);
  if(city)sources.add(SITES[city.at].label+'制备');
  const origins={health:'学校补给或研究站购买',mana:'学校补给或研究站购买',meridian:'研究站购买',
    leaf:'旧工业岛灵植点',ore:'设施矿物设备区',dew:'设施水样设备区',core:'旧工业岛核心守兽',pill:'研究站提交调查报告后制备',
    scrap:'民间清场委托',phaseChart:'东岸机电工场校准潮声',phaseLens:'东岸传承的高架巡防',veinSand:'东岸校准或滨江巡防'};
  if(origins[id])sources.add(origins[id]);
  const keepsake=['swordTrace','phaseChart','swordMarrow','phaseLens'].includes(id);
  return {category:['health','mana','meridian','pill'].includes(id)?'丹药':keepsake?'传承信物':'材料',
    use:supplies[id]||[...uses].join('')||(keepsake?'修行途中取得的传承信物。':'随身收藏的修行材料。'),
    source:[...sources].join('、')};
}

function element(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
}
function icon(index){
  const art=element('span','folio-icon');art.setAttribute('aria-hidden','true');
  art.style.backgroundPosition=(index%4)*100/3+'% '+Math.floor(index/4)*100/3+'%';
  return art;
}
function line(panel,label,value){
  const row=element('div','folio-line');
  row.append(element('span','',label),element('strong','',value));panel.append(row);
}
function collections(box,title,summary){
  const book=element('section','collection-book');
  const index=element('div','collection-index'),head=element('div','collection-caption');
  head.append(element('h3','',title),element('span','',summary));index.append(head);
  const grid=element('div','collection-grid'),detail=element('section','collection-detail');
  detail.setAttribute('aria-label','详情');index.append(grid);book.append(index,detail);box.append(book);
  return {book,grid,detail};
}
function choose(grid,id){
  for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.entry===id));
}
function detailHeader(detail,index,title,kind){
  const header=element('div','folio-detail-header'),labels=element('div');
  labels.append(element('small','',kind),element('h3','',title));
  header.append(icon(index),labels);detail.replaceChildren(header);
}

export function renderTechniques(box,getData,equip,initial,training=null){
  const learned=getData().learned;
  const {book,grid,detail}=collections(box,'功法目录','已习得 '+learned.length+' 部');
  book.classList.add('technique-book');
  const buttons=new Map();
  for(const [id,skill] of Object.entries(techniques)){
    const b=element('button','technique-card');b.type='button';b.dataset.entry=id;
    const labels=element('span','technique-labels');
    labels.append(element('small','',slots[skill.slot]),element('strong','',NAMES[id]),element('span','technique-state'));
    b.append(icon(skill.icon),labels);b.onclick=()=>select(id);buttons.set(id,b);grid.append(b);
  }
  function select(id){
    const d=getData(),skill=techniques[id],known=d.learned.includes(id);
    for(const [key,b] of buttons){
      const owned=d.learned.includes(key),active=owned&&d.equipped[techniques[key].slot]===key;
      b.dataset.owned=String(owned);
      b.querySelector('.technique-state').textContent=active?'已装配':owned?'已习得':'未习得';
      b.setAttribute('aria-label',(active?'✓ ':'')+NAMES[key]);
    }
    choose(grid,id);detailHeader(detail,skill.icon,NAMES[id],slots[skill.slot]);
    detail.append(element('p','folio-effect',skill.effect));
    if(skill.cost){line(detail,'消耗',skill.cost);line(detail,'冷却',skill.cooldown);if(known)line(detail,'熟练度',d.mastery?.[id]||0);}
    if(!d.tasksSuspended||id==='sword')line(detail,'习得途径',skill.source);
    const active=known&&d.equipped[skill.slot]===id;
    // The introductory assignment explicitly records the player's first special-slot confirmation.
    const confirm=active&&skill.slot==='special'&&!d.flags.equipSpecial;
    const action=element('button','equip-technique',!known?'未习得':confirm?'确认装配':active?'已装配':'装配'+slots[skill.slot]);
    action.type='button';action.disabled=!known||(active&&!confirm);
    action.onclick=()=>{
      if(equip(id)){select(id);buttons.get(id).focus({preventScroll:true});}
      else detail.append(element('p','folio-effect','装配未完成，请确认当前位置和存档状态。'));
    };
    detail.append(action);
    if(training&&known&&studyTechniques.includes(id))studyControls(detail,d,id,training,()=>select(id));
  }
  const first=Object.hasOwn(techniques,initial)?initial:getData().equipped.basic;
  select(Object.hasOwn(techniques,first)?first:'sword');
  if(getData().stage>0){
   const moves=element('section','folio-fixed-moves');
   moves.append(element('h3','','战斗身法与神通'));
   line(moves,'游身步','闪避 · 冷却 2 秒');
   line(moves,'震灵',getData().stage>=4?'范围震退 · 冷却 24 秒':'筑基后开放');
   book.after(moves);
  }
  return book;
}

function studyControls(detail,d,id,{canStudy,commit,error},refresh){
 const panel=element('section','technique-study'),status=element('output','');
 const buttons=element('div','folio-choice-row'),skill=d.mastery[id]??0;
 const learnedBasics=d.tasksSuspended?d.stage>0:d.flags.duel;
 const allowed=learnedBasics&&canStudy();
 panel.append(element('h4','','研习与参悟'));
 function apply(type,extra,button){
  if(commit(type,id,extra)){refresh();detail.querySelector('[data-study="'+button+'"]')?.focus({preventScroll:true});}
  else status.textContent=error();
 }
 function action(label,id,run,disabled){
  const button=element('button','',label);button.type='button';button.dataset.study=id;button.disabled=disabled;button.onclick=run;buttons.append(button);
 }
 action('研习 · 20 信用点','train',()=>apply('studyTechnique',{},'train'),!allowed||d.credits<20||skill>=90);
 for(const [choice,label] of Object.entries(insightNames)){
  const active=d.insights?.[id]===choice;
  action(active?'已参悟 · '+label:label,choice,()=>apply('improveTechnique',{insight:choice},choice),
   !allowed||active||d.credits<35||skill<45);
 }
 panel.append(element('small','',!learnedBasics?(d.tasksSuspended?'觉醒后开放。':'完成学校入门后开放。'):'研习两小时加 8 熟练度。参悟需熟练度 45 和 35 信用点。'),buttons,status);
 detail.append(panel);
}

export function renderInventory(box,d,initial,changeSlot=null){
  const entries=Object.entries(d.items).filter(([,count])=>count>0);
  const {book,grid,detail}=collections(box,'随身物品',entries.length+' 类 · '+d.credits+' 信用点');
  book.classList.add('inventory-book');
  const filter=element('div','folio-filters');filter.setAttribute('aria-label','物品分类');
  grid.before(filter);
  for(const [id,count] of entries){
    const name=NAMES[id]||id,b=element('button','inventory-cell');
    b.type='button';b.dataset.entry=id;b.dataset.category=itemInfo(id,d).category;b.setAttribute('aria-label',name+' × '+count);
    b.append(icon(itemIcons[id]??13),element('span','item-count','×'+count),element('span','item-name',name));
    b.onclick=()=>select(id);grid.append(b);
  }
  const cells=Math.ceil(Math.max(18,entries.length)/6)*6;
  for(let i=entries.length;i<cells;i++){const cell=element('span','empty-cell');cell.setAttribute('aria-hidden','true');grid.append(cell);}
  function select(id){
    const info=itemInfo(id,d);
    choose(grid,id);detailHeader(detail,itemIcons[id]??13,NAMES[id]||id,info.category);
    detail.append(element('p','folio-effect',info.use));line(detail,'持有数量',d.items[id]+' 份');
    if(d.bound?.[id]>0)line(detail,'绑定数量',Math.min(d.bound[id],d.items[id])+' 份');
    if(info.source&&!d.tasksSuspended)line(detail,'来源',info.source);
  }
  for(const category of ['全部','丹药','材料','传承信物','法宝']){
   const tab=element('button','',category);tab.type='button';tab.setAttribute('aria-pressed',String(category==='全部'));
   tab.onclick=()=>{
    for(const entry of filter.children)entry.setAttribute('aria-pressed',String(entry===tab));
    for(const cell of grid.children)cell.hidden=category!=='全部'&&cell.dataset.category!==category;
    const first=grid.querySelector('button:not([hidden])');
    if(first)select(first.dataset.entry);
    else detail.replaceChildren(element('h3','','此类物品为空'));
   };
   filter.append(tab);
  }
  if(entries.length)select(entries.some(([id])=>id===initial)?initial:entries[0][0]);
  else detail.append(element('h3','','背包为空'));
  if(changeSlot){
   const bar=element('section','inventory-quickbar'),status=element('output','');
   bar.append(element('h3','','战斗道具快捷位'));
   const slots=element('div','quick-slot-grid');
   for(let index=0;index<5;index++){
    const label=element('label','quick-slot'),select=element('select','');
    let current=quickItem(d,index);
    select.setAttribute('aria-label','道具快捷位 '+(index+1));
    select.add(new Option('空置',''));
    for(const id of battleSupplies)if(d.items[id]>0||current===id)select.add(new Option(NAMES[id],id));
    select.value=current??'';
    select.onchange=()=>{
     const id=select.value||null;
     if(changeSlot(index,id)){current=id;status.textContent='快捷位 '+(index+1)+' 已更新';}
     else{select.value=current??'';status.textContent='无法调整快捷位';}
    };
    label.append(element('kbd','',String(index+1)),select);slots.append(label);
   }
   bar.append(slots,status);book.after(bar);
  }
  return book;
}
