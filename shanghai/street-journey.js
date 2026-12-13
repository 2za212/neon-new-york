import {mainObjective} from './journey-objectives.js';
import {renderFieldGuide,renderRiftDirectory} from './field-guide.js';
import {atDesk,goldenTraits,jobs,offices,realmTraits,safeStudy,trackedPlace} from './field-guide-rules.js';
import {citySupport,restoreCitySeat,isRiverWater,waterLevel,resolveCityStops} from './city-surfaces.js';
import {waterRest} from './river-channel.ts';
import {scanRifts,scanRadius,closestEntrance} from './secret-realms.js';
import {spiritWave,entranceMarkers} from './rift-survey.js';
import {approachPath,rooftopDirections} from './school-walk.js';
import {roofSite,onRoof,onRoofLift} from './rooftop-site.js';
import {cityFlight} from './city-flight.js';
import {rooftopScene} from './rooftop.js';
import {renderTechniques,renderInventory} from './cultivation-folios.js';
import {cornerHud,bindCorners,renderProfile,drawWalkMap,drawCityGuide} from './journey-hud.js';
import {CITY_RECIPES,SITES,cityRecipeAvailable,neededCityRecipes} from './city-cultivation.js';
import {cityPracticeSchedule,practiceCount} from './city-opportunities.js';
import {renderCultivationPlan} from './golden-interface.js';
import {NAMES} from './cultivation-state.js';
import {mountStick} from './gamepad.js';
import {createPierGauge} from './pier-gauge.js';
import {pierTide,canVisitTide} from './pier-tide.js';
import {figure} from './prologue-set.js';
import {streetWall} from './street-walls.js';
import {npcTasks,withinNpcReach} from './npc-tasks.js';
import {siteEncounter} from './site-encounter.js';
import {encounterScene} from './encounter-scenes.js';
import './street-journey.css';

const flightHelp='W／摇杆前进，松开悬停，A/D 转向，S 刹车，Shift 加速。抬头爬升，低头俯冲。';
const neutralAxes={x:0,z:0};

