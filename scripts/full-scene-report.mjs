import {readdir,readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {inventory,routeScenes} from './full-scene-catalog.mjs';

const root=fileURLToPath(new URL('../artifacts/full-scene/',import.meta.url));
await mkdir(root,{recursive:true});
const read=async(path,fallback)=>{
 try{return JSON.parse(await readFile(path,'utf8'));}
 catch(error){if(error.code==='ENOENT')return fallback;throw error;}
};
const entries=await readdir(root,{withFileTypes:true});
const dated=await Promise.all(entries.filter(entry=>/^(before|after)-/.test(entry.name))
 .map(async entry=>({entry,time:(await stat(resolve(root,entry.name))).mtimeMs})));
const directories=dated.sort((a,b)=>a.time-b.time).map(({entry})=>entry);
const checklist=await read(resolve(root,'开工前清单.json'),{inventory,standard:{}});
const candidate=await read(resolve(root,'验收构建.json'),{});
const decisions=await read(resolve(root,'visually-reviewed.json'),{});
const reframes=new Map((await read(resolve(root,'复验机位.json'),[])).map(view=>[view.id,view]));
const evidenceFolder=candidate.evidenceTag&&`after-proven-${candidate.evidenceTag}`;
const phaseIndex={};
const verdicts={};
const viewpoints=new Map();
for(const phase of ['before','after']){
 const shots=new Map(),routes=new Map();
 for(const entry of directories){
  if(phase==='after'&&candidate.manifestSha256){
   const evidenceStems=evidenceFolder?[evidenceFolder,`after-routes-final-${candidate.evidenceTag}`,`after-exterior-final-${candidate.evidenceTag}`]:null;
   const accepted=evidenceStems?evidenceStems.some(stem=>entry.name===stem||entry.name.startsWith(stem+'-')||entry.name===stem+'.json'):
    /^after-(?:proven(?:-|$)|(?:routes|exterior)-final(?:-|\.json$))/.test(entry.name);
   if(!accepted)continue;
  }
  if(entry.isDirectory()&&entry.name.startsWith(phase+'-')){
   const from=resolve(root,entry.name);
   for(const file of await readdir(from)){
    const match=/^\d+-(.+)\.png$/.exec(file);
    if(match)shots.set(match[1],resolve(from,file));
   }
  }
  if(entry.isFile()&&entry.name.startsWith(phase+'-routes')&&entry.name.endsWith('.json')){
   const json=await read(resolve(root,entry.name),{});
   for(const report of json.reports??[])routes.set(report.id,{...report,receipt:entry.name});
  }
  if(phase==='after'&&entry.isFile()&&/^after-exterior(?:-[\w-]+)?\.json$/.test(entry.name)){
   const json=await read(resolve(root,entry.name),[]);
   for(const view of json)viewpoints.set(view.shot,{...view,receipt:entry.name});
  }
 }
 phaseIndex[phase]=shots;
 verdicts[phase]=routes;
}

const isStreet=id=>id.startsWith('street-');
const isInside=id=>id.startsWith('inside-');
const isRift=id=>id.startsWith('rift-');
const isArena=id=>id.startsWith('arena-');
const routeOf=new Map(routeScenes.map(({id,route})=>[id,route]));
routeOf.set('inside-home','opening');
const matchedSiteViews=new Map([
 ['inside-cargo','matched-inside-cargo'],
 ['inside-tower','matched-inside-tower'],
 ['inside-eastfreight','matched-inside-eastfreight'],
]);
function matchedSiteView(id){
 const name=matchedSiteViews.get(id);
 if(!name)return null;
 const before=phaseIndex.before.get(name),after=phaseIndex.after.get(name);
 if(!before||!after||!(Math.abs(viewpoints.get(name)?.turned??0)>=.12))return null;
 return {before:{name,path:before},after:{name,path:after},view:reframes.get(name)};
}
const originalTower=(await read(resolve(root,'before-routes.json'),{})).reports?.find(row=>row.id==='arena-tower');
const towerBaselineFile=(await readdir(resolve(root,'before-routes')).catch(()=>[])).find(name=>/^\d+-arena-tower-entry\.png$/.test(name));
function photos(row,phase){
 const id=row.id,shots=phaseIndex[phase];
 const reframe=reframes.get(id);
 const names=reframe?[reframe.name,reframe.name+'-turn']:id==='inside-home'?['bedroom-door','living-room','stair-landing']:
  id==='street-cargo'?[id+'-approach']:isStreet(id)?[id+'-arrival',id+'-approach']:
  isInside(id)||isArena(id)?[id+'-entry',id+'-walk']:
  isRift(id)?[id+'-entry',id+'-walk',id+'-approach']:
   id==='west-lift-32m'?[id,'west-lift-arrival-raw']:[id,id+'-turn'];
 return names.flatMap(name=>shots.has(name)?[{name,path:shots.get(name)}]:[]);
}

const strings={before:'改前',after:'改后'};
const checks=['角色与路线','材质与体积','区域识别','空间层次'];
function captureSettingsMatch(before,after){
 if(!before||!after)return true; // Survey points and continuous routes use a named camera preset.
 // The Shanghai sky uses a fixed night preset. The save clock records time spent walking.
 return before.preset===after.preset&&before.mode===after.mode&&
  JSON.stringify(before.resolution)===JSON.stringify(after.resolution)&&
  (!before.output||!after.output||JSON.stringify(before.output)===JSON.stringify(after.output))&&
  Math.abs(before.orbit-after.orbit)<.014&&
  Math.hypot(...before.position.map((coordinate,index)=>coordinate-after.position[index]))<.20;
}
const rows=checklist.inventory.map(row=>{
 const before=photos(row,'before'),after=photos(row,'after');
 const review=decisions[row.id]??{};
 const reframe=reframes.get(row.id);
 const routeId=routeOf.get(row.id)??(row.eye?null:row.id);
 const prior=verdicts.before.get(routeId),later=verdicts.after.get(routeId);
 const viewpoint=viewpoints.get(reframe?.name??row.id);
 const pairs=before.flatMap(a=>{
  const match=after.find(b=>b.name===a.name);
  if(!match)return [];
  const first=prior?.shots.find(shot=>shot.name===a.name),last=later?.shots.find(shot=>shot.name===a.name);
  return [{before:a,after:match,first,last,comparable:captureSettingsMatch(first,last)}];
 });
 if(row.id==='arena-tower'&&towerBaselineFile){
  const last=later?.shots.find(shot=>shot.name==='arena-tower-entry');
  const entry=after.find(shot=>shot.name==='arena-tower-entry');
  const first=originalTower?.shots.find(shot=>shot.name==='arena-tower-entry');
  if(entry&&first&&captureSettingsMatch(first,last))pairs.push({
   before:{name:first.name,path:resolve(root,'before-routes',towerBaselineFile)},
   after:entry,first,last,comparable:true,
  });
 }
 const siteMatch=matchedSiteView(row.id);
 const chosen=siteMatch??(row.id==='street-station'&&candidate.evidenceTag?
  pairs.find(pair=>pair.comparable&&pair.before.name.endsWith('-approach')):pairs.find(pair=>pair.comparable));
 const motion=routeId?prior?.completed&&later?.completed:
  Math.abs(viewpoint?.turned??0)>=.12&&after.some(shot=>shot.name===(reframe?.name??row.id)+'-turn');
 const framesReviewed=chosen&&review.images?.before===relative(root,chosen.before.path)&&
  review.images?.after===relative(root,chosen.after.path);
 const matched=siteMatch||!candidate.evidenceTag||!matchedSiteViews.has(row.id);
 const passed=Boolean(framesReviewed&&motion&&matched&&review.change&&review.improvement&&review.route&&
  checks.every(key=>['通过','不适用'].includes(review.criteria?.[key]))&&review.result!=='未通过');
 const status=passed?'通过':!before.length?'待补改前':!pairs.length?'待补改后':
  !chosen||later?.completed===false||viewpoint?.reason||review.result==='未通过'?'未通过':!matched?'待补同机位':'待复验';
 return {...row,before,after,pairs,chosen,review,prior,later,viewpoint,reframe,siteMatch,motion,status};
});
const statuses=Object.fromEntries(Object.entries(Object.groupBy(rows,row=>row.status)).map(([name,values])=>[name,values.length]));
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=path=>relative(root,path).split(sep).map(encodeURIComponent).join('/');
const formatter=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const vec=values=>values?.map(v=>formatter.format(v)).join('，');
function clock(hours){
 const minutes=Math.floor(hours*60);
 return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
}
const viewsLabel=name=>({'west-lift-arrival-raw':'默认出梯镜头','street-station-arrival':'下车镜头',turn:'转角',arrival:'到站',approach:'走近',entry:'进入',walk:'行走',landing:'楼梯平台','living-room':'客厅'}[name]??name);
const figure=(photo,label)=>photo?`<figure><a href="${link(photo.path)}"><img src="${link(photo.path)}" loading="lazy" alt="${escape(label)}"></a><figcaption>${escape(label)}</figcaption></figure>`:`<figure class="missing"><figcaption>${escape(label)}缺图</figcaption></figure>`;
const priority=row=>({
 '建筑与街区':'立面材质、入口与夜间灯光重点',
 '观景与连接线':'近处地表、中段街区和远景天际线',
 '街道入口':'走路视角下的角色、路面和门口',
 '可进入现场':'现场材质与道具接地、行走轮廓',
 '秘境及入口':'入口前后、场内地面与角色动作',
 '游玩通道':'入口、途中、出口之间的明暗衔接',
 '独立战斗场景':'战斗步行、装备与环境轮廓',
}[row.type]);
function render(row){
 const result=row.review.improvement||'待在实机中记录可见改善';
 const note=row.review.change||priority(row);
 const available=Object.keys(strings).map(phase=>{
  const displayed=row.siteMatch?row[phase][0]:(row.chosen?.[phase]??row[phase][0]);
  return row[phase].filter(v=>v.name!==displayed?.name)
   .map(v=>`<a href="${link(v.path)}">${strings[phase]} ${escape(viewsLabel(v.name)===v.name?viewsLabel(v.name.split('-').at(-1)):viewsLabel(v.name))}</a>`).join('');
 }).join('');
 const capture=row.siteMatch?row.pairs[0]:row.chosen;
 const settings=capture?.last??capture?.first??row.later?.shots[0]??row.prior?.shots[0];
 const view=row.siteMatch?.view??row.reframe??row;
 const gameClock=capture?.first&&capture?.last?
  `修行钟 ${clock(capture.first.hours)} → ${clock(capture.last.hours)}`:
  settings?`修行钟 ${clock(settings.hours)}`:'';
 const cameraMode=settings?.camera==='street'?'街面跟随':settings?.camera??'正常跟随';
 const lens=row.id==='east-works-airborne'?'随飞行速度变化':'60°';
 const conditions=view.eye?`眼点 ${vec(view.eye)}  ·  目标 ${vec(view.target)}  ·  53°`:
  settings?.position?`${cameraMode}  ·  ${lens}  ·  角色位置 ${vec(settings.visitPosition??settings.position)}  ·  朝向 ${formatter.format(settings.orbit)}  ·  ${gameClock}`:
  row.position?`${cameraMode}  ·  ${lens}  ·  入口坐标 ${vec(row.position)}`:`${cameraMode}  ·  ${lens}`;
 const criteria=checks.map(key=>`<span>${key} ${escape(row.review.criteria?.[key]??'待核查')}</span>`).join('');
 const receipt=row.later?.receipt??row.viewpoint?.receipt;
 const trace=receipt?`<small><a href="${encodeURIComponent(receipt)}">实机输入与机位记录</a></small>`:'';
 const problem=row.later?.reason||row.viewpoint?.reason||(!row.prior?.completed&&row.prior?.reason)||(!row.chosen&&row.pairs.length?'同名截图的实机条件存在偏差，需重新配对。':'');
 const framing=row.reframe?`<small>${escape(row.reframe.reason)}</small>`:'';
 const match=row.siteMatch;
 const extra=match?`<details><summary>修正前后的默认入场镜头</summary><div class="views">${figure(row.before[0],'改前入场')}${figure(row.after[0],'改后入场')}</div><small>${escape(gameClock)}</small></details>`:'';
 const viewLabel=match?' 同一世界机位':'';
 const arrivalLabel=row.id==='street-station'?'主图为走近后的同机位，附下车时的默认镜头对比。':
  row.id==='street-cargo'?'主图为下车后走近货场的同机位。':'';
 return `<tr data-type="${escape(row.type)}" data-status="${row.status}"><th scope="row"><strong>${escape(row.label)}</strong><small>${escape(row.type)}</small><small>${escape(row.source)}</small></th><td><p>${escape(note)}</p><p>${escape(result)}</p><div class="checks">${criteria}</div>${problem?`<small>${escape(problem)}</small>`:''}</td><td><div class="views">${figure(row.chosen?.before??row.before[0],'改前'+viewLabel)}${figure(row.chosen?.after??row.after[0],'改后'+viewLabel)}</div><small>${escape(conditions)}</small>${framing}${arrivalLabel?`<small>${arrivalLabel}</small>`:''}<div class="more">${available}</div>${extra}</td><td><span class="status">${row.status}</span>${row.review.route?`<small>${escape(row.review.route)}</small>`:''}${trace}</td></tr>`;
}
const regions=[...new Set(rows.map(v=>v.type))];
const counts=Object.entries(statuses).map(([status,n])=>`<span>${status} ${n}</span>`).join('');
const buildLink=candidate.manifestSha256?` · <a href="${encodeURIComponent('验收构建.json')}">改后构建 ${escape(candidate.manifestSha256.slice(0,12))}</a>`:'';
const revisedLink=reframes.size?` · <a href="${encodeURIComponent('复验机位.json')}">重拍机位与原因</a>`:'';
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>上海篇全场景验收</title><style>
*{box-sizing:border-box}body{margin:0;background:#111723;color:#e8eef4;font:15px/1.55 'Microsoft YaHei',system-ui,sans-serif}header,main{max-width:1440px;margin:auto;padding:0 24px}header{padding-top:34px;padding-bottom:20px}h1{font-size:clamp(27px,4vw,40px);margin:0 0 8px}header>p{color:#b8c6d6;margin:0 0 13px}.counts,.controls,.checks,.more{display:flex;gap:8px 13px;flex-wrap:wrap}.counts span,.checks span{background:#222c3e;padding:2px 7px;border-radius:4px}.controls{margin-bottom:12px;align-items:center}.controls input,.controls select{background:#263246;color:#edf4ff;border:1px solid #435471;padding:8px 10px;border-radius:4px;font:inherit}.controls input{width:min(310px,100%)}.wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;min-width:800px}thead{background:#233147}thead th{color:#e4ebf4;padding:10px 12px}tbody th,td{background:#172133;padding:11px 12px;vertical-align:top;border-bottom:1px solid #334056}tbody th{width:17%}td:nth-child(2){width:27%}td:last-child{width:13%}small{display:block;font-weight:normal;color:#aebed2;margin-top:5px}strong{font-size:16px}.views{display:grid;grid-template-columns:1fr 1fr;gap:8px}.views figure{margin:0}.views img,.missing{width:100%;aspect-ratio:16/9;background:#253148;border-radius:4px}.views img{display:block;object-fit:contain}.missing{display:grid;place-items:center}.views figcaption,.checks,.more{font-size:12px;color:#b7c6db}.more a{padding-top:6px}.status{display:inline-block;background:#3a3245;color:#edc8a7;padding:3px 9px;border-radius:4px;white-space:nowrap}tr[data-status="通过"] .status{background:#23483e;color:#bde6ce}td p{margin:0 0 6px}a{color:#95d7e6}.counts{margin-bottom:6px}footer{padding:26px;color:#b8c6d6}tr[hidden]{display:none}
</style><header><h1>上海篇全场景验收</h1><p>标准画质 · 1280 × 720 · 固定夜景与黄浦江低云 · 修行钟按两次实机画面分别记录</p><div class="counts"><span>整轮验收 ${rows.every(row=>row.status==="通过")?"通过":"未通过"}</span>${counts}</div></header><main><div class="controls"><label>场景 <input id="query" type="search" placeholder="搜索场景、来源或状态"></label><label>类别 <select id="type"><option value="">全部</option>${regions.map(v=>`<option>${escape(v)}</option>`).join('')}</select></label><label>状态 <select id="status"><option value="">全部</option>${Object.keys(statuses).map(v=>`<option>${escape(v)}</option>`).join('')}</select></label><span id="visible"></span></div><div class="wrap"><table><thead><tr><th>场景</th><th>改动与可见改善</th><th>实机画面</th><th>结论</th></tr></thead><tbody>${rows.map(render).join('')}</tbody></table></div><footer>基线提交 ${escape(checklist.commit??'')} · <a href="${encodeURIComponent('开工前清单.json')}">场景来源与机位清单</a>${revisedLink}${buildLink}</footer></main><script>
const query=document.getElementById('query'),type=document.getElementById('type'),status=document.getElementById('status'),visible=document.getElementById('visible');
const rows=[...document.querySelectorAll('tbody tr')];function sync(){let count=0;const q=query.value.trim().toLowerCase();for(const row of rows){const show=(!type.value||type.value===row.dataset.type)&&(!status.value||status.value===row.dataset.status)&&(!q||row.textContent.toLowerCase().includes(q));row.hidden=!show;if(show)count++;}visible.textContent='显示 '+count+' 项';}query.addEventListener('input',sync);type.addEventListener('change',sync);status.addEventListener('change',sync);sync();
</script></html>`;
const preview=resolve(root,'全场景验收表.html');
await writeFile(preview,html);
await writeFile(resolve(root,'scene-pairs.json'),JSON.stringify(rows.map(row=>({
 id:row.id,label:row.label,type:row.type,
 before:(row.chosen?.before??row.before[0])&&relative(root,(row.chosen?.before??row.before[0]).path),
 after:row.chosen&&relative(root,row.chosen.after.path),
 motion:row.motion??false,
 motionImage:row.after[1]&&relative(root,row.after[1].path),
 status:row.status,
})),null,2));
console.log({report:pathToFileURL(preview).href,total:rows.length,statuses});
