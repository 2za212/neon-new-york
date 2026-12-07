import portrait from './resident-portrait.webp';
import fullPortrait from './resident-full-portrait.webp';
import chartUrl from './shanghai-chart.webp';
import {SITES} from './city-cultivation.js';
import {STAGES,stats,NAMES} from './cultivation-state.js';
import {BRANCHES} from './golden-route.js';
import './journey-hud.css';

const chart=new Image();
chart.src=chartUrl;
export const timeOfDay=hours=>{
  const minute=Math.floor(hours*60)%1440;
  return '第 '+(Math.floor(hours/24)+1)+' 天 · '+String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
};
const vital=(cls,label)=>`<div class="vital ${cls}"><span>${label}</span><div class="track"><i></i></div><b></b></div>`;
export function cornerHud(street=false){
  const nav=(page,label,glyph,aria=label)=>`<button type="button" data-action="${page}" aria-label="${aria}"><i class="glyph ${glyph}" aria-hidden="true"></i><span>${label}</span></button>`;
  return `<header class="journey-status" aria-label="角色状态">
    <button type="button" class="realm-seal" data-action="profile" aria-label="人物属性"><img src="${portrait}" alt=""></button>
    <div class="status-core"><small class="day"></small><h2 class="stage"></h2>
    ${vital('hp','气血')}${vital('mp','灵力')}${vital('xp','修为')}
    <div class="combat-values"><span class="attack-stat"></span><span class="defense-stat"></span></div></div></header>
    <nav class="nav" aria-label="修行菜单">${nav('map','探索','compass')}${nav('skills','技法','blade')}${nav('bag','物品','satchel')}${nav('pause','菜单','tiles',street?'街道菜单':'游戏菜单')}</nav>
    <button class="hud-chart" type="button" data-action="map" title="小地图 · 探索" aria-label="${street?'全城线路':'接驳地图'}"><canvas width="452" height="156" aria-hidden="true"></canvas><span class="chart-caption"><i aria-hidden="true"></i><span class="location"></span></span></button>`;
}

function drawMap(canvas,x,z,heading,target,path){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=.45;
  const left=Math.round(x/160)*160-w/(2*scale),north=Math.round(z/65)*65+h/(2*scale);
  ctx.fillStyle='#506f68';ctx.fillRect(0,0,w,h);
  // The full-city ground survey is a five-metre raster with north at the top.
  if(chart.complete&&chart.naturalWidth)ctx.drawImage(chart,(-2102.5-left)*scale,(north-1547.5)*scale,4300*scale,2800*scale);
  ctx.lineWidth=1;ctx.strokeStyle='#554e3236';ctx.beginPath();
  for(let lon=Math.ceil(left/100)*100;lon<left+w/scale;lon+=100){const cx=(lon-left)*scale;ctx.moveTo(cx,0);ctx.lineTo(cx,h);}
  for(let lat=Math.floor(north/100)*100;lat>north-h/scale;lat-=100){const cy=(north-lat)*scale;ctx.moveTo(0,cy);ctx.lineTo(w,cy);}
  ctx.stroke();
  if(path){
    ctx.strokeStyle='#ffe08a';ctx.lineWidth=4;ctx.lineJoin='round';ctx.beginPath();
    path.forEach(([px,pz],i)=>ctx[i?'lineTo':'moveTo']((px-left)*scale,(north-pz)*scale));
    ctx.stroke();
  }
  for(const site of Object.values(SITES)){
    const cx=(site.x-left)*scale,cy=(north-site.z)*scale;
    if(cx<0||cy<0||cx>w||cy>h)continue;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.PI/4);
    ctx.fillStyle=site.id===target?'#b7613e':'#445748';ctx.fillRect(-4,-4,8,8);ctx.restore();
  }
  ctx.save();ctx.translate((x-left)*scale,(north-z)*scale);ctx.rotate(heading);
  ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(9,9);ctx.lineTo(0,6);ctx.lineTo(-9,9);ctx.closePath();
  ctx.fillStyle='#203d38';ctx.strokeStyle='#fff0c3';ctx.lineWidth=3;ctx.fill();ctx.stroke();ctx.restore();
  ctx.fillStyle='#263f37';ctx.font='bold 19px serif';ctx.fillText('北',w-30,25);
}

