import {FIELD_SITES,SITES,neededCityRecipes} from './city-cultivation.js';
import {BRANCHES,routeRecipe,routeMissions,openExpeditions,BREAKTHROUGHS,EXPEDITIONS,REALMS,ROUTE_TITLES} from './golden-route.js';
import {MATERIALS,NAMES,STAGES,stats,earlyTrainingCount} from './cultivation-state.js';
import {cityPracticeSchedule,currentCityOpportunity} from './city-opportunities.js';
import {encounterScene} from './encounter-scenes.js';
import {breakthroughPractice} from './breakthrough-practice.js';

export function cultivationGoal(d){
 if(d.stage<4)return '在上海筑基';
 if(d.stage<7)return d.branch==='river'?'循旧剑潮痕凝晶':d.branch==='east'?'依守兽相谱凝晶':'凝成晶核';
 if(d.stage<10)return d.branch==='river'?'炼成潮剑金丹':d.branch==='east'?'炼成定相金丹':'在江畔结丹';
 return d.flags.goldenComplete?'金丹已成':'守住东港作业区';
}
function addText(box,tag,text){
 const el=document.createElement(tag);el.textContent=text;box.append(el);
}
function practiceTerms(d,p){
 const left=Math.max(0,p.required-p.count);
 const available=[],seen=new Set();
 for(let shift=cityPracticeSchedule(d);left&&shift&&!seen.has(shift.current.id);shift=cityPracticeSchedule({...d,hours:shift.endsAt})){
  const post=shift.current;
  seen.add(post.id);
  if(!Number.isInteger(d.city?.practiceDays?.[post.id]))available.push(post.title);
 }
 return `本境已历练 ${p.count} 种。`+(left?`还差 ${left} 种，可按班次选做${available.join('、')}。`:'精修所需历练已齐。')+
  `精修${p.realmLabel}另用 ${p.extraHours} 小时，永久增加气血上限 ${p.hp}、灵力上限 ${p.mp}。`;
}
export function refinedChoice(d,{box,button,confirm,plan,ready}){
 const p=breakthroughPractice(d);
 addText(box,'p',practiceTerms(d,p));
 button('确认精修'+p.realmLabel,confirm).disabled=!ready||!p.eligible;
 if(!ready||!p.eligible)button('继续备料与历练',plan);
}
export function renderCultivationPlan(d,{box,button,go,meditate,canTravel=true,continueLabel,continueAction}){
 const visit=(label,site)=>{button(label,()=>go(site)).disabled=!canTravel;};
 const cap=stats(d).cap, recipe=routeRecipe(d), practice=breakthroughPractice(d);
 const realmStart=d.stage<4?1:d.stage<7?4:7;
 addText(box,'h3',cultivationGoal(d));
 if(d.stage<10){
  addText(box,'p',`${STAGES[realmStart]}至${STAGES[realmStart+2]}。当前${STAGES[d.stage]}，修为 ${Math.floor(d.xp)}/${cap}。`);
  const materials=recipe?.materials||(d.stage===3?MATERIALS:d.stage===2?['meridian']:[]);
  if(materials.length){
   const missing=materials.filter(id=>!(d.items[id]>0));
   addText(box,'p',`晋升${STAGES[d.stage+1]}：`+(missing.length?'还缺'+missing.map(id=>NAMES[id]).join('、'):'材料已齐')+'。');
  }
  if(d.stage===2)addText(box,'p',`入门历练 ${earlyTrainingCount(d)}/2。完成一类委托学心法，再选另一类委托或本境城市机缘，并配好绝技与心法。`);
  const hours=routeRecipe(d,realmStart+2)?.hours??6;
  addText(box,'p',`修为、材料和本境调查齐备后，普通${practice.realmLabel}用 ${hours} 小时。`+practiceTerms(d,practice));
 }
 addText(box,'h3','今天的打算');
 if(cap>0&&d.xp<cap){
  if(meditate)button('在这里打坐至瓶颈',meditate);
  else visit('回七街里住宅修炼','home');
 }
 button(continueLabel,continueAction);
 const opportunity=currentCityOpportunity(d);
 if(opportunity){
  const site=SITES[opportunity.site];
  addText(box,'p',opportunity.detail+' 办理需'+opportunity.cost+'，可得'+opportunity.reward+'。'+(opportunity.blocked?'尚缺条件：'+opportunity.blocked+'。':''));
  visit('去'+site.label+' · '+opportunity.title,site.id);
 }else{
  const shift=cityPracticeSchedule(d);
  if(shift)addText(box,'p',`本班已结清。下班由${SITES[shift.next.site].label}接办「${shift.next.title}」。`);
 }
 if(d.stage===3&&d.contract&&!d.wins.includes('boss')){
  addText(box,'p','陈岑在旧工业岛等候。可先备料补药，也可提前试战核心守兽，撤退后可以回来。');
  visit('去旧工业岛 · 争取稳定灵核','island');
 }
 const recipes=neededCityRecipes(d);
 if(recipes.length){
  addText(box,'h3','进城备料');
  for(const row of recipes){
   const hasProof=!!d.city?.proofs?.[row.id],site=hasProof?row.at:row.from;
   const action=hasProof?'制备'+NAMES[row.id]+'（2 小时，'+row.fee+' 信用点）':'为'+NAMES[row.id]+'取'+row.proof;
   visit(SITES[site].label+' · '+action,site);
  }
 }
 const expeditions=openExpeditions(d);
 if(expeditions.length){
  addText(box,'h3','本境可去的作业现场');
  for(const id of expeditions){
   const site=FIELD_SITES[id],e=EXPEDITIONS[id];
   const drops=[e.reward,e.keepsake,...(id==='g-viaduct'&&d.branch==='east'?['phaseLens']:[])].filter(Boolean);
   visit(`${SITES[site].label} · ${e.label}（建议${STAGES[e.stage]}${drops.length?'，可得'+drops.map(k=>NAMES[k]).join('、'):''}）`,site);
  }
 }
}
export function goldenPrompt(d,q,a){
 let body='';let title=ROUTE_TITLES[q]||'修炼路线';const river=d.branch==='river';
 const atLab=fn=>a.loc==='lab'?fn():a.add('前往研究站',()=>a.area('lab'),true);
 const open=openExpeditions(d);
 const mission=(id,primary=true)=>{const e=EXPEDITIONS[id];if(!open.includes(id))return;const site=FIELD_SITES[id];if(a.loc!==e.area||a.site&&a.site!==site)a.add('前往 · '+e.label+'（'+SITES[site].label+'）',()=>a.area(e.area,site),primary);else a.add(a.near()?encounterScene(id).title:'走近标记 · '+e.label,()=>a.begin(id),primary,!a.near());};
 const grow=()=>{const r=routeRecipe(d),missing=r?.materials.filter(k=>!d.items[k])||[];body=`${r?.why||''} 当前修为 ${Math.floor(d.xp)}/${stats(d).cap}。${missing.length?'还缺：'+missing.map(k=>NAMES[k]).join('、'):'材料已齐'}。突破至${STAGES[r?.to]||''}消耗游戏时间 ${r?.hours||0} 小时，无额外信用点费用。`;if(d.xp<stats(d).cap)a.cultivate();else atLab(()=>a.add('查看突破 · '+STAGES[r.to],()=>a.panel('realm'),true));};
 switch(q){
 case 14:{
  title='筑基之后 · 仓街来信';
  const notes=[];
  if(d.flags.chenHired)notes.push('陈岑留了张船票：“上回咱俩一起拿的核心，还记得吧？江底那口沉箱我找着了。陪我开箱，里面那招贯锋，退到圈外也够得着守兽。”');
  if(d.flags.pierWaterSample)notes.push('许宁翻出你在七街留下的水样编号：“这次请你听一听，守兽扑完之后，潮声里为什么会空一拍。”');
  else notes.push('许宁递来一段东岸录音：“听见它扑完以后那阵杂音了吗？我想知道它什么时候会露出腹甲。”');
  notes.push('登记后沿所选传承凝晶、结丹。');
  body=notes.join(' ');
  atLab(()=>{for(const [id,b] of Object.entries(BRANCHES))if(id!=='river'||d.flags.chenHired)a.add(b.choice,()=>a.commit('goldenBrief',id),true);});
  break;
 }
 case 15:
 if(river){title='陈岑的沉箱';body='到旧工业岛找陈岑。他会陪你守住沉箱。开箱得回潮剑诀、旧剑潮痕与淬脉砂。';mission('g-sunken');break;}
 if(d.branch==='east'){const sampled=d.flags.tideEcho;title='追查守兽弱点';body=sampled?'把潮声送到东岸机电工场。与机修师交谈，对齐电网波形，找出守兽露甲的时机。':'江湾航务观测塔保留着守兽扑击时的潮声。向航务员抄一份，带到东岸复核。';a.add(sampled?'去东岸校准相谱':'去江湾抄录潮声',()=>a.streetTo(sampled?'station':'nav'),true);break;}
 body='清理滨江巡防线，取得淬脉砂。先识别甲兽的震地圈，再利用收势出剑。固定报酬 200，淬脉砂首次必得。';mission('g-river');break;
 case 16:case 18:case 21:case 23:case 25:case 28:grow();break;
 case 17:body='变电站的灵气聚集在原有电路周围。切断失控维护机，再处理磁壳甲兽，回收电蕴石。固定报酬 250。';mission('g-grid');break;
 case 19:if(d.branch){title='备齐凝晶引物';body=(river?'沉箱里的旧剑潮痕可代替磁蕴，只需再取潮息精华。':'东岸校准的守兽相谱可代替潮息，只需再取磁蕴精华。')+'可实战回收，也可到城中取证制备。';routeMissions(d,q).forEach(id=>mission(id));break;}body='凝晶需要两种性质互补的精华。潮汐井与磁环阵先后顺序自选；可实战回收，也可将水位记录送至观潮台、将线圈记录送至社区工坊制备。';mission('g-tide');mission('g-coil');break;
 case 20:body='两份精华已经齐备。江心守兽盘踞着凝晶灵核，必须亲自通过这场实战。倒地或撤退保留已取得的精华。'+(BRANCHES[d.branch]?.effect||'');mission('g-crystal');break;
 case 22:if(river){title='南堤望海台 · 试剑';body='陈岑指向南堤的回潮口。在望海台实战取得清心玉与潮纹剑髓，留剑髓作结丹之引。';mission('g-surf');break;}body='结晶后供灵更加稳定。高架接驳线需要重新开放，巡防后取得清心玉。震灵范围已提升到 3.5 米；低阶敌人的属性保持原样。'+(d.branch==='east'?'把航务塔的相谱与巡线机比对，可取定相晶片，留作结丹之引。':'');mission('g-viaduct');break;
 case 24:body='诊疗站的隔离通道被异变占据。清理两组敌人，让普通工作人员重新使用通道，取得用于淬炼晶核的赤髓砂。';mission('g-clinic');break;
 case 26:if(d.branch){body=(river?'潮纹剑髓替代丹火晶，还需星纹铜与清魄露。':'定相晶片替代清魄露，还需丹火晶与星纹铜。')+'可实战回收，也可从全城线路查看工位制备来源。';routeMissions(d,q).forEach(id=>mission(id));break;}body='系统给出未来传承中已验证的结丹配方，但不会替你生成材料。可从染整车间、货运街、外海护岸实战回收，也可在通信塔、西港、冷库取证后委托制备。调查顺序自选。';mission('g-fire');mission('g-metal');mission('g-dew');break;
 case 27:
  body='塔下水尺连跳三格，灵脉化身浮出了江面。它受伤后，第一次扑空还会回头再扑。击败它可取金丹灵胎。';
  if(river)body+=' 陈岑按住船舷：“先贴近攒两层剑气。等它举臂震地，你退到圈外，那一剑还能送到。”';
  if(d.branch==='east')body+=' 许宁把江湾录下的潮声调进耳机：“听到那一拍空白，就看它腹甲。它收势的时候，是你穿甲的机会。”';
  mission('g-golden');break;
 case 29:body=(d.coreForm?d.coreForm+'已成。':'')+'金丹已成，境界和基础属性已经永久保存。选择一项本命道印；安全处可以更换，不影响材料与已完成的任务。';a.add('选择本命道印',()=>a.panel('goldenTraits'),true);break;
 case 30:body='东港又传来警报。你见习那年有人替你照看卸货线，今天赵芷请你回来守住它。';mission('g-release');break;
 case 31:body='滨江守护已完成。向研究站交付调查记录，领取 500 信用点；主线在金丹前期收束，不再指向尚未制作的境界。';atLab(()=>a.add('交付金丹调查记录',()=>a.commit('goldenComplete'),true));break;
 default:body=(d.coreForm?'本命传承：'+d.coreForm+'。':'')+'从天台觉醒到金丹前期的路线已完成。境界、功法、材料记录和城市调查进度都已保存。可以继续本地委托、练习与上海漫游。';if(d.flags.accepted)a.jobs();a.add('查看完整修炼路线',()=>a.panel('route'),true);a.add('调整本命道印',()=>a.panel('goldenTraits'));a.add('继续本地委托',()=>a.panel('jobs'));a.add('回到上海自由漫游',a.leave);break;
 }
 for(const id of open){
  if(FIELD_SITES[id]!==a.site||EXPEDITIONS[id].area!==a.loc||routeMissions(d,q).includes(id))continue;
  mission(id,false);
 }
 if(q<32)a.add('查看修炼路线与材料来源',()=>a.panel('route'));
 return {title,body};
}
export function goldenPanel(kind,d,{box,button,commit,animate,close,area,plan}){
 const paragraph=text=>{const p=document.createElement('p');p.textContent=text;box.append(p);};
 if(kind==='route'){
  paragraph('当前：'+STAGES[d.stage]+'。修为由安全点打坐获得；战斗取得材料与功法熟练度。已完成的突破不需要重做。');
  for(const [to,label,detail] of [[1,'天台觉醒','在七街大厦天台盘坐，觉醒灵根。之后可在学校练习基础攻击和身法。向周岚登记随队，或参加两分制护具对练，均可学会贯锋。'],[2,'炼气前期 → 中期','在滨江货场打开侧门疏散工人，或参加实战清场，领取 160 信用点见习补贴。回住处或学校静室打坐积累 100 修为，确认突破。'],[3,'炼气中期 → 后期','完成一类委托学到心法，再做另一类委托或一种本境城市机缘。配好绝技和心法，修满 200，备一枚通脉丹。通脉丹在研究站购买，100 信用点。'+(d.stage===2?' 当前入门历练 '+earlyTrainingCount(d)+'/2。':'')],[4,'炼气后期 → 筑基','300 修为；工业岛三处采样、核心守兽、交回调查报告并制备筑基丹。五份材料齐全后回研究站突破，随后选择特性并完成独立清场。']]){const h=document.createElement('h3');h.textContent=(d.stage>=to?'✓ ':'待完成 · ')+label;box.append(h);paragraph(detail);}

  if(d.branch)paragraph('所修传承：'+BRANCHES[d.branch].name+'。'+BRANCHES[d.branch].effect);
  for(const stage of Object.keys(BREAKTHROUGHS)){const recipe=routeRecipe(d,Number(stage));
   const from=Number(stage),done=d.stage>from;const h=document.createElement('h3');h.textContent=(done?'✓ ':d.stage===from?'当前 → ':'待开启 · ')+STAGES[from]+' → '+STAGES[recipe.to];box.append(h);
   paragraph(`${REALMS[from-4].cap} 修为；材料：${recipe.materials.map(k=>`${NAMES[k]} ${done?'已使用':Math.min(1,d.items[k]||0)+'/1'}`).join('、')}。来源：${recipe.source}。`);
   const quests={4:[15],5:[17],6:[19,20],7:[22],8:[24],9:[26,27]}[from];
   if(from===4&&d.branch==='east')paragraph('江湾航务观测塔抄录潮声，东岸机电工场校准相谱，取得淬脉砂。');
   for(const id of quests.flatMap(q=>routeMissions(d,q))){const e=EXPEDITIONS[id];button((d.wins.includes(id)?'✓ 已完成 · ':'前往 · ')+e.label,()=>{area(e.area,FIELD_SITES[id]);close();}).disabled=d.stage<e.stage&&!openExpeditions(d).includes(id);}
  }
  paragraph(d.stage===10?'已达到本次开放境界：金丹前期。':'修为达到瓶颈后，回研究站确认突破。突破只在明确确认时消耗材料。');
 }
 if(kind==='realm'){
  const r=routeRecipe(d);if(!r){paragraph('当前没有可执行的突破。');return;}
  const current=stats(d);if(!d.tasksSuspended)paragraph(r.why);if(d.branch&&[7,10].includes(r.to))paragraph(r.to===7?(d.branch==='river'?'凝晶后回潮贯锋命中回灵提升至六点。':'凝晶后相谱识别的收势额外延长至 1.1 秒。'):(d.branch==='river'?'潮剑金丹：回潮贯锋命中再缩短两秒冷却。':'定相金丹：收势穿甲可用于所有敌人。'));paragraph(`消耗：${r.materials.map(k=>NAMES[k]+' × 1').join('、')}；修为 ${Math.floor(d.xp)}/${current.cap}；游戏时间 ${r.hours} 小时；信用点 0。标准方案确定成功。`);
  const after=stats({...d,stage:r.to});
  paragraph(`普通突破后，气血上限 ${current.hp} → ${after.hp}，灵力上限 ${current.mp} → ${after.mp}，攻击 ${current.atk} → ${after.atk}，防御 ${current.def} → ${after.def}。`);
  const ready=d.xp===current.cap&&r.materials.every(k=>d.items[k]>=1);
  function advance(refined=false){if(commit('advanceRealm',null,{refined})){close();animate(STAGES[r.to]+' · 境界稳固',[7,10].includes(r.to)?18:6);}}
  button('确认突破至'+STAGES[r.to],()=>advance()).disabled=!ready;
  if(!d.tasksSuspended&&[7,10].includes(r.to))refinedChoice(d,{box,button,ready,confirm:()=>advance(true),plan});
 }
 if(kind==='goldenTraits')for(const [id,label,description] of [['blade','剑魄道印','剑诀与贯锋的伤害提高 12%。'],['thunder','雷心道印','引雷诀与落雷的伤害提高 12%。'],['guard','守城道印','防御增加 8，适合稳健应对连续攻击。']]){paragraph(description);button((d.goldenTrait===id?'✓ ':'')+label,()=>{if(commit('goldenTrait',id))close();});}
}
