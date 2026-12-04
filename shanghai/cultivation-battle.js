import {EXPEDITIONS} from './golden-route.js';
import {stats,damage} from './cultivation-state.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dodgeDuration=.35;
const recoveryStart={sword:.20,bolt:.24,edge:.40,storm:.60,divine:.86};
function inRecovery(p){
  return p.action?.done && p.timer>=recoveryStart[p.action.type];
}
function dodgeTravel(t){
  const u=clamp(t/dodgeDuration,0,1);
  return 2.2*(1-(1-u)**1.7);
}
export const ENEMIES={rat:{name:'裂齿兽',hp:60,atk:18,def:2,wind:.9,recover:.9,range:2.1,speed:2},spore:{name:'刺囊兽',hp:80,atk:16,def:3,wind:1,recover:1.4,range:6,speed:1.2},armor:{name:'甲背兽',hp:220,atk:28,def:6,wind:.9,recover:1.4,range:2,speed:1.35},machine:{name:'维护机',hp:120,atk:20,def:4,wind:.8,recover:1.2,range:5,speed:1.1},boss:{name:'盘踞兽',hp:1800,atk:42,def:12,wind:1.4,recover:1.3,range:7,speed:1.6},student:{name:'训练学员',hp:2,atk:0,def:0,wind:.7,recover:1,range:1.5,speed:1.7}};
const GROUPS={duel:[['student']],field:[['rat','rat'],['armor']],'job-research':[['rat','rat']],'job-dojo':[['student']],'job-freelance':[['armor']],'island-a':[['rat','rat']],'island-b':[['rat','spore']],'facility-a':[['machine','machine']],'facility-b':[['armor']],boss:[['boss']],final:[['rat','rat','spore'],['armor','machine']]};
export function createBattle(save,id,{coop=false,training=false}={}){
 const groups=EXPEDITIONS[id]?.waves||GROUPS[id];
 const stage=EXPEDITIONS[id]?.stage??0;
 // The post-core defence revisits the high-rank population encountered before the breakthrough.
 const rank=id==='g-golden'?'crown':id==='g-crystal'||stage>=7?'crystal':(stage>=4||id==='final')?'foundation':'earth';
 const a=stats(save),practice=id==='duel'||id==='job-dojo';
 const p={x:0,z:5,yaw:Math.PI,hp:save.hp,mp:save.mp,action:null,timer:0,dodge:0,dx:0,dz:0,stun:0,sword:0,swordTTL:0,traitCD:0};
 let buffered=null, dodgeCasts=0;let enemies=[],shots=[],zones=[],flashes=[],wave=0,pause=0,time=0,outcome=null,serial=0,noticed='',score=[0,0],allyCD=0;
 const ally={x:-3,z:3,hp:180,evade:0},hasAlly=()=>coop||id==='g-sunken'||id==='field'&&wave===1&&(time>25||enemies[0]?.hp<110);
 const cd={basic:0,special:0,dodge:0,medicine:0,divine:0},used={health:0,mana:0},hits=new Set(),events=[];
 const mappedBoss=save.flags.weaknessRead&&['g-crystal','g-golden'].includes(id);
 const branchHits={returningBlade:0,weakness:0};
 function exposed(e){return e.phase==='recover'&&(mappedBoss||save.coreForm==='定相金丹');}
 let nextStrike=-Infinity;
 function spawn(){nextStrike=-Infinity;enemies=groups[wave].map((entry,i)=>{const kind=typeof entry==='string'?entry:entry.kind,config={...ENEMIES[kind],...(typeof entry==='object'?entry:{})};return ({...config,recover:config.recover+(mappedBoss?(save.stage>=7?1.1:.8):0),kind,rank,born:time,id:++serial,x:(i-(groups[wave].length-1)/2)*3.2,z:-3-i%2*1.6,yaw:0,time:0,phase:'approach',hp:config.hp,max:config.hp,mark:0,markTTL:0,phaseTwo:false,turns:0,attack:'strike',locked:false});});}
 if(training){enemies=['machine','rat','rat'].map((kind,i)=>({...ENEMIES[kind],kind,id:++serial,x:(i-1)*2.5,z:-3,yaw:0,time:0,phase:'approach',hp:10000,max:10000,mark:0,markTTL:0,turns:0,attack:'strike',speed:0,wind:1.6,range:kind==='machine'?6:0}));}else spawn();
 function feedback(text){noticed=text;events.push({at:time,text});if(events.length>80)events.shift();}
 function flash(x,z,color,amount){flashes.push({x,z,color,amount,ttl:.65});}
 function point(side){buffered=null;score[side]++;feedback(side===0?'护具亮灯，你得一分':'对手得分。等起手锁定后再闪');if(score[side]>=2){outcome=side===0?'won':'lost';return;}pause=1.3;p.x=0;p.z=5;p.action=null;p.dodge=0;shots=[];zones=[];spawn();}
 function harm(e,coef,skill){if(e.hp<=0)return;if(practice){flash(e.x,e.z,'#ffc781',1);point(0);return;}const weak=exposed(e);let d=damage(save,coef,weak?e.def*.5:e.def,skill);if(weak){branchHits.weakness++;feedback('命中相谱弱点');}if(e.kind==='armor'&&(p.x-e.x)*Math.sin(e.yaw)+(p.z-e.z)*Math.cos(e.yaw)>0)d=Math.max(1,Math.round(d*.65));e.hp=Math.max(0,e.hp-d);
  const dx=e.x-p.x,dz=e.z-p.z,n=Math.hypot(dx,dz)||1;
  e.impact={at:time,dx:dx/n,dz:dz/n};hits.add(skill);flash(e.x,e.z,'#ffc781',d);if(e.hp===0)feedback(e.name+' 已击败');}
 function hurt(coef,e){if(p.dodge>0&&p.dodge>=.06&&p.dodge<=.23){feedback('避开了');if(save.trait==='breath'&&p.traitCD<=0){p.mp=Math.min(a.mp,p.mp+8);p.traitCD=6;}return;}if(practice){point(1);return;}buffered=null;const d=training?0:Math.max(1,Math.round(e.atk*coef*100/(100+a.def*5)));p.hp=Math.max(0,p.hp-d);p.stun=.2;p.action=null;p.dodge=0;flash(p.x,p.z,'#ed817d',-d);feedback('受击 −'+d+' · 留意敌人身体与地面预兆');if(p.hp===0)outcome='lost';}
 function aim(){let best=null,bestD=Infinity;for(const e of enemies){if(e.hp<=0)continue;const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz);if(d<bestD){best=e;bestD=d;}}if(best&&bestD<8){p.yaw=Math.atan2(best.x-p.x,best.z-p.z);return best;}return null;}
 function command(type,dir={x:0,z:0},point=null,held=false){
  function refused(){if(type==='basic'&&buffered?.fromDodge&&['special','divine'].includes(buffered.type))return false;if(!held&&['basic','special','dodge','divine'].includes(type))buffered={type,dir:{...dir},point:point&&{...point},fromDodge:p.dodge>0,ttl:p.dodge>0?.24:.15};return false;}
  if(outcome||pause>0&&!['health','mana'].includes(type))return refused();
  if(type==='dodge'){if(cd.dodge>0||p.stun>0||(p.action&&!inRecovery(p)))return refused();let dx=dir.x,dz=dir.z;if(!dx&&!dz){dx=-Math.sin(p.yaw);dz=-Math.cos(p.yaw);}const n=Math.hypot(dx,dz);p.dx=dx/n;p.dz=dz/n;p.dodge=Number.EPSILON;p.action=null;buffered=null;cd.dodge=2;feedback('游身步');return true;}
  if(p.action||p.dodge>0||p.stun>0)return refused();
  if(type==='health'||type==='mana'){if(practice||cd.medicine>0||used[type]>=Math.min(3,save.items[type]||0)||p[type==='health'?'hp':'mp']>=a[type==='health'?'hp':'mp'])return refused();p.action={type,at:.4,end:.65,done:false};p.timer=0;return true;}
  if(type==='divine'){if(save.stage<4||cd.divine>0||p.mp<35)return refused();p.mp-=35;cd.divine=24;p.action={type,at:.6,end:1.2,done:false};p.timer=0;return true;}
  const sk=type==='special'?save.equipped.special:save.equipped.basic;
  if(type==='special'&&(practice||!save.learned.includes(sk)))return refused();
  if(cd[type]>0)return refused();if(type==='special'&&p.mp<10){feedback('灵力不足，基础攻击仍可使用');return refused();}
  const target=point?{x:p.x+(point.x-p.x)*Math.min(1,8/(Math.hypot(point.x-p.x,point.z-p.z)||1)),z:p.z+(point.z-p.z)*Math.min(1,8/(Math.hypot(point.x-p.x,point.z-p.z)||1))}:aim();if(point)p.yaw=Math.atan2(target.x-p.x,target.z-p.z);if(type==='special'){p.mp-=10;cd.special=6;}
  else cd.basic=sk==='bolt'?.65:.5;
  const stack=sk==='edge'?p.sword:0;if(sk==='edge'){p.sword=save.trait==='blade'&&stack===4?1:0;p.swordTTL=8;}
  p.action={type:sk,at:sk==='sword'?.16:sk==='bolt'?.18:sk==='edge'?.25:.30,end:sk==='storm'?1.1:sk==='edge'?.6:sk==='bolt'?.65:.5,stack,done:false,x:target?.x??p.x+Math.sin(p.yaw)*5,z:target?.z??p.z+Math.cos(p.yaw)*5,yaw:p.yaw};p.timer=0;return true;
 }
 function impact(act){
  if(act.type==='health'||act.type==='mana'){const k=act.type==='health'?'hp':'mp';p[k]=Math.min(a[k],p[k]+(k==='hp'?45:20));used[act.type]++;cd.medicine=20;feedback(act.type==='health'?'恢复气血':'恢复灵力');return;}
  if(act.type==='storm'){zones.push({x:act.x,z:act.z,age:0,next:0,chain:false,id:++serial,seen:new Set()});return;}
  if(act.type==='bolt'){shots.push({x:p.x,z:p.z,dx:Math.sin(act.yaw),dz:Math.cos(act.yaw),age:0,enemy:false,done:false});return;}
  const returning=act.type==='edge'&&save.flags.returningBlade&&act.stack>=2;
  let landed=false;for(const e of [...enemies]){if(e.hp<=0)continue;const dx=e.x-p.x,dz=e.z-p.z,forward=dx*Math.sin(act.yaw)+dz*Math.cos(act.yaw),side=Math.abs(dx*Math.cos(act.yaw)-dz*Math.sin(act.yaw));const d=Math.hypot(dx,dz);
   const hit=act.type==='divine'?d<(save.stage>=10?4:save.stage>=7?3.5:3):act.type==='edge'?forward>=0&&forward<(save.trait==='blade'?5:4)+(returning?2:0)&&side<(returning?1.2:.7):d<1.95&&forward>d*.7;
   if(hit){harm(e,act.type==='divine'?(save.stage>=10?3.8:save.stage>=7?3.4:3):act.type==='edge'?2.8+act.stack*.35:1,act.type);landed=true;if(act.type==='divine'&&!['armor','boss'].includes(e.kind)){e.x=clamp(e.x+dx/(d||1)*.8,-9,9);e.z=clamp(e.z+dz/(d||1)*.8,-9,9);e.phase='recover';e.time=0;}}
  }
  if(landed&&returning){branchHits.returningBlade++;p.mp=Math.min(a.mp,p.mp+(save.stage>=7?6:4));if(save.coreForm==='潮剑金丹')cd.special=Math.max(0,cd.special-2);feedback('回潮贯锋 · 剑气回流');}
  if(landed&&act.type==='sword'){p.sword=Math.min(4,p.sword+1);p.swordTTL=8;}
 }
 function update(dt,input={x:0,z:0,attack:false}){
  if(outcome)return;dt=Math.min(dt,.05);time+=dt;if(buffered&&(buffered.ttl-=dt)<=0)buffered=null;flashes=flashes.filter(f=>(f.ttl-=dt)>0);
  if(pause>0)pause=Math.max(0,pause-dt);
  for(const k in cd)cd[k]=Math.max(0,cd[k]-dt);p.stun=Math.max(0,p.stun-dt);p.traitCD=Math.max(0,p.traitCD-dt);p.mp=Math.min(a.mp,p.mp+dt*(save.stage>=10?2:save.stage>=7?1.5:save.stage>=4?1:.5));
  p.swordTTL-=dt;if(p.swordTTL<=0)p.sword=0;
  if(p.dodge>0){const end=Math.min(dodgeDuration,p.dodge+dt),travel=dodgeTravel(end)-dodgeTravel(p.dodge);
   p.x+=p.dx*travel;p.z+=p.dz*travel;p.dodge=end>=dodgeDuration?0:end;}
  else if(!p.stun&&(!p.action||inRecovery(p))){
   const n=Math.hypot(input.x,input.z)||1,speed=p.action?2.25:4;
   p.x+=input.x/n*speed*dt;p.z+=input.z/n*speed*dt;
   if(!p.action&&(input.x||input.z))p.yaw=Math.atan2(input.x,input.z);
  }
  p.x=clamp(p.x,-9,9);p.z=clamp(p.z,-9,9);
  if(buffered&&!p.dodge&&!p.stun&&(!p.action||buffered.type==='dodge'&&inRecovery(p))){
   const q=buffered;
   if(command(q.type,q.dir,q.point,true)){
    buffered=null;
    if(q.fromDodge&&['special','divine'].includes(q.type))dodgeCasts++;
   }
  }if(input.attack&&!buffered)command('basic',{},null,true);
  if(p.action){p.timer+=dt;const act=p.action;if(!act.done&&p.timer>=act.at){act.done=true;impact(act);}if(p.timer>=act.end)p.action=null;}
  if(pause>0)return;
  for(const zone of zones){zone.age+=dt;while(zone.next<3&&zone.age>=zone.next*.3){for(const e of enemies){if(e.hp<=0||Math.hypot(e.x-zone.x,e.z-zone.z)>1.5)continue;let extra=0;if(!zone.seen.has(e.id)){extra=e.mark*.25;zone.seen.add(e.id);if(e.mark&&save.trait==='chain'&&!zone.chain){const other=enemies.filter(o=>o!==e&&o.hp>0&&Math.hypot(o.x-e.x,o.z-e.z)<=3).sort((a,b)=>Math.hypot(a.x-e.x,a.z-e.z)-Math.hypot(b.x-e.x,b.z-e.z))[0];if(other){harm(other,.6,'storm');zone.chain=true;}}e.mark=0;}harm(e,.9+extra,'storm');}zone.next++;}}zones=zones.filter(z=>z.age<.8);
  for(const sh of shots){sh.age+=dt;const speed=sh.enemy?5:16;sh.x+=sh.dx*speed*dt;sh.z+=sh.dz*speed*dt;if(sh.enemy){if(Math.hypot(sh.x-p.x,sh.z-p.z)<.55&&!sh.owner.hitShot){sh.owner.hitShot=true;hurt(.65,sh.owner);sh.done=true;}}else for(const e of enemies)if(e.hp>0&&Math.hypot(sh.x-e.x,sh.z-e.z)<.65){harm(e,.85,'bolt');e.mark=Math.min(3,e.mark+1);e.markTTL=6;sh.done=true;break;}}shots=shots.filter(s=>!s.done&&s.age<(s.enemy?2:.5));
  for(const e of enemies){if(e.hp<=0)continue;e.time+=dt;e.markTTL-=dt;if(e.markTTL<=0)e.mark=0;const chased=hasAlly()&&ally.hp>0&&Math.hypot(ally.x-e.x,ally.z-e.z)<Math.hypot(p.x-e.x,p.z-e.z)?ally:p;const dx=chased.x-e.x,dz=chased.z-e.z,d=Math.hypot(dx,dz);
   if(e.phase==='approach'){
    // Approach on separate shoulders. Only steering changes; a planted attacker never slides its warning.
    e.yaw=Math.atan2(dx,dz);
    let steerX=0,steerZ=0;
    if(e.speed>0)for(const other of enemies){
     if(other===e||other.hp<=0)continue;
     const gapX=e.x-other.x,gapZ=e.z-other.z,gap=Math.hypot(gapX,gapZ);
     const clearance=e.kind==='machine'&&other.kind==='machine'?2.8:1.55;
     if(gap>=clearance)continue;
     const bias=(1-gap/clearance)*2;
     steerX+=bias*(gap>.01?gapX/gap:e.id<other.id?-1:1);
     steerZ+=bias*(gap>.01?gapZ/gap:0);
    }
    const closing=d>e.range*.8;
    const vx=(closing?dx/(d||1):0)+steerX,vz=(closing?dz/(d||1):0)+steerZ,n=Math.max(1,Math.hypot(vx,vz));
    e.x=clamp(e.x+vx/n*e.speed*dt,-9,9);e.z=clamp(e.z+vz/n*e.speed*dt,-9,9);
    if(!closing){
     const turn=e.turns+1;
     const attack=e.kind==='boss'?(turn%3===0?'slam':turn%3===1?'lunge':'sweep'):'strike';
     const duration=e.kind==='boss'?(attack==='slam'?1.3:attack==='lunge'?1.4:.9):e.wind;
     if(time+duration>=nextStrike){
      e.phase='gather';e.time=0;e.hit=false;e.hitAlly=false;e.locked=false;e.hitShot=false;
      e.turns=turn;e.attack=attack;e.duration=duration;nextStrike=time+duration+.62;
     }
    }
   }else if(e.phase==='gather'||e.phase==='plant'){
    if(e.time<e.duration-Math.min(.38,e.duration*.42))e.yaw=Math.atan2(dx,dz);else e.phase='plant';
    if(e.time>=e.duration){e.fired={at:time,x:e.x,z:e.z,yaw:e.yaw,attack:e.attack};e.phase='strike';e.time=0;}
   }else if(e.phase==='strike'){
    if(['rat','boss'].includes(e.kind)&&e.attack!=='slam'&&e.attack!=='sweep'){e.x=clamp(e.x+Math.sin(e.yaw)*7*dt,-9,9);e.z=clamp(e.z+Math.cos(e.yaw)*7*dt,-9,9);}
    const forward=(p.x-e.x)*Math.sin(e.yaw)+(p.z-e.z)*Math.cos(e.yaw),side=Math.abs((p.x-e.x)*Math.cos(e.yaw)-(p.z-e.z)*Math.sin(e.yaw));
    if(!e.hit){if(e.kind==='spore'){for(const offset of [-.35,0,.35])shots.push({x:e.x,z:e.z,dx:Math.sin(e.yaw+offset),dz:Math.cos(e.yaw+offset),enemy:true,owner:e,age:0});e.hit=true;}
     else {const radius=e.attack==='slam'?3.5:e.attack==='sweep'?3:e.kind==='armor'?2:1.7;const contact=e.kind==='machine'?forward>=0&&forward<5&&side<.6:Math.hypot(p.x-e.x,p.z-e.z)<radius&&(e.attack==='slam'||e.kind==='armor'||forward>-.2);if(contact){e.hit=true;hurt(e.attack==='slam'?1.8:e.attack==='lunge'?1.6:e.kind==='armor'?1.5:e.kind==='rat'?1.2:1,e);}}
    }
    if(hasAlly()&&ally.hp>0&&!e.hitAlly&&ally.evade<=0){const ax=ally.x-e.x,az=ally.z-e.z,af=ax*Math.sin(e.yaw)+az*Math.cos(e.yaw);if(Math.hypot(ax,az)<(e.attack==='slam'?3.5:2)&&af>-.4){e.hitAlly=true;ally.hp=Math.max(0,ally.hp-Math.round(e.atk*(e.attack==='lunge'?1.6:1.5)*100/145));}}
    if(e.time>=.4){if(e.kind==='boss'&&e.hp<e.max*.4&&e.attack==='lunge'&&!e.second){e.second=true;e.phase='gather';e.duration=.65;e.time=0;e.hit=false;feedback('连续直扑 · 留意第二次蓄势');}else{e.second=false;e.phase='recover';e.time=0;}}
   }else if(e.time>=e.recover){if(e.kind==='boss'&&!e.phaseTwo&&e.hp<=e.max*.4){e.phaseTwo=true;feedback('盘踞兽 · 第二阶段');}e.phase='approach';e.time=0;}
  }
  // Partner uses the same damage formula; no forced victory or invulnerability.
  if(hasAlly()&&ally.hp>0){allyCD-=dt;ally.evade=Math.max(0,ally.evade-dt);const e=enemies.find(e=>e.hp>0);if(e){const dx=e.x-ally.x,dz=e.z-ally.z,d=Math.hypot(dx,dz);if(e.phase==='plant'&&e.turns%3===0){ally.evade=.23;ally.x=clamp(ally.x+1.8,-9,9);}else if(d>1.6){ally.x+=dx/d*2.3*dt;ally.z+=dz/d*2.3*dt;}else if(allyCD<=0){const v=Math.max(1,Math.round(32*1.1*100/(100+e.def*5)));e.hp=Math.max(0,e.hp-v);flash(e.x,e.z,'#a8d8c5',v);allyCD=1.7;}}}
  if(!training&&!outcome&&enemies.every(e=>e.hp<=0)){wave++;if(wave<groups.length){pause=1.7;feedback('下一组即将进入 · 留意补给');spawn();}else outcome='won';}
 }
 return {get dodgeCasts(){return dodgeCasts;},clearInput(){buffered=null;},training,p,cd,used,hits,score,events,branchHits,exposed,command,update,get enemies(){return enemies;},get shots(){return shots;},get zones(){return zones;},get flashes(){return flashes;},get outcome(){return outcome;},get seconds(){return time;},get notice(){return noticed;},get wave(){return wave+1;},get allyHP(){return ally.hp;},get ally(){return hasAlly()?ally:null;},result:()=>({outcome,hp:p.hp,mp:p.mp,used:{...used},hits:[...hits],seconds:Math.round(time*10)/10})};
}