export function drawWalkMap(canvas,path,x,z){
  const xs=path.map(p=>p[0]).concat(x),zs=path.map(p=>p[1]).concat(z);
  const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...zs),north=Math.max(...zs);
  const {width:w,height:h}=canvas,scale=Math.min((w-72)/(east-west),(h-54)/(north-south));
  const px=v=>w/2+(v-(west+east)/2)*scale,py=v=>h/2-(v-(south+north)/2)*scale;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#506f68';ctx.fillRect(0,0,w,h);
  if(chart.complete&&chart.naturalWidth)ctx.drawImage(chart,px(-2102.5),py(1547.5),4300*scale,2800*scale);
  ctx.strokeStyle='#ffe08a';ctx.lineWidth=3;ctx.lineJoin='round';ctx.beginPath();
  path.forEach(([a,b],i)=>ctx[i?'lineTo':'moveTo'](px(a),py(b)));ctx.stroke();
  for(const [point,label] of [[path[0],'家'],[path.at(-1),'校门']]){
    const cx=px(point[0]),cy=py(point[1]);ctx.fillStyle='#243e38';ctx.fillRect(cx-5,cy-5,10,10);
    ctx.font='bold 16px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#243e38';ctx.strokeText(label,cx+10,cy+5);
    ctx.fillStyle='#fff2cd';ctx.fillText(label,cx+10,cy+5);
  }
  ctx.beginPath();ctx.arc(px(x),py(z),5,0,Math.PI*2);ctx.fillStyle='#ec9361';ctx.fill();ctx.strokeStyle='#fff1cf';ctx.lineWidth=2;ctx.stroke();
}
export function bindCorners(root){
  const find=s=>root.querySelector(s);
  const day=find('.day'),stage=find('.stage'),atk=find('.attack-stat'),def=find('.defense-stat'),loc=find('.location'),canvas=find('.hud-chart canvas');
  const meters=['hp','mp','xp'].map(key=>[find('.'+key+' b'),find('.'+key+' i')]);
  let previousMap='';
  const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
  return (d,v,location,x,z,heading,target,path)=>{
    const a=stats(d);
    put(day,timeOfDay(d.hours));put(stage,STAGES[d.stage]);put(atk,'攻 '+a.atk);put(def,'防 '+a.def);put(loc,location);
    [[Math.ceil(v.hp),a.hp],[Math.floor(v.mp),a.mp],[Math.floor(d.xp),a.cap]].forEach(([current,max],i)=>{
      const [label,bar]=meters[i];
      put(label,i===2&&!max?(d.stage===0?'待引气':'圆满'):current+' / '+max);
      const width=Math.min(100,Math.round((max?current/max:i===2&&d.stage>0?1:0)*100))+'%';
      if(bar.style.width!==width)bar.style.width=width;
    });
    const mapKey=[Math.round(x),Math.round(z),Math.round(heading*32),target,!!path,chart.complete].join('/');
    if(previousMap!==mapKey){previousMap=mapKey;drawMap(canvas,x,z,heading,target,path);}
  };
}

function profileRow(list,label,value){
  const row=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');
  term.textContent=label;
  detail.textContent=value;
  row.append(term,detail);
  list.append(row);
  return detail;
}

export function renderProfile(box,d,v=d){
  const a=stats(d),folio=document.createElement('div');
  folio.className='profile-folio';
  folio.innerHTML=`
    <figure class="profile-figure"><img alt="主角全身立绘"><figcaption></figcaption></figure>
    <section class="profile-realm"><h3>境界</h3><strong></strong><dl></dl></section>
    <section class="profile-progress"><h3>修为</h3><strong></strong><progress aria-label="当前境界修为"></progress><small></small></section>
    <section class="profile-attributes"><h3>详细属性</h3><dl></dl></section>
    <section class="profile-equipment"><h3>已装备功法与技法</h3><dl></dl></section>`;
  const find=selector=>folio.querySelector(selector);
  find('img').src=fullPortrait;
  find('figcaption').textContent=timeOfDay(d.hours);
  find('.profile-realm strong').textContent=STAGES[d.stage];
  const realm=find('.profile-realm dl');
  profileRow(realm,'传承',BRANCHES[d.branch]?.name||'未选择');
  if(d.coreForm)profileRow(realm,'金丹',d.coreForm);

  const xp=Math.floor(d.xp),bar=find('progress');
  find('.profile-progress strong').textContent=a.cap?xp+' / '+a.cap:d.stage===0?'待引气':'圆满';
  bar.hidden=!a.cap;
  bar.max=a.cap||1;
  bar.value=xp;
  const nextStage=STAGES[d.stage+1];
  find('.profile-progress small').textContent=nextStage?'下一境 · '+nextStage:'';

  const attributes=find('.profile-attributes dl');
  for(const [label,value] of [
    ['气血',Math.ceil(v.hp)+' / '+a.hp],['灵力',Math.floor(v.mp)+' / '+a.mp],
    ['攻击',a.atk],['防御',a.def],['信用点',d.credits],['实战记录',(d.metrics?.encounters?.length||0)+' 次']
  ])profileRow(attributes,label,value);

  const equipment=find('.profile-equipment dl');
  for(const [slot,label] of [['basic','基础招式'],['special','绝技'],['heart','心法']]){
    const id=d.equipped[slot],known=id&&d.learned.includes(id);
    const detail=profileRow(equipment,label,known?NAMES[id]:id?'未习得':'未装配');
    if(!known)detail.classList.add('empty-slot');
    if(known&&slot!=='heart'){
      const mastery=document.createElement('small');
      mastery.textContent='熟练度 '+(d.mastery?.[id]||0);
      detail.append(mastery);
    }
  }
  box.append(folio);
}
