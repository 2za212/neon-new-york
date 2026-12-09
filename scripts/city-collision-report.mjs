import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {roadChecks,sites} from './city-collision-paths.mjs';
import {rifts} from '../shanghai/secret-realms.js';

const output='artifacts/city-collision';
const json=file=>JSON.parse(readFileSync(join(output,file),'utf8'));
const grid=json('terrain-grid.json');
const connections=['school-benches','residence-stairs','tower-lift','freight-bridge','viaduct-stairs','ferry','tide-railing','public-shelters','tide-furniture','field-handoff'];
const flight=['dry-flight','street-roof-landing','terrace-flight','freight-flight','river-flight'];
const groups=[
 ['交通站点与现场入口',sites.map(site=>'street-'+site.id).concat('tide-field')],
 ['主要道路上的路沿',roadChecks.map(road=>road.id)],
 ['楼梯、门洞和跨区接驳',connections],
 ['身法收翼与落地',flight],
 ['秘境出入口',rifts.map(rift=>rift.id)],
];
const all=groups.flatMap(([,ids])=>ids);
const latest=new Map();
for(const input of process.argv.slice(2)){
 const [folder,receipt]=input.split('=');
 if(!folder||!receipt)throw Error('请传入 截图目录=实机结果文件');
 const pictures=readdirSync(join(output,folder)).filter(name=>name.endsWith('.png'));
 for(const row of json(receipt)){
  const links=row.images.flatMap(label=>pictures.filter(name=>name.replace(/^\d+-/,'')===label+'.png').map(name=>folder+'/'+name));
  latest.set(row.id,{...row,links});
 }
}
const missing=all.filter(id=>!latest.has(id));
const failed=all.filter(id=>latest.has(id)&&!latest.get(id).passed);
const withoutImages=all.filter(id=>latest.get(id)?.passed&&!latest.get(id).links.length);
if(missing.length||failed.length||withoutImages.length||grid.failures.length){
 console.log(JSON.stringify({missing,failed,withoutImages,gridIssues:grid.failures.length}));
 process.exitCode=1;
}

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function resultText(row){
 if(!row?.passed)return row?.reason??'等待实机检查';
 const evidence=row.result??{};
 if(row.id.startsWith('street-')){
  return ['沿门前线路步行',evidence.visit&&'进入现场并走出',evidence.landing&&'起飞并落回街面'].filter(Boolean).join('、');
 }
 if(row.id.startsWith('road-'))return '双向越过实测路沿，脚底高度变化 '+Math.round(evidence.heightRange*100)+' 厘米';
 if(row.id.startsWith('rift-'))return '步行到入口，进入后移动，再回到街面';
 return ({
  'tide-field':'从街面进入观潮台，沿护栏内侧的真实路面走动',
  'school-benches':'走近长凳停住，沿长凳外侧绕行',
  'residence-stairs':'通过室门和卫生间，沿楼梯下行，到达单元出口',
  'tower-lift':'走进住宅再出门，乘大厦外梯上下并步行经过天台',
  'freight-bridge':'经过两端货运梯和 32 米连桥',
  'viaduct-stairs':'沿台阶步行上到平台，再下行返回并检查镜头遮挡',
  'tide-railing':'沿护栏正面接触并侧移，复查栏杆外可走空间',
  'public-shelters':'两处售票机正面停住后，沿侧边绕过',
  'tide-furniture':'在长凳和提示牌前停住，再从侧面绕过',
  'field-handoff':'按住前进走出现场并继续沿街移动',
  ferry:'两岸渡口步行接驳并往返',
  'dry-flight':'复查已下陷存档和附近的收翼落点',
  'street-roof-landing':'普通屋顶收翼并步行',
  'terrace-flight':'降落修行天台并走到护栏边',
  'freight-flight':'桥内检验起飞遮挡与栏杆，从上方收翼落到真实顶棚',
  'river-flight':'实际收翼入水并继续游动',
 })[row.id]??'实机复验通过';
}
function evidenceLinks(row){
 return (row?.links??[]).map((file,i)=>'<a href="'+esc(file)+'">实机画面 '+(i+1)+'</a>').join(' ');
}
const body=groups.map(([title,ids])=>{
 const rows=ids.map(id=>{
  const row=latest.get(id);
  return '<tr><th scope="row">'+esc(row?.label??id)+'</th><td>'+esc(resultText(row))+
   '</td><td>'+evidenceLinks(row)+'</td><td class="'+(row?.passed?'pass':'pending')+'">'+(row?.passed?'通过':'待复验')+'</td></tr>';
 }).join('');
 return '<section><h2>'+title+'</h2><table><thead><tr><th>项目</th><th>实机操作</th><th>实机画面</th><th>结果</th></tr></thead><tbody>'+rows+'</tbody></table></section>';
}).join('');
const sampleCount=grid.tiles.reduce((n,tile)=>n+tile.samples,0).toLocaleString('zh-CN');
const passed=all.length-missing.length-failed.length;
const doc='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>上海篇全城碰撞验收</title><style>body{margin:32px auto;padding:0 20px;max-width:1250px;color:#172935;background:#f2f5f5;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}h1,h2{line-height:1.25}section{margin:32px 0;overflow:auto}table{border-collapse:collapse;width:100%;background:#fff}th,td{border-bottom:1px solid #d4dfe2;text-align:left;vertical-align:top;padding:9px 12px}thead{background:#dcebec}td:last-child{white-space:nowrap}a{color:#13547a;white-space:nowrap;margin-right:8px}.pass{color:#1e6250}.pending{color:#a13d27}</style>'+
 '<main><h1>《赛博修仙传·上海篇》全城碰撞验收</h1><p>实机 '+passed+' / '+all.length+' 项通过。读取工程碰撞数据复核了 '+grid.tiles.length+
 ' 个地图地块和 '+sampleCount+' 个取样点。实机操作和数据复核的记录分别可见下表及 <a href="terrain-grid.json">地块复核数据</a>。</p>'+
 '<p>住宅街边收翼和观潮台站位的改前画面见 <a href="before-probes/03-dry-flight-touchdown.png">收翼穿地</a>、<a href="before-probes/04-tide-field-entry.png">护栏外站位</a>。</p>'+
 body+'</main></html>';
writeFileSync(join(output,'全城碰撞验收.html'),doc);
console.log(JSON.stringify({expected:all.length,passed,report:join(output,'全城碰撞验收.html')}));
