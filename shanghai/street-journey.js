import {CITY_RECIPES,SITES,resolveStops} from './city-cultivation.js';
import {NAMES,STAGES} from './cultivation-state.js';
import {figure} from './prologue-set.js';
import {streetWall} from './street-walls.js';
import './street-journey.css';

export function streetJourney({r,ui,height,move,position,stopWalking,getJourney}){
 const stops=resolveStops(height,streetWall),yards=new Map();let npc;
 const root=document.createElement('section');root.id='city-journey';root.hidden=true;
 root.innerHTML='<aside><b></b><span></span><button data-map>全城线路 M</button><button data-talk>现场互动 E</button></aside><article hidden></article><div class="street-pad" aria-label="街道移动"></div>';
 ui.parentElement.append(root);
 const aside=root.querySelector('aside'),box=root.querySelector('article'),talk=root.querySelector('[data-talk]');
 let enabled=false,target='school',nearest=null,lastSaved=null,saveTimer=0,lastStatus='',currentPanel='';
 const j=()=>getJourney(),data=()=>j().data();
 function save(force=false){
  if(!enabled)return true;
  const {x,z}=position();if(!force&&lastSaved&&Math.hypot(lastSaved.x-x,lastSaved.z-z)<.75)return true;
  if(!j().command('cityMove',target,{x,z}))return false;lastSaved={x,z};return true;
 }
 function dismiss(){currentPanel='';box.hidden=true;box.replaceChildren();}
 function hide(){enabled=false;root.hidden=true;delete ui.dataset.journey;dismiss();npc?.(0,-900,0);}
 function show(id,{restore=false,walk=false}={}){
  const stop=stops[id]||stops.school,city=data().city;
  let seat=stop.arrival,angle=stop.yaw;
  if(restore&&city&&height(city.x,city.z)!==null){seat=[city.x,height(city.x,city.z),city.z];angle=Math.atan2(city.x-stop.x,city.z-stop.z);}
  else if(walk){const start=stops[city?.site]||stops.school;seat=enabled?position().toArray():start.arrival;}
  enabled=true;target=stop.id;root.hidden=false;ui.dataset.journey='true';dismiss();move(seat,angle);lastSaved=null;save(true);tick(0);
 }
 function heading(title,detail){stopWalking();box.hidden=false;box.replaceChildren();const h=document.createElement('h2'),p=document.createElement('p');h.textContent=title;p.textContent=detail;box.append(h,p);}
 function button(label,cb,disabled=false){const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=cb;box.append(b);return b;}
 function map(){
  currentPanel='map';heading('上海全城线路','选定站点可沿街寻路，或搭乘公共接驳到站后步行。现场登记过的站点会显示勾号。');
  const select=document.createElement('select');select.setAttribute('aria-label','目的地');
  for(const s of Object.values(stops))select.add(new Option((data().city?.known?.[s.id]?'✓ ':'')+s.label,s.id));
  select.value=target;box.append(select);
  button('步行导航',()=>show(select.value,{walk:true}));button('乘车到站',()=>show(select.value));
  const h=document.createElement('p');h.textContent=materials(data());box.append(h);
  button('合上线路图',dismiss);
 }
 function materials(d){return CITY_RECIPES.filter(row=>row.stage===d.stage&&!d.items[row.id]).map(row=>NAMES[row.id]+'：'+SITES[row.from].label+' → '+SITES[row.at].label+'（'+row.fee+' 信用点）').join('；');}
 function contact(){
  if(!enabled||!nearest||Math.hypot(position().x-nearest.x,position().z-nearest.z)>2.6)return;
  const s=nearest;if(!save(true)||!j().command('cityVisit',s.id,{x:s.x,z:s.z}))return;
  currentPanel='contact';const d=data();
  heading(s.label+' · '+s.person,s.line);
  if(d.branch==='east'&&d.stage===4&&!d.flags.weaknessRead){
   if(s.id==='nav'&&!d.flags.tideEcho)button('抄录守兽潮声',()=>{if(j().command('readEcho'))contact();});
   if(s.id==='nav'&&d.flags.tideEcho)button('前往东岸机电工场',()=>show('station'));
   if(s.id==='station'&&d.flags.tideEcho)button('对齐潮声与电网波形',()=>{if(j().command('decodeEcho'))contact();});
  }
  if(s.id==='station'&&d.flags.weaknessRead){const note=document.createElement('p');note.textContent='频谱已校准。守兽出招后腹甲松动，等它收势再打。相谱与淬脉砂已交付，回仓街静室修炼。';box.append(note);if(d.stage===4)button('回仓街监护静室',()=>show('lab'));}
  for(const recipe of CITY_RECIPES.filter(v=>v.stage===d.stage&&(v.stage===3?d.contract:d.flags.goldenBrief))){
   if(s.id===recipe.from&&!d.city.proofs?.[recipe.id]&&!d.items[recipe.id])button('领取'+recipe.proof,()=>{if(j().command('cityProof',recipe.id))contact();});
   if(s.id===recipe.at&&!d.items[recipe.id]&&!d.city.made?.[recipe.id])button('制备'+NAMES[recipe.id]+' · '+recipe.fee+' 信用点',()=>{if(j().command('cityMake',recipe.id))contact();},!d.city.proofs?.[recipe.id]||d.credits<recipe.fee);
   if(s.id===recipe.from&&d.city.proofs?.[recipe.id]&&!d.items[recipe.id])button('去'+SITES[recipe.at].label,()=>show(recipe.at));
  }
  const work=CITY_RECIPES.filter(v=>v.at===s.id&&d.city.made?.[v.id]).map(v=>NAMES[v.id]);
  const line=document.createElement('p');line.textContent=work.length?'已交付：'+work.join('、'):'';if(work.length)box.append(line);
  if(s.area){const block=j().locked(s.area);button(block||'进入现场 · '+s.label,()=>{if(j().enterSite(s.id))hide();},!!block);}
  if(['eastpier','westpier'].includes(s.id))button('搭东金渡线去对岸',()=>show(s.id==='eastpier'?'westpier':'eastpier'));
  button('查看全城线路',map);button('结束交谈',dismiss);
 }
 function tick(dt){
  if(!enabled)return;
  const p=position(),distance=s=>Math.hypot(p.x-s.x,p.z-s.z);
  nearest=Object.values(stops).reduce((a,b)=>distance(a)<distance(b)?a:b);
  const s=stops[target],d=distance(s),close=distance(nearest)<=2.6;
  npc??=figure(r,'staff');npc(nearest.x,distance(nearest)<45?nearest.y:-900,nearest.z,nearest.yaw);
  talk.disabled=!close;talk.textContent=close?'与'+nearest.person+'交谈 E':'走近现场互动 E';
  const dx=s.x-p.x,dz=s.z-p.z,dir=(Math.abs(dz)>1?(dz>0?'北':'南'):'')+(Math.abs(dx)>1?(dx>0?'东':'西'):'');
  const name=(distance(nearest)<65?nearest.label:'上海街道')+' · '+STAGES[data().stage],guide='导航：'+s.label+'　'+Math.round(d)+' 米 '+dir;
  if(lastStatus!==name+guide){aside.querySelector('b').textContent=name;aside.querySelector('span').textContent=guide;lastStatus=name+guide;}
  if(currentPanel==='contact'&&!close)dismiss();
  if(!currentPanel&&(saveTimer+=dt)>3){saveTimer=0;save();}
 }
 root.querySelector('[data-map]').onclick=map;talk.onclick=contact;
 function key(code,down,repeat){if(!enabled)return false;if(currentPanel){if(code==='Escape'&&down)dismiss();return down;}if(!['KeyM','KeyE'].includes(code))return false;if(down&&!repeat)(code==='KeyM'?map:contact)();return true;}
 window.addEventListener('pagehide',saveOnHide);
 function saveOnHide(){save();}
 // Keep street fights in the native city wherever a flat, unobstructed 19 m square fits.
 function battleYard(id){
  if(yards.has(id))return yards.get(id);const s=stops[id];if(!s)return null;
  for(let radius=0;radius<=36;radius+=4)for(let dx=-radius;dx<=radius;dx+=4)for(let dz=-radius;dz<=radius;dz+=4){
   if(Math.max(Math.abs(dx),Math.abs(dz))!==radius)continue;
   const x=s.x+dx,z=s.z+dz,y=height(x,z);if(y===null)continue;let clear=true;
   for(let a=-9.5;a<=9.5&&clear;a++)for(let b=-9.5;b<=9.5;b++){
    const h=height(x+a,z+b);if(h===null||Math.abs(y-h)>.24||streetWall(x+a,z+b)){clear=false;break;}
   }
   if(clear){const base=[x,y+.03,z];yards.set(id,base);return base;}
  }
  yards.set(id,null);return null;
 }
 return {battleYard,show,hide,map,tick,key,save,active:()=>enabled,stops,root,inspect:()=>enabled?{target,nearest:nearest?.id,panel:currentPanel,distance:nearest?Math.hypot(position().x-nearest.x,position().z-nearest.z):null}:null,dispose(){hide();window.removeEventListener('pagehide',saveOnHide);root.remove();}};
}