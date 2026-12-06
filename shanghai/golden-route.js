// Fixed encounters and milestones: enemies never scale to the loaded player.
export const REALMS=[
 {name:'筑基前期',hp:260,mp:80,atk:50,def:14,cap:450},
 {name:'筑基中期',hp:330,mp:95,atk:65,def:18,cap:650},
 {name:'筑基后期',hp:420,mp:110,atk:82,def:23,cap:900},
 {name:'结晶前期',hp:540,mp:130,atk:105,def:29,cap:1200},
 {name:'结晶中期',hp:680,mp:150,atk:128,def:35,cap:1600},
 {name:'结晶后期',hp:850,mp:175,atk:155,def:42,cap:2100},
 {name:'金丹前期',hp:1100,mp:210,atk:200,def:52,cap:0}
];
export const GOLDEN_NAMES={swordTrace:'旧剑潮痕',phaseChart:'守兽相谱',swordMarrow:'潮纹剑髓',phaseLens:'定相晶片',veinSand:'淬脉砂',voltStone:'电蕴石',tideEssence:'潮息精华',coilEssence:'磁蕴精华',crystalCore:'凝晶灵核',clearJade:'清心玉',redMarrow:'赤髓砂',danFire:'丹火晶',starCopper:'星纹铜',pureDew:'清魄露',danEmbryo:'金丹灵胎'};
const foe=(kind,name,hp,atk,def,theme='')=>({kind,name,hp,atk,def,theme});
export const EXPEDITIONS={
 'g-sunken':{label:'下江取回潮剑诀',area:'island',stage:4,reward:'veinSand',keepsake:'swordTrace',credits:200,waves:[[foe('spore','沉箱潮囊',200,32,8),foe('rat','江底裂齿兽',250,35,8)],[foe('armor','守剑沉甲',620,46,13)]]},
 'g-surf':{label:'望海台试剑',area:'island',stage:7,reward:'clearJade',keepsake:'swordMarrow',credits:300,waves:[[foe('spore','潮眼囊兽',540,66,24),foe('armor','潮纹甲兽',850,78,27)]]},
 'g-river':{label:'滨江巡防',area:'cargo',stage:4,reward:'veinSand',credits:200,waves:[[foe('rat','潮蚀兽',240,36,8),foe('spore','潮囊兽',200,32,8)],[foe('armor','堤岸甲兽',500,46,12)]]},
 'g-grid':{label:'变电站断流',area:'station',stage:5,reward:'voltStone',credits:250,waves:[[foe('machine','过载维护机',400,52,16),foe('machine','过载维护机',400,52,16)],[foe('armor','磁壳甲兽',650,58,18)]]},
 'g-tide':{label:'潮汐井取样',area:'island',stage:6,reward:'tideEssence',credits:250,waves:[[foe('rat','深潮兽',420,55,18),foe('spore','深潮囊兽',350,50,16)],[foe('boss','潮汐井守兽',1400,66,22,'tide')]]},
 'g-coil':{label:'磁环阵取样',area:'station',stage:6,reward:'coilEssence',credits:250,waves:[[foe('machine','磁环执守机',620,62,22),foe('armor','磁甲守兽',850,65,23)]]},
 'g-crystal':{label:'江心凝晶守兽',area:'island',stage:6,reward:'crystalCore',credits:400,waves:[[foe('boss','凝晶守兽',2400,78,26,'crystal')]]},
 'g-viaduct':{label:'高架接驳线巡防',area:'viaduct',stage:7,reward:'clearJade',credits:300,waves:[[foe('machine','巡线机',650,75,25),foe('rat','跃轨兽',500,65,23)],[foe('machine','失控巡线机',750,80,27),foe('spore','导流囊兽',450,62,23)]]},
 'g-clinic':{label:'诊疗站隔离通道',area:'clinic',stage:8,reward:'redMarrow',credits:350,waves:[[foe('armor','赤髓甲兽',1050,90,32),foe('spore','赤囊兽',650,70,25)],[foe('rat','赤髓裂齿兽',600,78,26),foe('rat','赤髓裂齿兽',600,78,26)]]},
 'g-fire':{label:'熔炉区丹火晶',area:'station',stage:9,reward:'danFire',credits:350,waves:[[foe('armor','熔壳守兽',1350,100,34,'ember'),foe('machine','散热维护机',850,85,30)]]},
 'g-metal':{label:'高架星纹铜',area:'viaduct',stage:9,reward:'starCopper',credits:350,waves:[[foe('machine','磁轨守机',950,92,32),foe('machine','磁轨守机',950,92,32)],[foe('armor','轨旁甲兽',1200,96,33)]]},
 'g-dew':{label:'江心清魄露',area:'island',stage:9,reward:'pureDew',credits:350,waves:[[foe('spore','清魄囊兽',720,82,28),foe('rat','深井裂齿兽',800,90,30)],[foe('boss','雾潮守兽',2200,100,34,'tide')]]},
 'g-golden':{label:'塔下灵脉核心',area:'tower',stage:9,reward:'danEmbryo',credits:600,waves:[[foe('boss','灵脉化身',4000,115,38,'crown')]]},
 'g-release':{label:'金丹后的滨江守护',area:'cargo',stage:10,reward:null,credits:0,waves:[[foe('armor','赤髓甲兽',1050,90,32),foe('spore','赤囊兽',650,70,25)],[foe('machine','巡线机',650,75,25),foe('rat','跃轨兽',500,65,23)]]}
};
export const BREAKTHROUGHS={
 4:{to:5,materials:['veinSand'],hours:8,source:'滨江巡防',why:'以淬脉砂稳固经脉，使气海供灵更稳定。'},
 5:{to:6,materials:['voltStone'],hours:12,source:'变电站断流',why:'以电蕴石磨炼气海承载力，不再只积累灵气。'},
 6:{to:7,materials:['tideEssence','coilEssence','crystalCore'],hours:18,source:'潮汐井、磁环阵、凝晶守兽',why:'系统提供凝晶法，潮息与磁蕴调和灵核；研究站负责监测，不替你提升境界。'},
 7:{to:8,materials:['clearJade'],hours:12,source:'高架接驳线巡防',why:'清心玉稳定晶核的灵力回路。'},
 8:{to:9,materials:['redMarrow'],hours:18,source:'诊疗站隔离通道',why:'赤髓砂完成晶核外层的淬炼。'},
 9:{to:10,materials:['danFire','starCopper','pureDew','danEmbryo'],hours:24,source:'熔炉区、高架、江心及塔下核心',why:'未来传承给出结丹法；用自己取得的灵胎与三种调和材料凝结金丹。'}
};
export const BRANCHES={
 river:{name:'陈岑下江',choice:'应陈岑之约 · 下江寻剑',effect:'回潮剑诀：积两层剑气再用贯锋，剑锋延长两米，命中返还四点灵力。'},
 east:{name:'东岸勘察',choice:'接东岸委托 · 查守兽弱点',effect:'守兽相谱：凝晶守兽和塔下化身每招收势延长，收势时出手能穿透一半防御。'}
};
export function routeRecipe(s,stage=s.stage){
 const base=BREAKTHROUGHS[stage],river=s.branch==='river';
 if(!base||!BRANCHES[s.branch])return base;
 if(stage===4)return {...base,source:river?'旧工业岛沉箱':'江湾航务观测塔、东岸机电工场'};
 if(stage===7&&river)return {...base,source:'南堤望海台试剑'};
 if(![6,9].includes(stage))return base;
 const crystal=stage===6,replace=crystal?(river?'coilEssence':'tideEssence'):(river?'danFire':'pureDew');
 const token=crystal?(river?'swordTrace':'phaseChart'):(river?'swordMarrow':'phaseLens');
 const method=river?'回潮剑诀':'东岸定相法';
 return {...base,materials:base.materials.map(k=>k===replace?token:k),source:crystal?(river?'工业岛沉箱、潮汐井、凝晶守兽':'东岸机电工场、磁环阵、凝晶守兽'):(river?'望海台试剑、高架、江心及塔下核心':'内环巡防、熔炉、高架及塔下核心'),why:method+'：以'+GOLDEN_NAMES[token]+(crystal?'引灵核凝晶。':'为引，炼成'+(river?'潮剑金丹。':'定相金丹。'))};
}
export function routeMissions(s,q){
 const ids={15:s.branch==='east'?[]:[s.branch==='river'?'g-sunken':'g-river'],17:['g-grid'],19:['g-tide','g-coil'],20:['g-crystal'],22:[s.branch==='river'?'g-surf':'g-viaduct'],24:['g-clinic'],26:['g-fire','g-metal','g-dew'],27:['g-golden'],30:['g-release']}[q]||[];
 if(q!==19&&q!==26)return ids;
 const recipe=routeRecipe(s,q===19?6:9);
 return ids.filter(id=>recipe.materials.includes(EXPEDITIONS[id].reward));
}
export function goldenQuest(s){const f=s.flags,w=s.wins;if(!f.goldenBrief)return 14;if(s.branch==='east'?!f.weaknessRead:!w.includes(routeMissions(s,15)[0]))return 15;if(s.stage<5)return 16;if(!w.includes('g-grid'))return 17;if(s.stage<6)return 18;if(s.stage===6&&!routeMissions(s,19).every(id=>s.items[EXPEDITIONS[id].reward]>0))return 19;if(!w.includes('g-crystal'))return 20;if(s.stage<7)return 21;if(!w.includes(routeMissions(s,22)[0]))return 22;if(s.stage<8)return 23;if(!w.includes('g-clinic'))return 24;if(s.stage<9)return 25;if(s.stage===9&&!routeMissions(s,26).every(id=>s.items[EXPEDITIONS[id].reward]>0))return 26;if(!w.includes('g-golden'))return 27;if(s.stage<10)return 28;if(!s.goldenTrait)return 29;if(!w.includes('g-release'))return 30;if(!f.goldenComplete)return 31;return 32;}
const DISTRICT_OPEN_STAGE={station:4,viaduct:7,clinic:7,tower:7};
export function areaOpenStage(area){return DISTRICT_OPEN_STAGE[area]??0;}

