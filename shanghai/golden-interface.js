import {FIELD_SITES,SITES} from './city-cultivation.js';
import {BRANCHES,routeRecipe,routeMissions,BREAKTHROUGHS,EXPEDITIONS,REALMS,ROUTE_TITLES} from './golden-route.js';
import {NAMES,STAGES,stats} from './cultivation-state.js';
export function goldenPrompt(d,q,a){
 let body='';let title=ROUTE_TITLES[q]||'修炼路线';const river=d.branch==='river';
 const atLab=fn=>a.loc==='lab'?fn():a.add('前往研究站',()=>a.area('lab'),true);
 const mission=id=>{const e=EXPEDITIONS[id];if(d.wins.includes(id)||e.reward&&d.items[e.reward])return;const site=FIELD_SITES[id];if(a.loc!==e.area||a.site&&a.site!==site)a.add('前往 · '+e.label+'（'+SITES[site].label+'）',()=>a.area(e.area,site),true);else a.add(a.near()?'开始 · '+e.label:'走近标记 · '+e.label,()=>a.begin(id),true,!a.near());};
 const grow=()=>{const r=routeRecipe(d),missing=r?.materials.filter(k=>!d.items[k])||[];body=`${r?.why||''} 当前修为 ${Math.floor(d.xp)}/${stats(d).cap}。${missing.length?'还缺：'+missing.map(k=>NAMES[k]).join('、'):'材料已齐'}。突破至${STAGES[r?.to]||''}消耗游戏时间 ${r?.hours||0} 小时，无额外信用点费用。`;if(d.xp<stats(d).cap)a.cultivate();else atLab(()=>a.add('查看突破 · '+STAGES[r.to],()=>a.panel('realm'),true));};
 switch(q){
 case 14:title='筑基之后 · 选一条修行路';body=(d.flags.chenHired?'陈岑留话：“江底沉箱里有前人留下的回潮剑诀，我给你带路。”下江可修贯锋，以潮痕凝晶。 ':'')+'许宁邀你去东岸追查守兽收势时的弱点，以相谱凝晶。登记后沿所选传承结丹。';atLab(()=>{for(const [id,b] of Object.entries(BRANCHES))if(id!=='river'||d.flags.chenHired)a.add(b.choice,()=>a.commit('goldenBrief',id),true);});break;
 case 15:
 if(river){title='陈岑的沉箱';body='到旧工业岛找陈岑。他会陪你守住沉箱。开箱得回潮剑诀、旧剑潮痕与淬脉砂。';mission('g-sunken');break;}
 if(d.branch==='east'){const sampled=d.flags.tideEcho;title='追查守兽弱点';body=sampled?'把潮声送到东岸机电工场。与机修师交谈，对齐电网波形，找出守兽露甲的时机。':'江湾航务观测塔保留着守兽扑击时的潮声。向航务员抄一份，带到东岸复核。';a.add(sampled?'去东岸校准相谱':'去江湾抄录潮声',()=>a.streetTo(sampled?'station':'nav'),true);break;}
 body='清理滨江巡防线，取得淬脉砂。先识别甲兽的震地圈，再利用收势出剑。固定报酬 200，淬脉砂首次必得。';mission('g-river');break;
 case 16:case 18:case 21:case 23:case 25:case 28:grow();break;
 case 17:body='变电站的灵气聚集在原有电路周围。切断失控维护机，再处理磁壳甲兽，回收电蕴石。固定报酬 250。';mission('g-grid');break;
 case 19:if(d.branch){title='备齐凝晶引物';body=(river?'沉箱里的旧剑潮痕可代替磁蕴，只需再取潮息精华。':'东岸校准的守兽相谱可代替潮息，只需再取磁蕴精华。')+'可实战回收，也可到城中取证制备。';routeMissions(d,q).forEach(mission);break;}body='凝晶需要两种性质互补的精华。潮汐井与磁环阵先后顺序自选；可实战回收，也可将水位记录送至观潮台、将线圈记录送至社区工坊制备。';mission('g-tide');mission('g-coil');break;
 case 20:body='两份精华已经齐备。江心守兽盘踞着凝晶灵核，必须亲自通过这场实战。倒地或撤退保留已取得的精华。'+(BRANCHES[d.branch]?.effect||'');mission('g-crystal');break;
 case 22:if(river){title='南堤望海台 · 试剑';body='陈岑指向南堤的回潮口。在望海台实战取得清心玉与潮纹剑髓，留剑髓作结丹之引。';mission('g-surf');break;}body='结晶后供灵更加稳定。高架接驳线需要重新开放，巡防后取得清心玉。震灵范围已提升到 3.5 米；低阶敌人的属性保持原样。'+(d.branch==='east'?'把航务塔的相谱与巡线机比对，可取定相晶片，留作结丹之引。':'');mission('g-viaduct');break;
 case 24:body='诊疗站的隔离通道被异变占据。清理两组敌人，让普通工作人员重新使用通道，取得用于淬炼晶核的赤髓砂。';mission('g-clinic');break;
 case 26:if(d.branch){body=(river?'潮纹剑髓替代丹火晶，还需星纹铜与清魄露。':'定相晶片替代清魄露，还需丹火晶与星纹铜。')+'可实战回收，也可从全城线路查看工位制备来源。';routeMissions(d,q).forEach(mission);break;}body='系统给出未来传承中已验证的结丹配方，但不会替你生成材料。可从染整车间、货运街、外海护岸实战回收，也可在通信塔、西港、冷库取证后委托制备。调查顺序自选。';mission('g-fire');mission('g-metal');mission('g-dew');break;
 case 27:body='三种调和材料齐全后，进入塔下灵脉。灵脉化身的直扑、横扫和震地各有不同预兆，低血量时会接第二次直扑。击败后固定获得金丹灵胎。'+(BRANCHES[d.branch]?.effect||'');mission('g-golden');break;
 case 29:body=(d.coreForm?d.coreForm+'已成。':'')+'金丹已成，境界和基础属性已经永久保存。选择一项本命道印；安全处可以更换，不影响材料与已完成的任务。';a.add('选择本命道印',()=>a.panel('goldenTraits'),true);break;
 case 30:body='用新的力量守住滨江。敌人的属性与结晶阶段保持一致，亲自确认这次成长。震灵范围已提升到 4 米。';mission('g-release');break;
 case 31:body='滨江守护已完成。向研究站交付调查记录，领取 500 信用点；主线在金丹前期收束，不再指向尚未制作的境界。';atLab(()=>a.add('交付金丹调查记录',()=>a.commit('goldenComplete'),true));break;
 default:body=(d.coreForm?'本命传承：'+d.coreForm+'。':'')+'从学校觉醒到金丹前期的路线已完成。境界、功法、材料记录和城市调查进度都已保存。可以继续本地委托、练习与上海漫游。';if(d.flags.accepted)a.jobs();a.add('查看完整修炼路线',()=>a.panel('route'),true);a.add('调整本命道印',()=>a.panel('goldenTraits'));a.add('继续本地委托',()=>a.panel('jobs'));a.add('回到上海自由漫游',a.leave);break;
 }
 if(q<32)a.add('查看修炼路线与材料来源',()=>a.panel('route'));
 return {title,body};
}
export function goldenPanel(kind,d,{box,button,commit,animate,close,area}){
 const paragraph=text=>{const p=document.createElement('p');p.textContent=text;box.append(p);};
 if(kind==='route'){
  paragraph('当前：'+STAGES[d.stage]+'。修为由安全点打坐获得；战斗取得材料与功法熟练度。已完成的突破不需要重做。');
  for(const [to,label,detail] of [[1,'学校觉醒','完成引气、基础攻击、闪避与两分制护具对练；对练输赢均可继续。'],[2,'炼气前期 → 中期','完成货场见习，在住处或学校静室打坐积累 100 修为，确认突破。'],[3,'炼气中期 → 后期','完成两类本地委托，装备绝技与心法；200 修为和一枚通脉丹。通脉丹在研究站购买，100 信用点。'],[4,'炼气后期 → 筑基','300 修为；工业岛三处采样、核心守兽、交回调查报告并制备筑基丹。五份材料齐全后回研究站突破，随后选择特性并完成独立清场。']]){const h=document.createElement('h3');h.textContent=(d.stage>=to?'✓ ':'待完成 · ')+label;box.append(h);paragraph(detail);}

  if(d.branch)paragraph('所修传承：'+BRANCHES[d.branch].name+'。'+BRANCHES[d.branch].effect);
  for(const stage of Object.keys(BREAKTHROUGHS)){const recipe=routeRecipe(d,Number(stage));
   const from=Number(stage),done=d.stage>from;const h=document.createElement('h3');h.textContent=(done?'✓ ':d.stage===from?'当前 → ':'待开启 · ')+STAGES[from]+' → '+STAGES[recipe.to];box.append(h);
   paragraph(`${REALMS[from-4].cap} 修为；材料：${recipe.materials.map(k=>`${NAMES[k]} ${done?'已使用':Math.min(1,d.items[k]||0)+'/1'}`).join('、')}。来源：${recipe.source}。`);
   const quests={4:[15],5:[17],6:[19,20],7:[22],8:[24],9:[26,27]}[from];
   if(from===4&&d.branch==='east')paragraph('江湾航务观测塔抄录潮声，东岸机电工场校准相谱，取得淬脉砂。');
   for(const id of quests.flatMap(q=>routeMissions(d,q))){const e=EXPEDITIONS[id];button((d.wins.includes(id)?'✓ 已完成 · ':'前往 · ')+e.label,()=>{area(e.area,FIELD_SITES[id]);close();}).disabled=d.stage<e.stage;}
  }
  paragraph(d.stage===10?'已达到本次开放境界：金丹前期。':'修为达到瓶颈后，回研究站确认突破。突破只在明确确认时消耗材料。');
 }
 if(kind==='realm'){
  const r=routeRecipe(d);if(!r){paragraph('当前没有可执行的突破。');return;}
  const next=REALMS[r.to-4],current=stats(d);paragraph(r.why);if(d.branch&&[7,10].includes(r.to))paragraph(r.to===7?(d.branch==='river'?'凝晶后回潮贯锋命中回灵提升至六点。':'凝晶后相谱识别的收势额外延长至 1.1 秒。'):(d.branch==='river'?'潮剑金丹：回潮贯锋命中再缩短两秒冷却。':'定相金丹：收势穿甲可用于所有敌人。'));paragraph(`消耗：${r.materials.map(k=>NAMES[k]+' × 1').join('、')}；修为 ${Math.floor(d.xp)}/${current.cap}；游戏时间 ${r.hours} 小时；信用点 0。标准方案确定成功。`);
  paragraph(`基础气血 ${REALMS[d.stage-4].hp} → ${next.hp}，灵力 ${current.mp} → ${next.mp}，攻击 ${current.atk} → ${next.atk}，防御 ${current.def} → ${next.def}。旧功法和熟练度保留。`);
  button('确认突破至'+STAGES[r.to],()=>{if(commit('advanceRealm')){close();animate(STAGES[r.to]+' · 境界稳固',[7,10].includes(r.to)?18:6);}}).disabled=d.xp!==current.cap||r.materials.some(k=>!(d.items[k]>=1));
 }
 if(kind==='goldenTraits')for(const [id,label,description] of [['blade','剑魄道印','剑诀与贯锋的伤害提高 12%。'],['thunder','雷心道印','引雷诀与落雷的伤害提高 12%。'],['guard','守城道印','防御增加 8，适合稳健应对连续攻击。']]){paragraph(description);button((d.goldenTrait===id?'✓ ':'')+label,()=>{if(commit('goldenTrait',id))close();});}
}
