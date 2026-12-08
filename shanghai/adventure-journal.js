import './adventure-journal.css';
import {SITES} from './city-cultivation.js';
import {NAMES} from './cultivation-state.js';
import {mainObjective} from './journey-objectives.js';
import {riftById,newRiftLoot} from './secret-realms.js';
import {cityPracticeSchedule} from './city-opportunities.js';
import {jobs} from './field-guide-rules.js';

function node(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text)el.textContent=text;
 return el;
}
function button(parent,label,action,primary=false){
 const b=node('button',primary?'journal-primary':'journal-button',label);
 b.type='button';b.onclick=action;parent.append(b);return b;
}
function placeInfo(point,here){
 if(!here)return point.label??point.name;
 const meters=Math.round(Math.hypot(point.x-here.x,point.z-here.z));
 const name=point.label??point.name;
 return name+' · '+meters+' 米';
}
function card(parent,title,sub){
 const section=node('section','journal-card');
 section.append(node('h3','',title),node('p','',sub));parent.append(section);
 return section;
}
function rewardText(d,rift){
 const loot=newRiftLoot(d,rift.id),xp='最多 '+rift.xp+' 修为';
 if(!loot)return xp;
 const drops=Object.entries(loot.items).map(([id,n])=>NAMES[id]+' ×'+n);
 return [xp,...drops,loot.credits?loot.credits+' 信用点':null].filter(Boolean).join(' · ');
}

export function renderAdventureJournal(frame,d,ctx){
 const {title,track,apply,open,position,scan,scanReady,plan,at}=ctx;
 const scanButton=(parent,label,primary=false)=>{
  const action=button(parent,label,scan,primary);
  action.dataset.journalScan='';action.disabled=scanReady===false;
 };
 const main=mainObjective(d,title);
 const body=node('div','adventure-journal'),layout=node('div','journal-split');
 frame.append(body);body.append(layout);
 const left=node('div','journal-column'),right=node('div','journal-column');
 layout.append(left,right);
 left.append(node('h3','journal-label','主线'));
 const place=SITES[main.site],goal=card(left,main.title,main.detail);
 goal.classList.add('journal-main');
 if(place)goal.append(node('p','journal-location',placeInfo(place,position)));
 const actions=node('div','journal-actions');goal.append(actions);
 if(place&&d.trackedPlace!==main.site)button(actions,main.action,()=>track(main.site),true);
 else if(place)button(actions,'取消标记',()=>apply('trackPlace',null));
 if(d.stage>=2)button(actions,'修行进度',plan);
 if(d.flags.field){
  left.append(node('h3','journal-label','委托'));
  const accepted=d.flags.accepted&&jobs[d.flags.accepted];
  if(accepted){
   const complete=d.flags['jobwin:'+d.flags.accepted],site=SITES[complete?accepted.office:accepted.site];
   const task=card(left,accepted.title,placeInfo(site,position));
   if(complete&&at([accepted.office]))button(task,'交付委托',()=>apply('job',d.flags.accepted),true);
   else button(task,d.trackedPlace===site.id?'取消标记':'标记委托',()=>d.trackedPlace===site.id?apply('trackPlace',null):track(site.id));
  }else{
   const available=Object.entries(jobs).filter(([id])=>d.daily[id]!==Math.floor(d.hours/24));
   for(const [id,job] of available){
    const task=card(left,job.title,SITES[job.site].label);
    button(task,'接取',()=>apply('accept',id));
   }
  }
  const shift=cityPracticeSchedule(d);
  if(shift&&!shift.completed&&!shift.current.blocked){
   const current=shift.current,task=card(left,current.title,SITES[current.site].label+' · '+current.reward);
   button(task,'标记当班委托',()=>track(current.site));
  }
 }
 if(d.stage>0){
  right.append(node('h3','journal-label','秘境'));
  const distance=r=>position?Math.hypot(r.x-position.x,r.z-position.z):0;
  const known=Object.values(riftById).filter(r=>d.discoveredRifts?.[r.id])
   .sort((a,b)=>distance(a)-distance(b));
  const shown=known.slice(0,3);
  const selected=known.find(r=>r.id===d.trackedPlace);
  if(selected&&!shown.includes(selected))shown.unshift(selected);
  if(!shown.length){
   const discovery=card(right,'探查附近','用神识寻找百米内的入口。');
   if(scan)scanButton(discovery,'施展神识',true);
  }else for(const rift of shown){
   const destination=card(right,rift.name,(position?Math.round(distance(rift))+' 米 · ':'')+rift.enemyCount+' 只妖兽');
   destination.append(node('p','journal-reward',rewardText(d,rift)));
   if(d.trackedPlace===rift.id)button(destination,'取消标记',()=>apply('trackPlace',null));
   else button(destination,'标记入口',()=>track(rift.id),!d.wins.includes(rift.id));
  }
  if(shown.length&&scan)scanButton(right,'再扫一次');
 }
 const footer=node('footer','journal-footer');
 button(footer,'修行手册',()=>open('realm'));
 body.append(footer);
}