// A realm opens its district. Expedition.stage is the recommended strength,
// while quest numbers continue to guide saves that follow the original order.
export function openExpeditions(s){
 if(!s.flags.chapter||!s.flags.goldenBrief)return [];
 if(s.stage===10)return goldenQuest(s)===30?['g-release']:[];
 if(s.stage<4||s.stage>9)return [];
 const chapters=s.stage<7?[15,17,19,20]:[22,24,26,27];
 return chapters.flatMap(q=>routeMissions(s,q).filter(id=>{
  if(s.wins.includes(id))return false;
  const canPrepareInTown=q===19||q===26;
  return !canPrepareInTown||!(s.items[EXPEDITIONS[id].reward]>0);
 }));
}
export function requireExpedition(s,id){
 const expedition=EXPEDITIONS[id];
 if(!expedition)throw Error('未知调查');
 if(!openExpeditions(s).includes(id))throw Error('此处调查尚未开放或已经完成，请查看本境可去的地点');
 return expedition;
}
export const ROUTE_TITLES={14:'筑基之后',15:'滨江巡防',16:'筑基中期',17:'变电站断流',18:'筑基后期',19:'潮息与磁蕴',20:'争取凝晶灵核',21:'凝气成晶',22:'高架守线',23:'结晶中期',24:'隔离通道',25:'结晶后期',26:'结丹三材',27:'塔下灵脉',28:'凝结金丹',29:'选择本命道印',30:'金丹初试',31:'守住这座城',32:'上海篇 · 金丹初成'};
