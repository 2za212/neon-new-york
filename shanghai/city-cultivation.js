import {roofSite} from './rooftop-site.js';
import {routeMissions,routeRecipe} from './golden-route.js';
// City coordinates use the native Shanghai map's metre scale, with Z pointing north.
const site = (id,label,x,z,area,person,line) => ({id,label,x,z,area,person,line});
export const CITY_SITES = [
 site('school','市立七街中学',115.35,-204.8,'school','周岚','体育馆今天开放对练。放学后去滨江货场找赵芷报到。'),
 site('terrace','七街大厦',...roofSite.lift,null,'',''),
 site('home','七街里住宅',175.16,-684.64,'home','值班阿姨','进门可以静修。隔江的海员公寓和工人里院也有休息处。'),
 site('lab','仓街仪表校验间',67.45,-124.28,'lab','许宁','研究站在这里设了监护静室。把调查报告带回来，我给你核对突破用料。'),
 site('dojo','西修造里武馆',-480.19,-176.47,'dojo','武馆教习','试招场收本地委托，先换护具再入场。'),
 site('cargo','滨江货场',128,165.5,'cargo','赵芷','第一趟货跟我查。东港查进口车，西港复秤，碰到异常都记在同一本记录里。'),
 site('island','旧工业岛营地',-1100,256,'island','陈岑','设施外可以做三处采样，两港和冷库也有同类样本。核心守兽我带你去见。'),
 site('eastport','东港进口查验棚',1572.74,117.69,'cargo','查验员','货单里的矿片可以取样。巡防时清出查验通道，工人才能进棚。'),
 site('westport','西港粮仓复秤',-1591.41,212.12,'viaduct','司秤员','粮车的复秤联单能证明货物来源。后期可核对铜材批号。'),
 site('fish','西鱼行街冰鲜行',-347.6,96.7,null,'鱼行老板','这批冷藏货装船前就带霜了。拿着装货记录去北堤后场查封样。'),
 site('cold','西南岸冷库',-1171.75,-779.81,'clinic','冷链检验员','冷凝器里留着净水样。隔离通道清理以后，我们就能恢复周转。'),
 site('northcold','北堤后场冷库',840.66,1319.22,null,'库管','拿西鱼行的装货记录来，可以开柜提取封存薄叶。'),
 site('repair','社区工坊',-49,75,null,'制备师','有东岸机电工场的线圈记录，我能帮你提纯磁蕴。'),
 site('radio','浦东电讯铺',548.8,680,null,'电讯员','过载信号来自东岸机电工场。修好交换塔就能定位丹火晶。'),
 site('station','东岸塔院机电工场',928.50,1097.19,'station','机修师','先处理变电回路。磁环记录也可交给社区工坊制备。'),
 site('fire','南堤染整车间',1003.36,-890.43,'station','炉前班长','丹火晶在散热工位；拿到交换塔温谱也能在这里制备。'),
 site('viaduct','陆家嘴内环巡防站',163,561,'viaduct','巡线员','接驳线需要巡防。星纹铜还可沿港口货单追查。'),
 site('tide','北岸观潮台',-614.39,1345.79,'island','测潮员','渡口水位站的读数与这里可以互校，也可主动守井取得潮息。'),
 site('sea','南堤望海台',71.48,-1080.71,'island','护堤员','外海护岸的雾潮里能找到清魄露；冷库的净水样也可在这里处理。'),
 site('tower','塔下水位站',23.98,366.05,'tower','水文员','两岸都在记录同一次潮差。三种调和材料齐了，这里的灵脉才会显形。'),
 site('nav','江湾航务观测塔',-171.85,535.01,null,'航务员','凝晶守兽循江心潮头活动。工业岛营地保存了它最近的记录。'),
 site('telecom','浦东通信交换塔',-118.35,582.23,null,'塔务员','这份温谱可送往南堤染整车间，作为丹火晶制备时的校准依据。'),
 site('crew','塔院海员公寓',-568.6,1065.2,'home','老船员','下班可以在值班寝室休息。东金渡线能去对岸。'),
 site('workers','工人里院门厅',-515.1,1168.9,'home','夜班工人','静室给换班的人用。去西港要找粮仓的司秤员。'),
 site('inland','东岸内陆街楼',910.04,724.44,'home','街坊','过了滨港路往东就是查验棚。楼内有安静的休息处。'),
 site('westfreight','西旧货运街',-810,-64,'cargo','押运员','民间清场从货运街登记。装卸作业恢复后就来这里结算。'),
 site('eastfreight','东旧货运街',1000,-44,'viaduct','货运调度','西港复秤联单可以换出一份星纹铜，也可以巡线回收。'),
 site('westpier','七街水站',119.98,163.99,null,'轮渡值班员','浦东潮汐站的船已靠岸，登船可到对岸。'),
 site('eastpier','浦东潮汐站',-53.79,347.38,null,'渡船船员','东金渡线对岸是七街水站。')
];
export const SITES=Object.fromEntries(CITY_SITES.map(s=>[s.id,s]));
export const FIELD_SITES={
 boss:'island','island-a':'island','island-b':'island','facility-a':'island','facility-b':'island',duel:'school',field:'cargo','job-research':'eastport','job-dojo':'dojo','job-freelance':'westfreight',final:'eastport',
 'g-sunken':'island','g-surf':'sea','g-river':'cargo','g-grid':'station','g-tide':'tide','g-coil':'station','g-crystal':'island',
 'g-viaduct':'viaduct','g-clinic':'cold','g-fire':'fire','g-metal':'eastfreight','g-dew':'sea','g-golden':'tower','g-release':'eastport'
};
// A dated manifest, technician or sample seals each alternative. Boss cores always come from combat.
export const CITY_RECIPES=[
 {stage:3,id:'leaf',from:'fish',at:'northcold',fee:0,proof:'装货记录'},
 {stage:3,id:'ore',from:'westport',at:'eastport',fee:0,proof:'矿片货单'},
 {stage:3,id:'dew',from:'tower',at:'cold',fee:0,proof:'水样编号'},
 {stage:6,id:'tideEssence',from:'tower',at:'tide',fee:60,proof:'潮差读数'},
 {stage:6,id:'coilEssence',from:'station',at:'repair',fee:60,proof:'线圈记录'},
 {stage:9,id:'danFire',from:'telecom',at:'fire',fee:80,proof:'炉温频谱'},
 {stage:9,id:'starCopper',from:'westport',at:'eastfreight',fee:80,proof:'复秤联单'},
 {stage:9,id:'pureDew',from:'cold',at:'sea',fee:80,proof:'净水样'}
];
export function cityRecipeAvailable(data,row){
 if(!row)return false;
 if(row.stage===3)return data.stage===3&&!!data.contract;
 if(!data.flags.goldenBrief||data.stage<4||data.stage>9)return false;
 const finalStage=data.stage<7?6:9;
 return row.stage===finalStage&&routeRecipe(data,finalStage).materials.includes(row.id);
}
export function neededCityRecipes(data){
 return CITY_RECIPES.filter(row=>cityRecipeAvailable(data,row)&&!data.items[row.id]
  &&!data.samples.includes(row.id)&&!data.city?.made?.[row.id]);
}
export function routeSite(area,q,data){
 const ids=q>=14?routeMissions(data,q):({3:['field'],5:['job-'+data.flags.accepted],13:['final'],15:['g-river'],17:['g-grid'],19:['g-tide','g-coil'],20:['g-crystal'],22:['g-viaduct'],24:['g-clinic'],26:['g-fire','g-metal','g-dew'],27:['g-golden'],30:['g-release']})[q]||[];
 return ids.map(id=>FIELD_SITES[id]).find(id=>SITES[id]?.area===area)||({clinic:'cold'}[area]||area);
}
// Find the closest street-level spot with a continuous four-metre approach. Skip walls, water and roofs.
export function resolveStops(height,wall){
 function ground(x,z){const y=height(x,z);return y!==null&&y>=-1.3&&y<2.3&&!wall(x,z)?y:null;}
 const stops={};
 for(const s of CITY_SITES){
  let best=null;
  for(let radius=0;radius<=38&&!best;radius++)for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
   if(best||Math.max(Math.abs(dx),Math.abs(dz))!==radius)continue;
   const x=s.x+dx,z=s.z+dz,y=ground(x,z);if(y===null)continue;
   for(const [ux,uz] of [[0,1],[1,0],[0,-1],[-1,0]]){
    let okay=true;for(let k=0;k<=4;k+=.4){const h=ground(x+ux*k,z+uz*k);if(h===null||Math.abs(h-y)>.4){okay=false;break;}}
    if(okay){best={...s,x,y,z,arrival:[x+4*ux,ground(x+4*ux,z+4*uz),z+4*uz],yaw:Math.atan2(ux,uz)};break;}
   }
  }
  if(!best)throw Error('缺少可通行的城市入口：'+s.label);stops[s.id]=best;
 }
 return stops;
}