export function streetJourney({r,ui,height,move,showStreetCast,position,headingAngle,stopWalking,getJourney,returnToDoor,roofControls,transporting,waterSplash}){
 const stops=resolveCityStops(),sites=Object.values(stops),yards=new Map();let npc,visibleNpc=null;
 const gauge=createPierGauge(r),markers=entranceMarkers(r,height);
 const wave=spiritWave(r,height);
 let streetHudElapsed=0,sense=null,liftArmed=true;
 const root=document.createElement('section');root.id='city-journey';root.className='scroll-hud';root.hidden=true;
 root.innerHTML=`
  ${cornerHud(true)}
  <section class="street-hud"><button type="button" class="street-quest"><strong></strong></button><button class="street-route" hidden></button></section>
  <button data-talk type="button" hidden><kbd aria-hidden="true">E</kbd><span></span></button>
  <article role="dialog" aria-modal="true" aria-labelledby="street-panel-title" tabindex="-1" hidden></article>
  <div class="street-pad" role="group" aria-label="街道摇杆"></div>
  <section class="flight-controls" aria-label="飞行" hidden>
   <output class="flight-notice" aria-live="polite" hidden></output>
   <button type="button" data-flight>身法</button><button type="button" data-boost title="风雷遁" hidden>遁</button>
  </section>`;
 ui.parentElement.append(root);
 const stick=mountStick(root.querySelector('.street-pad'));
 const box=root.querySelector('article'),talk=root.querySelector('[data-talk]'),talkLabel=talk.querySelector('span');
 const updateCorners=bindCorners(root),questName=root.querySelector('.street-quest strong'),route=root.querySelector('.street-route');
 let enabled=false,target='school',walkingRoute=false,nearest=null,lastSaved=null,saveTimer=0,currentPanel='',returnFromMap=null;
 const j=()=>getJourney(),data=()=>j().data();
 const showTaskTitle=title=>{
  const button=questName.parentElement;
  button.hidden=!title;
  if(questName.textContent!==title)questName.textContent=title;
 };
 const roof=rooftopScene({r,position,ground:height,data,...roofControls,axes:()=>roofControls.axes(stick.axis),
  command:(...args)=>j().command(...args),leave:arrival=>{liftArmed=false;show(data().city.target,{restore:true,arrival});}});
 const flightPanel=root.querySelector('.flight-controls'),flightButton=flightPanel.querySelector('[data-flight]');
 const boostButton=flightPanel.querySelector('[data-boost]'),senseButton=root.querySelector('[data-action=explore]');
 const flightNotice=flightPanel.querySelector('.flight-notice');
 let noticeUntil=0,lastFlightControls='',preparingAction=null;
 const sound=kind=>j().effectSound(kind);
 const flight=cityFlight({r,position,height,heading:()=>roof.phase==='roof'?roof.heading:headingAngle(),controls:roofControls,sound,waterSplash,
  notice(text){flightNotice.textContent=text;flightNotice.hidden=false;noticeUntil=performance.now()+2400;},
  land(p,floor){return j().command('flightLand',null,{x:p.x,z:p.z,y:floor,roof:floor===roofSite.deckY&&onRoof(p.x,p.z)});}
 });
 const canTravel=()=>!flight.flying&&!roof.phase&&!transporting();
 function syncFlightControls(){
  const available=enabled&&data().stage>0&&(!roof.phase||roof.phase==='roof');
  if(available&&!flight.flying&&!preparingAction&&!r.aerialEffectReady('flight'))r.primeFlightOnEntry?.();
  if(!flightNotice.hidden&&performance.now()>=noticeUntil)flightNotice.hidden=true;
  const key=[available,r.flightAvailable,preparingAction?.name,flight.phase,!!currentPanel,!!sense,transporting()].join('/');
  if(key===lastFlightControls)return;
  lastFlightControls=key;
  flightPanel.hidden=!available||!!currentPanel;
  const label=flight.flying?'收起':preparingAction?.name==='flight'?'身法准备中':'身法';
  if(flightButton.textContent!==label)flightButton.textContent=label;
  flightButton.title=flight.flying?'收起':flightHelp;
  flightButton.disabled=!r.flightAvailable||!!preparingAction||transporting()||flight.flying&&!flight.canDescend;
  flightButton.setAttribute('aria-busy',String(preparingAction?.name==='flight'));
  boostButton.hidden=!flight.canBoost;
  boostButton.disabled=!!sense||flight.phase!=='flight';
  senseButton.disabled=!r.flightAvailable||!!preparingAction||!!sense||(flight.flying&&flight.phase!=='flight');
  senseButton.setAttribute('aria-busy',String(preparingAction?.name==='scan'));
  const journalScan=box.querySelector('[data-journal-scan]');
  if(journalScan)journalScan.disabled=senseButton.disabled||transporting();
  root.toggleAttribute('data-flying',flight.flying);
 }
 function launchFlight(){
  if(!enabled||data().stage<=0||roof.phase&&roof.phase!=='roof')return;
  if(sense||currentPanel||transporting()||!save(true))return;
  if(flight.start()){streetHudElapsed=.1;syncFlightControls();}
 }
 function prepareAction(name,run){
  if(preparingAction)return;
  if(r.aerialEffectReady(name)){run();return;}
  if(!r.requestFlightPreparation(name))return;
  preparingAction={name,run};
  syncFlightControls();
 }
 flightButton.onclick=()=>{
  if(flight.flying){if(flight.descend()){syncFlightControls();}return;}
  prepareAction('flight',launchFlight);
 };
 boostButton.onclick=()=>flight.boost();
 const banner=document.createElement('output');banner.className='root-awakening';banner.textContent='灵根觉醒 · 炼气前期';banner.hidden=true;root.append(banner);
 function enterRoof(restore=false,arrival=null){
  const point=data().city;
  if(restore)move([point.x,roofSite.deckY,point.z],arrival?.yaw??-Math.PI/2,arrival);
  dismiss(false);enabled=true;root.hidden=false;ui.dataset.journey='true';
  stick.reset();stopWalking();gauge.hide();npc?.(0,-900,0);visibleNpc=null;
  root.dataset.rooftop='true';delete root.dataset.roofWalk;roof.begin(restore,arrival);tick(0);
 }
 function save(force=false){
  if(!enabled||flight.flying||transporting())return true;
  if(roof.phase)return roof.save(force);
  const {x,y,z}=position();if(!force&&lastSaved&&Math.hypot(lastSaved.x-x,lastSaved.y-y,lastSaved.z-z)<.75)return true;
  const floor=y<waterLevel-.22&&isRiverWater(x,z)?waterRest:citySupport(x,z,y);
  if(floor===null||y-floor>.4)return true;
  if(!j().command('cityMove',target,{x,z,y:floor}))return false;lastSaved={x,y,z};return true;
 }
 function dismiss(restore=true){
  if(sense)endSense();else wave.clear();
  const back=returnFromMap;returnFromMap=null;currentPanel='';
  box.hidden=true;box.replaceChildren();delete root.dataset.overlay;
  if(!enabled)root.hidden=true;
  if(restore)back?.();
 }
 function hide(){preparingAction=null;r.cancelFlightPreparation();flight.clear();markers.clear();stick.reset();enabled=false;root.hidden=true;delete ui.dataset.journey;dismiss(false);npc?.(0,-900,0);visibleNpc=null;gauge.hide();}
 function show(id,{restore=false,walk=false,facePier=false,arrival=null}={}){
  if(!canTravel())return;
  stick.reset();delete root.dataset.rooftop;banner.hidden=true;
  const stop=stops[id]||stops.school,city=data().city;
  let seat=stop.arrival,angle=stop.yaw;
  if(city?.roofWalk&&!restore){map();return;}
  if(facePier&&stop.id==='cargo'){
   // Keep the staff and gauge offset from the player's silhouette.
   angle=Math.atan2(seat[0]-stops.westpier.x,seat[2]-stops.westpier.z)+.18;
  }
  else if(restore&&city&&Number.isFinite(city.x)&&Number.isFinite(city.z)){
   const recovered=restoreCitySeat(city.x,city.z,Number.isFinite(city.y)?city.y:1.8);
   if(recovered){
    seat=recovered;
    if(city.y<waterLevel-.22&&isRiverWater(seat[0],seat[2]))seat[1]=waterRest;
    angle=Math.atan2(seat[0]-stop.x,seat[2]-stop.z);
   }
  }
  else if(walk){const start=stops[city?.site]||stops.school;seat=enabled?position().toArray():start.arrival;}
  // After work the player is still heading home, even if they pause at the water.
  target=facePier&&stop.id==='cargo'?'home':stop.id;
  root.toggleAttribute('data-roof-walk',!!city?.roofWalk);
  walkingRoute=walk||!!city?.roofWalk;
  if(city?.roofWalk)angle=rooftopDirections(seat[0],seat[2]).angle;
  if(arrival)angle=arrival.yaw;
  enabled=true;root.hidden=false;ui.dataset.journey='true';dismiss(false);move(seat,angle,arrival);lastSaved=null;save(true);tick(0);
 }
 function heading(title,detail){stick.reset();stopWalking();box.hidden=false;box.replaceChildren();const h=document.createElement('h2'),p=document.createElement('p');h.id='street-panel-title';h.textContent=title;p.textContent=detail;box.append(h,p);box.focus({preventScroll:true});}
 function button(label,cb,disabled=false){const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=cb;box.append(b);return b;}
 function map(){
  if(flight.flying||!data().city?.roofWalk){openMap(show);return;}
  currentPanel='map';
  heading('天台路线','');
  const canvas=document.createElement('canvas');
  canvas.className='roof-walk-map';canvas.width=520;canvas.height=380;
  canvas.setAttribute('aria-label','七街大厦步行路线和当前位置');box.append(canvas);
  const {x,z}=position();drawWalkMap(canvas,approachPath(x,z),x,z);
  button('收起地图',dismiss);
 }
 function explore(fromActivity=null,trackFirst=false){
  const airborne=flight.flying;
  if(sense||currentPanel||(airborne?flight.phase!=='flight':roof.phase&&roof.phase!=='roof'))return false;
  if(!fromActivity&&!airborne&&!save(true))return false;
  const p=roof.phase&&!airborne?{...data().city,y:roofSite.deckY}:position();
  const {x,z}=fromActivity||p;
  const origin=fromActivity?.origin??[x,p.y,z];
  const surfaceOrigin=airborne?[x,Math.min(p.y,height(x,z)??p.y),z]:origin;
  const hits=scanRifts(x,z);
  stick.reset();stopWalking();
  sense={fromActivity,airborne,x,z,origin,surfaceOrigin,hits,trackFirst,next:0,age:0,radius:0};
  root.dataset.sensing='';
  sound('sense');
  wave.update(origin,0,0,surfaceOrigin);
  return true;
 }
 function endSense(linger=false){
  const back=sense?.fromActivity?.back;
  if(linger)wave.finish();else wave.clear();
  sense=null;delete root.dataset.sensing;back?.();
 }
 function advanceSense(dt){
  if(!sense){wave.decay(dt);return;}
  const cast=sense;
  cast.age+=dt;
  // Start slowly so the leading edge is visible next to the player.
  cast.radius=scanRadius*Math.min(1,cast.age/2.15)**1.8;
  wave.update(cast.origin,cast.radius,cast.age,cast.surfaceOrigin);
  let next=cast.next;
  while(next<cast.hits.length&&cast.hits[next].distance<=cast.radius)next++;
  if(next>cast.next){
   const event=cast.airborne?'flightScanRifts':'scanRifts';
   if(!j().command(event,cast.fromActivity?.site,{x:cast.x,z:cast.z,radius:cast.radius})){
    dismiss();return;
   }
   for(const {rift} of cast.hits.slice(cast.next,next))markers.reveal(rift.id);
   if(cast.trackFirst&&!data().trackedPlace){
    const nearest=cast.hits.slice(cast.next,next).find(({rift})=>!data().wins.includes(rift.id));
    if(nearest&&j().command('trackPlace',nearest.rift.id))cast.trackFirst=false;
   }
   sound('found');
   cast.next=next;
  }
  if(cast.age>=2.25)endSense(true);
 }
 function track(id){
  if(!j().command('trackPlace',id))return false;
  dismiss();tick(0);return true;
 }
 function atGuideDesk(ids){
  const d=data(),site=stops[d.city?.contact],p=position();
  return canTravel()&&atDesk(d,ids)&&site&&Math.abs(p.y-site.y)<1.25&&Math.hypot(p.x-site.x,p.z-site.z)<2.65;
 }
 function guide(tab='tasks',feedback=''){
  currentPanel='guide';
  heading(tab==='tasks'?'任务':'修行手册','');
  const header=document.createElement('header'),close=button('关闭',dismiss);
  header.className='sheet-heading';close.className='dialog-close';
  header.append(box.querySelector('h2'),close);box.replaceChildren(header);
  renderFieldGuide(box,tab,{d:data(),title:j().questTitle(),feedback,open:guide,track,plan,traits:realmTraits,golden:goldenTraits,
   position:position(),
   scan:data().stage>0&&!transporting()&&canUseHud()?()=>{dismiss(false);prepareAction('scan',()=>explore(null,true));}:null,
   scanReady:r.flightAvailable&&!preparingAction,
   at:atGuideDesk,
   apply(type,id,extra){
    const locationAction=['job','waitForShift','workshopCraft','reclaimScrap','tradeSupply','registerOffice','officeReward'].includes(type);
    const ids=type==='job'?[jobs[id]?.office]:type==='waitForShift'?['home','lab','school','dojo','crew','workers','inland']:
     type==='reclaimScrap'?['cargo','westfreight']:['registerOffice','officeReward'].includes(type)?[id]:['repair','lab'];
    if(locationAction&&!atGuideDesk(ids)){guide(tab,'请到现场办理。');return;}
    if(!canTravel()&&!['readBulletin','trackPlace'].includes(type)){guide(tab,'请回到街面再操作。');return;}
    guide(tab,j().command(type,id,extra)?'已完成':j().commandError());
   }
  });
 }
 function menu(){
  if(!enabled){root.hidden=false;root.dataset.overlay='true';}
  currentPanel='menu';
  heading('菜单','');
  button('继续游戏',dismiss).className='primary';
  button(j().graphicsLabel(),()=>{j().toggleGraphics();menu();});
  if(data().stage===0)button('技法',()=>characterPage('skills'));
  button('修行手册',()=>guide(data().tasksSuspended?'realm':'tasks'));
  if(j().transferredAvailable())j().buildTransferMenu(button);
  if(!data().tasksSuspended&&data().flags.field)button('修行打算',plan);
  button('操作',()=>{
   currentPanel='controls';
   heading('操作',flight.flying?flightHelp:'WASD／方向键移动　Shift 奔跑　拖动转向　E 互动　M 地图　L 任务　H 消息　O 技艺');
   button('返回菜单',menu);
  });
 }
 function plan(){
  currentPanel='plan';
  heading('修行打算','');
  renderCultivationPlan(data(),{box,button,go:track,canTravel:canTravel(),
   continueLabel:flight.flying?'返回飞行':'继续行走',continueAction:dismiss});
  button('关闭',dismiss);
 }
 function previewMap(navigate,back,initial){openMap(navigate,back,initial);}
 function shiftEnd(hour){return '第 '+(Math.floor(hour/24)+1)+' 天 '+String(hour%24).padStart(2,'0')+':00';}
 function postLine(text){const p=document.createElement('p');p.textContent=text;box.append(p);return p;}
 function mapShift(navigate){
  const d=data(),schedule=cityPracticeSchedule(d);
  if(!schedule)return;
  const {current,next,completed,endsAt}=schedule;
  const site=SITES[current.site],heading=document.createElement('h3');
  heading.textContent='城市换班 · '+current.title;box.append(heading);
  postLine(site.label+' · '+site.person+'。'+current.detail);
  const minutes=Math.ceil((endsAt-d.hours)*60);
  const remaining=[Math.floor(minutes/60)?Math.floor(minutes/60)+' 小时':'',minutes%60?minutes%60+' 分钟':''].filter(Boolean).join(' ');
  postLine('距换班约 '+remaining+'。'+shiftEnd(endsAt)+' 起，'+SITES[next.site].label+'接班办理「'+next.title+'」。');
  if(completed)postLine('本班已完成。休息、打坐或办理其他作业时，游戏时间会向前走。');
  else{
   postLine('投入 '+current.cost+'，报酬为'+current.reward+'。'+(current.blocked?'办理条件：'+current.blocked+'。':'换班前到场登记即可。'));
   button('步行去'+site.label,()=>navigate(current.site,{walk:true}),!canTravel());
   button('接驳去'+site.label,()=>navigate(current.site),!canTravel());
  }
  postLine('本境已做过 '+practiceCount(d)+' / 3 种城市委托。做过两种，大境突破时可选精修。');
 }
 function openMap(navigate,back=null,initial=target){
  returnFromMap=back;root.hidden=false;
  if(!enabled)root.dataset.overlay='true';
  currentPanel='map';heading('上海全城线路','');
  const known=data().city?.known||{};
  const search=document.createElement('input');search.type='search';search.placeholder='按站点或地名搜索';search.setAttribute('aria-label','搜索站点');
  const select=document.createElement('select');select.setAttribute('aria-label','目的地');
  const canvas=document.createElement('canvas');canvas.className='city-guide-map';canvas.width=626;canvas.height=392;
  canvas.setAttribute('aria-label','上海全城地图和当前位置');box.append(canvas,search,select);
  const walk=button('步行导航',()=>navigate(select.value,{walk:true}));
  const ride=button('乘车到站',()=>navigate(select.value));ride.className='primary';
  function filter(){
   const query=search.value.trim().toLowerCase(),previous=select.value||initial;
   const matches=sites.filter(site=>(site.label+' '+site.id).toLowerCase().includes(query));
   select.replaceChildren(...matches.map(site=>new Option((known[site.id]?'✓ ':'')+site.label,site.id)));
   if(matches.some(site=>site.id===previous))select.value=previous;
   if(!matches.length)select.add(new Option('无匹配站点',''));
   select.disabled=!matches.length;
   walk.disabled=ride.disabled=!canTravel()||select.disabled;
  }
  const redraw=()=>drawCityGuide(canvas,sites,position(),stops[select.value],trackedPlace(data()),!!enabled);
  search.addEventListener('input',()=>{filter();redraw();});select.addEventListener('change',redraw);
  filter();redraw();
  if(!data().tasksSuspended){
   const h=document.createElement('p');h.textContent=materials(data());box.append(h);
   if(enabled&&data().flags.field)button('修行打算',plan);
   mapShift(navigate);
  }
  renderRiftDirectory(box,data(),track);
  button('合上线路图',dismiss);
 }
 function hasDewProofToUse(d){
  return d.city?.proofs?.dew&&!d.city.made?.dew&&!d.items.dew&&!d.samples.includes('dew');
 }
 function dewRoute(d){
  return d.contract?'水样已编号，可直接到西南岸冷库制备凝露（2 小时，免费）。'
   :'水样已编号。炼气后期签订调查合同后，可直接到西南岸冷库制备凝露。';
 }
 function materials(d){
  const hasProof=hasDewProofToUse(d);
  const routes=neededCityRecipes(d).filter(row=>!(hasProof&&row.id==='dew'))
   .map(row=>NAMES[row.id]+'：'+SITES[row.from].label+' → '+SITES[row.at].label+'（'+row.fee+' 信用点）');
  return [hasProof?dewRoute(d):'',routes.join('；')].filter(Boolean).join(' ');
 }
 function pierContact(d){
  const line=document.createElement('p');
  box.append(line);
  if(hasDewProofToUse(d)){
   line.textContent=dewRoute(d);
   if(d.contract&&d.stage===3)button('去西南岸冷库',()=>show('cold'));
   return;
  }
  if(d.city?.proofs?.dew){line.textContent='水样编号已登记，你的凝露已取得。';return;}
  if(!canVisitTide(d)){line.remove();return;}
  const tide=pierTide(d.hours);
  function act(type,success){
   const ok=j().command(type);
   renderContact(stops.westpier,ok?success:'这次办理未完成，请重新与值班员交谈。');
  }
  if(tide.low){
   line.textContent='值班员指着水尺：“三格都露出来了。取一瓶，我给你编个号。以后签了调查合同，拿号去西南岸冷库就能制备凝露。”';
   button('封存低潮水样',()=>act('pierSample','低潮水样已封存。值班员把水样编号交给了你。'));
  }else{
   const next=d.hours+tide.waitHours,minutes=Math.ceil(tide.waitHours*60),hours=Math.floor(minutes/60);
   const wait=(hours?hours+' 小时':'')+(minutes%60?' '+minutes%60+' 分钟':'');
   const when='第 '+(Math.floor(next/24)+1)+' 天 '+String(Math.round(next)%24).padStart(2,'0')+':00';
   line.textContent='水尺只亮一格。值班员说：“等下面两格也露出来，就能封水样。下次低潮是'+when+'。”';
   button('候潮至 '+when+' · 等约 '+wait.trim(),()=>act('waitForPierTide','已等到低潮。三格水尺灯亮起，可以封存水样了。'));
  }
 }
 function enterResidence(x,yaw,heading){
  const p=position();
  if(!canTravel()||sense||currentPanel||!save(true)||!j().command('cityVisit','home',{x:p.x,z:p.z})||
   !j().command('returnHome'))return false;
  hide();returnToDoor(x,yaw,heading);return true;
 }
 function contact(){
  if(flight.flying||sense)return;
  if(roof.phase){roof.interact();return;}
  if(!enabled)return;
  const portal=closestEntrance(data().discoveredRifts,position().x,position().z);
  if(portal&&data().stage>0){if(save(true)&&j().enterRift(portal.id))hide();return;}
  if(!nearest||['terrace','home'].includes(nearest.id)||!withinNpcReach(position(),nearest))return;
  const s=nearest;if(!save(true)||!j().command('cityVisit',s.id,{x:s.x,y:s.y,z:s.z}))return;
  if(data().city?.roofWalk){
   currentPanel='contact';heading(s.label+' · '+s.person,s.line);button('结束交谈',dismiss);
   return;
  }
  renderContact(s);
 }
 function renderContact(s,feedback=''){
  currentPanel='contact';const d=data();
  if(d.tasksSuspended){
   heading(s.person?s.label+' · '+s.person:s.label,'');
   npcTaskOffers(s,d,feedback);
   serviceButtons(s);
   contactExit(s);
   return;
  }
  const incident=siteEncounter(d,s.id);
  const greeting=s.id==='cargo'&&d.flags.fieldEvacuated
   ?'赵芷朝侧门扬了扬下巴：“那天你抬闸放出来的两个人，今天都回来上工了。”':s.line;
  heading(s.label+' · '+s.person,incident?encounterScene(incident).brief:greeting);
  if(feedback)postLine(feedback).setAttribute('role','status');
  if(s.id==='westpier')pierContact(d);
  serviceButtons(s);
  if(Object.hasOwn(offices,s.id)){
   const id=offices[s.id];
   if(d.flags.accepted===id&&d.flags['jobwin:'+id])button('交付委托',()=>{
    if(j().command('job',id))renderContact(s,'委托已结算。');
   });
   button('委托登记',()=>guide('offices'));
  }
  if(incident?.startsWith('job-'))button('开始本次委托',()=>{if(j().startSiteJob(s.id))hide();});
  const schedule=cityPracticeSchedule(d);
  if(schedule?.current.site===s.id){
   const job=schedule.current;
   if(schedule.completed)postLine('「'+job.title+'」本班已结清。下班见。');
   else{
    postLine(job.detail+' 工时及用料：'+job.cost+'。报酬：'+job.reward+'。');
    if(job.blocked)postLine(job.blocked+'。');
    button(job.action,()=>{
     const ok=j().command('cityPractice',job.id);
     renderContact(s,ok?'「'+job.title+'」已办结。用去'+job.cost+'，获得'+job.reward+'。':'委托未结算，请核对本班时段和办理条件。');
    },!!job.blocked);
   }
  }
  if(d.branch==='east'&&d.stage===4&&!d.flags.weaknessRead){
   if(s.id==='nav'&&!d.flags.tideEcho)button('抄录守兽潮声',()=>{if(j().command('readEcho'))contact();});
   if(s.id==='nav'&&d.flags.tideEcho)button('前往东岸机电工场',()=>show('station'));
   if(s.id==='station'&&d.flags.tideEcho)button('对齐潮声与电网波形',()=>{if(j().command('decodeEcho'))contact();});
  }
  if(s.id==='station'&&d.flags.weaknessRead){const note=document.createElement('p');note.textContent='频谱已校准。守兽出招后腹甲松动，等它收势再打。相谱与淬脉砂已交付，回仓街静室修炼。';box.append(note);if(d.stage===4)button('回仓街监护静室',()=>show('lab'));}
  for(const recipe of CITY_RECIPES.filter(v=>cityRecipeAvailable(d,v))){
   if(s.id===recipe.from&&!d.city.proofs?.[recipe.id]&&!d.items[recipe.id])button('领取'+recipe.proof,()=>{if(j().command('cityProof',recipe.id))contact();});
   if(s.id===recipe.at&&!d.items[recipe.id]&&!d.city.made?.[recipe.id])button('制备'+NAMES[recipe.id]+' · '+recipe.fee+' 信用点',()=>{if(j().command('cityMake',recipe.id))contact();},!d.city.proofs?.[recipe.id]||d.credits<recipe.fee);
   if(s.id===recipe.from&&d.city.proofs?.[recipe.id]&&!d.items[recipe.id])button('去'+SITES[recipe.at].label,()=>show(recipe.at));
  }
  const work=CITY_RECIPES.filter(v=>v.at===s.id&&d.city.made?.[v.id]).map(v=>NAMES[v.id]);
  const line=document.createElement('p');line.textContent=work.length?'已交付：'+work.join('、'):'';if(work.length)box.append(line);
  contactExit(s);
 }
 function npcTaskOffers(site,d,feedback){
  if(feedback)postLine(feedback).setAttribute('role','status');
  for(const task of npcTasks){
   if(task.site!==site.id)continue;
   postLine(task.title);
   if(d.acceptedNpcTasks?.[task.id]===true){
    postLine('已接取');
    button('查看任务',()=>guide('tasks'));
   }else button('接受',()=>{
    if(!canTravel()||sense||!withinNpcReach(position(),site)){dismiss();return;}
    const ok=j().command('acceptNpcTask',task.id);
    renderContact(site,ok?'':j().commandError());
   }).className='primary';
  }
 }
 function serviceButtons(s){
  if(['repair','lab'].includes(s.id)){
   button('工坊制备',()=>guide('craft'));
   button('补给交易',()=>guide('trade'));
  }
  if(['cargo','westfreight'].includes(s.id))button('回收碎灵材',()=>guide('craft'));
 }
 function contactExit(s){
  if(s.area){const block=j().locked(s.area);button(block||'进入现场 · '+s.label,()=>{if(j().enterSite(s.id))hide();},!!block);}
  if(['eastpier','westpier'].includes(s.id))button('搭东金渡线去对岸',()=>show(s.id==='eastpier'?'westpier':'eastpier'));
  button('查看全城线路',map);button('结束交谈',dismiss);
 }
 function nearestStop(p){
  let site=null,distance=Infinity;
  for(const stop of sites){
   const squared=(p.x-stop.x)**2+(p.z-stop.z)**2;
   if(squared<distance){site=stop;distance=squared;}
  }
  return {site,distance};
 }
 function updateFlightHud(dt,p,d){
  streetHudElapsed+=dt;
  if(streetHudElapsed<.1||currentPanel)return;
  streetHudElapsed=0;
  const {site,distance}=nearestStop(p);
  updateCorners(d,d,distance<65**2?site.label:'上海街道',p.x,p.z,flight.heading,walkingRoute?target:null,null);
  const title=d.tasksSuspended?'':mainObjective(d,j().questTitle()).title;
  showTaskTitle(title);
  const tracking=trackedPlace(d);
  route.hidden=!tracking;
  if(tracking)route.textContent=tracking.label+' · '+Math.round(Math.hypot(p.x-tracking.x,p.z-tracking.z))+' 米';
 }
 function tick(dt){
  if(!enabled)return;
  if(preparingAction&&(currentPanel||transporting()||roof.phase&&roof.phase!=='roof')){
   preparingAction=null;r.cancelFlightPreparation();
  }
  if(preparingAction&&r.aerialEffectReady(preparingAction.name)){
   const {run}=preparingAction;preparingAction=null;run();
  }
  syncFlightControls();
  if(flight.flying){
   const axes=currentPanel||sense?neutralAxes:roofControls.axes(stick.axis);
   if(flight.tick(dt,axes)){
    const p=position(),d=data();
    markers.update(d.discoveredRifts,p.x,p.z);
    updateFlightHud(dt,p,d);
    return true;
   }
   const arrival={yaw:roofControls.yaw(),heading:flight.heading,continuous:true};
   if(data().city.mode==='rooftop')enterRoof(true,arrival);
   else{roof.end();show(data().city.target,{restore:true,arrival});}
   return true;
  }
  if(roof.phase){
   roof.tick(currentPanel?0:dt);
   if(!roof.phase)return true;
   const d=data(),p=position(),action=roof.prompt(),quiet=!['roof','ascending','descending'].includes(roof.phase);
   root.dataset.roofPhase=roof.phase;markers.update(d.discoveredRifts,p.x,p.z);
   root.dataset.ritual=quiet?'true':'false';banner.hidden=roof.phase!=='awakened';
   updateCorners(d,d,'七街大厦 · 天台',p.x,p.z,headingAngle(),null,null);
   const title=d.tasksSuspended?'':d.stage?mainObjective(d,j().questTitle()).title:'到天台坐垫处';
   const tracking=roof.phase==='roof'&&trackedPlace(d);
   route.hidden=!tracking;
   if(tracking){
    const step='走西侧外梯下楼 · '+tracking.label;
    if(route.textContent!==step)route.textContent=step;
   }
   showTaskTitle(title);
   talk.hidden=!action;if(action&&talkLabel.textContent!==action)talkLabel.textContent=action;
   return true;
  }
  if(!sense&&!currentPanel){
   const p=position(),aboard=onRoofLift(p.x,p.z)&&Math.abs(p.y-(height(p.x,p.z)??0))<.26;
   if(!aboard)liftArmed=true;
   if(aboard&&liftArmed&&save(true)&&j().command('cityVisit','terrace',{x:p.x,z:p.z})){
    enterRoof(false,{yaw:roofControls.yaw(),heading:headingAngle()});return true;
   }
  }
  // The motor and camera run every frame. Labels and nearby contacts only need a ten-hertz refresh.
  streetHudElapsed+=dt;
  if(dt>0&&streetHudElapsed<.1)return;
  dt=streetHudElapsed;streetHudElapsed=0;
  const p=position();
  markers.update(data().discoveredRifts,p.x,p.z);
  const portal=closestEntrance(data().discoveredRifts,p.x,p.z);
  const distanceSquared=site=>(p.x-site.x)**2+(p.z-site.z)**2;
  if(distanceSquared(stops.westpier)<65**2)gauge.show(stops.westpier,pierTide(data().hours).low);
  else gauge.hide();
  const {site,distance:nearestDistance}=nearestStop(p);
  nearest=site;
  const player=data(),commute=!!player.city?.roofWalk;
  const tracking=commute?null:trackedPlace(player),s=tracking??stops[target];
  const d=Math.sqrt(distanceSquared(s)),close=withinNpcReach(p,nearest);
  const isDoor=nearest.id==='home'||nearest.id==='terrace';
  const nextNpc=nearest.id!=='terrace'&&!isDoor&&nearestDistance<45**2&&showStreetCast()&&r.streetReadyAt(nearest.x,nearest.z)?nearest:null;
  if(nextNpc!==visibleNpc){
   if(nextNpc){npc??=figure(r,'staff');npc(nextNpc.x,nextNpc.y,nextNpc.z,nextNpc.yaw);}else npc?.(0,-900,0);
   visibleNpc=nextNpc;
  }
  const canEnter=portal&&data().stage>0;
  talk.hidden=(!close||isDoor)&&!canEnter;
  if(canEnter){const label='进入'+portal.name;if(talkLabel.textContent!==label)talkLabel.textContent=label;}else if(close&&!isDoor){
   const action='与'+nearest.person+'交谈';
   if(talkLabel.textContent!==action)talkLabel.textContent=action;
  }
  const name=nearestDistance<65**2?nearest.label:'上海街道';
  updateCorners(player,player,name,p.x,p.z,headingAngle(),walkingRoute?target:null,commute?approachPath(p.x,p.z):null);
  const title=player.tasksSuspended?'':commute?'去七街大厦天台':mainObjective(player,j().questTitle()).title;showTaskTitle(title);
  if(commute)walkingRoute=d>2.6;
  else if(d<=2.6)walkingRoute=false;
  if(walkingRoute||tracking&&d>2.6){
   route.hidden=false;
   const dx=s.x-p.x,dz=s.z-p.z;
   const dir=(Math.abs(dz)>1?(dz>0?'北':'南'):'')+(Math.abs(dx)>1?(dx>0?'东':'西'):'');
   const next=commute?rooftopDirections(p.x,p.z):null;
   const label=next?'七街大厦　'+next.direction+' · '+Math.ceil(next.remaining)+' 米':s.label+' · '+Math.round(d)+' 米'+(dir?' · '+dir:'');
   if(route.textContent!==label)route.textContent=label;
  }else route.hidden=true;
  if(currentPanel==='contact'&&!close)dismiss();
  if(!sense&&!currentPanel&&(saveTimer+=dt)>3){saveTimer=0;save();}
 }
 function characterPage(page){
  currentPanel=page;const d=data();
  heading({profile:'人物属性',skills:'技法与配招',bag:'随身物品'}[page],'');
  const header=document.createElement('header'),close=button('关闭',dismiss);
  header.className='sheet-heading';close.className='dialog-close';
  header.append(box.querySelector('h2'),close);box.replaceChildren(header);
  if(page==='profile')renderProfile(box,d);
  if(page==='skills')renderTechniques(box,data,id=>j().command('equip',id),null,
   {canStudy:()=>canTravel()&&safeStudy(data()),commit:(...args)=>j().command(...args),error:()=>j().commandError()});
  if(page==='bag')renderInventory(box,d,null,(slot,id)=>j().command('setQuickItem',id,{slot}));
 }
 const pages={map,explore:()=>prepareAction('scan',()=>explore()),profile:()=>characterPage('profile'),skills:()=>characterPage('skills'),bag:()=>characterPage('bag'),pause:menu,
  tasks:()=>guide('tasks'),inbox:()=>guide('inbox'),realm:()=>guide('realm')};
 const canUseHud=()=>!flight.flying||flight.phase==='flight';
 for(const el of root.querySelectorAll('[data-action]'))el.onclick=()=>{if(canUseHud())pages[el.dataset.action]();};
 root.querySelector('.street-quest').onclick=()=>{if(canUseHud())(data().city?.roofWalk?map:pages.tasks)();};
 talk.onclick=contact;route.onclick=()=>{if(data().city?.roofWalk){map();return;}if(data().trackedPlace){
  if(!data().tasksSuspended){guide('tasks');return;}
  j().command('trackPlace',null);
 }walkingRoute=false;route.hidden=true;};
 function key(code,down,repeat){
  if(sense){if(code==='Escape'&&down&&!repeat)dismiss();return true;}
  if(currentPanel){if(code==='Escape'&&down&&!repeat)dismiss();return true;}
  if(flight.flying){
   if(down&&!repeat&&canUseHud()){
    if(code==='KeyM')map();
    if(code==='KeyL')guide('tasks');
    if(code==='KeyH')guide('inbox');
    if(code==='Escape')menu();
   }
   return !['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(code);
  }
  if(!enabled)return false;
  if(roof.phase){
   if(down&&!repeat){
    if(code==='KeyE')roof.interact();
    if(roof.phase==='roof'){
     if(code==='KeyM')map();
     if(code==='KeyL')guide('tasks');
     if(code==='Escape')menu();
    }
   }
   return !['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(code);
  }
  const action={KeyM:map,KeyE:contact,KeyL:pages.tasks,KeyH:pages.inbox,KeyN:()=>guide('events'),KeyO:()=>guide('craft'),KeyX:pages.skills,KeyI:pages.profile,KeyB:pages.bag,KeyC:pages.skills,Escape:menu}[code];
  if(!action)return false;
  if(down&&!repeat)action();
  return true;
 }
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
 return {menu,transferFeedback(text){const message=document.createElement("p");message.setAttribute("role","status");message.textContent=text;box.append(message);},stick,enterResidence,canBoard:()=>!currentPanel&&!sense,explore,advanceSense,updateMarkers(p){if(p)markers.update(data().discoveredRifts,p.x,p.z);else markers.clear();},enterRoof,battleYard,show,hide,map,previewMap,materials,tick,key,save,active:()=>enabled,stops,root,inspect:()=>enabled?{target,flight:flight.phase||null,portal:closestEntrance(data().discoveredRifts,position().x,position().z)?.id,roof:roof.phase||null,nearest:nearest?.id,panel:currentPanel,senseRadius:sense?.radius??null,distance:nearest?Math.hypot(position().x-nearest.x,position().z-nearest.z):null}:null,dispose(){roof.dispose();hide();window.removeEventListener('pagehide',saveOnHide);root.remove();}};
}
