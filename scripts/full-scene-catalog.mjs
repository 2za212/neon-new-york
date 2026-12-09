import {readFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {CITY_SITES} from '../shanghai/city-cultivation.js';
import {PLACES} from '../shanghai/cultivation-set.js';
import {rifts} from '../shanghai/secret-realms.js';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const {streetHeight}=await tsImport('../shanghai/city-ground.js',import.meta.url);
const {streetWall}=await tsImport('../shanghai/street-walls.js',import.meta.url);
const views=json('./city-component-views.json');
const nightViews=json('../shanghai/night-views.json');
const buildingRows=json('./city-building-layouts.json');
const routes=json('../shanghai/routes.json');
const tiles=json('../shanghai/city-district-bytes.json');

export const builtViews=[...views.shared,
 {id:'west-gallery-roofs',name:'west-gallery-roofs',label:'外廊住区屋顶',roof:true,eye:[-1351.439,28.985,-672.21],target:[-1342.679,16.059,-633.608]},
 {id:'cold-chain-roofs',name:'cold-chain-roofs',label:'冷库屋面',roof:true,eye:[-1180.4,23.2,-736.7],target:[-1209.4,6.3,-763.2]},
 {id:'pearl-skyline',name:'pearl-skyline',label:'东方明珠与沿江天际线',roof:true,eye:[240,78,628],target:[34,85,381]},
 ...views.special,
];

const point=(x,z)=>{
 const y=streetHeight(x,z);
 return y!==null&&y>-.36&&y<2.4&&!streetWall(x,z)?[x,y,z]:null;
};
export function walkingCheck(x,z,towards,within=24){
 let best=null;
 for(let dz=-within;dz<=within;dz+=1.5)for(let dx=-within;dx<=within;dx+=1.5){
  const d=Math.hypot(dx,dz);
  if(d>within||best&&d>=best.distance)continue;
  const seat=point(x+dx,z+dz);
  if(!seat)continue;
  const heading=Math.atan2(towards[0]-seat[0],towards[1]-seat[2]);
  const fwd=[Math.sin(heading),Math.cos(heading)];
  if([.4,.8,1.3].some(step=>!point(seat[0]+fwd[0]*step,seat[2]+fwd[1]*step)))continue;
  best={seat,yaw:Math.atan2(-fwd[0],-fwd[1]),distance:d};
 }
 return best;
}

function overview(name,label,eye,target,source){return {id:name,name,label,eye,target,source};}

const presets=Object.entries(nightViews).map(([id,v])=>overview('view-'+id,v.label,v.eye,v.target,'night-views.json'));
const corridorViews=routes.flatMap((route,i)=>[0,.5,1].map((fraction,leg)=>{
 const index=Math.round((route.points.length-1)*fraction);
 const [x,z]=route.points[index];
 const target=route.points[Math.max(0,Math.min(route.points.length-1,index+(leg===2?-7:7)))];
 const walk=walkingCheck(x,z,target,10.5);
 const baselineY=walk?.seat[1]??0;
 const [px,,pz]=walk?.seat??[x,0,z];
 return overview(`route-${i+1}-${leg+1}`,route.name+' · '+['起段','中段','末段'][leg],
  [px,baselineY+2.5,pz],[target[0],baselineY+1.5,target[1]],'routes.json');
}));

function tileKey([x,,z]){return `${Math.floor(x/256)}_${Math.floor(z/256)}`;}
const usedTiles=new Set([...builtViews,...presets,...corridorViews].map(v=>tileKey(v.eye)));
const tileViews=Object.keys(tiles).filter(key=>/^[-\d]+_[-\d]+$/.test(key)&&!usedTiles.has(key)).map(key=>{
 const [ix,iz]=key.split('_').map(Number),x=(ix+.5)*256,z=(iz+.5)*256;
 const shapes=buildingRows.filter(row=>row.parts.some(([px,pz])=>tileKey([px,0,pz])===key));
 const nearest=shapes.sort((a,b)=>Math.hypot(a.parts[0][0]-x,a.parts[0][1]-z)-Math.hypot(b.parts[0][0]-x,b.parts[0][1]-z))[0];
 const [tx,tz]=nearest?.parts[0]??[x+18,z+35];
 const walk=walkingCheck(x,z,[tx,tz],59);
 const [px,py,pz]=walk?.seat??[x,15,z];
 const label=nearest?.use??'滨水或远郊连续地形';
 return overview('tile-'+key.replaceAll('-','m'),`${label} · ${key}`,[px,py+2.8,pz],[tx,py+3.1,tz],'city-district-bytes.json');
});

export const surveyViews=[...presets,...corridorViews,...tileViews];
export const sites=CITY_SITES;
export const riftScenarios=rifts.map(rift=>{
 const near=sites.reduce((a,b)=>Math.hypot(a.x-rift.x,a.z-rift.z)<Math.hypot(b.x-rift.x,b.z-rift.z)?a:b);
 const walk=walkingCheck(rift.x,rift.z,[near.x,near.z],6);
 return {...rift,near:near.id,walk};
});

export const routeScenes=Object.entries({
 opening:[
  ['bedroom-door','住宅卧室'],['living-room','住宅客厅与走廊'],['stair-landing','住宅楼梯'],['starter-street-at-exit','住宅单元门与里弄出口'],
 ],
 rooftop:[
  ['apartment-street','住宅到大厦的步行起点'],['tower-entrance','大厦外梯入口'],['tower-lift','大厦外梯中段'],['rooftop-deck','修行天台与外梯出口'],
 ],
 freight:[['west-lift-32m','西货运梯与连桥入口'],['freight-deck-midspan','东西向货运连桥中段'],['east-lift-street','东货运梯与连桥出口']],
 flight:[['east-works-street','东岸工场起飞前街面'],['east-works-airborne','东岸工场低空飞行'],['east-works-landed','东岸工场收翼落点']],
 ferry:[['ferry-eastward','七街水站去浦东潮汐站'],['ferry-westward','浦东潮汐站回七街水站']],
}).flatMap(([route,points])=>points.map(([id,label])=>({id,label,route})));
export const instanceEntries=[['wild','工业岛外围采样战'],['grid','变电站断流'],['rail','高架星纹铜'],['crystal','凝晶守兽'],['crown','塔下灵脉核心'],['tower','凌空塔顶试炼']];
export const inventory=[...builtViews.map(v=>({...v,sourceId:v.id,id:v.name,type:'建筑与街区',source:'city-component-views.json'})),
 ...surveyViews.map(v=>({...v,type:'观景与连接线'})),
 ...sites.map(site=>({id:'street-'+site.id,label:site.label,type:'街道入口',source:'city-cultivation.js',position:[site.x,site.z]})),
 ...sites.filter(site=>site.area).map(site=>({id:'inside-'+site.id,label:site.label+' · 现场',type:'可进入现场',source:'cultivation-set.js / city-cultivation.js',theme:site.area,layout:PLACES[site.area].label})),
 ...riftScenarios.map(r=>({id:r.id,label:r.name,type:'秘境及入口',source:'secret-realms.js',theme:r.room,position:[r.x,r.z]})),
 ...routeScenes.map(scene=>({...scene,type:'游玩通道',source:'实际导航与载具'})),
 ...instanceEntries.map(([id,label])=>({id:'arena-'+id,label,type:'独立战斗场景',source:'play.js / golden-route.js'})),
];
