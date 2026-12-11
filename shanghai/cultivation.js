import {renderFieldGuide} from './field-guide.js';
import {transferredEntrances} from './transferred/host.js';
import {atDesk,goldenTraits,quickItem,realmTraits as TRAITS,safeStudy} from './field-guide-rules.js';
import {riftById} from './secret-realms.js';
import {renderTechniques,renderInventory} from './cultivation-folios.js';
import {SCREEN_ASPECT} from './landscape.js';
import {movementAxes} from './gamepad.js';
import {bindCorners,renderProfile} from './journey-hud.js';
import {FIELD_SITES,SITES,routeSite} from './city-cultivation.js';
import {goldenPrompt,goldenPanel,refinedChoice,renderCultivationPlan} from './golden-interface.js';
import {BRANCHES,BREAKTHROUGHS,EXPEDITIONS,areaOpenStage,ROUTE_TITLES} from './golden-route.js';
import {cultivationAudio} from './cultivation-audio.js';
import {realmCastFx} from './realm-cast-fx.js';
import {enemyFigure} from './cultivation-figures.js';
import {actionClip,hasPracticePost,postZ,practiceContact,swordRenderer} from './cultivation-sword.js';
import {combatFeedback} from './cultivation-combat-feedback.js';
import './cultivation.css';
import {createStore,earlyTrainingCount,fresh,SAVE_KEY,quest,stats,STAGES,NAMES,MATERIALS,ready} from './cultivation-state.js';
import {createBattle,approachOpponent} from './cultivation-battle.js';
import {PLACES} from './cultivation-set.js';
import {figure} from './prologue-set.js';
import {bindControl,createCultivationHud,setMeter,setText} from './cultivation-hud.js';
import {createPierGauge} from './pier-gauge.js';
import {canVisitTide,pierTide} from './pier-tide.js';
import {cityPracticeSchedule} from './city-opportunities.js';
import {encounterScene} from './encounter-scenes.js';
import {cargoWatch,sideGate} from './cargo-watch.js';
import {siteEncounter} from './site-encounter.js';
import {encounterBearing} from './encounter-camera.js';
import {cameraClearance} from './motor.js';
import {Vector3} from './spatial.js';
import {venueWalk} from './venue-walk.js';
import {clearStreetBoom} from './street-walls.js';
const identity=[0,0,0,1],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const visitStartDepth=5;
const TITLES=['','去七街大厦天台','试一招','现场见习','第一次修炼','选择修行门路','炼气后期','出发前','外围勘察','争取核心','筑基准备','立下道基','试用新力量','独当一面','上海篇 · 初成'];
export function cultivation({r,sim,ui,travel,cameraQ,city,residence,transferred}){
 const spellFx=realmCastFx(r);
 const pierGauge=createPierGauge(r);
 let cargoView=null;
 const parked=[0,-900,0],tiny=[.01,.01,.01];
 let visibleParts=new Set(),frameParts=new Set();
 const pose=(id,position,rotation,scale)=>{frameParts.add(id);r.pose(id,position,rotation,scale);};
 const figureRenderer={model:r.model,pose};
 const lookouts=new Map(),watchPoint={x:2.8,z:-3.8};
 let previewSave=null,previewSite=null,localIncident=null;
 function drawApproach(base){
  if(battle||cargoFloor)return;
  const data=s(),site=data.city?.site||destination(modelArea);
  if(previewSave!==data||previewSite!==site){
   previewSave=data;previewSite=site;localIncident=siteEncounter(data,site);
  }
  const id=request?.id||localIncident;
  if(!id)return;
  const foe=approachOpponent(id);
  if(!foe)return;
  const key=[foe.kind,foe.rank,foe.theme].join('/');
  if(!lookouts.has(key))lookouts.set(key,enemyFigure(figureRenderer,foe.kind,foe.theme,foe.rank));
  lookouts.get(key)(base[0]+watchPoint.x,base[1],base[2]+watchPoint.z,-.6,
   {phase:'approach',time:clock,age:clock});
 }
 const contactFx=combatFeedback(figureRenderer);
 let drawCargo=null,cargoFloor=false,cargoChoice='',cargoRelease=null;
 const atSideGate=()=>near(sideGate.x,sideGate.z,sideGate.reach);
 function closeCargoFloor(){
  if(cargoFloor)r.closeInstance();
  cargoFloor=false;cargoChoice='';cargoRelease=null;hold=0;
 }
 function openCargoFloor(){
  if(s().tasksSuspended||modelArea!=='cargo'||s().city?.site!=='cargo'||quest(s())!==3)return;
  cargoFloor=true;drawCargo??=cargoWatch(figureRenderer);
  r.region('home');r.openInstance('cargo',[0,0,0]);
 }
 function returnToQuay(){
  closeCargoFloor();r.region('street');stop();hide();
  startVisitPosition();
 }
 function finishPoses(){
  for(const id of visibleParts)if(!frameParts.has(id))r.pose(id,parked,identity,tiny);
  visibleParts.clear();
  const previous=visibleParts;visibleParts=frameParts;frameParts=previous;
 }
 let followBattle=null,followCenter=null,bodyYaw=null;
 let framing=null,schoolFramed=false;
 function frameSubjects(subjects){
  const target=encounterBearing(orbit,p,subjects);
  framing={original:framing?.original??orbit,target};
 }
 function leaveFraming(){
  if(framing)orbit=framing.original;
  framing=null;schoolFramed=false;
 }
 const graphicsKey="shanghai-pearl.graphics";
 let reducedEffects=false;
 try{reducedEffects=localStorage.getItem(graphicsKey)==="reduced";}catch{}
 if(reducedEffects)r.setReducedEffects(true);
 function toggleGraphics(){
  reducedEffects=!reducedEffects;
  r.setReducedEffects(reducedEffects);
  try{localStorage.setItem(graphicsKey,reducedEffects?"reduced":"standard");}catch{}
 }
 const sound=cultivationAudio();let aiming=false,aimPoint=null,orbit=0,tilt=0,drag=null,lastPointer=[0,0],cameraState=null,footstep=0,lastAction=null,lastDodge=false,idleTime=0,idleCommit=0;const heardPhase=new WeakMap();
 const params=new URLSearchParams(location.search),slot=params.get('cultivation-slot');
 const previewId={grid:'g-grid',rail:'g-metal',crystal:'g-crystal',crown:'g-golden',wild:'island-a'}[params.get('play')];
 const gridPreview=typeof previewId==='string';
 let storage=localStorage;
 if(gridPreview){
  const checkpoint={...fresh(),area:'station',stage:5,hp:350,mp:95,
   flags:{awake:true,duel:true,field:true,equipSpecial:true,equipHeart:true,shortcut:true,ready:true,foundation:true,divineLesson:true,chapter:true,goldenBrief:true},
   jobs:{research:true,freelance:true},contract:'sponsor',samples:['leaf','ore','dew'],wins:['boss','g-river'],trait:'chain',
   equipped:{basic:'bolt',special:'storm',heart:'guard'},learned:['bolt','storm','guard']};
  if(previewId==='island-a'){checkpoint.stage=3;checkpoint.area='island';}
  if(previewId==='g-crystal'){checkpoint.stage=6;checkpoint.area='island';checkpoint.wins.push('g-grid');checkpoint.items={tideEssence:1,coilEssence:1};}
  if(previewId==='g-golden'||previewId==='g-metal'){
   checkpoint.stage=9;checkpoint.area='tower';checkpoint.wins.push('g-grid','g-crystal','g-viaduct','g-clinic');
   checkpoint.items={danFire:1,starCopper:1,pureDew:1};
   if(previewId==='g-metal'){checkpoint.area='viaduct';delete checkpoint.items.starCopper;}
  }
  const startingStats=stats(checkpoint);checkpoint.hp=startingStats.hp;checkpoint.mp=startingStats.mp;
  const data=new Map([[SAVE_KEY,JSON.stringify(checkpoint)]]);
  storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 }
 const store=createStore(storage,SAVE_KEY+(!gridPreview&&slot?'.'+slot:''),{suspendTasks:!gridPreview,startAtEarlyQi:!gridPreview});
 let externallySuspended=false;
 let active=false,paused=false,ceremony=null,modal='',battle=null,settled=false,last='',lastSignature='',clock=0,hold=0,fx=0,actionTime=0;
 let p={x:0,z:4,yaw:Math.PI},keys=new Set(),figures=null,tells=[],projectiles=[],teacher,crew=[],gate,barrierLight,drawSword,target,ring,glow,aimLane,modelArea='',islandSite=0;
 let venue=null;
 let lessonSwing=null,postHit=null,queuedStep=false;
 const {root,stick,setCombat}=createCultivationHud(key,code=>{
  if(code==='KeyQ'){aiming=false;aimPoint=null;}
  key(code,false);
 });
 (document.getElementById('game-ui')||document.body).append(root);
 const $=selector=>root.querySelector(selector);
 const updateCorners=bindCorners(root);
 const combatLockedButtons=root.querySelectorAll('.nav [data-action=explore],.nav [data-action=bag],.nav [data-action=skills],.hud-chart');
 const finePointer=matchMedia('(hover:hover) and (pointer:fine)');
 const hud={
  interact:$('.touch-interact'),interactName:$('.touch-interact span'),interactHint:$('.touch-interact small'),
  notice:$('.notice'),enemy:$('.enemy'),progress:$('.rift-progress'),title:$('.title'),plainTitle:$('.task-title-only'),toggle:$('.task-toggle'),body:$('.journey-card p'),plan:$('.plan-link'),shift:$('.shift-message'),
  choices:$('.choices'),modal:$('.modal'),hold:$('.hold'),holdBar:$('.hold i')
 };
 let nextHudUpdate=0,dialogOpener=null,noticeUntil=0;
 let shiftMessage=null,guideTab='tasks',guideFeedback='';
 let aimTouch=null;
 const outdoor=id=>!['school','home','dojo','lab'].includes(id);
 const s=()=>store.data,near=(x=modelArea==='home'?-3.1:0,z=modelArea==='home'?-2.23:-3,range=2)=>Math.hypot(p.x-x,p.z-z)<=range;
 function commit(type,id,extra={}){
  try{
   const before=s();store.apply({type,id,...extra});
   if(!before.tasksSuspended&&before.flags.field&&['meditate','foundation','advanceRealm','break'].includes(type)){
    const oldShift=cityPracticeSchedule(before),next=cityPracticeSchedule(s());
    if(next&&!next.completed&&oldShift&&oldShift.endsAt!==next.endsAt){
     shiftMessage={text:'换班消息 · '+SITES[next.current.site].label+'正招人「'+next.current.title+'」',endsAt:next.endsAt,until:0};
    }else if(!next||next.completed){shiftMessage=null;}
   }
   if(['awake','break','foundation','sample','buy','equip','chapter'].includes(type))sound.play(type==='foundation'?'break':type);
   lastSignature='';return true;
  }catch(e){last=e.message;lastSignature='';return false;}
 }
 function note(t){last=t;lastSignature='';}
 function atCargoFork(d){
  return !cargoFloor&&!battle&&modelArea==='cargo'&&d.city?.site==='cargo'&&d.stage===1&&canVisitTide(d);
 }
 function pierBroadcast(low){
  return low?'七街水站广播：“低潮到了，水尺下边两道青灯都亮了。”':'七街水站广播：“水位还高，水尺上只亮着顶灯。”';
 }
 function leaveCargoView(){
  if(!cargoView)return;
  pierGauge.hide();
  orbit=cargoView.orbit;tilt=cargoView.tilt;
  if(last===pierBroadcast(cargoView.low))note('');
  cargoView=null;
 }
 function showCargoGauge(wx,wz){
  const stop=city.stops.westpier,low=pierTide(s().hours).low;
  if(!cargoView){
   // The safety line and the reload spawn lie on opposite sides of the quay fixtures.
   const atLine=near();
   cargoView={orbit,tilt,low:null,atLine};
   orbit=Math.atan2(wx-stop.x,wz-stop.z)+(atLine?-.35:.22);
   tilt=-.12;
  }
  if(cargoView.low!==low){
   pierGauge.show(stop,low);
   cargoView.low=low;
   note(pierBroadcast(low));
  }
 }
 function stop(){battle?.clearInput();keys.clear();stick.reset();hold=0;aiming=false;aimPoint=null;drag=null;aimTouch=null;}
 function prep(){
  if(figures)return;
  figures=Array.from({length:4},()=>({}));drawSword=swordRenderer(figureRenderer,{showHandWeapon:!transferred?.available});
  ring=r.model('ring','#80c9c7',true);glow=r.model('ring','#e5c088',true);aimLane=r.model('cube','#8bbab9',true);
  tells=Array.from({length:4},()=>[]);projectiles=Array.from({length:6},()=>[]);
 }
 function hide(){
  leaveCargoView();
  lessonSwing=postHit=null;queuedStep=false;actionTime=0;
  spellFx.clear();
  for(const id of visibleParts)r.pose(id,parked,identity,tiny);
  visibleParts.clear();frameParts.clear();
 }
 function destination(next){return routeSite(next,quest(s()),s());}
 function locked(id){if(s().tasksSuspended)return '';if(id==='island'&&!s().contract)return '签订调查合同后开放';const min=areaOpenStage(id);if(min&&(!s().flags.goldenBrief||s().stage<min))return '调查资格开放后进入';return '';}
 function streetTo(id,options){
  if(battle||ceremony)return;
  leaveFraming();
  closeCargoFloor();
  active=false;modal='';paused=false;stop();root.hidden=true;ui.hidden=false;hide();city.show(id,options);
 }
 function area(next,site){if(locked(next)){note(locked(next));return;}streetTo(site||destination(next));}
 function startVisitPosition(){
  venue=null;
  if(modelArea==='home'){
   residence.motor.reset();
   const {x,z}=residence.motor.position;
   p={x,z,yaw:Math.PI};
   return;
  }
  venue=venueWalk(modelArea,city.stops[s().city?.site],islandSite,visitStartDepth);
  orbit=venue.orbit;
  p={x:0,z:visitStartDepth,yaw:venue.heading};
 }
 function restoreVenuePoint(back){
  if(!venue)return;
  const {base,motor,ground}=venue,x=base[0]+back.x,z=base[2]+back.z;
  const y=ground(x,z,motor.position.y+.36);
  if(y!==null&&motor.canOccupy(x,z,y)){
   motor.reset(back.yaw);motor.position.set(x,y,z);
   p={x:back.x,z:back.z,yaw:back.yaw};
  }
 }
 function enterSite(id){const next=SITES[id]?.area;if(!next||locked(next)||!commit('travel',next))return false;
  prep();active=true;root.hidden=false;ui.hidden=true;modal='';paused=false;modelArea=next;if(next==='island')islandSite=s().flags.shortcut?1:0;
  travel(outdoor(next)?'street':'home',{x:0,y:0,z:0});startVisitPosition();r.region(outdoor(next)?'street':'home');openCargoFloor();stop();hide();note('');renderUI();return true;}
 function open(){
  if(active)return;
  prep();active=true;root.hidden=false;ui.hidden=true;paused=false;modelArea=s().area;
  const back=s().active?.entrance;
  islandSite=back?.site??(s().flags.shortcut?1:0);
  travel(outdoor(modelArea)?'street':'home',{x:0,y:0,z:0});
  startVisitPosition();
  r.region(outdoor(modelArea)?'street':'home');
  if(s().active){
   if(back)restoreVenuePoint(back);
   commit('recover');
  }
  openCargoFloor();
  if(store.error)note(store.error);
  renderUI();
 }
 function leave(){if(battle)withdraw();if(battle)return;active=false;stop();root.hidden=true;ui.hidden=false;hide();streetTo(s().city?.site||destination(modelArea),{restore:true});}
 let request=null,entry=null,instanceLabel='',settlement='',battleBase=null,scene=null,riftExitMark=null;
 const exitZ=6.55;
 function begin(id,coop=false){
   if(battle)return;
   const site=FIELD_SITES[id];if(site&&site!==(s().city?.site||destination(modelArea))){streetTo(site);return;}
   request={id,coop};panel('entry');
 }
 function startSiteJob(site){
  const id=siteEncounter(s(),site);
  if(!id?.startsWith('job-')||!enterSite(site))return false;
  begin(id);return true;
 }
 function enterRift(id){
   const rift=riftById[id];
   if(!rift||active||!commit('enter',id))return false;
   prep();active=true;root.hidden=false;ui.hidden=true;
   modelArea='island';p={x:0,z:5,yaw:Math.PI};modal='';paused=false;
   startEncounter(id,false,rift);
   renderUI();return true;
 }
 function enterRoom(label,rift=null){
   settlement='';entry={rift,stage:s().stage,xp:s().xp,credits:s().credits,items:{...s().items},x:p.x,z:p.z,yaw:p.yaw,area:modelArea,site:islandSite};
   instanceLabel=label;
   stop();hide();
   // A classmate steps onto the same gym floor. At the dock the workers stay in view.
   if(rift){battleBase=null;r.region('home');r.openInstance(rift.room,[0,0,0]);return;}
   if(cargoFloor){battleBase=[0,0,0];return;}
   if(request?.id==='duel'||request?.id==='job-dojo'){battleBase=PLACES[modelArea].base;return;}
   battleBase=!EXPEDITIONS[request?.id]&&outdoor(modelArea)?city.battleYard(s().city?.site):null;
   if(battleBase)r.region('street');else {r.region('home');r.openInstance(modelArea,[0,0,0]);}
 }
 function confirmEntry(){
   if(!request||battle)return;
   const {id,coop}=request;
   const entrance={x:p.x,z:p.z,yaw:p.yaw,site:islandSite};
   if(!commit('enter',id,{coop,entrance})){modal='';return;}
   startEncounter(id,coop);
 }
 function startEncounter(id,coop,rift=null){
   const onboarding=rift?.id==='rift-stair'&&!s().wins.includes(id)&&s().stage===1;
   scene=rift?{title:rift.name,brief:onboarding?'裂齿兽扑击后会停下来。闪开，趁它收招时近身出剑。':'',won:'秘境已清',lost:'退出秘境'}:encounterScene(id,coop);
   enterRoom(rift?.name||EXPEDITIONS[id]?.label||(SITES[s().city?.site]?.label||PLACES[modelArea].label.split(' · ')[0])+'实战',rift);
   idleTime=idleCommit=0;battle=createBattle(s(),id,{coop});p=battle.p;
   if(cargoFloor){p.x=entry.x;p.z=entry.z;p.yaw=entry.yaw;cargoChoice='';}
   if(id==='duel'||id==='job-dojo'){
    p.x=entry.x;p.z=entry.z;p.yaw=entry.yaw;
    const partner=battle.enemies[0];partner.x=watchPoint.x;partner.z=watchPoint.z;
   }
   frameSubjects(battle.enemies);
   settled=false;modal='';request=null;last='';lastSignature='';
 }
 function withdraw(){
   if(!battle)return;
   if(!battle.training&&!settled&&!commit('finish',null,{instance:s().active?.instance,outcome:'withdrawn'}))return;
   const message=scene?.lost||'你放下练习剑，回到了试招场边。';
   resumeField();note(message);
 }
 function creditRiftDefeats(){
  const before=s(),count=battle.defeated;
  if(count===(before.active.defeated||0))return true;
  if(!commit('riftDefeats',null,{instance:before.active.instance,count}))return false;
  const promoted=s().stage>before.stage;
  if(promoted)battle.applyRealm(s());
  const gain=(promoted?stats(before).cap:0)+s().xp-before.xp;
  if(gain>0)note('修为 +'+gain+(promoted?' · '+STAGES[s().stage]:''));
  return true;
 }
 function afterBattle(){if(!battle?.outcome||settled)return;const result=battle.result();if(!commit('finish',null,{instance:s().active?.instance,...result})){paused=true;return;}const gained=Object.entries(s().items).filter(([key,count])=>count>(entry.items[key]||0)).map(([key,count])=>(NAMES[key]||key)+' × '+(count-(entry.items[key]||0)));
 if(s().credits>entry.credits)gained.push((s().credits-entry.credits)+' 信用点');
 const won=result.outcome==='won';
 settlement=(won?scene.won:scene.lost)+(gained.length?' 收到'+gained.join('、')+'。':'');
 if(entry.rift&&won){
  const promoted=s().stage>entry.stage;
  const gain=promoted?stats({...s(),stage:entry.stage}).cap-entry.xp+s().xp:s().xp-entry.xp;
  settlement=[gain>0?'修为 +'+gain:'修为已满',...gained,promoted?STAGES[s().stage]:null].filter(Boolean).join(' · ');
  p.action=null;p.dodge=0;
  riftExitMark??=[r.model('ring','#9edfc9',true),r.worldLabel('出口')];
  sound.play('found');
  if(hud.toggle.getAttribute('aria-expanded')==='false')hud.toggle.click();
 }
 if(cargoFloor&&won)cargoRelease=clock;
 settled=true;stop();note(entry.rift?settlement:won?scene.won:scene.lost);}
 function trial(){if(modelArea!=='lab'){area('lab');return;}if(!battle)enterRoom('特性试用场');const d=structuredClone(s());d.hp=stats(d).hp;d.mp=stats(d).mp;d.items={...d.items,health:3,mana:3};battle=createBattle(d,'training',{training:true});p=battle.p;settled=false;modal='';stop();note('训练资源独立。两只静态靶供剑气/雷印试用，慢速发射器练习身法。');}
 function resumeField(){
   leaveFraming();
   stop();hide();if(!cargoFloor)r.closeInstance();battleBase=null;battle=null;scene=null;settled=false;paused=false;
   const returnToRift=!!entry.rift;
   p={x:entry.x,z:entry.z,yaw:entry.yaw};islandSite=entry.site;entry=null;instanceLabel='';
   if(returnToRift){streetTo(s().city.target,{restore:true});return;}
   if(cargoFloor&&s().flags.field)returnToQuay();
   else r.region(cargoFloor?'home':outdoor(modelArea)?'street':'home');
   lastSignature='';
 }

 function pointAt(event){if(!cameraState)return;const bounds=document.getElementById('app').getBoundingClientRect();const {eye,base,pitch}=cameraState,nx=(event.clientX-bounds.left)/bounds.width*2-1,ny=1-(event.clientY-bounds.top)/bounds.height*2,t=Math.tan(Math.PI/6),cx=Math.cos(orbit),sx=Math.sin(orbit),cp=Math.cos(pitch),sp=Math.sin(pitch);const dx=-sx*cp+cx*nx*t*SCREEN_ASPECT-sx*sp*ny*t,dy=-sp+cp*ny*t,dz=-cx*cp-sx*nx*t*SCREEN_ASPECT-cx*sp*ny*t;if(dy>=-.001)return;const distance=(base[1]-eye[1])/dy,x=eye[0]+dx*distance-base[0],z=eye[2]+dz*distance-base[2],length=Math.hypot(x-p.x,z-p.z)||1;aimPoint={x:p.x+(x-p.x)*Math.min(1,8/length),z:p.z+(z-p.z)*Math.min(1,8/length)};}
 function startCamera(e){
  if(!active||externallySuspended||modal||ceremony||city.root.dataset.overlay)return;
  sound.unlock();
  if(e.pointerType==='touch'&&e.target.closest?.('[data-code=KeyQ]')&&aiming){
   aimTouch={id:e.pointerId,x:e.clientX,y:e.clientY};
   return;
  }
  if(e.target.id!=='app'||(e.button!==2&&e.pointerType!=='touch')||drag!==null)return;
  if(e.button===2&&aiming){aiming=false;aimPoint=null;note('已取消绝技');return;}
  drag=e.pointerId;lastPointer=[e.clientX,e.clientY];e.target.setPointerCapture(drag);
 }
 function moveCamera(e){
  if(!active||externallySuspended||modal||ceremony)return;
  if(aiming&&aimTouch?.id===e.pointerId){
   const dx=e.clientX-aimTouch.x,dz=e.clientY-aimTouch.y;
   const scale=Math.min(.13,8/(Math.hypot(dx,dz)||1));
   aimPoint=Math.hypot(dx,dz)<8?null:{
    x:p.x+(dx*Math.cos(orbit)+dz*Math.sin(orbit))*scale,
    z:p.z+(dz*Math.cos(orbit)-dx*Math.sin(orbit))*scale
   };
  }else if(drag===e.pointerId){
   framing=null;
   orbit-=(e.clientX-lastPointer[0])*.006;
   tilt=clamp(tilt+(e.clientY-lastPointer[1])*.003,-.2,.3);lastPointer=[e.clientX,e.clientY];
  }else if(aiming&&e.pointerType==='mouse')pointAt(e);
 }
 function endCamera(e){
  if(drag===e.pointerId)drag=null;
  if(aimTouch?.id===e.pointerId)aimTouch=null;
 }
 const pointerListeners=[['pointerdown',startCamera],['pointermove',moveCamera],['pointerup',endCamera],['pointercancel',endCamera],['lostpointercapture',endCamera],['contextmenu',e=>{if(active&&!externallySuspended)e.preventDefault();}]];
 for(const [name,fn] of pointerListeners)window.addEventListener(name,fn);
 root.addEventListener('click',()=>{sound.unlock();sound.play('confirm');});
 const buttons=[];
 function add(text,fn,primary=false,disabled=false){buttons.push({text,fn,primary,disabled});}
 function interactButton(text,fn){add(near()?text:'走近标记后互动',fn,true,!near());}
 function prompt(){buttons.length=0;const d=s(),q=quest(d),loc=modelArea;let title=TITLES[q],body='';
  const go=(place,text)=>add(text||'前往'+PLACES[place].label,()=>area(place),true);
  const onsite=(place,fn)=>{if(loc!==place)go(place);else fn();};
  if(battle?.training){title='境界特性 · 安全试用';body='右侧两靶可叠剑气与雷印。左侧发射器有 1.6 秒蓄势，命中不损失气血。退出不带走训练资源。';add('重置训练资源',trial);add('结束试用',withdraw,true);return {title,body};}
  if(battle){
   title=scene.title;
   if(entry.rift&&battle.outcome==='won'&&settled){
    const meters=Math.round(Math.hypot(p.x,p.z-exitZ));
    return {title:title+'已清',body:settlement+'\n原路返回 · 出口 '+meters+' 米'};
   }
   body=battle.outcome?settlement:battle.notice||scene.brief;
   if(battle.outcome)add(entry.rift?'返回秘境入口':'返回安全线',resumeField,true);
   else add(entry.rift?'退出秘境':'撤回安全线',withdraw);
   return {title,body};
  }
  if(d.tasksSuspended){
   if(d.stage>0&&d.stage<10&&['home','lab','school','island'].includes(loc)){
    cultivationButtons();
    if(d.stage===3&&ready(d))add('查看突破 · '+STAGES[4],()=>panel('foundation'),true);
   }
   return {title:buttons.length?'修炼':'',body:''};
  }
  if(q>=14)return goldenPrompt(d,q,{loc,near,area,streetTo,site:s().city?.site,add,begin,commit,animate,panel,cultivate:cultivationButtons,jobs:jobButtons,leave});
  switch(q){
   case 1:title='去七街大厦天台';break;
   case 2:{
    const trained=d.flags.attackLesson&&d.flags.dodgeLesson;
    title=!d.flags.attackLesson?'在木桩上试剑':!d.flags.dodgeLesson?'练一步撤身':'周岚在等你的答复';
    body=trained?'想跟同学试两招的话，我给你们记分。':'';
    onsite('school',()=>{if(trained){
     add('向周岚登记随队',()=>{if(commit('schoolSignoff'))note('周岚把你的名字写进见习册。去滨江货场找赵芷。');},true,!near(0,-3,3.5));
     add('开始护具对练',()=>begin('duel'),false,!near(0,-3,3.5));
    }});break;
   }
   case 3:
    if(!cargoFloor){title='向货场的赵芷报到';body='周岚把见习册交给你：“到码头找赵芷。先听她安排，那里还有工人在上班。”';go('cargo');break;}
    if(cargoChoice==='side'){
     title='去左侧黄灯旁拉闸';
     body=atSideGate()?'工人贴着栏杆等你。长按 E 或「开闸」约一秒半，把拦杆抬起来。'
      :'两名工人在左侧拦杆后等着。走到黄灯柱旁。还差 '+Math.ceil(Math.max(0,Math.hypot(p.x-sideGate.x,p.z-sideGate.z)-sideGate.reach))+' 米。';
     add('按住开闸',()=>{},true,!atSideGate());
     add('回赵芷身边商量',()=>{cargoChoice='';stop();});break;
    }
    title='卸货口还有两个人';body='赵芷压低声音：“那两只东西堵着卸货门。左边的黄闸能放人出来；你要能守住正门，我就带他们从正门撤。”';
    add('去侧门接应工人',()=>{cargoChoice='side';stop();},true);
    add('查看东侧卸货门',()=>begin('field'));break;
   case 4:
    body='陈岑已到炼气后期。他在筹备筑基；你也需要把借来的灵气变成自己的修为。';
    if(!['home','school','lab'].includes(loc))go('home');else cultivationButtons();
    if(cargoFloor){
     title='两名工人已经脱险';body='赵芷点过人，把见习补贴转给你。工人正往警戒线外走，今天可以收工了。';
     add('跟工人回到警戒线',returnToQuay);
    }else if(atCargoFork(d)){
     body='回七街里打坐，修为满 100 后就能突破到炼气中期。';
     add('走上街道 · 沿江步行',()=>streetTo('cargo',{facePier:true}));
    }
    break;
   case 5:body=`入门历练 ${earlyTrainingCount(d)}/2。先做一类委托学心法，再选另一类委托或一种炼气期城市机缘。${d.flags.equipSpecial?'绝技已装配':'请装备绝技'}，${d.flags.equipHeart?'心法已装配':'请装备学到的心法'}。`;jobButtons();add('查看与装备功法',()=>panel('skills'));break;
   case 6:body='中期修为圆满后，用一枚通脉丹突破后期。材料够了再出发，不急于冒险。';if(!d.items.meridian){if(loc==='lab')add('购买通脉丹 · 100',()=>commit('buy','meridian'),true);else go('lab');}else cultivationButtons();break;
   case 7:body='旧工业岛仍属上海。先确认回程设备与采样方法，再选择本次调查合同。';onsite('cargo',()=>{if(!d.flags.sampling)interactButton('练习采样与返程设备',()=>animate('采样与回程设备检查',2,()=>commit('lesson','sampling')));else{add('研究站资助 · 药品各 2 / 免费制丹',()=>{if(commit('contract','sponsor'))area('island');},true);add('独立调查 · 报告报酬 240 / 制丹 240',()=>{if(commit('contract','independent'))area('island');});}});break;
   case 8:{
    const hasWaterSample=d.contract&&d.city?.proofs?.dew&&!d.samples.includes('dew')&&!d.items.dew&&!d.city.made?.dew;
    body=hasWaterSample
    ?'水样已有编号，直接去西南岸冷库，花两小时制备凝露。其余辅材可在营地采集，也可到鱼行、粮仓领单。'
    :'可在营地战斗采样，也可到鱼行、粮仓、水位站领单，再去冷库或港口取样。接驳地图可查看办理地点。';onsite('island',()=>{
    let id=!d.samples.includes('leaf')?(d.wins.includes('island-a')?'leaf':'island-a'):!d.samples.includes('ore')?(!d.wins.includes('island-b')?'island-b':d.wins.includes('facility-a')?'ore':'facility-a'):!d.samples.includes('dew')?(d.wins.includes('facility-b')?'dew':'facility-b'):'shortcut';
    const labels={'island-a':'清除灵植点','island-b':'清除设施入口','facility-a':'进入矿物设备区','facility-b':'清除水样设备区',leaf:'采集灵化薄叶',ore:'采集灵化矿片',dew:'采集凝露',shortcut:'打开营地捷径'};
    interactButton(labels[id],()=>id==='shortcut'?commit('shortcut'):['leaf','ore','dew'].includes(id)?animate('采样中',2,()=>commit('sample',id)):begin(id));
   });
    if(hasWaterSample)add('带水样去西南岸冷库',()=>streetTo('cold'));
    if(d.contract&&!d.wins.includes('boss')&&d.city?.site==='island'&&loc==='island'){
     body+=' 核心守兽也可先试战，建议先备料补药。撤退可再来。独战胜得核心和 400 信用点，雇陈岑胜得核心和 200。';
     add('先试战核心 · 独战',()=>begin('boss'),false,!near());
     add('先试战核心 · 陈岑协战',()=>begin('boss',true),false,!near());
    }
    break;
   }
   case 9:body='陈岑：“它直扑后会回身，第二阶段小心连扑。我已有自己的核心，眼下缺制备费。你要我协战，胜利报酬里付我 200，核心归你。”';onsite('island',()=>{add('独自争取核心',()=>begin('boss'),true,!near());add('雇陈岑协战 · 胜利后支付 200',()=>begin('boss',true),false,!near());});break;
   case 10:body='核心已取得。交回调查数据，制备筑基丹，再把炼气后期修到圆满。';if(!d.flags.report||!d.flags.pill)onsite('lab',()=>{if(!d.flags.report)interactButton('交回调查报告',()=>commit('report'));else interactButton('制备筑基丹'+(d.contract==='sponsor'?' · 资助免费':' · 240 信用点'),()=>commit('pill'));});else if(d.xp<300)cultivationButtons();else add('核对并确认筑基准备',()=>commit('ready'),true);break;
   case 11:body='许宁：“五份材料齐全。标准方案在监护下可以稳定完成，凝聚与稳定共六小时。确认后材料消耗，不再收取费用。”';onsite('lab',()=>interactButton('查看并确认正式筑基',()=>panel('foundation')));break;
   case 12:body=!d.trait?'气海已经成形。选一项境界特性，安全处可以重新选择。':'走近测试桩，施展震灵。然后去货场，以自己的力量处理下一次异变。';onsite('lab',()=>{add('选择境界特性',()=>panel('traits'),true);if(d.trait)add('进入特性试用场',trial);});break;
   case 13:body=d.wins.includes('final')?'作业区已清理，向赵芷交付记录，让调查队进场。':'赵芷：“另一侧作业区还有两组异变。现在交给你独立处理，报酬 240。别因为晋升就忽略它们的起手。”';onsite('cargo',()=>interactButton(d.wins.includes('final')?'交付清场记录 · 240 信用点':'开始独立清场',()=>d.wins.includes('final')?commit('chapter'):begin('final')));break;
   default:body='第一次筑基已经完成。作业区恢复通行，调查队重新进驻。可以继续练习、配招与已有委托；本章修炼上限为筑基前期。';add('查看成长记录',()=>panel('bag'),true);add('继续本地委托',()=>panel('jobs'));add('回到上海自由漫游',leave);break;
  }
  return {title,body};
 }
 function cultivationButtons(){const d=s();if(!['home','school','lab','island'].includes(modelArea)){add('回住处修炼',()=>area('home'),true);return;}if(!d.tasksSuspended&&modelArea==='island'&&!d.samples.length){add('返回学校静室',()=>area('school'),true);return;}
  if(d.stage>=10){note('本次开放至金丹前期');return;}
  if(d.xp<stats(d).cap)add('打坐至当前瓶颈',meditateToCap,true);
  else if(d.stage>=4)add('查看突破 · '+STAGES[BREAKTHROUGHS[d.stage].to],()=>panel('realm'),true);
  else if(d.stage<3){
   if(d.tasksSuspended&&d.stage===2&&!d.items.meridian){
    if(modelArea==='lab')add('购买通脉丹 · 100',()=>commit('buy','meridian'),true);
   }else add('确认突破至'+STAGES[d.stage+1],()=>{if(commit('break'))animate('气息贯通 · '+STAGES[s().stage],4);},true);
  }
 }
 function meditateToCap(){
  const d=s(),advanced=modelArea==='lab'&&!!d.jobs.research||modelArea==='island'&&d.samples.length>0;
  animate('引气 · 修炼',6,()=>commit('meditate',null,{hours:'cap',advanced}));
 }
 function jobButtons(){const d=s(),job=d.flags.accepted;if(job){if(d.flags['jobwin:'+job])add('交付'+{research:'研究站样本',dojo:'武馆检验',freelance:'民间清场'}[job],()=>commit('job',job),true);else{const place={research:'cargo',dojo:'dojo',freelance:'cargo'}[job];if(modelArea!==place)add('前往委托地点',()=>area(place),true);else interactButton('开始本次委托',()=>begin('job-'+job));}return;}
  for(const [id,label] of [['research','研究站样本'],['dojo','武馆检验'],['freelance','民间清场']])add(label+(d.jobs[id]?' · 重复':' · 首次 160'),()=>commit('accept',id),!d.jobs[id],d.daily[id]===Math.floor(d.hours/24));
 }
 function animate(label,seconds,finish){stop();ceremony={label,seconds,left:seconds,finish};$('.ceremony').hidden=false;renderCeremony();}
 function renderCeremony(){const c=ceremony;if(!c)return;const phase=c.left/c.seconds>.66?'引气：稳定经脉中的灵气':c.left/c.seconds>.33?'凝聚：气海形成，力量收束':'稳定：道基初成，新的力量已掌握';$('.ceremony').innerHTML=`<small>诸天万界系统 · 状态记录</small><h2>${c.label}</h2><p>${c.label.includes('筑基')?phase+'。旧功法与修炼成果全部保留。':'稳住呼吸，让灵气沿经脉运行。'}</p><div class="hold"><i style="width:${100*(1-c.left/c.seconds)}%"></i></div><button>收束并继续</button>`;$('.ceremony button').onclick=finishAnimation;}
 function finishAnimation(){if(!ceremony)return;const fn=ceremony.finish;ceremony=null;$('.ceremony').hidden=true;fn?.();lastSignature='';}
 function openGuide(tab='tasks'){
  guideTab=tab;guideFeedback='';panel('guide');
 }
 function guideTrack(id){
  if(commit('trackPlace',id)){closePanel();return true;}
  return false;
 }
 function renderGuide(box,d){
  const canMeditate=(d.tasksSuspended?d.stage>0:d.flags.duel)&&['home','lab','school','island'].includes(modelArea)&&
   (d.tasksSuspended||modelArea!=='island'||d.samples.length>0);
  renderFieldGuide(box,guideTab,{d,title:ROUTE_TITLES[quest(d)]||TITLES[quest(d)],feedback:guideFeedback,
   open:openGuide,track:guideTrack,plan:()=>panel(d.flags.field?'plan':'route'),
   meditate:canMeditate?()=>{closePanel();meditateToCap();}:null,traits:TRAITS,golden:goldenTraits,
   scan:d.stage>0?()=>{closePanel();explore();}:null,
   at:ids=>atDesk(d,ids)&&near(),apply(type,id,extra){
    guideFeedback=commit(type,id,extra)?'已完成':last;
    renderPanel();hud.modal.focus({preventScroll:true});renderUI();
   }
  });
 }
 function panel(kind){
  if(s().tasksSuspended&&['plan','route','jobs'].includes(kind)){kind='guide';guideTab='realm';}
  if(kind==='plan'&&(!active||!s().flags.field||battle||ceremony))return;
  if(battle&&kind!=='pause'&&kind!=='profile'){note('战斗中不能换装或接驳');return;}
  if(!modal)dialogOpener=document.activeElement;
  stop();modal=kind;paused=kind==='pause'||!!battle;
  renderPanel();renderUI();hud.modal.focus({preventScroll:true});
 }
 function closePanel(){
  if(modal==='entry')request=null;
  modal='';paused=false;renderUI();
  if(dialogOpener instanceof HTMLElement&&dialogOpener!==document.body&&!dialogOpener.closest('[hidden]'))dialogOpener.focus({preventScroll:true});
  dialogOpener=null;
 }
 function modalButton(text,fn,target=hud.modal){const b=document.createElement('button');b.textContent=text;b.onclick=()=>{fn();if(modal){renderPanel();hud.modal.focus({preventScroll:true});}lastSignature='';renderUI();};target.append(b);return b;}
 function renderPanel(){const d=s(),box=$('.modal');box.hidden=!modal;if(!modal)return;const selected=box.dataset.page===modal?box.querySelector('.collection-grid [aria-pressed=true]')?.dataset.entry:null;box.replaceChildren();const h=document.createElement('h2');h.id='cultivation-dialog-title';h.textContent={profile:'人物属性',map:'已知地点 · 免费接驳',skills:'功法与配招',bag:'修行记录与背包',traits:'境界特性 · 安全处可重配',foundation:'第一次筑基 · 消耗与结果',pause:'已暂停',route:'修炼路线 · 炼气至金丹',realm:'境界突破 · 消耗与成长',goldenTraits:'本命道印 · 安全处可重配',jobs:'本地资源委托'}[modal]??(guideTab==='tasks'?'任务':'修行手册');box.append(h);
  const header=document.createElement('header');
  header.className='sheet-heading';box.append(header);
  const closeButton=modalButton('关闭',closePanel);
  closeButton.className='dialog-close';header.append(h,closeButton);
  box.dataset.page=modal;
  if(modal==='guide')renderGuide(box,d);
  if(modal==='profile')renderProfile(box,d,battle?.p||d);
  if(modal==='plan'){
   h.textContent='修行打算';
   const current=prompt(), choices=buttons.filter(b=>b.primary);
   const canMeditate=['home','lab','school'].includes(modelArea)||modelArea==='island'&&d.samples.length>0;
   renderCultivationPlan(d,{box,button:modalButton,go:streetTo,
    meditate:canMeditate?()=>{closePanel();meditateToCap();}:null,
    continueLabel:'继续 · '+(choices.length===1&&!choices[0].disabled?choices[0].text:current.title),
    continueAction:()=>{
     closePanel();
     if(choices.length===1&&!choices[0].disabled){choices[0].fn();return;}
     const toggle=$('.task-toggle');
     if(toggle.getAttribute('aria-expanded')==='false')toggle.click();
     hud.choices.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    }
   });
  }
  if(modal==='entry'&&request){
    const offer=encounterScene(request.id,request.coop);
    h.textContent=offer.title;
    const info=document.createElement('p');info.textContent=offer.brief;box.append(info);
    const action=modalButton(offer.action,confirmEntry);
    action.className='primary';action.dataset.encounterAction='commit';
  }
  goldenPanel(modal,d,{box,button:modalButton,commit,animate,close:()=>{modal='';paused=false;},area,plan:()=>panel('plan')});
  if(modal==='map'){
   modalButton('打开上海全城线路',()=>{
      modal='';paused=false;
      city.previewMap(streetTo,()=>panel('map'),s().city?.site||destination(modelArea));
    });
   const p=document.createElement('p');p.textContent=city.materials(d);box.append(p);
  }
  if(modal==='map')for(const [id,place] of Object.entries(PLACES)){const b=modalButton(place.label,()=>{area(id);modal='';paused=false;});b.disabled=!!battle||!!locked(id);}
  if(modal==='skills'){
   const book=renderTechniques(box,s,id=>commit('equip',id),selected,{canStudy:()=>safeStudy(s()),commit,error:()=>last});
   const tools=document.createElement('div');tools.className='folio-tools';
   if(d.flags.returningBlade||d.flags.weaknessRead){
    const p=document.createElement('p');p.textContent=BRANCHES[d.branch].effect+(d.flags.returningBlade&&d.stage>=7?' 凝晶后命中回灵六点。':'')+(d.coreForm?' 已成'+d.coreForm+'。':'');tools.append(p);
   }
   const toolButton=(label,fn)=>modalButton(label,fn,tools);
   if(d.flags.field&&!d.learned.includes('storm'))toolButton('领取雷系入门两法',()=>commit('claimLightning'));
   if(d.stage>=4){
    if(d.stage===10)toolButton('调整本命道印',()=>{modal='goldenTraits';});
    toolButton('调整境界特性',()=>{modal='traits';});toolButton('进入特性试用场',trial);
   }
   if(tools.childElementCount)book.after(tools);
  }
  if(modal==='traits')for(const [id,[name,desc]] of Object.entries(TRAITS)){const t=document.createElement('p');t.textContent=desc;box.append(t);modalButton((d.trait===id?'✓ ':'')+name,()=>{commit('trait',id);modal='';});}
  if(modal==='bag'){
   const book=renderInventory(box,d,selected,(slot,id)=>commit('setQuickItem',id,{slot})),tools=document.createElement('div');tools.className='folio-tools';
   const toolButton=(label,fn)=>modalButton(label,fn,tools);
   if(store.error)toolButton('恢复上一份完整备份',()=>{try{store.restore();note('已恢复备份，损坏原档已另存');}catch(e){note(e.message);}});
   const log=document.createElement('p');
   log.textContent=`实战 ${d.metrics.encounters.length} 次 · 最近：`+d.metrics.encounters.slice(-4).map(e=>`${({duel:'护具对练',field:'货场见习','job-research':'样本委托','job-dojo':'武馆检验','job-freelance':'清场委托','island-a':'灵植点','island-b':'设施入口','facility-a':'矿物设备区','facility-b':'水样设备区',boss:'核心首领',final:'独立清场'})[e.id]||'实战'} ${e.seconds} 秒 ${({won:'完成',lost:'救援返程',withdrawn:'主动撤退'})[e.outcome]||'已结束'}`).join(' / ');
   if(d.metrics.encounters.length)tools.append(log);
   if(modelArea==='lab'){
    for(const [id,price] of [['health',30],['mana',30],['meridian',100]])toolButton('购买'+NAMES[id]+' · '+price,()=>commit('buy',id));
   }else toolButton('去研究站购买补给',()=>{area('lab');modal='bag';});
   if(!battle){
    toolButton('免费休息 · 2 小时',()=>commit('rest'));
    if(d.tasksSuspended){if(d.stage>0)toolButton('领取基础补给',()=>commit('supply'));}
    else if(modelArea==='school')toolButton('周岚 · 基础教学补给',()=>commit('supply'));
    else toolButton('返回学校领取基础补给',()=>area('school'));
   }
   if(d.flags.foundation){
    const used=document.createElement('p');used.textContent='已用于本次筑基：'+(d.consumed||MATERIALS).map(k=>NAMES[k]).join('、');tools.append(used);
    toolButton('回看筑基演出',()=>{modal='';animate('筑基前期 · 气海初成',20);});
   }
   toolButton('导出当前存档',exportSave);book.after(tools);
  }
  if(modal==='foundation'){
   const p=document.createElement('p'),before=stats(d),after=stats({...d,stage:4});
   p.textContent='每项消耗一份：'+MATERIALS.map(k=>NAMES[k]).join('、')+`。普通筑基用 6 小时，信用点 0。气血上限 ${before.hp} → ${after.hp}，灵力上限 ${before.mp} → ${after.mp}，攻击 ${before.atk} → ${after.atk}，防御 ${before.def} → ${after.def}。`;box.append(p);
   const confirm=(refined=false)=>{if(commit('foundation',null,{refined})){modal='';animate('筑基前期 · 气海初成',20);}};
   const button=modalButton('确认筑基',()=>confirm());button.className='primary';
   if(d.tasksSuspended)button.disabled=!ready(d);
   else refinedChoice(d,{box,button:modalButton,ready:d.flags.ready,confirm:()=>confirm(true),plan:()=>panel('plan')});
  }
  if(modal==='jobs'){buttons.length=0;jobButtons();for(const b of buttons){modalButton(b.text,()=>{modal='';b.fn();}).disabled=b.disabled;}}
  if(modal==='pause'){
    if(!battle){
     for(const [id,name] of [['skills','功法'],['bag','背包'],['route','修炼路线'],['guide','修行手册']]){
      if(d.tasksSuspended&&id==='route')continue;
      modalButton(name,()=>id==='guide'&&d.tasksSuspended?openGuide('realm'):panel(id)).className='menu-tile';
     }
     modalButton('走上街道',()=>streetTo(s().city?.site||destination(modelArea),{restore:true})).className='menu-tile';
     if(transferred?.available)buildTransferMenu((title,action)=>{const b=modalButton(title,action);b.className='menu-tile';return b;});
    }
    modalButton('画质 · '+(reducedEffects?'流畅':'标准'),toggleGraphics);
    modalButton(sound.muted?'开启音效':'关闭音效',()=>sound.toggle());modalButton('继续游戏',closePanel).className='primary resume';modalButton('导出存档',exportSave);modalButton('导入修行存档',chooseSave);if(battle&&!(entry?.rift&&battle.outcome==='won'))modalButton('退出到上海漫游',()=>{modal='';paused=false;leave();});}
 }
 function chooseSave(){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.onchange=async()=>{const file=input.files?.[0];if(!file)return;
   try{if(file.size>12*1024*1024)throw Error('存档文件过大');const text=await file.text();
    const box=$('.modal');box.replaceChildren();const p=document.createElement('p');p.textContent='载入「'+file.name+'」并接续该角色？当前角色会保留一份本地备份。';box.append(p);
    modalButton('确认载入此角色',()=>{try{store.importSave(text);location.reload();}catch(e){note(e.message);modal='';paused=false;}});
    modalButton('取消导入',()=>panel('pause'));
   }catch(e){note(e.message);modal='';paused=false;}
  };input.click();
 }
 function exportSave(){const blob=new Blob([store.export()],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='上海篇修行存档.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function explore(){
  if(battle||ceremony)return;
  const site=city.stops[s().city?.site]||city.stops[destination(modelArea)];
  if(!site)return;
  if(!cameraState)return;
  const feet=cameraState.feet;
  if(city.explore({site:site.id,x:feet[0],z:feet[2],origin:feet,back:()=>{paused=false;}})){
   stop();paused=true;
  }
 }
 root.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{
  const page=b.dataset.action;
  if(page==='explore')explore();
  else if(['tasks','inbox','realm'].includes(page))openGuide(page);
  else panel(page);
 });
 function primary(){
  if(modal||ceremony)return;
  prompt();
  const available=buttons.filter(b=>!b.disabled);
  if(available.length>1){
   const toggle=$('.task-toggle');
   if(toggle.getAttribute('aria-expanded')==='false')toggle.click();
   hud.choices.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }else available[0]?.fn();
 }
 function key(code,down,repeat=false){if(!active||externallySuspended)return false;if(down)sound.unlock();if(!down)keys.delete(code);if(code==='Escape'&&down&&!repeat){if(modal)closePanel();else panel('pause');return true;}if(modal||ceremony)return true;if(code==='KeyQ'&&battle&&!battle.outcome){if(down&&!repeat){aiming=true;aimPoint=null;note('拖动瞄准，松开施放。轻点可自动索敌。');}else if(!down&&aiming){aiming=false;battle.command('special',{},aimPoint);aimPoint=null;}return true;}if(down)keys.add(code);if(down&&!repeat){
  const guideKey={KeyL:'tasks',KeyH:'inbox',KeyN:'events',KeyO:'craft'}[code];
  if(guideKey){openGuide(guideKey);return true;}
  const panelKey={KeyC:'skills',KeyX:'skills',KeyI:'profile',KeyB:'bag',KeyM:'map'}[code];
   if(panelKey){panel(panelKey);return true;}
  if(battle&&!battle.outcome){const type={KeyJ:'basic',KeyQ:'special',KeyK:'dodge',KeyR:'divine'}[code]??(/^Digit[1-5]$/.test(code)?quickItem(s(),Number(code.at(-1))-1):null);if(type)battle.command(type,movement());}
  else if(code==='KeyE'&&cargoChoice!=='side')primary();
  else if(!battle&&code==='KeyJ'&&s().stage>0&&!lessonSwing){
   if(hasPracticePost(modelArea)&&near(0,postZ,2.5))p.yaw=Math.atan2(-p.x,postZ-p.z);
   lessonSwing={type:'sword',at:.11,end:.39,yaw:p.yaw,time:0,done:false};
   const [clip,speed]=actionClip(lessonSwing);r.motion(clip,true,speed);
   actionTime=lessonSwing.end;sound.play('sword');
  }
  else if(!battle&&code==='KeyK'&&s().stage>0){
   commit('lesson','dodgeLesson');
   if(lessonSwing&&!lessonSwing.done)queuedStep=true;else practiceStep();
  }
  else if(!battle&&code==='KeyR'&&s().stage>=4&&hasPracticePost(modelArea)&&near(0,postZ,3)){lessonSwing=null;queuedStep=false;r.motion('skill-3',true,1.4);actionTime=1.2;fx=1.2;commit('lesson','divineLesson');note('震灵命中 · 新力量已掌握');}
 }return true;}
 function practiceStep(){
  lessonSwing=null;queuedStep=false;sound.play('dodge');r.motion('dodge-back',true,1.5);
  actionTime=.4;
  const dir=movement(),n=Math.hypot(dir.x,dir.z);
  const dx=n?dir.x/n:-Math.sin(p.yaw),dz=n?dir.z/n:-Math.cos(p.yaw);
  if(modelArea==='home'){
   moveInResidence(0,{actionMove:{x:1.5*dx,z:1.5*dz,heading:p.yaw}});
   return;
  }
  if(venue&&!cargoFloor){
   moveInVenue(0,{actionMove:{x:1.5*dx,z:1.5*dz,heading:p.yaw}});
   return;
  }
  p.x=clamp(p.x+1.5*dx,-9,9);p.z=clamp(p.z+1.5*dz,-4.55,8.5);
 }
 function advanceLesson(dt){
  if(!lessonSwing)return;
  const swing=lessonSwing;swing.time+=dt;
  if(!swing.done&&swing.time>=swing.at){
   swing.done=true;
   if(practiceContact(modelArea,p,swing.yaw)){
    postHit={at:clock,x:-.18*Math.sin(swing.yaw),z:postZ-.18*Math.cos(swing.yaw),height:1.01,color:'#f2ce91',yaw:swing.yaw};
    if(!s().flags.attackLesson)commit('lesson','attackLesson');note('剑锋命中训练桩');
   }
  }
  if(queuedStep&&swing.time>=swing.at+.06)practiceStep();
  else if(swing.time>=swing.end)lessonSwing=null;
 }
 hud.modal.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  const focusable=[...hud.modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[href]')];
  const first=focusable[0],last=focusable.at(-1);
  if(!first){event.preventDefault();return;}
  if(event.shiftKey&&(document.activeElement===first||document.activeElement===hud.modal)){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===hud.modal)){event.preventDefault();first.focus();}
 });
 const cooldown=seconds=>seconds>0?Math.ceil(seconds*10)/10+' 秒':'就绪';
 function renderUI(){
  if(!active)return;
  nextHudUpdate=clock+.1;
  const d=s(),q=quest(d),v=battle?.p||d,a=stats(d),live=!!battle&&!battle.outcome;
  const placeName=SITES[d.city?.site]?.label||PLACES[modelArea].label;
  const location=battle&&(battle.training||entry.rift)?instanceLabel:cargoFloor?'滨江货场 · 卸货棚':placeName+(modelArea==='island'?' / '+['外围','设施区','核心区'][islandSite]:'');
  const site=SITES[d.city?.site]||SITES[destination(modelArea)]||SITES.school;
  updateCorners(d,v,location,site.x+p.x,site.z+p.z,p.yaw,site.id);
  if(hud.notice.textContent!==last){setText(hud.notice,last);noticeUntil=clock+4;}
  hud.notice.hidden=!last||clock>noticeUntil&&!(cargoView&&last===pierBroadcast(cargoView.low));
  hud.enemy.hidden=!live;
  const rift=live&&entry?.rift;
  hud.progress.hidden=!rift;
  if(rift)setText(hud.progress,rift.name+' · 第 '+battle.wave+' / '+rift.waves.length+' 波 · 妖兽 '+battle.defeated+' / '+rift.enemyCount);
  if(live){
   const phases={gather:'蓄势',plant:'方向锁定',strike:'攻击',recover:'收势',approach:'接近'};
   setText(hud.enemy,battle.enemies.filter(e=>e.hp>0).map(e=>e.name+' '+e.hp+' / '+e.max+(battle.exposed(e)?' · 腹甲弱点':'')+(e.mark?' · 雷印 '+e.mark:'')+' · '+(phases[e.phase]||'')).join('\n'));
   const practice=['duel','job-dojo'].includes(d.active?.id);
   const medicine=(id,name)=>{
    const count=Math.max(0,Math.min(3,battle.training?3:d.items[id]||0)-battle.used[id]);
    return {name,value:'×'+count+(battle.cd.medicine>0?' / '+Math.ceil(battle.cd.medicine)+'s':''),ready:count>0&&battle.cd.medicine<=0};
   };
   setCombat([
    {name:NAMES[d.equipped.basic],value:d.equipped.basic==='sword'?'剑气 '+battle.p.sword+' / 4':'基础攻击',ready:true},
    !practice&&d.learned.includes(d.equipped.special)?{name:NAMES[d.equipped.special],value:aiming?'松开施放':cooldown(battle.cd.special),ready:battle.cd.special<=0&&v.mp>=10}:null,
    {name:'游身步',value:cooldown(battle.cd.dodge),ready:battle.cd.dodge<=0},
    d.stage>=4?{name:'震灵',value:cooldown(battle.cd.divine),ready:battle.cd.divine<=0}:null,
    ...Array.from({length:5},(_,index)=>{
     const id=quickItem(d,index);
     return !practice&&['health','mana'].includes(id)?medicine(id,index<2?(id==='health'?'回血':'回灵'):String(index+1)+' '+(id==='health'?'回血':'回灵')):null;
    })
   ]);
  }else{
   setCombat(d.stage>0&&!battle?[
    {name:NAMES[d.equipped.basic],value:'',ready:true},null,
    {name:'游身步',value:'',ready:true},d.stage>=4?{name:'震灵',value:'',ready:true}:null
   ]:null);
  }
  root.dataset.panel=String(!!modal||!!ceremony);
  root.dataset.battle=String(!!battle);
  root.dataset.liveBattle=String(live);
  for(const button of combatLockedButtons)if(button.disabled!==!!battle)button.disabled=!!battle;
  const content=prompt();
  $('.journey-card').hidden=d.tasksSuspended&&!content.title;
  hud.plan.hidden=d.tasksSuspended||!d.flags.field||!!battle||!!ceremony;
  if(shiftMessage&&(d.hours>=shiftMessage.endsAt||shiftMessage.until&&clock>=shiftMessage.until))shiftMessage=null;
  hud.shift.hidden=!shiftMessage||!!modal||!!battle||!!ceremony;
  if(!hud.shift.hidden){
   if(!shiftMessage.until)shiftMessage.until=clock+8;
   setText(hud.shift,shiftMessage.text);
  }
  hud.interact.hidden=live||!buttons.some(b=>!b.disabled);
  const openingGate=cargoChoice==='side'&&!battle;
  hud.interact.disabled=openingGate?!atSideGate():!buttons.some(b=>!b.disabled);
  setText(hud.interactName,openingGate?'开闸':battle?.outcome?'返回':'互动');
  if(hud.interact.getAttribute('aria-label')!==hud.interactName.textContent)hud.interact.setAttribute('aria-label',hud.interactName.textContent);
  setText(hud.interactHint,openingGate?(atSideGate()?'长按开闸':'靠近黄灯'):'');
  const sig=JSON.stringify([q,content,buttons.map(b=>[b.text,b.primary,b.disabled]),modal,!!battle?.outcome]);
  if(sig!==lastSignature){
   const hasDetail=!!content.body||buttons.length>0;
   hud.toggle.hidden=!hasDetail;hud.plainTitle.hidden=hasDetail||!content.title;
   setText(hasDetail?hud.title:hud.plainTitle,content.title);
   setText(hud.body,content.body);
   hud.choices.replaceChildren();
   for(const b of buttons){
    const el=document.createElement('button');el.type='button';el.textContent=b.text;el.disabled=b.disabled;el.classList.toggle('primary',b.primary);
    if(b.text==='按住开闸')bindControl(el,'KeyE',key);
    else el.onclick=()=>{b.fn();lastSignature='';renderUI();};
    hud.choices.append(el);
   }
   lastSignature=sig;
  }
  hud.modal.hidden=!modal;
  updateHold();
 }
 function updateHold(){
  const gateHold=cargoChoice==='side'&&atSideGate();
  hud.hold.hidden=!gateHold;
  if(!hud.hold.hidden)setMeter(hud.holdBar,hold/sideGate.seconds);
 }
 function movement(){const {x,z}=movementAxes(keys,stick.axis);return {x:x*Math.cos(orbit)+z*Math.sin(orbit),z:z*Math.cos(orbit)-x*Math.sin(orbit)};}
 function moveInResidence(dt,input){
  const motion=residence.motor.update(dt,input,orbit);
  p.x=residence.motor.position.x;
  p.z=residence.motor.position.z;
  p.yaw=motion.heading;
 }
 function moveInVenue(dt,input){
  const {motor,base}=venue,motion=motor.update(dt,input,orbit);
  p.x=motor.position.x-base[0];p.z=motor.position.z-base[2];p.yaw=motion.heading;
 }
 function leaveVenueOnFoot(){
  const site=s().city?.site;
  const {x,y,z}=venue.motor.position;
  if(!site||!commit('cityMove',site,{x,y,z}))return false;
  streetTo(site,{restore:true,arrival:{yaw:orbit,heading:p.yaw,continuous:true,keys:[...keys]}});
  return true;
 }
 function leaveResidenceRoom(){
  const site=s().city?.site;
  if(site){streetTo(site,{restore:true});return;}
  active=false;
  residence.resumeWalking(orbit,p.yaw,keys);
  stop();root.hidden=true;ui.hidden=false;hide();
 }
 function leaveRiftOnFoot(dt){
  const {x,z}=movement(),length=Math.max(1,Math.hypot(x,z));
  if(!x&&!z)return false;
  p.x=clamp(p.x+x/length*3.4*dt,-9,9);p.z=clamp(p.z+z/length*3.4*dt,-9,9);
  const turn=Math.atan2(x,z)-p.yaw;
  p.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*16));
  return Math.abs(p.x)<1.18&&Math.abs(p.z-exitZ)<.78;
 }
 function tick(dt){if(!active)return false;if(externallySuspended)return true;clock+=dt;prep();
  const homeVisit=modelArea==='home'&&!battle;
  const venueVisit=cargoFloor||battle?null:venue;
  const startX=p.x,startZ=p.z;
  if(!paused&&!modal&&!ceremony){if(battle){if(!battle.outcome){battle.update(dt,{...movement(),attack:keys.has('KeyJ')&&!aiming});if(!entry.rift||creditRiftDefeats())afterBattle();else paused=true;}
   else if(entry.rift&&settled&&battle.outcome==='won'&&leaveRiftOnFoot(dt)){resumeField();return true;}}
   else{idleTime+=dt;idleCommit+=dt;if(idleCommit>=5){commit('elapsed',null,{seconds:idleCommit,recovery:Math.min(idleCommit,Math.max(0,idleTime-5))});idleCommit=0;}
    if(homeVisit){
     const {x,z}=movementAxes(keys,stick.axis);
     moveInResidence(dt,{moveX:x,moveZ:-z,speedScale:3.4/residence.walkSpeed});
     // Crossing the visible apartment door hands walking back to the stairwell.
     if(p.x>6.12){leaveResidenceRoom();return true;}
    }else if(venueVisit){
     const {x,z}=movementAxes(keys,stick.axis);
     moveInVenue(dt,{moveX:x,moveZ:-z});
     if(venue.field&&Math.hypot(p.x,p.z-visitStartDepth)>13&&leaveVenueOnFoot())return true;
    }else{
     const {x,z}=movement(),n=Math.max(1,Math.hypot(x,z));
     p.x=clamp(p.x+x/n*3.4*dt,-9,9);
     p.z=clamp(p.z+z/n*3.4*dt,-4.55,8.5);
     if(x||z){const delta=Math.atan2(x,z)-p.yaw;p.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*16));}
    }
    if(cargoChoice==='side'&&keys.has('KeyE')&&atSideGate()){
     hold+=dt;
     if(hold>=sideGate.seconds&&commit('fieldEvacuate')){
      cargoRelease=clock;cargoChoice='';stop();sound.play('confirm');
      note('侧门开了。两名工人正在撤出。');
     }
    }else hold=0;}
  }
  if(ceremony&&!paused){ceremony.left-=dt;renderCeremony();if(ceremony.left<=0)finishAnimation();}
  if(!paused&&!modal&&!ceremony){fx=Math.max(0,fx-dt);actionTime=Math.max(0,actionTime-dt);if(!battle)advanceLesson(dt);}
  const base=cargoFloor?[0,0,0]:battle?(battleBase||[0,0,0]):venueVisit?venue.base:PLACES[modelArea].base;
  const wx=base[0]+p.x,wy=homeVisit?residence.motor.position.y:venueVisit?venue.motor.position.y:base[1],wz=base[2]+p.z;
  city.updateMarkers(!battle&&!cargoFloor?{x:wx,z:wz}:null);
  const indoor=['school','dojo','lab','home'].includes(modelArea);
  if(!battle){
   if(!s().tasksSuspended&&modelArea==='school'&&quest(s())===2){
    if(!schoolFramed){schoolFramed=true;frameSubjects([{x:0,z:postZ}]);}
   }else if(schoolFramed)leaveFraming();
  }
  if(framing&&!paused&&!modal)orbit+=(framing.target-orbit)*(1-Math.exp(-dt*5.5));
  if(atCargoFork(s()))showCargoGauge(wx,wz);else leaveCargoView();
  let cp={x:wx,z:wz},dist=modelArea==='home'?2.45:indoor?4.8:6.3,up=modelArea==='home'?1.6:indoor?2.9:3.9;
  if(venueVisit?.field&&s().city?.site==='eastfreight'){
   // Keep the street camera on the open side of the low goods shed.
   dist=3.5;up=1.1+dist*(2.8/6.3);
  }
  if(cargoView?.atLine){
   const pier=city.stops.westpier;
   cp.x+=(pier.x-wx)*.2;cp.z+=(pier.z-wz)*.2;
   dist=8.5;up=1.1+dist*(2.8/6.3);
  }
  if(battle){
   const live=battle.enemies.filter(e=>e.hp>0);
   const warning=e=>['gather','plant','strike'].includes(e.phase);
   const nearest=live.reduce((n,e)=>!n||Math.hypot(e.x-p.x,e.z-p.z)<Math.hypot(n.x-p.x,n.z-p.z)?e:n,null);
   const group=live.filter(e=>e===nearest||warning(e)||Math.hypot(e.x-p.x,e.z-p.z)<8);
   let left=p.x,right=p.x,front=p.z,back=p.z;
   for(const e of group){left=Math.min(left,e.x);right=Math.max(right,e.x);front=Math.min(front,e.z);back=Math.max(back,e.z);}
   const x=wx+((left+right)/2-p.x)*.83,z=wz+((front+back)/2-p.z)*.83;
   const sx=Math.sin(orbit),cx=Math.cos(orbit),aspect=SCREEN_ASPECT;
   let desired=indoor?5.25:5.85;
   for(const e of [p,...group]){
    const dx=base[0]+e.x-x,dz=base[2]+e.z-z;
    const depth=dx*sx+dz*cx,across=Math.abs(dx*cx-dz*sx);
    desired=Math.max(desired,depth+2.1+(across+.8)/(.45*aspect),depth+3.4);
   }
   if(followBattle!==battle||!followCenter){followCenter={x,z,dist:desired,lift:0};followBattle=battle;bodyYaw=p.yaw;}
   const blend=1-Math.exp(-dt*6.5);
   followCenter.x+=(x-followCenter.x)*blend;followCenter.z+=(z-followCenter.z)*blend;
   followCenter.dist+=(desired-followCenter.dist)*(1-Math.exp(-dt*(desired>followCenter.dist?8:2.8)));
   // Near the camera axis, raise the sightline so a second silhouette clears the player's shoulders.
   let lift=0;
   for(const e of group){
    const dx=e.x-p.x,dz=e.z-p.z;
    lift=Math.max(lift,clamp(1-Math.abs(dx*cx-dz*sx)/1.7,0,1)*clamp((6-Math.hypot(dx,dz))/3,0,1));
   }
   followCenter.lift+=(lift-followCenter.lift)*(1-Math.exp(-dt*(lift>followCenter.lift?6:3)));
   cp=followCenter;dist=followCenter.dist;up=1.1+dist*((indoor?.5:.56)+.30*followCenter.lift);
  }else{followBattle=null;followCenter=null;}
  const pitch=clamp(Math.atan2(up-1.1,dist)+tilt,.18,1.15),height=1.1+Math.tan(pitch)*dist;
  let eye=[cp.x+Math.sin(orbit)*dist,wy+height,cp.z+Math.cos(orbit)*dist],showActor=true;
  if(homeVisit||venueVisit?.colliders.length){
   const offset=homeVisit?new Vector3(base[0],0,base[2]):new Vector3();
   const look=new Vector3(wx,wy+1.1,wz).sub(offset);
   const delta=new Vector3(...eye).sub(offset).sub(look);
   const distance=delta.length();
   const clearance=Math.max(.05,cameraClearance(look,look.clone().add(delta),homeVisit?residence.colliders:venue.colliders,.12)-.06);
   eye=look.addScaledVector(delta,clearance/distance).add(offset).toArray();
   showActor=clearance>=.67;
  }else if(venueVisit?.field){
   const look=new Vector3(wx,wy+1.1,wz),desired=new Vector3(...eye),clearance=clearStreetBoom(look,desired,true);
   eye=look.lerp(desired,Math.max(.02,clearance)).toArray();
   showActor=clearance*dist>=.67;
  }
  const feet=[wx,wy,wz];
  cameraState={eye,base,pitch,feet};r.camera(eye,cameraQ(orbit,pitch),SCREEN_ASPECT);
  if(!battle||bodyYaw===null)bodyYaw=p.yaw;else bodyYaw+=Math.atan2(Math.sin(p.yaw-bodyYaw),Math.cos(p.yaw-bodyYaw))*(1-Math.exp(-dt*(p.action?27:16)));
  r.actor(feet,bodyYaw,showActor,0,0,homeVisit?residence.motor.grounded:venueVisit?venue.motor.grounded:true);
  const moved=Math.hypot(p.x-startX,p.z-startZ),move=moved>dt*.10&&moved<1;
  const forward=p.dx*Math.sin(p.yaw)+p.dz*Math.cos(p.yaw),right=p.dx*Math.cos(p.yaw)-p.dz*Math.sin(p.yaw);
  const dodgeClip=Math.abs(right)>Math.abs(forward)?(right>0?'dodge-right':'dodge-left'):(forward>0?'dodge-forward':'dodge-back');
  const live=battle&&!battle.outcome,action=live?p.action:lessonSwing;
  const [role,speed]=action?actionClip(action):[ceremony?'meditate-idle':live&&p.dodge?dodgeClip:live&&p.stun?'hurt':move?'Running':'Idle',1];
  if(!paused&&!modal){
   if(move&&!action&&!p.dodge){footstep-=dt;if(footstep<=0){sound.play('step');footstep=.34;}}
   if(live&&action&&lastAction!==action){lastAction=action;r.motion(role,true,speed,p.timer*speed);sound.play(action.type);}
   if(live&&p.dodge&&!lastDodge)sound.play('dodge');lastDodge=!!(live&&p.dodge);
  }
  if(!actionTime)r.motion(role);r.blend(dt);sim.position(wx,wy,wz);
  if(s().stage>0&&!ceremony&&(!action||['sword','edge'].includes(action.type))){
   const reach=action?.type==='edge'?(s().trait==='blade'?5:4)+(s().flags.returningBlade&&action.stack>=2?2:0):0;
   drawSword([wx,wy,wz],r.hand('hand_r'),bodyYaw,action,live?p.timer:lessonSwing?.time||0,reach);
  }
  if(modelArea==='school'&&(!battle||scene===encounterScene('duel'))){
   teacher??=figure(figureRenderer,'teacher');teacher(base[0]-1.15,wy,base[2]-3.65,.60);
  }
  if(!battle){
   if(hasPracticePost(modelArea)){
    target??=[r.model('cube','#826751'),r.model('cube','#b69a72'),r.model('cube','#685b4e')];
    const age=postHit?clock-postHit.at:1;
    const tilt=age<.27?Math.sin(age/.27*Math.PI*2)*.14*(1-age/.27):0;
    const sx=Math.sin(postHit?.yaw||0),cz=Math.cos(postHit?.yaw||0),q=[cz*Math.sin(tilt/2),0,-sx*Math.sin(tilt/2),Math.cos(tilt/2)];
    const at=h=>[base[0]+sx*Math.sin(tilt)*h,wy+Math.cos(tilt)*h,base[2]+postZ+cz*Math.sin(tilt)*h];
    pose(target[0],at(.69),q,[.22,1.38,.22]);pose(target[1],at(1.00),q,[.49,.47,.37]);pose(target[2],at(.07),identity,[.55,.14,.53]);
    if(postHit&&age<.25)contactFx.impact(postHit,0,base,orbit,clock,sound);
   }
   if(!cargoFloor&&(!s().tasksSuspended||hasPracticePost(modelArea))){const radius=hasPracticePost(modelArea)?1.05:.63;
    pose(ring,[base[0]+(modelArea==='home'?-3.1:0),wy+.035,base[2]+(modelArea==='home'?-2.23:-3)],[.7071,0,0,.7071],[radius,radius,.48]);}
  }
  if(entry?.rift&&battle?.outcome==='won'&&settled&&riftExitMark){
   pose(riftExitMark[0],[0,wy+.06,exitZ],[.7071,0,0,.7071],[1.02,1.02,.68]);
   pose(riftExitMark[1],[0,wy+1.28,exitZ],[0,Math.sin(orbit/2),0,Math.cos(orbit/2)],[1.65,.46,1]);
  }
  if(fx||ceremony)pose(glow,[wx,wy+.15,wz],[.7071,0,0,.7071],[1.3+Math.sin(clock*5)*.25,1.3+Math.sin(clock*5)*.25,1.3]);
  drawApproach(base);
  if(cargoFloor)drawCargo(base,{clock,hold,releaseAge:cargoRelease===null?null:clock-cargoRelease,eastExit:!!battle,preview:!battle,selected:cargoChoice==='side'});
  if(!cargoFloor&&!battle&&modelArea==='cargo'){const done=s().flags.chapter;gate??=r.model('cube','#c0a16c');pose(gate,[base[0]+(done?7:0),wy+1.05,base[2]-9.5],[0,done?.7071:0,0,done?.7071:1],[4.5,.16,.12]);if(done){if(!crew.length)crew=[figure(figureRenderer,'staff'),figure(figureRenderer,'passenger')];barrierLight??=r.model('cube','#a1d3b8',true);crew[0](base[0]+3.3,wy,base[2]-6.4,.7);crew[1](base[0]-5,wy,base[2]-8,-.5);pose(barrierLight,[base[0]+2.7,wy+1.25,base[2]-9.5],identity,[.2,.2,.2]);}}
  if(battle){for(let i=0;i<battle.enemies.length;i++){const e=battle.enemies[i],f=figures[i];if(e.hp<=0)continue;if(heardPhase.get(e)!==e.phase){heardPhase.set(e,e.phase);if(e.phase==='gather')sound.play(e.kind);}const variant=[e.kind,e.theme,e.rank].join('/');const draw=f[variant]??(f[variant]=enemyFigure(figureRenderer,e.kind,e.theme,e.rank));const hitAge=e.impact?battle.seconds-e.impact.at:1;
   const recoil=hitAge<.18?Math.sin(Math.PI*hitAge/.18)*(e.kind==='boss'?.08:.16):0;
   const duration=e.phase==='strike'?.4:e.phase==='recover'?e.recover:e.duration||1;
   const guide=e.phase==='strike'&&e.fired?[base[0]+e.fired.x,base[2]+e.fired.z]:[base[0]+e.x,base[2]+e.z];
   draw(base[0]+e.x+recoil*(e.impact?.dx||0),wy,base[2]+e.z+recoil*(e.impact?.dz||0),e.yaw,{phase:live?e.phase:'rest',time:e.time,duration,attack:e.attack,guide,age:battle.seconds-(e.born||0)});
   if(live)contactFx.warning(e,i,base);
   if(live&&['gather','plant'].includes(e.phase)){const locked=e.phase==='plant',progress=locked?1:clamp(e.time/e.duration,0,1);
    const tellHeight=e.rank==='crown'?3.94:e.rank==='crystal'?(e.kind==='boss'?3.35:2.77):e.rank==='foundation'&&e.kind==='machine'?1.91:e.kind==='boss'?3.05:e.kind==='student'?2.1:e.kind==='machine'?1.65:e.kind==='armor'?1.85:1.52;
    const tell=tells[i][+locked]??=r.model('cube',locked?'#ffe2a9':'#ce965d',true);
    pose(tell,[base[0]+e.x,wy+tellHeight,base[2]+e.z],[0,Math.sin(orbit/2),0,Math.cos(orbit/2)],[.24+.65*progress,locked?.16:.10,.12]);
   }}
   const ally=battle.ally;
   if(ally?.hp>0){
    const age=battle.seconds-(ally.struckAt??-1),swing=live&&age<.30;
    const draw=figures[3].student??(figures[3].student=enemyFigure(figureRenderer,'student'));
    draw(base[0]+ally.x,wy,base[2]+ally.z,ally.yaw??Math.PI,{phase:swing?'strike':ally.wind?'gather':'approach',time:swing?age+.11:ally.wind||clock,duration:swing?.41:1});
   }
   if(live)for(let i=0;i<Math.min(6,battle.shots.length);i++){
    const sh=battle.shots[i],yaw=Math.atan2(sh.dx,sh.dz)/2;
    const shot=projectiles[i][sh.enemy?1:0]??=r.model('sphere',sh.enemy?'#ec9478':'#93dce6',true);
    pose(shot,[base[0]+sh.x,wy+.85,base[2]+sh.z],[0,Math.sin(yaw),0,Math.cos(yaw)],sh.enemy?[.22,.22,.39]:[.12,.12,.58]);
   }
   for(let i=0;i<Math.min(6,battle.flashes.length);i++)contactFx.impact(battle.flashes[i],i,base,orbit,clock,sound);
   if(live&&(p.action?.type==='divine'||battle.zones.length)){const z=battle.zones[0]||p;pose(glow,[base[0]+z.x,wy+.12,base[2]+z.z],[.7071,0,0,.7071],Array(3).fill(battle.zones.length?1.5:s().stage>=10?4:s().stage>=7?3.5:3));}
  }
  if(live)spellFx.draw(battle,base,orbit);else if(battle)spellFx.clear();
  if(aiming&&live){const at=aimPoint||{x:p.x+Math.sin(p.yaw)*4,z:p.z+Math.cos(p.yaw)*4};if(s().equipped.special==='edge'){const yaw=Math.atan2(at.x-p.x,at.z-p.z),length=s().trait==='blade'?5:4;pose(aimLane,[wx+Math.sin(yaw)*length*.5,wy+.04,wz+Math.cos(yaw)*length*.5],[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],[1,.025,length]);}else pose(glow,[base[0]+at.x,wy+.09,base[2]+at.z],[.7071,0,0,.7071],[1.5,1.5,1.5]);}
     finishPoses();
   if(clock>=nextHudUpdate||!lastSignature)renderUI();else if(hold)updateHold();
   return true;
 }
 function canEnterTransferred(){return !battle&&!ceremony&&!externallySuspended;}
 function transferFeedback(text){note(text);if(city.active())city.transferFeedback(text);}
 function buildTransferMenu(add){
  for(const entrance of transferredEntrances){
   const button=add(entrance.title,()=>{void openTransferred(entrance.mode);});
   button.dataset.transferredMode=entrance.mode;button.disabled=!canEnterTransferred();
  }
  const label=()=>transferred.weapon()==='rapier'?'卸下细剑':'装备细剑';
  const button=add(label(),async()=>{
   button.disabled=true;
   try{if(await transferred.toggleWeapon()===false)transferFeedback('请落地并结束当前动作后再更换武器。');}
   catch(error){transferFeedback(error.message);}
   finally{for(const current of document.querySelectorAll('[data-transferred-weapon]')){current.textContent=label();current.disabled=false;}}
  });
  button.dataset.transferredWeapon='';
 }
 function openTransferred(mode){if(!transferred?.available||!canEnterTransferred())return false;return transferred.enter(mode);}
 function suspendForTransferred(){const snapshot={hidden:root.hidden};externallySuspended=true;stop();root.hidden=true;return snapshot;}
 function resumeFromTransferred(snapshot){externallySuspended=false;root.hidden=snapshot?.hidden??!active;lastSignature='';}
 return {open,enterRift,startSiteJob,transferFeedback,buildTransferMenu,canEnterTransferred,transferredAvailable:()=>!!transferred?.available,openTransferred,suspendForTransferred,resumeFromTransferred,previewEncounter(){if(gridPreview){open();begin(previewId);}},enterSite,locked,questTitle:()=>ROUTE_TITLES[quest(s())]||TITLES[quest(s())],command:commit,commandError:()=>last,prepareAudio:sound.prepare,effectSound(kind){const resumed=sound.unlock();if(resumed)void resumed.then(()=>sound.play(kind));else sound.play(kind);},data:s,resume(){if(riftById[s().active?.id]&&!commit('recover'))return;if(s().city?.mode==='rooftop'){city.enterRoof(true);return;}if(s().city?.mode==='street'){city.show(s().city.target,{restore:true});}else open();},active:()=>active,key,tick,blur(){stop();if(active&&!externallySuspended)panel('pause');},inspect:()=>({active,paused,suspended:externallySuspended,modal,aiming,orbit,ceremony:ceremony?.label,quest:s().tasksSuspended?null:quest(s()),area:modelArea,feet:active?cameraState?.feet??null:null,instance:instanceLabel||null,streetBattle:outdoor(modelArea)&&!cargoFloor?battleBase:null,cargoGate:cargoFloor?{x:sideGate.x,z:sideGate.z,phase:cargoRelease!==null?'open':cargoChoice||'waiting',distance:Math.hypot(p.x-sideGate.x,p.z-sideGate.z)}:null,position:[p.x,p.z],goal:modelArea==='home'?Math.hypot(p.x+3.1,p.z+2.23):Math.hypot(p.x,p.z+3),discoveredRifts:Object.keys(s().discoveredRifts||{}),stage:s().stage,branch:s().branch,coreForm:s().coreForm,goldenTrait:s().goldenTrait,realmCap:stats(s()).cap,xp:s().xp,credits:s().credits,hp:battle?.p.hp??s().hp,mp:battle?.p.mp??s().mp,flags:{...s().flags},items:{...s().items},equipped:{...s().equipped},jobs:{...s().jobs},accepted:s().flags.accepted,trait:s().trait,wins:[...s().wins],samples:[...s().samples],battle:battle?{id:s().active?.id,outcome:battle.outcome,dodgeCasts:battle.dodgeCasts,hits:[...battle.hits],time:battle.seconds,branchHits:{...battle.branchHits},used:{...battle.used},cooldowns:{...battle.cd},player:{...battle.p},enemies:battle.enemies.map(e=>({kind:e.kind,rank:e.rank,theme:e.theme,attack:e.attack,x:e.x,z:e.z,hp:e.hp,phase:e.phase,time:e.time,duration:e.duration,yaw:e.yaw})),score:[...battle.score]}:null}),dispose(){closeCargoFloor();hide();sound.dispose();for(const [name,fn] of pointerListeners)window.removeEventListener(name,fn);root.remove();}};
}
