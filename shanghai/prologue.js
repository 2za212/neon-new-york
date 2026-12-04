import './prologue.css';
import {encounterPort} from './chapter-encounters.js';
import {ferryErrand} from './river-errand.js';
import {chapterProps,fightNotes,schoolNote,dockNote} from './chapter-feedback.js';
import movie from './prologue-opening.mp4?url';
import {createExchange} from './exchange.js';
import {opponentFigure} from './opponent-pose.js';
import {hallX,figure} from './prologue-set.js';
import {Vector3 as Vec,clamp} from './spatial.js';
import {createMotor} from './motor.js';
import {clearStreetBoom} from './street-walls.js';

const previewEncounters=new URLSearchParams(location.search).get('encounters')==='preview';
const storyOnly=new URLSearchParams(location.search).get('encounters')==='story';
const saveKey = storyOnly?(new URLSearchParams(location.search).get('edition')==='crossing'?'shanghai.prologue.story-crossing.v1':'shanghai.prologue.story-only.v1'):previewEncounters?'shanghai.prologue.story-preview.v1':new URLSearchParams(location.search).get('slot')==='river-journal'?'shanghai.prologue.river-journal':'shanghai.prologue.v1';
const fresh=()=>({metPassenger:false,askedStaff:false,delivered:false,resume:null,received:false,awake:false,duel:null,choice:null,cut:false,firstEdge:null,schoolLog:null,dockLog:null,market:'open',dock:'open'});
function read(){try{return {...fresh(),...JSON.parse(localStorage.getItem(saveKey)||'{}')};}catch{return fresh();}}
const market={start:[121,-187],target:[114,-189.8]},dock={start:[128,160],target:[128,165.5]};
const names={arrival:'上海 · 市立七街中学',breath:'体育馆 · 觉醒检测',practice:'体育馆 · 准备区',duel:'体育馆 · 剑道',ledger:'诸天万界系统 · 上海',market:'七街 · 旧交易所夜市',dock:'滨江 · 渡口',beast:'渡口 · 浮桥泊位'};
export function chapter({r,sim,ui,travel,street,height,cameraQ,free,startEncounter}){
 let data=read(),phase='',actor,local,az=0,face=Math.PI,charge=0,holding=false,score=[0,0],enemy={x:0,z:0},exchange,pointDelay=0,dodgeX=0,dodgeZ=0,impactTime=0,impactX=0,impactY=0,impactZ=0,pending=null,impacts=0,avoided=0,counters=0,cool=0,evade=0,swing=0,charged=0,heldAttack=false,hitCount=0,hp=3,choice=null,last='',renderKey='',film=null,review=false,clock=0,actors=null,firstLoad=false;
 let passengerDeparture=-100,props,backdrop='',age=0,cutAge=5,tapAge=10,edgeGlow=0,notes=fightNotes(),lesson=null,firstHand=false;
 let bufferedSword=null,bodyYaw=null,frameTarget=null,frameDistance=0,contactCue=null,landedChains=0,chainArmed=false;
 let finishBuiltin,pendingPreview, ledgerReturn=null, returnPlace=null, visitAgainst=null;
 const port=encounterPort(startEncounter||(({id,finish})=>{
  if(previewEncounters||storyOnly){pendingPreview=finish;stage('handoff');update();return ()=>{pendingPreview=null;};}
  finishBuiltin=finish;startFight(id==='ferry');return ()=>{finishBuiltin=null;};
 }),settleEncounter);
 let roomMotor=null,entryPosition=null;
 const dockFloor=height(128,165.5)??0;
 const keys=new Set(),root=document.createElement('section');root.id='sh-prologue';root.hidden=true;root.innerHTML='<div class="readout"><small>上海篇</small><b></b><div class="objective"></div></div><button class="nav">离开序章</button><div class="card"><small></small><p aria-live="polite"></p><div class="meter" hidden><i></i></div><div class="buttons"></div></div><div class="pad"></div><div class="film" hidden><video playsinline controls preload="none"></video><div class="filmtools"><span></span><button>跳过片头</button></div></div>';(document.getElementById('game-ui')||document.body).append(root);
 const hitLabel=document.createElement('span');hitLabel.className='combat-contact';hitLabel.hidden=true;root.append(hitLabel);
 function feedbackAt(text,x,y,z,tone){contactCue={text,x,y,z,tone,time:.46};}
 const get=s=>root.querySelector(s),video=get('video'),pad=get('.pad');
 for(const [ch,k] of [['↑','KeyW'],['←','KeyA'],['↓','KeyS'],['→','KeyD']]){const b=document.createElement('button');b.textContent=ch;pad.append(b);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);key(k,true)};b.onpointerup=b.onpointercancel=()=>key(k,false);}
 get('.nav').onclick=()=>{if(fight())finishBuiltin?.({outcome:'withdrawn'});else leave();};get('.filmtools button').onclick=finishFilm;
 function save(){try{localStorage.setItem(saveKey,JSON.stringify(data));}catch{last='浏览器存储不可用，本次进度仅在当前页面保留。';}}
 function stopInput(){bufferedSword=null;chainArmed=false;keys.clear();holding=false;heldAttack=false;charged=0;}
 function stage(s){bodyYaw=null;frameTarget=null;contactCue=null;hitLabel.hidden=true;if(fight()&&!['duel','beast'].includes(s)){r.closeInstance();roomMotor=null;if(entryPosition)(local?actor:street).position.copy(entryPosition);entryPosition=null;}age=0;lesson=null;edgeGlow=0;swing=0;phase=s;root.dataset.stage=s;last='';renderKey='';stopInput();get('.film').hidden=s!=='film';get('.nav').hidden=s==='film';get('.nav').textContent=['duel','beast'].includes(s)?'返回场边':'离开序章';get('.readout b').textContent=names[s]||'黄浦江 · 觉醒前夜';}
 function selectMotor(s,x,z,angle=0){
  local=s==='hall';az=angle;face=angle+Math.PI;
  if(local){actor??=createMotor({ground:()=>0,bounds:{minX:-4.9,maxX:4.9,minZ:-8.8,maxZ:7.4},colliders:[]},new Vec(0,0,4),2.8);travel('home',new Vec(-3.1,3.06,-2.23));actor.reset();actor.position.set(x,0,z);}
  else{travel('street',new Vec(x,height(x,z)??0,z));} 
 }
 function school(s){stage(s);selectMotor('hall',0,s==='arrival'?4.5:1.4);update();}
 function prepare(){
  if(actors)return;props=chapterProps(r);actors={lin:opponentFigure(r,false),teacher:figure(r,'teacher'),staff:figure(r,'staff'),passenger:figure(r,'passenger'),animal:opponentFigure(r,true),flecks:Array.from({length:6},()=>r.model('cube','#eed5a7',true)),blade:r.model('cube','#c3eeeb',true)};
 }
 function hideFigures(){props?.hide();if(actors){for(const id of actors.flecks)r.pose(id,[0,-900,0],[0,0,0,1],[.01,.01,.01]);for(const k of ['lin','teacher','staff','passenger','animal'])actors[k](0,-900,0);r.pose(actors.blade,[0,-900,0],[0,0,0,1],[.01,.01,.01]);}}
 function open(){if(phase)return;prepare();root.hidden=false;ui.hidden=true;data=read();if(!data.received)showFilm(false);else if(!data.awake)school('arrival');else if(!data.duel)school('practice');else if(data.dock==='secured'||data.dock==='checking')dockAftermath();else if(data.resume==='dismissal')school('dismissal');else if(data.resume==='market')go('market');else if(data.dock==='done')showFerry();else go('dock');}
 function leave(){if(!phase)return;if(fight()){r.closeInstance();roomMotor=null;}port.cancel();video.pause();hideFigures();phase='';root.hidden=true;ui.hidden=false;stopInput();free();}
 function showFilm(replay){review=replay;stage('film');film=null;get('.filmtools span').textContent='觉醒前夜 · 黄浦江';get('.filmtools button').textContent=replay?'返回界印':'跳过片头';if(!video.src)video.src=movie;video.currentTime=0;video.play().catch(()=>{if(phase==='film')get('.filmtools span').textContent='点击播放 · 觉醒前夜';});}
 video.addEventListener('ended',finishFilm);video.addEventListener('error',()=>{get('.filmtools span').textContent='片源加载失败，可跳过片头进入序章';});
 function finishFilm(){if(phase!=='film')return;video.pause();film=video.ended?'ended':'skipped';if(review){ledger();return;}data.received=true;save();school('arrival');}
 function ledger(){if(phase==='ledger')return;if(phase!=='ledger'&&phase!=='film')ledgerReturn=phase;backdrop=local?'hall':['market','dock','safe','retry'].includes(phase)?phase:data.dock==='done'?'safe':'hall';hideFigures();if(!actor&&!local&&data.dock!=='done')selectMotor('hall',0,1.4);else if(!actor&&!local)selectMotor('street',128,165.5,Math.PI);stage('ledger');update();}
 function transition(){
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   root.animate([{backgroundColor:'rgba(10,24,30,.68)'},{backgroundColor:'transparent'}],{duration:420,easing:'ease-out'});
 }
 function dockAftermath(){
  hideFigures();selectMotor('street',128,165.5,Math.PI);
  stage(data.dock==='checking'?'inspection':'rescue');update();
 }
 function showFerry(){
  data.resume='safe';save();hideFigures();stage('safe');selectMotor('street',128,165.5,Math.PI);update();
 }
 function go(place){transition();data.resume=place;const m=place==='market'?market:dock;data[place]=data[place]==='open'?'accepted':data[place];save();stage(place);selectMotor('street',...m.start,Math.atan2(m.start[0]-m.target[0],m.start[1]-m.target[1]));hideFigures();update();}
 function requestEncounter(id){
  visitAgainst=id;
  returnPlace=id==='school'?(phase==='ledger'?'ledger':'practice'):'dock';
  firstHand=!data.duel;
  if(startEncounter||previewEncounters||storyOnly){if(id==='school')selectMotor('hall',0,1.4);else selectMotor('street',128,165.5,Math.PI);stage('handoff');update();if(startEncounter){hideFigures();root.hidden=true;}}
  port.begin(id);
 }
 function settleEncounter(id,result){
  root.hidden=false;
  const {outcome}=result;
  if(outcome==='withdrawn'){
   if(id==='ferry'&&data.dock==='done')showFerry();
   else if(id==='ferry'){go('dock');street.position.set(128,dockFloor,165.5);stage('brief');}
   else if(returnPlace==='ledger')ledger();
   else school('practice');
   update();return;
  }
  if(id==='school'){
   if(startEncounter)selectMotor('hall',0,1.4);
   score=Array.isArray(result.score)?result.score.slice(0,2):[];
   notes=result.notes||null;
   if(!data.duel){
    data.duel=storyOnly?'已结束':outcome==='won'?'胜':'负';
    data.choice=result.choice??null;
    data.schoolLog={score:[...score],outcome,...(notes||{})};
    data.resume='dismissal';save();
   }
   stage('result');
  }else if(outcome==='won'){
   if(data.dock!=='done'){
    data.dockLog=result.notes||null;data.dock='secured';save();dockAftermath();return;
   }
   showFerry();
  }else if(data.dock==='done')showFerry();
  else{if(startEncounter)selectMotor('street',128,165.5,Math.PI);stage('retry');}
  update();
 }
 function talkToPassenger(){
  if(distance()>2)return;
  const task=ferryErrand(data);
  if(task==='deliver'){
   data.delivered=true;passengerDeparture=clock;last='阿琴把船票收回衣袋，拎起竹篮：“加班船，原票上船。好，我这就去！这篮馄饨皮，赶得上送到我姐店里了。”';
  }else if(task==='unknown'&&data.dock!=='done'){
   data.metPassenger=true;last='阿琴把船票翻过来：“我们刚被送回这儿，说听候车亭的通知。这喇叭又坏了。你们要去码头？帮我问问，这张末班票还给不给改乘？”';
  }
  save();update();
 }
 function askStaff(){
  if(!data.metPassenger||data.askedStaff||phase!=='safe')return;
  data.askedStaff=true;save();last='林师傅把手台贴到耳边，听完调度回话才点头：“加班船留着呢，原票上船。叫候车亭的人过来吧。”';update();
 }
 function pos(){return (roomMotor||(local?actor:street)).position;}
 function distance(){const p=pos(),t=phase==='arrival'?[0,-1.5]:phase==='market'?market.target:dock.target;return Math.hypot(p.x-t[0],p.z-t[1]);}
 function practiceSlash(extend){
  if(phase!=='practice'||swing>0||lesson)return;
  face=Math.PI;swing=extend?.63:.44;edgeGlow=extend?.63:0;lesson={extend,time:.18};
  r.motion('slash-1',true,extend?2.5:3);
 }
 function bladeInput(extend){if(phase==='practice')practiceSlash(extend);else attack(extend);}
 function beginBreath(){if(phase!=='breath')return;holding=true;charge=0;last='慢慢呼气，等进度越过三分之一再松开。';update();}
 function release(){if(!holding)return;holding=false;if(charge<.92){last='周老师摇了摇头。再吸一口气，这次让它走到手心。';charge=0;}else{data.awake=true;save();school('practice');last='周老师把纸带挂到剑尖外半尺：“先试轻斩，再把这口气送到剑尖。”';}update();}
 function startFight(monster=false){entryPosition=pos().clone();notes=fightNotes();firstHand=!data.duel;stage(monster?'beast':'duel');if(!monster)selectMotor('hall',0,1.4);else selectMotor('street',128,162.6,Math.PI);
  if(monster)roomMotor=createMotor({ground:()=>dockFloor,bounds:{minX:119,maxX:137,minZ:155,maxZ:173},colliders:[]},new Vec(128,dockFloor,162.6),1.35);
  r.openInstance(monster?'cargo':'school',monster?[128,dockFloor,164]:[hallX,0,0]);score=[0,0];landedChains=0;hitCount=0;hp=3;choice=null;impacts=avoided=counters=0;resetBout();update();}
 function resetBout(){
  const beast=phase==='beast';exchange=createExchange(beast,pos(),beast?1:-1);enemy=exchange.enemy;
  bufferedSword=null;chainArmed=false;cool=.18;pointDelay=swing=evade=charged=impactTime=0;heldAttack=false;pending=null;
 }
 function endDuel(){finishBuiltin({outcome:score[0]===2?'won':'lost',score,choice,notes:{...notes}});}
 function point(i){score[i]++;last=i===0?'护具亮灯，你得一分。':'护具亮灯，林澈得一分。';pointDelay=.76;heldAttack=false;pending=null;update();}
 function fight(){return phase==='duel'||phase==='beast';}
 function spark(x,y,z){impactX=x;impactY=y;impactZ=z;impactTime=.24;}
 function attack(extend,fromBuffer=false){
  if(!fight()||pointDelay)return;
  if(cool>0||evade>0){
   if(chainArmed&&Math.max(cool,evade)<=.21)bufferedSword={extend,ttl:.23};
   return;
  }
  const chained=chainArmed&&fromBuffer;chainArmed=false;bufferedSword=null;
  const p=pos();face=Math.atan2(enemy.x-p.x,enemy.z-p.z);choice??=extend?'送力':'收势';
  if(extend){notes.charged=true;notes.swung++;edgeGlow=.54;}
  swing=extend?.54:.38;cool=extend?.76:.51;pending={extend,chained,wait:extend?.15:.105,yaw:face};
  r.motion('slash-1',true,extend?2.65:3.15);
 }
 function swordContact(strike){
  const p=pos(),beast=phase==='beast',dx=enemy.x-p.x,dz=enemy.z-p.z;
  const reach=(beast?2.02:1.60)+(strike.extend?.15:0);
  if(Math.hypot(dx,dz)>reach||dx*Math.sin(strike.yaw)+dz*Math.cos(strike.yaw)<-.08){last='剑尖落空。';feedbackAt('落空',p.x,p.y+1.36,p.z,'miss');return;}
  if(enemy.phase!=='recover'&&enemy.phase!=='stagger'&&(beast||enemy.phase!=='approach')){
   feedbackAt('格挡',enemy.x,p.y+1.25,enemy.z,'guard');last=beast?'剑锋擦过背甲。':'林澈用护手拨开了剑。';return;
  }
  if(strike.chained)landedChains++;
  feedbackAt(enemy.phase==='recover'?'反击命中':'命中',enemy.x,p.y+(beast?1.05:1.64),enemy.z,'hit');
  if(enemy.phase==='recover')counters++;
  if(beast&&enemy.phase==='stagger')notes.followups++;
  if(strike.extend){notes.edgeHits++;if(!data.firstEdge){data.firstEdge=beast?'渡口':'学校';save();}}else notes.plainHits++;
  spark(enemy.x,(local?0:p.y)+(beast?.65:1.16),enemy.z);
  if(!beast){point(0);return;}
  hitCount++;
  if(strike.extend&&enemy.phase==='recover'&&!enemy.damaged){notes.checks++;exchange.stagger();last='前爪缩回了。它还站不稳，可以再追一剑。';}
  else{last='剑锋截住了它回身的动作。';exchange.recoil();}
  if(hitCount===3){pointDelay=.46;}
 }
 function dodge(){
  if(!fight()||pointDelay||cool>0||evade>0)return;
  const p=pos(),aim=Math.atan2(enemy.x-p.x,enemy.z-p.z),side=keys.has('KeyD')?1:keys.has('KeyA')?-1:1;
  // Screen-right is the perpendicular on the side of the camera's right vector.
  let lateralX=Math.cos(aim),lateralZ=-Math.sin(aim);
  const viewAz=local?.97:az+.91;
  if(lateralX*Math.cos(viewAz)-lateralZ*Math.sin(viewAz)<0){lateralX=-lateralX;lateralZ=-lateralZ;}
  dodgeX=lateralX*side;dodgeZ=lateralZ*side;face=aim;evade=.31;cool=.345;chainArmed=true;
  heldAttack=false;r.motion(side>0?'dodge-right':'dodge-left',true,1.9);
 }
 function advanceEnemy(dt){
  if(pointDelay>0){pointDelay=Math.max(0,pointDelay-dt);if(pointDelay===0){
    if(phase==='beast'&&hitCount===3){finishBuiltin({outcome:'won',notes:{...notes}});return;}if(score.includes(2)){endDuel();return;}actor.reset();pos().set(0,0,1.4);resetBout();last='双方回线。';}return;}
  const was=enemy.phase,p=pos(),result=exchange.update(dt,p,evade>.045&&evade<.285);
  if(result==='hit'){
   impacts++;bufferedSword=null;chainArmed=false;feedbackAt('受击',p.x,p.y+1.45,p.z,'hurt');heldAttack=false;pending=null;swing=0;spark(p.x,p.y+(local?1.12:.8),p.z);
   if(local){point(1);return;}
   hp--;if(!hp){finishBuiltin({outcome:'lost'});return;}
   last='扑击撞上护臂。';r.motion('hurt',true,1.7);cool=.44;swing=.39;
  }else if(result==='recover-hit'||result==='avoided'){
   if(result==='avoided')avoided++;
   last=local?'剑已送尽，林澈正把重心收回来。':'前爪着地，江兽正在掉头。';
  }else if(was!==enemy.phase){
   if(enemy.phase==='gather')last=local?'林澈提起后肘。':'江兽伏低，背鳍竖起。';
   if(enemy.phase==='plant')last=local?'前脚踏定，剑尖对准了你。':'两只前爪撑开，头颈定住。';
   if(enemy.phase==='approach')last='';
  }
  if(pending){pending.wait-=dt;if(pending.wait<=0){const strike=pending;pending=null;swordContact(strike);}}
 }
 function primary(){switch(phase){case 'arrival':if(distance()<=1.65){stage('breath');}else last='沿剑道向前，走到周老师身边。';break;
 case 'breath':if(holding)release();else beginBreath();break;
 case 'practice':if(data.cut)requestEncounter('school');else practiceSlash(true);break;case 'result':if(firstHand){transition();stage('dismissal');}else ledger();break;case 'dismissal':go('dock');break;case 'ledger':if(data.resume==='dismissal')school('dismissal');else if(data.dock!=='done')go('dock');else if(data.market!=='done')go('market');break;case 'market':if(distance()<=2&&ferryErrand(data)==='deliver'){talkToPassenger();break;}if(distance()>2){last='再靠近候车亭一点。';}else if(data.market==='accepted'){data.market='signed';save();last='签到完成，旧市留痕已入册。';}else if(data.market==='signed'){data.market='done';save();last='界隙晶片 ×1 已入藏。';}else ledger();break;
 case 'dock':if(distance()<=2)stage('brief');else last='沿步道靠近停航告示。';break;
 case 'brief':requestEncounter('ferry');break;
 case 'handoff':if(storyOnly)pendingPreview?.({outcome:'won'});break;
 case 'rescue':data.dock='checking';save();stage('inspection');break;
 case 'safe':if(ferryErrand(data)==='deliver')go('market');else ledger();break;
 case 'retry':requestEncounter('ferry');break;}
 update();}
 function key(code,down,repeat=false){if(!phase)return false;if(phase==='handoff'&&startEncounter)return true;if(down)keys.add(code);else keys.delete(code);if(repeat)return true;
  if(phase==='film')return true;
  if(code==='Escape'&&down&&phase==='ledger'){closeLedger();return true;}if(code==='KeyE'&&down)primary();if(code==='KeyI'&&down&&['result','safe','market','dock'].includes(phase))ledger();
  if(phase==='breath'&&code==='Space'){if(down)beginBreath();else release();}
  if((fight()||phase==='practice')&&code==='KeyJ'){if(down){heldAttack=true;charged=0;}else if(heldAttack){heldAttack=false;bladeInput(charged>=.22);}}
  if(fight()&&code==='KeyK'&&down)dodge();return true;
 }
 function closeLedger(){
  if(data.resume==='dismissal'){school('dismissal');return;}
  if(ledgerReturn==='market'||ledgerReturn==='dock'){stage(ledgerReturn);update();return;}
  if(data.dock==='done')showFerry();else go('dock');
 }
 function buttons(list){const host=get('.buttons');host.replaceChildren();for(const [label,run] of list){const b=document.createElement('button');b.textContent=label;b.onclick=run;host.append(b);}}
 function objective(){switch(phase){
  case 'arrival':return '沿白色剑道走到检测线 · WASD 移动';case 'breath':return '第一次引气 · 吸气后自己收住';case 'practice':return data.cut?'附锋已验明 · 和林澈上场':'看剑尖以外的纸带 · 试一次附锋';
  case 'duel':return '先触中两次 · J 出剑　K 侧闪';case 'result':return firstHand?'登记完毕 · 掌心的界印有了动静':'复练结束';
  case 'dismissal':return '放学后 · 陪林澈去接父亲';case 'rescue':return '浮桥口 · 接值班员上岸';case 'inspection':return '岸边 · 等值班员确认泊位安全';
  case 'ledger':return data.resume==='dismissal'?'学校 · 首次修行记录':data.dock==='done'?'上海 · 修行手记':'当前主线 · 到渡口查看停航原因';case 'dock':return '沿步道找到浮桥值班员';case 'beast':return '让开扑击，抓它回身的一瞬';
  case 'brief':return '泊位值班处 · 确认停航原因';case 'handoff':return visitAgainst==='school'?'体育馆 · 对练':'渡口 · 泊位疏散';case 'safe':return '泊位恢复通航 · 上海序章完成';case 'market':return ferryErrand(data)==='deliver'?'阿琴的旧船票 · 到候车亭捎信':data.market==='done'?'旧市候车亭 · 搭接驳去渡口':'沿途见闻 · 到候车亭留下界印';case 'retry':return '在安全线重整，再进泊位';default:return '';
 }}
 function update(){if(!phase||phase==='film')return;const near=['arrival','market','dock'].includes(phase)?distance():0;let title='',body='',acts=[],tag=names[phase]||({dismissal:'17:20 · 七街中学',rescue:'滨江 · 浮桥口',inspection:'滨江 · 值班处',brief:'滨江 · 泊位值班处',result:'上海 · 市立七街中学',safe:'滨江 · 渡口'}[phase])||'上海篇';
  const task=ferryErrand(data);
  switch(phase){
  case 'arrival': title='次日 08:10 · 周老师';body='昨夜从江边带回的界印还在掌心。体育馆里，前一个同学刚测完。周老师翻到你的名字：“到白线上来。今天测你能不能自己引气。”';tag+='　'+near.toFixed(0)+' 米';acts=[[near<=1.65?'报到  E':'W 向前 · 前往觉醒线',primary]];break;
  case 'breath':title='周老师 · 引气';body='“先别攥拳。手心发热了，就松手。” 周老师盯着检测表。长按空格约一秒后松开。';acts=[[holding?'收束':'开始引气',primary]];break;
  case 'practice':title=data.cut?'林澈 · 递上护具':'周老师 · 试锋';body=data.cut?'同班的林澈练过击剑。看见纸带断了，他递来护具：“我想试试，现在得退多远才躲得开。两分就收剑。”':'轻按 J 试普通斩，按住 J 片刻挥出附锋。看靶上的纸带。';acts=data.cut?[['接过练习剑  E',primary]]:[['轻斩试纸 J',()=>practiceSlash(false)],['附锋试纸 · 长按 J',()=>practiceSlash(true)]];break;
  case 'duel': case 'beast':title=phase==='duel'?'校队对练　你 '+score[0]+'  /  '+score[1]+' 林澈':'泊位疏散　体力 '+hp+' / 3　击退 '+hitCount+' / 3';body=local?'看持剑手和前脚。':'看背鳍和前爪。';acts=[['出剑 J',()=>attack(false)],['附锋送力',()=>attack(true)],['侧闪 K',dodge]];break;
  case 'result':
   title='对练结束'+(score.length?'　'+score.join(' : '):'');
   body=(notes?schoolNote(notes)+'　':'')+(firstHand?'周老师在你名下写了“已觉醒”。你摘下护具，昨夜那枚界印第一次有了动静。手记里多出刚才的交手，下面却还压着一段旧影：两剑才碰上，对面已经收了手。':'林澈收好护具：“这回距离我记住了。”');
   acts=firstHand?[['收起手记，等到放学  E',primary]]:[['展开界印  E',primary]];
   break;
  case 'dismissal':
   title='放学广播 · 东金渡线临时停航';
   body='林澈举起手机。爸爸发来一段语音：“末班船临时停了。爸还在浮桥交班，晚饭可能要迟。”背景里传来一声闷响，语音断了。林澈又拨了一次，没人接。“你陪我去看看？我知道他在哪个泊位。车到旧市要停一会儿，先问问刚下船的人也行。”';
   acts=[['陪林澈去渡口  E',primary],['在旧市问问候车的人',()=>go('market')]];
   break;
  case 'ledger':
   title='界印 · 上海手记';
   if(data.resume==='dismissal'){
    body='周老师已经登记了你的觉醒。首页是今天的对练，再往前翻，竟还有一段两剑相交的旧记录。';
    acts=[['等到放学  E',primary],['找林澈复练',()=>requestEncounter('school')],['重看前夜',()=>showFilm(true)]];break;
   }
   body=(data.duel?'校内对练 · '+data.duel+'。':'')+(data.schoolLog&&'charged' in data.schoolLog?schoolNote(data.schoolLog):'')+(data.dock==='done'?(data.dockLog?dockNote(data.dockLog,data.firstEdge):'渡口已复航。'):'放学时林澈收到父亲的语音。去浮桥值班处找他。')+
    (task==='deliver'?' 阿琴还在旧市等回音。':task==='delivered'?' 阿琴已收到船讯。':'')+
    (data.market==='done'?'　入藏 · 界隙晶片 ×1':'');
   acts=[['收起手记',closeLedger],[data.market==='done'?'旧市留痕 · 已领取':'旧市留痕 · 去夜市',()=>go('market')],[data.dock==='done'?'渡口 · 已复航':'渡口停航 · 去现场',()=>data.dock==='done'?showFerry():go('dock')],['找林澈复练',()=>requestEncounter('school')],['重看前夜',()=>showFilm(true)]];
   if(data.dock==='done')acts.push(['重访渡口遭遇',()=>requestEncounter('ferry')]);
   break;
  case 'market':
   title=task==='deliver'?'候车亭 · 给阿琴带个口信':'七街旧市 · 候车亭';
   tag+='　'+near.toFixed(0)+' 米';
   body=task==='delivered'?'阿琴提起竹篮，沿着渡口方向走了。':task==='deliver'?'站牌下，阿琴还攥着那张旧船票。':data.metPassenger?'阿琴留在坏掉的喇叭旁，等末班船的消息。':data.dock==='done'?'站牌上的停航通知已经揭下。':'候车亭的女人展开一张皱票，又看了一眼末班时刻。';
   acts=[];
   if(near<=2&&((task==='unknown'&&data.dock!=='done')||task==='deliver'))acts.push([task==='deliver'?'告诉阿琴，旧票还能用  E':'问问她在等什么',talkToPassenger]);
   if(data.market!=='done'&&task!=='deliver')acts.push([data.market==='signed'?'领取晶片  E':'在站牌下签到  E',primary]);
   acts.push([data.dock==='done'?'回渡口':'搭下一班接驳去渡口',()=>data.dock==='done'?showFerry():go('dock')]);
   break;
  case 'dock':
   title='停航告示　'+near.toFixed(0)+' 米';body='铁门外贴着“乘客请到旧市候车亭等候”。浮桥尽头有人举起橙色袖子。林澈认出那件工服：“爸！你怎么还在桥上？”';
   acts=[['与值班员交谈  E',primary],['去旧市候车亭',()=>go('market')]];break;
  case 'brief':
   title='浮桥尽头 · 林师傅';body='“停机！”林师傅朝岸上打手势。卷扬机一停，那东西就绕开了浮桥。“它是跟着回港船进来的。一收缆，它就撞桥，我过不去！”林澈蹲在桥口伸出手。水下又翻起一道白浪。';
   acts=[['守住桥口，给林师傅让路  E',primary]];
   break;
  case 'handoff':
   title=visitAgainst==='school'?'学校对练':'浮桥泊位';
   body=storyOnly?(visitAgainst==='school'?'林澈系紧护具。场外响起预备哨。':'江兽转向桥口。林澈伏低身子接应父亲，你迎上前，把它引离两人回岸的路。'):pendingPreview?'流程试玩 · 选择本次遭遇的结果。':'遭遇进行中。';
   if(storyOnly&&pendingPreview)acts=[[visitAgainst==='school'?'略过对练，查看记录  E':'略过遭遇，接应林师傅  E',primary]];
   else if(pendingPreview)acts=[['胜利',()=>pendingPreview?.({outcome:'won'})],['失利',()=>pendingPreview?.({outcome:'lost'})],['中途返回',()=>pendingPreview?.({outcome:'withdrawn'})]];
   break;
  case 'rescue':
   title='林澈伸出手';body='水下的黑影退开了，红灯还亮着。林师傅从浮桥尽头走过来，鞋底在湿铁板上滑了一下。林澈抓住他一边胳膊：“另一边给你，拉一把！”';
   acts=[['和林澈一起拉他上岸  E',primary]];break;
  case 'inspection':
   title='林师傅 · 泊位复查';body='两个人把林师傅扶过黄线。他站稳后摸出手台：“人上岸了。先别放客，我试一趟空缆。”卷扬机重新转起来。这回水面一直是平的。';break;
  case 'safe':
   title='渡口 · 复航';body='林师傅在手台里报了平安。绿灯亮起，空渡轮先离泊调头，回来接滞留的乘客。林澈终于松开父亲的袖口。'+(task==='deliver'?' 界印记着：阿琴在旧市等加班船的消息。':task==='inquiry'?' 你想起旧市坏掉的喇叭。阿琴还不知道手里的票能不能用。':'');
   acts=[[task==='deliver'?'回旧市捎个口信  E':'查看上海手记  E',primary]];
   if(task==='inquiry')acts.unshift(['向值班员确认旧船票',askStaff]);
   break;
  case 'retry':title='已撤回安全线';body='林澈把你拽回护栏后面。浮桥还在晃，他父亲扶着栏杆等在那里。';acts=[['返回泊位  E',primary],['先回岸边',()=>go('dock')]];break;
  }
  const signature=JSON.stringify([phase,title,last||body,acts.map(a=>a[0]),tag]);if(signature!==renderKey){renderKey=signature;get('.objective').textContent=objective();get('.readout b').textContent=tag;get('.card small').textContent=title;get('.card p').textContent=last||body;buttons(acts);}
  const meter=get('.meter');meter.hidden=phase!=='breath';if(!meter.hidden)get('.meter i').style.transform='scaleX('+Math.min(1,charge/3)+')';
 }
 function tick(dt){if(!phase)return false;if(phase==='handoff'&&startEncounter)return true;if(phase==='film'){if(!firstLoad){firstLoad=true;r.actor([0,-900,0],0,false);}return true;}
  clock+=dt;age+=dt;tapAge+=dt;cutAge+=dt;edgeGlow=Math.max(0,edgeGlow-dt);
  if(phase==='inspection'&&age>=4.5){data.dock='done';showFerry();}
  if(lesson){lesson.time-=dt;if(lesson.time<=0){tapAge=0;
   if(lesson.extend){if(!data.cut){data.cut=true;save();}cutAge=0;last='纸带落地。林澈拿起软剑：“刚才我以为那一下够不着。来，穿上护具，我想试试还要退多远。”';}
   else last=data.cut?'断带在剑风里晃了一下。':'纸带晃了晃，仍挂在靶上。按住 J，把气送到剑尖。';
   lesson=null;}}
  cool=Math.max(0,cool-dt);evade=Math.max(0,evade-dt);swing=Math.max(0,swing-dt);
  if(bufferedSword){bufferedSword.ttl-=dt;if(bufferedSword.ttl<=0)bufferedSword=null;else if(!cool&&!evade)attack(bufferedSword.extend,true);}
  if(chainArmed&&!cool&&!evade&&!bufferedSword&&swing===0&&enemy.phase==='approach')chainArmed=false;
  if(holding){charge+=dt;if(charge>=3)release();}if(heldAttack){charged+=dt;if(charged>=.22){edgeGlow=.25;if(fight()&&!pointDelay&&cool<=0)notes.charged=true;}if(charged>=.48){heldAttack=false;bladeInput(true);}}
  const canMove=['arrival','market','dock','duel','beast'].includes(phase),mx=canMove?(+keys.has('KeyD')-+keys.has('KeyA')):0,mz=canMove?(+keys.has('KeyW')-+keys.has('KeyS')):0;
  const m=roomMotor||(local?actor:street);const dodging=fight()&&evade>0;
  const actionMove=dodging?{x:dodgeX*3.85*dt,z:dodgeZ*3.85*dt,heading:face}:undefined;
  const movement=pointDelay&&fight()?0:swing&&fight()?.38:1;
  const camAz=fight()?(local?.97:az+.91):az;
  const st=m.update(dt,{moveX:mx*movement,moveZ:mz*movement,actionMove,sprint:keys.has('ShiftLeft'),speedScale:local?1:2},camAz);const p=pos();
  if(fight())advanceEnemy(dt);if(fight()&&!swing&&!evade)face=Math.atan2(enemy.x-p.x,enemy.z-p.z);else if(!fight()&&st.speed>.12)face=st.heading;
  if(!swing&&!evade)r.motion(phase==='breath'&&holding?'meditate-idle':st.sprinting?'Running':st.speed>.10?'Walking':'Idle');r.blend(dt);
  const ox=local?hallX:0;
  if(!fight()||bodyYaw===null)bodyYaw=face;
  else bodyYaw+=Math.atan2(Math.sin(face-bodyYaw),Math.cos(face-bodyYaw))*(1-Math.exp(-dt*(swing?29:16)));
  r.actor([p.x+ox,p.y,p.z],bodyYaw,true);sim.position(p.x,p.y,p.z);
  if(local){actors.teacher(hallX+(fight()?-3.85:-1.23),0,fight()?-4.15:-2.15,.18);actors.lin(fight()?hallX+enemy.x:hallX+2.3,0,fight()?enemy.z:-2.55,fight()?enemy.yaw:-.45,fight()?enemy:undefined);}
  if(!local){
   if(!fight())r.transit(clock,p);
   const bank=phase==='ledger'?backdrop:phase;
   if(bank==='market'&&(data.metPassenger||data.dock!=='done')&&(!data.delivered||clock-passengerDeparture<4)){
    const step=data.delivered?(clock-passengerDeparture)*1.25:0;
    actors.passenger(114.8+step,height(114.8+step,-190.5)??p.y,-190.5,data.delivered?Math.PI/2:.8);
   }
   else actors.passenger(0,-900,0);
   if(['dock','brief','beast','rescue','inspection','safe','retry'].includes(bank)){
    const out=bank==='inspection'?Math.min(1,age/1.7):bank==='safe'?1:0;
    const staffX=129.2-out*1.3,staffZ=167.6-out*2.3;
    actors.staff(staffX,dockFloor,staffZ,bank==='safe'?.3:Math.PI);
    const tending=['brief','beast','rescue','inspection','safe'].includes(bank);
    actors.lin(tending?128.9:125.8,dockFloor,tending?165.9:162,tending?.15:.48);
    const turnsAway=bank==='brief'?Math.min(1,age/1.7):0;
    const gone=['rescue','inspection','safe'].includes(bank);
    actors.animal(bank==='beast'?enemy.x:129+turnsAway*2.1,gone?-900:p.y,bank==='beast'?enemy.z:169+turnsAway*1.35,bank==='beast'?enemy.yaw:Math.PI-turnsAway*2,bank==='beast'?enemy:undefined);
   }
  }
  if(impactTime>0){
   impactTime=Math.max(0,impactTime-dt);const u=1-impactTime/.24;
   actors.flecks.forEach((id,i)=>{const a=i*2.4,f=(1-u)*.075;
    r.pose(id,[ox+impactX+Math.cos(a)*u*.46,impactY+u*.45-u*u*.28,impactZ+Math.sin(a)*u*.46],[0,0,0,1],[f,f,f]);});
  }
  let tip;
  if(fight()||phase==='practice'){
   const movingSword=swing>0,arc=movingSword?Math.sin((1-clamp(swing/.54,0,1))*Math.PI):0;
   const reach=.55+arc*.31,bladeYaw=bodyYaw+(movingSword&&phase!=='practice'?.8-1.5*arc:0);
   tip=[p.x+ox+.20*Math.cos(face)+Math.sin(bladeYaw)*(reach*1.10+.075),p.y+1+arc*.10,p.z-.20*Math.sin(face)+Math.cos(bladeYaw)*(reach*1.10+.075),bladeYaw];
   r.pose(actors.blade,[p.x+ox+.20*Math.cos(face)+Math.sin(bladeYaw)*reach*.60,p.y+1.00+arc*.10,p.z-.20*Math.sin(face)+Math.cos(bladeYaw)*reach*.60],[0,Math.sin(bladeYaw/2),0,Math.cos(bladeYaw/2)],[.046,.046,reach]);
  }else r.pose(actors.blade,[0,-900,0],[0,0,0,1],[.01,.01,.01]);
  props.draw({phase:phase==='ledger'?backdrop:['brief','rescue','inspection'].includes(phase)?'retry':phase,clock,age:phase==='ledger'?5:age,p,charge:holding?charge:0,cut:data.cut,cutAge,tapAge,flow:phase==='practice'&&!data.cut&&!swing?1:Math.min(1,edgeGlow*8),tip,dockY:dockFloor,restored:data.dock==='done'});
  const target=new Vec(p.x+ox,p.y+1.0,p.z);if(fight()){target.x+=clamp((enemy.x-p.x)*.43,-1.6,1.6);target.z+=clamp((enemy.z-p.z)*.43,-1.6,1.6);}let offset=local?4.35:phase==='beast'?4.9:3.65;
  if(fight()){
   const span=Math.hypot(enemy.x-p.x,enemy.z-p.z);
   const wanted=clamp((local?3.75:4.10)+span*.29,4.12,7.1)*Math.max(1,1.1/(innerWidth/innerHeight));
   if(!frameTarget){frameTarget=target.clone();frameDistance=wanted;}
   frameTarget.addScaledVector(target.clone().sub(frameTarget),1-Math.exp(-dt*8));
   frameDistance+=(wanted-frameDistance)*(1-Math.exp(-dt*3.4));target.copy(frameTarget);offset=frameDistance;
  }
  let eye=target.clone().add(new Vec(Math.sin(camAz)*offset,local?1.85:phase==='beast'?2.45:1.14,Math.cos(camAz)*offset));if(!local&&phase!=='beast'){const scale=clearStreetBoom(target,eye);eye=target.clone().addScaledVector(eye.clone().sub(target),Math.max(.18,scale));}
  if(phase==='practice'){
   target.set(hallX-.08,.99,.86);eye.set(hallX-2.05,1.83,2.22);
  }else if(['brief','rescue','inspection'].includes(phase)){
   target.set(128.8,dockFloor+.95,166.6);
   eye.set(124.4,dockFloor+2.55,171.2);
  }else if(phase==='safe'||phase==='ledger'&&backdrop==='safe'){
   const t=phase==='ledger'?1:Math.min(1,age/4.2);
   target.set(128-3*t-5*t*t,-.68,180+4*t*t);eye.set(131-4*t,2.60,189+3*t);
  }
  if(contactCue&&fight()){
   const cue=contactCue;cue.time-=dt;
   const forward=target.clone().sub(eye).normalize(),cy=Math.cos(camAz),sy=Math.sin(camAz);
   const x=ox+cue.x-eye.x,y=cue.y-eye.y,z=cue.z-eye.z,depth=x*forward.x+y*forward.y+z*forward.z;
   const focal=innerHeight*.5/Math.tan(Math.PI/6);
   hitLabel.hidden=depth<=.1||cue.time<=0;hitLabel.dataset.tone=cue.tone;hitLabel.textContent=cue.text;
   if(!hitLabel.hidden){hitLabel.style.left=(innerWidth*.5+(cy*x-sy*z)*focal/depth)+'px';hitLabel.style.top=(innerHeight*.5-(Math.hypot(forward.x,forward.z)*y+forward.y*(sy*x+cy*z))*focal/depth-12*(1-cue.time/.46))+'px';}
   if(cue.time<=0)contactCue=null;
  }else hitLabel.hidden=true;
  const d=eye.clone().sub(target);r.camera(eye.toArray(),cameraQ(Math.atan2(d.x,d.z),Math.atan2(d.y,Math.hypot(d.x,d.z))),innerWidth/innerHeight);update();return true;
 }
 return {open,active:()=>!!phase,key,tick,blur:stopInput,inspect:()=>({phase,instance:fight()?phase:null,landedChains,evadeRemaining:evade,film,at:phase&&phase!=='film'?pos().toArray():null,range:fight()?Math.hypot(pos().x-enemy.x,pos().z-enemy.z):null,ai:enemy.phase,tell:enemy.duration?enemy.time/enemy.duration:0,impacts,avoided,counters,notes:{...notes},score:[...score],hp,hitCount,charge,goal:['arrival','market','dock'].includes(phase)?distance():null,...data,errand:ferryErrand(data),shards:Number(data.market==='done')}),dispose(){port.cancel();video.pause();video.removeAttribute('src');video.load();root.remove();}};
}
