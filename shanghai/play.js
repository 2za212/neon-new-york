import {SCREEN_ASPECT,mountLandscape} from './landscape.js';
import {createTransferredHost,observeResidentRender,transferredEntrances} from './transferred/host.js';
import {mountStick,movementAxes} from './gamepad.js';
import {createHomeOpening} from './home-opening.js';
import {landings,onFreightDeck,freightLifts,freightLiftSigns,freightCameraBoom} from './freight-deck.js';
import {rooftopPieces} from './rooftop.js';
import {schoolGate,schoolGateWall} from './school-gate.js';
import {streetJourney} from './street-journey.js';
import {cultivation} from './cultivation.js';
import {cultivationSet} from './cultivation-set.js';
import {chapter} from './prologue.js';
import {sportsHall,streetStops} from './prologue-set.js';
import {streetWall,clearStreetBoom} from './street-walls.js';
import {pedestrians} from './walkers.js';
import {serviceFront,feederCrossing} from './service-front.js';
import {entranceFinishes} from './entrance-finishes.ts';
import nightViews from './night-views.json';
import home from './home.json';
import grid from './walk-grid.json';
import {streetHeight as height} from './city-ground.js';
import {cityBounds,cityPassage,citySupport,clearWalkableBoom,isRiverWater,waterLevel} from './city-surfaces.js';
import {riverSwim} from './river-swim.js';
import {riverEffects} from './river-effects.js';
import duration from './durations.json';
import {Vector3 as Vec,Pose,quaternion,clamp} from './spatial.js';
import {createMotor,cameraClearance} from './motor.js';
import {createCombat} from './combat.js';
import {skillBindings} from './skills.js';
import {battleDraw} from './battle-draw.js';
const position=(a)=>new Vec(...a), H=12000, skyOrigin=new Vec(20,468*.445+3.4,410);
const door=position(grid.door),gate=new Vec(20,.315,417),exit=new Vec(7.78,0,4.90);
const insideGate=5.40,outsideGate=door.z-.20,gateHalfWidth=.45;
const residenceWalkSpeed=1.35;
function floor(x,z){if(x>=-5.95&&x<=6.04&&z>=-4.74&&z<=4.73||x>=5.92&&x<=7.18&&z>=-2.60&&z<=.98)return 3.06;if(x>=7.14&&x<=8.46&&z>=-2.60&&z<4.32)return z<-.90?3.06:3.06*(1-(Math.floor((z+.9)/.29)+1)/18);if(x>=6.04&&x<=8.46&&z>=4.32&&z<=5.56)return 0;return null;}
function sign(line,sub,width=512){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=192;
 const ctx=canvas.getContext('2d'),wide=width>512;
 ctx.fillStyle='#35585b';ctx.fillRect(0,0,width,192);
 ctx.strokeStyle='#9eaba0';ctx.lineWidth=5;ctx.strokeRect(8,8,width-16,176);
 ctx.fillStyle='#ede2c8';if(wide)ctx.textAlign='center';
 ctx.font=`bold ${wide?84:72}px Microsoft YaHei`;ctx.fillText(line,wide?width/2:25,wide?100:91);
 ctx.font=`${wide?40:36}px Microsoft YaHei`;ctx.fillText(sub,wide?width/2:26,153);
 return canvas;
}
export function startGame(sim,render,{startEncounter,transferred}={}){
 const resident=transferred?observeResidentRender(render):null,r=resident?.render??render;
 const releaseScreen=mountLandscape();
 const requested=new URLSearchParams(location.search).get('view');
 let overlook=Object.hasOwn(nightViews,requested)?nightViews[requested]:nightViews.bend;
 const pieces=[];
 for(const [line,sub,x,y,z,w,h,rot] of [['二楼','七街里 · 2 号楼',7.63,4.48,-2.53,.68,.28,0],['201','二单元',6.16,4.83,-.46,.45,.22,Math.PI/2],['单元出口','七街里',7.76,2.66,5.51,.76,.29,Math.PI]])pieces.push({kind:'sign',image:sign(line,sub),position:[H+x,y,z],scale:[w,h,1],rotation:quaternion(0,rot,0),color:'#ffffff'});
 const signs=[...sportsHall(sign),...cultivationSet(sign),...streetStops(sign)].filter(p=>p.kind==='sign');
 const doorLeaf=home.filter(p=>p.position[2]>5.4&&p.position[2]<5.56&&p.position[0]>7.4&&p.position[0]<8&&p.position[1]<2.3)
  .map(p=>({...p,id:r.model('cube',p.color)}));
 let doorAngle=-1;
 const exitWall=home.find(p=>p.solid&&p.position[2]===5.65);
 const jambs=[[6.61,1.19],[8.41,.35]].map(([x,w])=>({...exitWall,position:[x,1.04,5.65],scale:[w,2.08,.13]}));
 const colliders=[...home.filter(p=>p.solid&&p!==exitWall),...jambs].map(p=>({min:position(p.position.map((v,i)=>v-p.scale[i]/2)),max:position(p.position.map((v,i)=>v+p.scale[i]/2))}));
 const spawn=new Vec(-3.1,3.06,-2.23),inside=createMotor({ground:(x,z)=>floor(x,z)??-20,isPlayable:(x,z)=>floor(x,z)!==null,bounds:{minX:-6.05,maxX:8.64,minZ:-4.85,maxZ:5.75},colliders},spawn,residenceWalkSpeed);
 let freightLevel=false;
 const freight=freightLifts(r);
 const waterFX=riverEffects(r),swim=riverSwim({water:isRiverWater,ground:height,
  blocked:(x,z)=>streetWall(x,z)||schoolGateWall(x,z),splash:waterFX.splash});
 const onBridge=p=>Math.abs(p.y-32)<.42&&onFreightDeck(p.x,p.z);
 const street=createMotor({ground:(x,z,limit)=>citySupport(x,z,limit)??-20,isPlayable:(x,z,radius,foot)=>{
  if(freightLevel||onBridge(street.position))return onFreightDeck(x,z,radius);
  return cityPassage(x,z,foot);
 },bounds:cityBounds,colliders:[]},door,1.35);
 let altitude=0;const airWorld={spawn:new Vec(0,0,1),ground:()=>altitude,bounds:{minX:-13,maxX:13,minZ:-13,maxZ:13},colliders:[]},air=createMotor(airWorld,airWorld.spawn,1.35);
 let boom=null,followY=null;
 let mode='',motor=inside,yaw=.252,pitch=.16,heading=0,impulse={},lastAct=null,actTime=0,held=new Set(),heldSkills=new Map(),history=[],fights=0,drag=null,ready=false,headline='',elapsed=0;
 const crowd=pedestrians(r.model,r.pose);
 const scene=battleDraw(r),avatar={group:new Pose(),walkingSpeed:1.35,getActionDuration:k=>duration[k]||0,playAction(k,options={}){if(!duration[k])return false;lastAct=k;actTime=0;r.motion(k,true,(options.reverse?-1:1)*duration[k]/(options.duration||duration[k]));return true;},clearAction(){lastAct=null;},getActionProgress:k=>k===lastAct?actTime/(duration[k]||1):null};
 for(const name of ['hand_l','hand_r']){const hand=new Pose();hand.name=name;hand.isBone=true;hand.getWorldPosition=out=>{const p=r.hand(name);return p?out.set(...p).sub(skyOrigin):out.copy(avatar.group.position).add(new Vec(0,1.1,0));};avatar.group.add(hand);}
 const combat=createCombat({scene,world:airWorld,motor:air,avatar,effects:scene.effects,patrolHome:new Vec(0,0,-3.4),mysticContext:{session:sim,assets:{blade:true},allowEmptyDash:true,camera:{aimDistance:(ground,range)=>clamp(5/Math.tan(Math.max(.12,pitch+.20)),1,range)},onCast:id=>{sim.cast(id);history.push(id);}}});
 const ui=document.createElement('section');ui.id='native-shanghai';ui.innerHTML='<div class="place"><b id="native-site"></b><small id="native-info"></small></div><div class="actions"><button data-act="cultivation">上海篇 · 开始修行</button><button data-act="chapter">上海篇 · 觉醒前夜</button><button data-act="interact">互动 E</button><button data-act="camera">角色眼高 V</button><button data-act="walk">逛七街夜市</button><button data-act="view">江湾全景</button><select data-act="lookout" aria-label="城市观景点"></select></div><div class="skills"></div><div class="hint"></div>';
 const style=document.createElement('style');style.textContent='#native-shanghai{position:fixed;inset:0;z-index:10;pointer-events:none;font:14px/1.4 system-ui,"Microsoft YaHei",sans-serif;color:#f3eddb}.place,.actions,.skills,.hint{position:absolute}.place{top:14px;left:16px;padding:8px 14px;background:#13232de9;border-left:3px solid #e6ae7d}.place b{font-size:16px}.place small{display:block;color:#bdcbc7}.actions{top:14px;right:16px;display:grid;gap:6px}.skills{right:14px;bottom:43px;display:flex;gap:4px;flex-wrap:wrap;max-width:70vw;justify-content:flex-end}.hint{right:15px;bottom:12px;padding:4px 8px;background:#13232cde}.actions select,.actions button,.skills button{pointer-events:auto;cursor:pointer;border:1px solid #728788;border-radius:4px;background:#14252fee;padding:5px 8px;color:#f6eee0}#native-shanghai [hidden]{display:none}';ui.append(style);(document.getElementById("game-ui")||document.body).append(ui);
 const label=ui.querySelector('#native-site'),info=ui.querySelector('#native-info'),hint=ui.querySelector('.hint'),bar=ui.querySelector('.skills'),act=ui.querySelector('[data-act=interact]'),view=ui.querySelector('[data-act=view]');const cameraButton=ui.querySelector('[data-act=camera]');let eyeLevel=false;
 const gameUI=document.getElementById('game-ui'),canvas=document.querySelector('#app');
 const opening=createHomeOpening(ui);
 const homePad=document.createElement('div');
 homePad.className='home-pad';
 homePad.setAttribute('role','group');
 homePad.setAttribute('aria-label','室内移动摇杆');
 ui.append(homePad);
 const homeStick=mountStick(homePad);
 function cameraToggle(){if(mode!=='street')return;eyeLevel=!eyeLevel;cameraButton.textContent=eyeLevel?'跟随视角 V':'角色眼高 V';cameraButton.setAttribute('aria-pressed',String(eyeLevel));}
 cameraButton.onclick=cameraToggle;
 const lookout=ui.querySelector('[data-act=lookout]');for(const [id,v] of Object.entries(nightViews))lookout.add(new Option(v.label,id));lookout.onchange=()=>{if(lookout.value==='map-location'){openSurveyView();return;}overlook=nightViews[lookout.value];walkButton.textContent=lookout.value.startsWith('freight-')?'前往货运梯':'逛七街夜市';yaw=0;pitch=.16;previousText='';};
 const walkButton=ui.querySelector('[data-act=walk]');let previousText='';
 let skyFrame=null;
 let cityAssets='idle',doorstepStarted=false;
 function loadExterior(p){
  if(cityAssets!=='idle')return;
  cityAssets='loading';
  journey.prepareAudio();
  r.ensureCity(p.x,p.z).then(()=>{cityAssets='ready';}).catch(error=>{cityAssets='error';console.error(error);});
 }
 function travel(next,p,continuous=false){if(next!=='home')loadExterior(next==='panorama'?{x:overlook.eye[0],z:overlook.eye[2]}:p);skyFrame=null;freightLevel=false;freight.reset();swim.reset();boom=null;followY=null;if(!continuous)held.clear();heldSkills.clear();impulse={};if(mode==='sky'){combat.interruptMystic();r.closeInstance();}mode=next;sim.travel(next==='panorama'?'':next);r.region(next);avatar.clearAction();motor=next==='home'?inside:next==='sky'?air:street;if(next==='sky'){r.openInstance('sky',skyOrigin.toArray());altitude=0;combat.reset();fights++;}motor.reset();motor.position.copy(p);sim.position(p.x,p.y,p.z);yaw=next==='home'&&p===spawn?.252:0;pitch=next==='sky'?.25:.16;bar.hidden=next!=='sky';act.hidden=next==='panorama';view.textContent=next==='panorama'?'回到住宅':'江湾全景';eyeLevel=false;cameraButton.hidden=next!=='street';cameraButton.textContent='角色眼高 V';cameraButton.setAttribute('aria-pressed','false');walkButton.hidden=next!=='panorama';lookout.hidden=next!=='panorama';lookout.value=Object.keys(nightViews).find(k=>nightViews[k]===overlook)||'bend';walkButton.textContent=lookout.value.startsWith('freight-')?'前往货运梯':'逛七街夜市';previousText='';}
 function near(p,radius){return motor.position.distanceTo(p)<radius}
 function interact(){
  if(mode==='home'&&near(spawn,1.7)){
   if(opening.phase==='leave'&&journey.data().stage>0&&journey.enterSite('home'))opening.finish();
   else headline='已休息';
  }else if(mode==='street'&&near(gate,4.5))travel('sky',airWorld.spawn);
  else if(mode==='sky')travel('street',gate);
 }
 function homeThreshold(previous,dt){
  const p=motor.position;
  if(mode==='home'){
   const approach=p.y<.3&&Math.abs(p.x-exit.x)<.71&&p.z>4.26;
   const next=doorAngle+(Number(approach)-doorAngle)*(1-Math.exp(-dt*12));
   if(Math.abs(next-doorAngle)>.0001){
    doorAngle=next;
    const turn=-Math.PI*.56*Math.max(0,doorAngle),c=Math.cos(turn),s=Math.sin(turn);
    for(const part of doorLeaf){
     const [x,y,z]=part.position,dx=x-8.30,dz=z-5.55;
     r.pose(part.id,[H+8.30+dx*c+dz*s,y,5.55+dz*c-dx*s],quaternion(0,turn,0),part.scale);
    }
   }
   if(p.y>.32||p.z<insideGate||previous>insideGate+.03||p.z<=previous||doorAngle<.42||Math.abs(p.x-exit.x)>gateHalfWidth)return false;
   const x=door.x-(p.x-exit.x),z=outsideGate-.24,y=height(x,z)??door.y,angle=yaw+Math.PI,facing=heading+Math.PI;
   if(opening.phase==='leave'){
    if(!journey.command('leaveHome',null,{x,y,z}))return false;
    homeStick.reset();opening.finish();
    city.show(journey.data().city.target,{restore:true,arrival:{yaw:angle,heading:facing}});
   }else{travel('street',new Vec(x,y,z),true);street.reset(facing);street.position.set(x,y,z);yaw=angle;}
   return true;
  }
  if(mode!=='street'||Math.abs(p.y-door.y)>.42||Math.abs(p.x-door.x)>gateHalfWidth||
    previous>outsideGate||p.z<outsideGate||p.z<=previous)return false;
  const localX=exit.x-(p.x-door.x),angle=yaw+Math.PI,facing=heading+Math.PI;
  if(city.active())return city.enterResidence(localX,angle,facing);
  returnToDoor(localX,angle,facing,false);
  return true;
 }
 function beginStreet(){
  if(overlook===nightViews['freight-west']||overlook===nightViews['freight-east']){
   const stop=landings[overlook===nightViews['freight-west']?0:1];
   travel('street',position(stop.street));yaw=Math.atan2(.987688,.156434);return;
  }
  const v=nightViews.market, p=new Vec(121,0,-187);p.y=height(p.x,p.z)??0;
  travel('street',p);yaw=Math.atan2(v.eye[0]-v.target[0],v.eye[2]-v.target[2]);
 }
 walkButton.onclick=beginStreet;
 function updateUI(){
  if(mode==='panorama'){
   const {street,architecture,near,districts}=r.detailStats;
   const ready=districts.nearReady&&[street,architecture,near].every(layer=>layer.loaded===layer.wanted);
   const status=ready?'ready':'loading';
   if(ui.dataset.streetDetail!==status)ui.dataset.streetDetail=status;
   const panoramaStatus=districts.settled?'ready':'loading';
   if(ui.dataset.panoramaDetail!==panoramaStatus)ui.dataset.panoramaDetail=panoramaStatus;
  }
  const s=mode==='sky'?combat.getState():null,loc=mode==='home'?'七街里 · 2 号楼 201 室':mode==='street'?(near(gate,8)?'东方明珠 · 塔下登乘口':near(new Vec(121,0,-187),58)?'七街 · 鲜货夜市':near(new Vec(51,0,-131),47)?'七街 · 后勤背巷':near(new Vec(128,0,166),47)?'滨江步道 · 码头':near(door,50)?'七街 · 滨江住区':'七街 · 滨江街区'):mode==='sky'?'东方明珠 · 塔顶空域':overlook.label;let sub=s?'体力 '+s.playerHP+'/100　巡检机 '+s.npcHP+'/96　'+(s.npcHP?s.feedback||'巡航支援已到位':'战斗胜利'):mode==='home'?(headline):mode==='street'?(near(gate,4.5)?'按 E 登塔':'沿街步行 · 拖动查看周围'):(overlook===nightViews.bend?'两岸夜景':'街面夜景');
 if(freightLevel)sub='32 米连桥';
 if(mode!=='home'&&cityAssets==='loading')sub+=' · 街区载入中';
 if(mode!=='home'&&cityAssets==='error')sub+=' · 街区载入失败';
 const leaving=opening.phase==='leave';
 act.hidden=mode==='home'?(leaving?!(journey.data().stage>0&&near(spawn,1.7)):!near(spawn,1.7)):mode==='street'?!near(gate,4.5):mode!=='sky';
 const text=loc+sub;if(text!==previousText){label.textContent=loc;info.textContent=sub;hint.textContent=leaving?'':mode==='sky'?'WASD 移动 · R/F 升降 · J 普攻 · K 闪避 · 1–7 技能':'WASD 移动 · 拖动转向 · Shift 跑 · 空格跳 · E 互动';previousText=text;}}
 const story=chapter({r,sim,ui,travel,street,height,cameraQ,startEncounter,free:()=>travel("home",spawn)});const oldChapter=ui.querySelector("[data-act=chapter]");oldChapter.onclick=story.open;
 function prepareExit(){
  if(cityAssets!=='idle'||doorstepStarted)return;
  doorstepStarted=true;
  r.prepareDoorstep(door.x,door.z).catch(error=>console.warn('Apartment street preload',error));
 }
 function returnToDoor(x=exit.x,angle=0,facing=Math.PI,story=true){
  travel('home',new Vec(x,0,exit.z),true);inside.reset(facing);inside.position.set(x,0,exit.z);yaw=angle;
  if(story){opening.atDoor();act.textContent='静修';act.hidden=true;}
 }
 function resumeResidenceWalk(angle,facing,keys){
  yaw=angle;heading=facing;pitch=.16;boom=null;followY=null;
  carryMovement(keys);
  opening.atDoor();act.textContent='静修';prepareExit();
 }
 function carryMovement(keys=[]){
  for(const code of keys)if(movementKeys.has(code)||code==='ShiftLeft'||code==='ShiftRight')held.add(code);
 }
 function moveStreet(seat,angle,arrival){
  if(arrival?.continuous&&mode==='street')followY=null;
  else travel('street',new Vec(...seat),!!arrival);
  if(arrival){street.reset(arrival.heading);street.position.set(...seat);carryMovement(arrival.keys);}
  freightLevel=onBridge(street.position);yaw=angle;
 }
 const city=streetJourney({r,ui,height,returnToDoor,transporting:()=>freight.moving,waterSplash:waterFX.splash,move:moveStreet,position:()=>motor.position,headingAngle:()=>heading,stopWalking:()=>{held.clear();impulse={};},getJourney:()=>journey,roofControls:{yaw:()=>yaw,pitch:()=>pitch,turn:a=>{yaw=a;},axes:stick=>movementAxes(held,stick,true),sprinting:()=>held.has('ShiftLeft')||held.has('ShiftRight'),braking:()=>held.has('KeyS')||held.has('ArrowDown'),cameraQ,aspect:SCREEN_ASPECT}});
 const approach=entranceFinishes(city.stops,height,streetWall);
 r.view.install([...pieces,...signs.filter(p=>p.position[0]>10000)],
  [...rooftopPieces(sign),...schoolGate(sign),...serviceFront(),...feederCrossing(),...freightLiftSigns(sign),...approach,...signs.filter(p=>p.position[0]<=10000)]);
 const residence={motor:inside,colliders,walkSpeed:residenceWalkSpeed,resumeWalking:resumeResidenceWalk};
 const journey=cultivation({r,sim,ui,travel,cameraQ,city,residence,transferred:{available:!!transferred,enter:openTransferred}});ui.querySelector('[data-act=cultivation]').onclick=()=>{if(!openAtResidence())journey.resume();};
 const transferMenu=document.createElement('details');transferMenu.className='native-expeditions';transferMenu.hidden=!transferred;
 transferMenu.innerHTML='<summary>副本与试炼</summary><div class="native-expedition-list"></div><p role="status"></p>';
 const transferStyle=document.createElement('style');transferStyle.textContent='.native-expeditions{position:fixed;z-index:19;top:14px;left:50%;transform:translateX(-50%);width:154px;color:#e7eee8;font:13px/1.5 system-ui;pointer-events:auto}.native-expeditions[hidden]{display:none}.native-expeditions>summary{padding:8px 14px;border:1px solid #738c8d;border-radius:4px;background:#142a34ef;cursor:pointer;text-align:center}.native-expeditions[open]{width:min(330px,80vw);background:#142a34f5;padding:0 10px 10px;border:1px solid #738c8d;border-radius:4px}.native-expeditions[open]>summary{border:0;border-bottom:1px solid #536f76}.native-expedition-list{display:grid;gap:7px;padding-top:9px}.native-expedition-list button{pointer-events:auto;cursor:pointer;min-height:42px;border:1px solid #738c8d;border-radius:3px;color:#eef3e9;background:#233b46;text-align:left;padding:6px 10px;font:inherit}.native-expedition-list small{display:block;color:#b3cdca;font-size:11px}.native-expedition-list button:disabled{opacity:.45;cursor:default}.native-expeditions p{font-size:12px;margin:7px 2px 0}.native-expeditions p:empty{display:none}';
 transferMenu.append(transferStyle);(gameUI||document.body).append(transferMenu);
 const transferStatus=transferMenu.querySelector('p'),transferButtons=[];
 for(const entrance of transferredEntrances){const button=document.createElement('button');button.type='button';button.dataset.transferredMode=entrance.mode;button.innerHTML='<strong>'+entrance.title+'</strong><small>'+entrance.detail+'</small>';button.onclick=()=>{void openTransferred(entrance.mode);};transferMenu.querySelector('.native-expedition-list').append(button);transferButtons.push(button);}
 const weaponButton=document.createElement('button');weaponButton.type='button';weaponButton.dataset.transferredWeapon='';weaponButton.onclick=async()=>{
  if(!transferred?.setWeapon)return;const weapon=transferred.getState?.().weapon==='rapier'?null:'rapier';
  try{const accepted=await transferred.setWeapon(weapon);transferStatus.textContent=accepted===false?'请落地并结束当前动作后再更换武器。':'';updateTransferMenu();}
  catch(error){transferStatus.textContent=error.message;}
 };transferMenu.querySelector('.native-expedition-list').append(weaponButton);
 const transferHost=createTransferredHost(transferred,{
  capture:()=>({mode,motor,position:motor.position.clone(),velocity:motor.velocity.clone(),heading,yaw,pitch,eyeLevel,boom,followY,freightLevel,skyFrame,
   uiHidden:ui.hidden,cityHidden:city.root.hidden,journey:null}),
  suspend(snapshot){
   held.clear();heldSkills.clear();impulse={};drag=null;homeStick.reset();city.stick.reset();combat.clearInput();
   snapshot.journey=journey.suspendForTransferred();ui.hidden=city.root.hidden=true;transferMenu.open=false;transferMenu.hidden=true;
   r.setTransferredActive?.(true);
  },
  restore(snapshot){
   ({mode,motor,heading,yaw,pitch,eyeLevel,boom,followY,freightLevel,skyFrame}=snapshot);
   motor.position.copy(snapshot.position);motor.velocity.copy(snapshot.velocity);held.clear();heldSkills.clear();impulse={};drag=null;
   ui.hidden=snapshot.uiHidden;city.root.hidden=snapshot.cityHidden;journey.resumeFromTransferred(snapshot.journey);
   resident?.reset();previousText='';r.setTransferredActive?.(false);sim.position(motor.position.x,motor.position.y,motor.position.z);
   transferMenu.hidden=!transferred;canvas.focus?.({preventScroll:true});updateTransferMenu();
  },
  onError(error){transferMenu.open=true;transferStatus.textContent='副本载入失败：'+error.message;},
 });
 function canOpenTransferred(){return !!transferred&&ready&&!(opening.phase&&opening.phase!=='leave')&&!story.active()&&!freight.moving&&journey.canEnterTransferred()&&!(mode==='sky'&&combat.getState().role);}
 async function openTransferred(selected){
  if(!canOpenTransferred()){transferStatus.textContent='请结束当前对话、仪式或战斗动作后进入副本。';return false;}
  transferStatus.textContent='';return transferHost.enter(selected);
 }
 function updateTransferMenu(){
  transferMenu.hidden=!transferred||transferHost.active;
  for(const button of transferButtons)button.disabled=!canOpenTransferred();
  const weapon=transferred?.getState?.().weapon??null;
  weaponButton.textContent=weapon==='rapier'?'卸下细剑 · 当前持剑':'装备细剑 · 当前徒手';weaponButton.setAttribute('aria-pressed',String(weapon==='rapier'));
  weaponButton.hidden=!transferred?.setWeapon;
 }
 function key(code,down,repeat=false){
  if(transferHost.active)return;
  if(opening.phase&&opening.phase!=='leave'){
   if(code==='KeyE'&&down&&!repeat)opening.confirm();
   return;
  }
  if(city.key(code,down,repeat)||journey.key(code,down,repeat)||story.key(code,down,repeat))return;if(down)held.add(code);else held.delete(code);const slot=Number(code.slice(5))-1;if(code.startsWith('Digit')&&skillBindings[slot]&&mode==='sky'){const sk=skillBindings[slot];if(down&&!repeat){if(sk.hold)heldSkills.set(code,performance.now());else impulse.mystic={id:sk.id}}if(!down&&heldSkills.has(code)){impulse.mystic={id:sk.id,aimed:performance.now()-heldSkills.get(code)>350};heldSkills.delete(code);}return;}if(!down||repeat)return;if(code==='KeyV')cameraToggle();if(code==='KeyE')interact();if(code==='Space')impulse.jump=true;if(code==='KeyJ')impulse.slash=true;if(code==='KeyU')impulse.punch=true;if(code==='KeyK')impulse.dodge=held.has('KeyA')?'left':held.has('KeyD')?'right':held.has('KeyS')?'back':'forward';
 }
 const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
 const kd=e=>{if(e.repeat&&movementKeys.has(e.code))return;if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;if(e.code!=='Escape'&&e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;if(['Space','Enter'].includes(e.code)&&e.target.closest?.('button,a'))return;key(e.code,true,e.repeat);if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&!e.target.closest?.('[role=dialog]'))e.preventDefault();},ku=e=>key(e.code,false);
 function blur() {
  if(transferHost.active){held.clear();heldSkills.clear();impulse={};drag=null;homeStick.reset();city.stick.reset();return;}
  homeStick.reset();
  city.stick.reset();
  drag=null;
  combat.clearInput();
  journey.blur();
  story.blur();
  held.clear();
  heldSkills.clear();
  impulse={};
 }
 const onVisibility=()=>{if(document.hidden)blur();};
 document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',blur);
 const down=e=>{if(transferHost.active)return;if((opening.phase&&opening.phase!=='leave')||journey.active()||drag)return;drag=[e.clientX,e.clientY,e.pointerId];canvas.setPointerCapture(e.pointerId);},move=e=>{if(transferHost.active)return;if(drag?.[2]!==e.pointerId)return;yaw-=(e.clientX-drag[0])*.006;pitch=clamp(pitch+(e.clientY-drag[1])*.004,-.4,.92);drag=[e.clientX,e.clientY,e.pointerId];},up=e=>{if(drag?.[2]===e.pointerId)drag=null;};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('lostpointercapture',up);canvas.addEventListener('pointercancel',up);window.addEventListener('keydown',kd);window.addEventListener('keyup',ku,true);window.addEventListener('blur',blur);
 act.onclick=interact;view.onclick=()=>{overlook=nightViews.bend;travel(mode==='panorama'?'home':'panorama',mode==='panorama'?spawn:door);};
 for(const [i,s] of skillBindings.entries()){const b=document.createElement('button');b.textContent=(i+1)+' '+s.title;b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);key('Digit'+(i+1),true)};b.onpointerup=()=>key('Digit'+(i+1),false);bar.append(b);}
 // A shared map link can open an individual frontage without reloading the city.
 function openSurveyView(){
  if(transferHost.active||opening.phase)return;
  const fragment=new URLSearchParams(location.hash.slice(1));
  const raw=fragment.get('tour');if(!raw)return;
  const v=raw.split(',').map(Number);
  if(v.length!==6||!v.every(Number.isFinite)||v.some((n,i)=>Math.abs(n)>(i%3===1?1600:4096))||Math.hypot(v[0]-v[3],v[1]-v[4],v[2]-v[5])<.05)return;
  const title=(fragment.get('site')||'街区定位').slice(0,48);
  let option=lookout.querySelector('option[value="map-location"]');
  if(!option){option=new Option(title,'map-location');lookout.add(option);}else option.text=title;
  overlook={label:title,eye:v.slice(0,3),target:v.slice(3)};
  if(mode!=='panorama')travel('panorama',door);
  yaw=0;pitch=.16;previousText='';lookout.value='map-location';walkButton.textContent='逛七街夜市';
 }
 window.addEventListener('hashchange',openSurveyView);
 if(new URLSearchParams(location.search).get('walk')==='market')beginStreet();else travel(Object.hasOwn(nightViews,requested)?'panorama':'home',spawn);
 openSurveyView();
 const query=new URLSearchParams(location.search);
 const entry=query.get('play');
 const transferredStart={'enemy-arena':'practice','dungeon-1':'dungeon','dungeon':'dungeon','memory-cave':'memory-cave','memory-cave-boss':'memory-cave-boss'}[entry??query.get('start')];
 let enterTransferred=transferredStart;
 const legacyTasksActive=!journey.data().tasksSuspended;
 oldChapter.hidden=!legacyTasksActive;
 let enterChapter=entry==='prologue'&&legacyTasksActive;
 let previewBattle=entry;
 const startsJourney=!transferredStart&&(entry==='cultivation'||entry==='school'||entry==='prologue'&&!legacyTasksActive||(!query.has('play')&&!query.has('view')&&!query.has('walk')&&mode==='home'));
 function openAtResidence(){
  const saved=journey.data();
  if(saved.city?.mode==='doorway'){
   returnToDoor();prepareExit();return true;
  }
  if(saved.stage>1||saved.area!=='home'||saved.flags.leftHome||saved.city)return false;
  if(mode!=='home')travel('home',spawn);
  act.hidden=true;
  opening.start(saved.stage?'先出门看看，找个地方练练基础剑诀。':undefined);
  return true;
 }
 let enterJourney=startsJourney&&!openAtResidence();
 ready=true;
 function cityFrame(dt){dt=Math.min(.05,dt);
 // Stream the street during the story panel while the player is still at home.
 if(opening.phase==='world')prepareExit();
 elapsed+=dt;waterFX.tick(elapsed);
 if(ready&&(['grid','rail','crystal','crown','wild','tower'].includes(previewBattle))&&!document.getElementById('game-ui')?.inert){
  if(previewBattle==='tower')travel('sky',airWorld.spawn);else journey.previewEncounter();
  previewBattle=null;
 }
 if(enterChapter&&ready&&!document.getElementById("game-ui")?.inert){enterChapter=false;story.open();}if(enterJourney&&ready&&!document.getElementById("game-ui")?.inert){enterJourney=false;journey.resume();}city.advanceSense(dt);if(journey.tick(dt)||story.tick(dt))return;if(city.tick(dt)){const p=motor.position;sim.position(p.x,p.y,p.z);return;}if(mode!=='home'&&mode!=='sky'){r.transit(elapsed,mode==='street'?motor.position:undefined);crowd(elapsed,mode==='street'?motor.position:mode==='sky'?skyOrigin:{x:overlook.eye[0],y:overlook.eye[1],z:overlook.eye[2]},mode==='street'?height:null,mode==='street'?yaw:mode==='panorama'?Math.atan2(overlook.eye[0]-overlook.target[0],overlook.eye[2]-overlook.target[2])+yaw:null,SCREEN_ASPECT);}else{crowd(elapsed,null,null,null,1);}scene.start();if(mode==='panorama'){
 const eye=new Vec(...overlook.eye),target=new Vec(...overlook.target),d=eye.clone().sub(target);r.camera(eye.toArray(),cameraQ(Math.atan2(d.x,d.z)+yaw,Math.atan2(d.y,Math.hypot(d.x,d.z))+pitch-.16),SCREEN_ASPECT);r.actor([H,-100,0],0,false);scene.finish(false);updateUI();return;}
 if(opening.phase&&opening.phase!=='leave'){
  r.camera([H-4.66,4.14,-4.03],cameraQ(-Math.PI*.78,.18),SCREEN_ASPECT);
  r.actor([H,-100,0],0,false);
  scene.finish(false);
  if(!gameUI?.inert&&!document.hidden)opening.tick(dt);
  return;
 }
 if(opening.phase==='leave'&&motor.position.x>0)prepareExit();
 if(!city.active())yaw+=((held.has('ArrowLeft')?1:0)-(held.has('ArrowRight')?1:0))*dt*1.8;
 const axes=movementAxes(held,opening.phase==='leave'?homeStick.axis:city.stick.axis,city.active());
 const wading=mode==='street'&&motor.position.y<=waterLevel+.08;
 const input={moveX:axes.x,moveZ:-axes.z,speedScale:wading?.42:1,sprint:held.has('ShiftLeft')||held.has('ShiftRight'),jump:impulse.jump&&!wading,skillAim:heldSkills.size?skillBindings[Number([...heldSkills.keys()][0].slice(5))-1].id:null};
 const previous=mode==='home'||mode==='street'?motor.position.z:null;
 const trip=mode==='street'?freight.tick(motor.position,freightLevel||motor.position.y>31.7&&onFreightDeck(motor.position.x,motor.position.z),dt,city.canBoard()):null;
 const stroke=!trip&&mode==='street'?swim.step(motor.position,axes,yaw,heading,dt,street.velocity):null;
 let st;
 if(stroke){
  if(stroke.landed){
   const p=motor.position.toArray();street.reset(stroke.heading);street.position.set(...p);
  }
  st={heading:stroke.heading,speed:0,grounded:stroke.landed};
 }else if(trip){
  st={heading,speed:0,grounded:true};
  if(!trip.moving){freightLevel=trip.upstairs;motor.velocity.set(0,0,0);}
 }else st=motor.update(dt,mode==='sky'?combat.beforeMove(dt,input,impulse,yaw):input,yaw);
 impulse={};if(mode==='sky'){heading=combat.update(dt,st,true);altitude=clamp(altitude+(+held.has('KeyR')-+held.has('KeyF'))*6*dt,0,24);}else heading=st.heading;
 if(!trip&&previous!==null&&homeThreshold(previous,dt)){scene.finish(false);return;}
 actTime+=dt;avatar.group.position.copy(motor.position);if(stroke&&!stroke.landed)r.flightMotion(stroke.pose);else if(!lastAct)r.motion(!st.grounded?'Jump':st.speed>.08?(st.sprinting?'Running':'Walking'):'Idle');
 const pos=motor.position,offset=mode==='home'?new Vec(H,0,0):mode==='sky'?skyOrigin:new Vec(),focus=pos.clone().add(new Vec(0,mode==='home'?1.35:1.12,0)),fwd=new Vec(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.12,Math.cos(yaw)*Math.cos(pitch)).normalize();let distance=mode==='home'?2.45:mode==='sky'?5.9:3.8;
 let freightFraming=0;
 if(mode==='street'&&!eyeLevel){
  distance=freightCameraBoom(pos,fwd,distance);
  freightFraming=Math.max(0,(2.45-distance)/1.75);
  const [x,y,z]=city.stops.station.arrival;
  // The raised work bay behind this stop hides the arrival view at full boom length.
  // Pull the camera forward in the bay and return to normal as the player walks out.
  const setback=Math.hypot(pos.x-x,pos.z-z);
  if(Math.abs(pos.y-y)<1&&setback<1.54)distance-=1.72*(1-setback/1.54);
 }
 if(mode==='sky'){
  const enemy=combat.cameraOpponent,shift=enemy?enemy.clone().sub(pos):new Vec();
  shift.multiplyScalar(.39);
  const gap=enemy?Math.hypot(pos.x-enemy.x,pos.z-enemy.z):0;
  const fitted=5.2+gap*(.31+.27/Math.max(.4,SCREEN_ASPECT))+Math.abs(shift.y)*1.5;
  const blend=1-Math.exp(-dt*5.8);
  if(!skyFrame)skyFrame={shift:shift.clone(),distance:fitted,bodyYaw:heading};
  skyFrame.bodyYaw+=Math.atan2(Math.sin(heading-skyFrame.bodyYaw),Math.cos(heading-skyFrame.bodyYaw))*(1-Math.exp(-dt*21));
  skyFrame.shift.addScaledVector(shift.sub(skyFrame.shift),blend);
  skyFrame.distance+=(fitted-skyFrame.distance)*(1-Math.exp(-dt*(fitted>skyFrame.distance?8:2.8)));
  focus.add(skyFrame.shift);distance=skyFrame.distance;
 }
 let eye=focus.clone().addScaledVector(fwd,distance);let tight=false;
 if(mode==='street'&&eyeLevel){tight=true;eye=pos.clone().add(new Vec(0,1.65,0));focus.copy(eye).addScaledVector(new Vec(Math.sin(yaw)*Math.cos(pitch-.16),Math.sin(pitch-.16),Math.cos(yaw)*Math.cos(pitch-.16)),-3);}
 if(mode==='home'||mode==='street'&&!eyeLevel){
  const y=focus.y;
  followY=followY===null||Math.abs(y-followY)>1?y:followY+(y-followY)*(1-Math.exp(-dt*12));
  focus.y=followY;eye=focus.clone().addScaledVector(fwd,distance);
  const clearance=mode==='home'?cameraClearance(focus,eye,colliders,.12)-.06:
   Math.min(distance*clearStreetBoom(focus,eye),clearWalkableBoom(focus,eye));
  const limit=clamp(clearance,.05,distance);
  boom=boom===null||limit<boom?limit:boom+(limit-boom)*(1-Math.exp(-dt*5.5));
  eye=focus.clone().addScaledVector(fwd,boom);tight=boom<.67;
 }else{boom=null;followY=null;}
 if(freightFraming>0){
  // Keep the bridge and the character's feet in view while the boom clears the shaft.
  eye.addScaledVector(new Vec(fwd.z*.27,1.02,-fwd.x*.27),freightFraming);
  focus.addScaledVector(fwd,-.66*freightFraming);
 }
 const direction=eye.clone().sub(focus);r.camera(eye.add(offset).toArray(),cameraQ(Math.atan2(direction.x,direction.z),Math.atan2(direction.y,Math.hypot(direction.x,direction.z))),SCREEN_ASPECT);
 const body=pos.clone().add(offset);
 if(stroke&&!stroke.landed)body.y+=.38*stroke.lean;
 r.actor(body.toArray(),skyFrame?.bodyYaw??heading,!tight,stroke&&!stroke.landed?stroke.lean:0,0,st.grounded&&!wading);r.blend(dt);if(mode==='sky')combat.afterAvatar(yaw,true);scene.finish(mode==='sky');sim.position(pos.x,pos.y,pos.z);updateUI();}
 sim.attach(dt=>{
  if(enterTransferred&&ready&&!gameUI?.inert){const selected=enterTransferred;enterTransferred=null;void openTransferred(selected);}
  if(transferHost.tick(Math.min(.05,dt)))return;
  resident?.beginFrame();cityFrame(dt);updateTransferMenu();
  const pose=resident?.sample(dt);
  if(transferred?.streetTick&&pose)transferred.streetTick({...pose,mode,yaw,pitch,cultivation:journey.active(),city:city.active()});
 });
 function cameraQ(az,el,roll=0){
  const sy=Math.sin(az/2),cy=Math.cos(az/2),sx=Math.sin(-el/2),cx=Math.cos(el/2);
  if(!roll)return [cy*sx,sy*cx,-sy*sx,cy*cx];
  const sz=Math.sin(roll/2),cz=Math.cos(roll/2);
  return [cy*sx*cz+sy*cx*sz,sy*cx*cz-cy*sx*sz,cy*cx*sz-sy*sx*cz,cy*cx*cz+sy*sx*sz];
 }
 return {enterTransferred:openTransferred,leaveTransferred:()=>transferHost.leave(),inspect:()=>({transferred:transferHost.inspect(),city:city.inspect(),cultivation:journey.inspect(),prologue:story.inspect(),mode,ready:ready&&(mode==='home'||cityAssets==='ready'),cityAssets,eyeLevel,position:motor.position.toArray(),heading,yaw,fights,history,combat:mode==='sky'?combat.getState():null}),dispose(){transferHost.dispose();transferMenu.remove();opening.finish();releaseScreen();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',blur);window.removeEventListener('hashchange',openSurveyView);city.dispose();journey.dispose();story.dispose();sim.attach(undefined);window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku,true);window.removeEventListener('blur',blur);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('pointercancel',up);ui.remove();}};
}
