import {CITY_RECIPES,FIELD_SITES,SITES,routeSite} from './city-cultivation.js';
import {goldenPrompt,goldenPanel} from './golden-interface.js';
import {BRANCHES,BREAKTHROUGHS,EXPEDITIONS} from './golden-route.js';
import {cultivationAudio} from './cultivation-audio.js';
import {realmCastFx} from './realm-cast-fx.js';
import {enemyFigure} from './cultivation-figures.js';
import './cultivation.css';
import movie from './prologue-opening.mp4?url';
import {createStore,fresh,SAVE_KEY,quest,stats,STAGES,NAMES,MATERIALS} from './cultivation-state.js';
import {createBattle} from './cultivation-battle.js';
import {PLACES} from './cultivation-set.js';
import {figure} from './prologue-set.js';
import {opponentFigure} from './opponent-pose.js';
const identity=[0,0,0,1],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TITLES=['','轮到你了','试一招','现场见习','第一次修炼','选择修行门路','炼气后期','出发前','外围勘察','争取核心','筑基准备','立下道基','试用新力量','独当一面','上海篇 · 初成'];
const TRAITS={blade:['剑意留锋','满层贯锋保留一层剑气，射程延长一米。'],chain:['雷印传导','落雷消耗雷印时，向附近一名敌人传导一次伤害。'],breath:['游身回息','用身法免伤窗口避开命中，恢复 8 灵力，间隔 6 秒。']};
export function cultivation({r,sim,ui,travel,cameraQ,city}){
 const spellFx=realmCastFx(r);
 let followBattle=null,followCenter=null,bodyYaw=null;
 const sound=cultivationAudio();let aiming=false,aimPoint=null,orbit=0,tilt=0,drag=false,lastPointer=[0,0],cameraState=null,footstep=0,lastAction=null,lastDodge=false,idleTime=0,idleCommit=0;const heard=new WeakSet(),heardPhase=new Map();
 const params=new URLSearchParams(location.search),slot=params.get('cultivation-slot');
 const previewId={grid:'g-grid',rail:'g-metal',crystal:'g-crystal',crown:'g-golden',wild:'island-a'}[params.get('play')];
 const gridPreview=typeof previewId==='string';
 let storage=localStorage;
 if(gridPreview){
  const checkpoint={...fresh(),film:true,area:'station',stage:5,hp:350,mp:95,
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
 const store=createStore(storage,SAVE_KEY+(!gridPreview&&slot?'.'+slot:''));
 let active=false,paused=false,film=false,ceremony=null,modal='',battle=null,settled=false,last='',lastSignature='',clock=0,hold=0,fx=0,actionTime=0;
 let p={x:0,z:4,yaw:Math.PI},keys=new Set(),figures=null,tells=[],markers=[],radials=[],projectiles=[],sparks=[],teacher,crew=[],gate,barrierLight,blade,target,ring,glow,modelArea='',islandSite=0;
 const root=document.createElement('section');root.id='cultivation';root.hidden=true;
 root.innerHTML=`<div class="journey-status"><small class="location"></small><h2 class="stage"></h2><div class="vitals"></div><div class="xp"><i></i></div><small class="progress"></small></div><nav class="nav"><button data-action="street">走上街道</button><button data-action="map">接驳地图</button><button data-action="route">修炼路线</button><button data-action="skills">功法 C</button><button data-action="bag">背包</button><button data-action="pause">暂停</button></nav><div class="notice" aria-live="polite"></div><div class="enemy"></div><div class="journey-card"><small class="task"></small><h2 class="title"></h2><p></p><div class="hold" hidden><i></i></div><div class="choices"></div></div><div class="keys">WASD 移动 · 右键拖动镜头 · J 基础攻击 · Q 按住瞄准 / 松开施放 · K 游身步<br>1 / 2 药品 · R 神通 · E 互动 · C 配招 · Esc 暂停</div><div class="modal scroll" hidden></div><div class="film" hidden><video playsinline controls preload="none"></video><button>跳过片头，进入第二天</button></div><div class="ceremony" hidden></div><div class="pad"></div>`;
 (document.getElementById('game-ui')||document.body).append(root);
 const $=s=>root.querySelector(s),video=$('video');
 const outdoor=id=>!['school','home','dojo','lab'].includes(id);
 const s=()=>store.data,near=(x=modelArea==='home'?-3.1:0,z=modelArea==='home'?-2.23:-3,range=2)=>Math.hypot(p.x-x,p.z-z)<=range;
 function commit(type,id,extra={}){try{store.apply({type,id,...extra});if(['awake','break','foundation','sample','buy','equip','chapter'].includes(type))sound.play(type==='foundation'?'break':type);lastSignature='';return true;}catch(e){last=e.message;lastSignature='';return false;}}
 function note(t){last=t;lastSignature='';}
 function stop(){battle?.clearInput();keys.clear();hold=0;aiming=false;aimPoint=null;drag=false;}
 function prep(){if(figures)return;teacher=figure(r,'teacher');crew=[figure(r,'staff'),figure(r,'passenger')];gate=r.model('cube','#c0a16c');barrierLight=r.model('cube','#a1d3b8',true);figures=Array.from({length:4},()=>({}));blade=r.model('cube','#cee6da',true);target=r.model('cube','#ba997a');ring=r.model('ring','#80c9c7',true);glow=r.model('ring','#e5c088',true);for(let i=0;i<4;i++)tells.push([r.model('cube','#ffab49',true),r.model('cube','#fff2c2',true)]);for(let i=0;i<6;i++){markers.push(r.model('cube','#e8ac76',true));radials.push(r.model('ring','#e8ac76',true));projectiles.push(r.model('cube','#8bdde2',true));sparks.push(r.model('cube','#f2cea1',true));}}
 function hide(keepCastFx=false){if(!keepCastFx)spellFx.clear();if(!figures)return;teacher(0,-900,0);for(const draw of crew)draw(0,-900,0);for(const id of [gate,barrierLight])r.pose(id,[0,-900,0],identity,[.01,.01,.01]);for(const f of figures)for(const draw of Object.values(f))draw(0,-900,0);for(const id of [blade,target,ring,glow,...tells.flat(),...markers,...radials,...projectiles,...sparks])r.pose(id,[0,-900,0],identity,[.01,.01,.01]);}
 function destination(next){return routeSite(next,quest(s()),s());}
 function locked(id){if(id==='island'&&!s().contract)return '签订调查合同后开放';const min={station:5,viaduct:7,clinic:8,tower:9}[id];if(min&&(!s().flags.goldenBrief||s().stage<min))return '调查资格开放后进入';return '';}
 function streetTo(id,options){
  if(battle||ceremony||film)return;
  active=false;modal='';paused=false;stop();root.hidden=true;ui.hidden=false;hide();city.show(id,options);
 }
 function area(next,site){if(locked(next)){note(locked(next));return;}streetTo(site||destination(next));}
 function enterSite(id){const next=SITES[id]?.area;if(!next||locked(next)||!commit('travel',next))return false;
  prep();active=true;root.hidden=false;ui.hidden=true;modal='';paused=false;modelArea=next;if(next==='island')islandSite=s().flags.shortcut?1:0;p={x:next==='home'?-3.1:0,z:next==='home'?-2.23:5,yaw:Math.PI};travel(outdoor(next)?'street':'home',{x:0,y:0,z:0});r.region(outdoor(next)?'street':'home');stop();hide();note(SITES[id].label);renderUI();return true;}
 function open(){if(active)return;prep();active=true;root.hidden=false;ui.hidden=true;paused=false;modelArea=s().area;islandSite=s().flags.shortcut?1:0;p={x:modelArea==='home'?-3.1:0,z:modelArea==='home'?-2.23:5,yaw:Math.PI};travel(outdoor(modelArea)?'street':'home',{x:0,y:0,z:0});r.region(outdoor(modelArea)?'street':'home');if(s().active){const back=s().active.entrance;if(back){p={x:back.x,z:back.z,yaw:back.yaw};islandSite=back.site;}commit('recover');}if(!s().film){film=true;$('.film').hidden=false;video.src=movie;video.play().catch(()=>note('点击播放或跳过，进入第二天'));}note(store.error||'按照左下方目标开始。可随时暂停和调整配招。');renderUI();}
 function finishFilm(){if(!film)return;video.pause();film=false;$('.film').hidden=true;commit('film');modelArea='school';p={x:0,z:4,yaw:Math.PI};note('第二天 · 七街中学。周岚正在引气台前等你。');}
 video.onended=finishFilm;video.onerror=()=>note('片源加载失败，可跳过后继续');$('.film button').onclick=finishFilm;
 function leave(){if(battle)withdraw();if(battle)return;active=false;stop();video.pause();root.hidden=true;ui.hidden=false;hide();streetTo(s().city?.site||destination(modelArea),{restore:true});}
 let request=null,entry=null,instanceLabel='',settlement='',battleBase=null;
 function begin(id,coop=false){
   if(battle)return;
   const site=FIELD_SITES[id];if(site&&site!==(s().city?.site||destination(modelArea))){streetTo(site);return;}
   request={id,coop};panel('entry');
 }
 function enterRoom(label){
   settlement='';entry={credits:s().credits,items:{...s().items},x:p.x,z:p.z,yaw:p.yaw,area:modelArea,site:islandSite};
   instanceLabel=label;
   stop();hide();battleBase=!EXPEDITIONS[request?.id]&&outdoor(modelArea)?city.battleYard(s().city?.site):null;
   if(battleBase)r.region('street');else {r.region('home');r.openInstance(modelArea,[0,0,0]);}
 }
 function confirmEntry(){
   if(!request||battle)return;
   const {id,coop}=request;
   const entrance={x:p.x,z:p.z,yaw:p.yaw,site:islandSite};
   if(!commit('enter',id,{coop,entrance})){modal='';return;}
   enterRoom(EXPEDITIONS[id]?.label||(SITES[s().city?.site]?.label||PLACES[modelArea].label.split(' · ')[0])+'实战');
   idleTime=idleCommit=0;battle=createBattle(s(),id,{coop});p=battle.p;
   settled=false;modal='';request=null;last='看清蓄势，闪避后出剑。';lastSignature='';
 }
 function withdraw(){
   if(!battle)return;
   if(!battle.training&&!settled&&!commit('finish',null,{instance:s().active?.instance,outcome:'withdrawn'}))return;
   resumeField();note('已返回入口，保留此前完成的调查。');
 }
 function afterBattle(){if(!battle?.outcome||settled)return;const result=battle.result();if(!commit('finish',null,{instance:s().active?.instance,...result})){paused=true;return;}const gained=Object.entries(s().items).filter(([key,count])=>count>(entry.items[key]||0)).map(([key,count])=>(NAMES[key]||key)+' × '+(count-(entry.items[key]||0)));
 if(s().credits>entry.credits)gained.push((s().credits-entry.credits)+' 信用点');
 settlement=(gained.length?'获得 '+gained.join('、')+'。':'')+'返回'+PLACES[entry.area].label.split(' · ')[0]+'入口。';
 settled=true;stop();note(result.outcome==='won'?`战斗完成 · ${result.seconds.toFixed(1)} 秒。查看状态，再决定下一步。`:'已回到安全线。药品返还，可以换配招后重试。');}
 function trial(){if(modelArea!=='lab'){area('lab');return;}if(!battle)enterRoom('特性试用场');const d=structuredClone(s());d.hp=stats(d).hp;d.mp=stats(d).mp;d.items={...d.items,health:3,mana:3};battle=createBattle(d,'training',{training:true});p=battle.p;settled=false;modal='';stop();note('训练资源独立。两只静态靶供剑气/雷印试用，慢速发射器练习身法。');}
 function resumeField(){
   stop();hide();r.closeInstance();battleBase=null;battle=null;settled=false;paused=false;
   p={x:entry.x,z:entry.z,yaw:entry.yaw};islandSite=entry.site;entry=null;instanceLabel='';
   r.region(outdoor(modelArea)?'street':'home');lastSignature='';
 }

 function pointAt(event){if(!cameraState)return;const {eye,base,pitch}=cameraState,nx=event.clientX/innerWidth*2-1,ny=1-event.clientY/innerHeight*2,t=Math.tan(Math.PI/6),cx=Math.cos(orbit),sx=Math.sin(orbit),cp=Math.cos(pitch),sp=Math.sin(pitch);const dx=-sx*cp+cx*nx*t*innerWidth/innerHeight-sx*sp*ny*t,dy=-sp+cp*ny*t,dz=-cx*cp-sx*nx*t*innerWidth/innerHeight-cx*sp*ny*t;if(dy>=-.001)return;const distance=(base[1]-eye[1])/dy,x=eye[0]+dx*distance-base[0],z=eye[2]+dz*distance-base[2],length=Math.hypot(x-p.x,z-p.z)||1;aimPoint={x:p.x+(x-p.x)*Math.min(1,8/length),z:p.z+(z-p.z)*Math.min(1,8/length)};}
 const pointerListeners=[['pointerdown',e=>{if(!active)return;sound.unlock();if(e.button===2&&!modal&&!film&&!ceremony){e.preventDefault();if(aiming){aiming=false;aimPoint=null;note('已取消绝技，未消耗灵力');}else{drag=true;lastPointer=[e.clientX,e.clientY];}}}],['pointermove',e=>{if(!active)return;if(drag){orbit-=(e.clientX-lastPointer[0])*.006;tilt=clamp(tilt+(e.clientY-lastPointer[1])*.003,-.2,.3);lastPointer=[e.clientX,e.clientY];}if(aiming)pointAt(e);}],['pointerup',()=>{drag=false;}],['contextmenu',e=>{if(active)e.preventDefault();}]];
 for(const [name,fn] of pointerListeners)window.addEventListener(name,fn);
 root.addEventListener('click',()=>{sound.unlock();sound.play('confirm');});
 const buttons=[];
 function add(text,fn,primary=false,disabled=false){buttons.push({text,fn,primary,disabled});}
 function interactButton(text,fn){add(near()?text:'走近标记，再按 E',fn,true,!near());}
 function prompt(){buttons.length=0;const d=s(),q=quest(d),loc=modelArea;let title=TITLES[q],body='';
  const go=(place,text)=>add(text||'前往'+PLACES[place].label,()=>area(place),true);
  const onsite=(place,fn)=>{if(loc!==place)go(place);else fn();};
  if(battle?.training){title='境界特性 · 安全试用';body='右侧两靶可叠剑气与雷印。左侧发射器有 1.6 秒蓄势，命中不损失气血。退出不带走训练资源。';add('重置训练资源',trial);add('结束试用',withdraw,true);return {title,body};}
  if(battle){title=battle.outcome?(battle.outcome==='won'?'本次实战完成':'调整后再来'):'保持距离 · 看清起手';body=battle.outcome?settlement:battle.notice||'WASD 移动，J 出剑，K 闪避。面对蓄势不要急着连续攻击。';if(battle.outcome)add('返回安全线',resumeField,true);else add('撤回安全线',withdraw);return {title,body};}
  if(q>=14)return goldenPrompt(d,q,{loc,near,area,streetTo,site:s().city?.site,add,begin,commit,animate,panel,cultivate:cultivationButtons,jobs:jobButtons,leave});
  switch(q){
   case 1:body='周岚：“先稳住呼吸。走到引气台，按住 E，让灵气顺着手臂走。”';onsite('school',()=>{add('按住 E 引气（2 秒）',()=>note('走近发光标记，持续按住 E'),true,!near());});break;
   case 2:body=!d.flags.attackLesson?'走近训练桩，按 J 试一剑。':!d.flags.dodgeLesson?'按 K 使用游身步，感受身体开始移动与免伤的时间。':'两分制对练：先得两分者胜。输赢都能完成入门，关键是看清起手。';onsite('school',()=>{if(d.flags.attackLesson&&d.flags.dodgeLesson)interactButton('开始护具对练',()=>begin('duel'));});break;
   case 3:body='周岚带队去货场见习。先清理警戒线里的异变兽；陈岑会在精英战中接应。';onsite('cargo',()=>interactButton('进入见习区域',()=>begin('field')));break;
   case 4:body='陈岑已到炼气后期。他在筹备筑基；你也需要把借来的灵气变成自己的修为。';if(!['home','school','lab'].includes(loc))go('home');else cultivationButtons();break;
   case 5:body=`独立完成两类委托，找到适合自己的修行门路。已完成 ${Object.keys(d.jobs).length}/2 类；${d.flags.equipSpecial?'绝技已装配':'请在功法面板装备绝技'}，${d.flags.equipHeart?'心法已装配':'完成委托后装备心法'}。`;jobButtons();add('查看与装备功法',()=>panel('skills'));break;
   case 6:body='中期修为圆满后，用一枚通脉丹突破后期。材料够了再出发，不急于冒险。';if(!d.items.meridian){if(loc==='lab')add('购买通脉丹 · 100',()=>commit('buy','meridian'),true);else go('lab');}else cultivationButtons();break;
   case 7:body='旧工业岛仍属上海。先确认回程设备与采样方法，再选择本次调查合同。';onsite('cargo',()=>{if(!d.flags.sampling)interactButton('练习采样与返程设备',()=>animate('采样与回程设备检查',2,()=>commit('lesson','sampling')));else{add('研究站资助 · 药品各 2 / 免费制丹',()=>{if(commit('contract','sponsor'))area('island');},true);add('独立调查 · 报告报酬 240 / 制丹 240',()=>{if(commit('contract','independent'))area('island');});}});break;
   case 8:body='可在营地战斗采样，也可到鱼行、粮仓、水位站领单，再去冷库或港口取样。接驳地图可查看办理地点。';onsite('island',()=>{
    let id=!d.samples.includes('leaf')?(d.wins.includes('island-a')?'leaf':'island-a'):!d.samples.includes('ore')?(!d.wins.includes('island-b')?'island-b':d.wins.includes('facility-a')?'ore':'facility-a'):!d.samples.includes('dew')?(d.wins.includes('facility-b')?'dew':'facility-b'):'shortcut';
    const labels={'island-a':'清除灵植点','island-b':'清除设施入口','facility-a':'进入矿物设备区','facility-b':'清除水样设备区',leaf:'采集灵化薄叶',ore:'采集灵化矿片',dew:'采集凝露',shortcut:'打开营地捷径'};
    interactButton(labels[id],()=>id==='shortcut'?commit('shortcut'):['leaf','ore','dew'].includes(id)?animate('采样中',2,()=>commit('sample',id)):begin(id));
   });break;
   case 9:body='陈岑：“它直扑后会回身，第二阶段小心连扑。我已有自己的核心，眼下缺制备费。你要我协战，胜利报酬里付我 200，核心归你。”';onsite('island',()=>{add('独自争取核心',()=>begin('boss'),true,!near());add('雇陈岑协战 · 胜利后支付 200',()=>begin('boss',true),false,!near());});break;
   case 10:body='核心已取得。交回调查数据，制备筑基丹，再把炼气后期修到圆满。';if(!d.flags.report||!d.flags.pill)onsite('lab',()=>{if(!d.flags.report)interactButton('交回调查报告',()=>commit('report'));else interactButton('制备筑基丹'+(d.contract==='sponsor'?' · 资助免费':' · 240 信用点'),()=>commit('pill'));});else if(d.xp<300)cultivationButtons();else add('核对并确认筑基准备',()=>commit('ready'),true);break;
   case 11:body='许宁：“五份材料齐全。标准方案在监护下可以稳定完成，凝聚与稳定共六小时。确认后材料消耗，不再收取费用。”';onsite('lab',()=>interactButton('查看并确认正式筑基',()=>panel('foundation')));break;
   case 12:body=!d.trait?'气海已经成形。选一项境界特性，安全处可以重新选择。':'走近测试桩，按 R 使用震灵。然后去货场，以自己的力量处理下一次异变。';onsite('lab',()=>{add('选择境界特性',()=>panel('traits'),true);if(d.trait)add('进入特性试用场',trial);});break;
   case 13:body=d.wins.includes('final')?'作业区已清理，向赵芷交付记录，让调查队进场。':'赵芷：“另一侧作业区还有两组异变。现在交给你独立处理，报酬 240。别因为晋升就忽略它们的起手。”';onsite('cargo',()=>interactButton(d.wins.includes('final')?'交付清场记录 · 240 信用点':'开始独立清场',()=>d.wins.includes('final')?commit('chapter'):begin('final')));break;
   default:body='第一次筑基已经完成。作业区恢复通行，调查队重新进驻。可以继续练习、配招与已有委托；本章修炼上限为筑基前期。';add('查看成长记录',()=>panel('bag'),true);add('继续本地委托',()=>panel('jobs'));add('回到上海自由漫游',leave);break;
  }
  return {title,body};
 }
 function cultivationButtons(){const d=s();if(!['home','school','lab','island'].includes(modelArea)){add('回住处修炼',()=>area('home'),true);return;}if(modelArea==='island'&&!d.samples.length){add('返回学校静室',()=>area('school'),true);return;}
  if(d.stage>=10){note('本次开放至金丹前期');return;}
  if(d.xp<stats(d).cap)add('打坐至当前瓶颈',()=>animate('引气 · 修炼',6,()=>commit('meditate',null,{hours:'cap',advanced:modelArea==='lab'&&!!d.jobs.research||modelArea==='island'&&d.samples.length>0})),true);
  else if(d.stage>=4)add('查看突破 · '+STAGES[BREAKTHROUGHS[d.stage].to],()=>panel('realm'),true);
  else if(d.stage<3)add('确认突破至'+STAGES[d.stage+1],()=>{if(commit('break'))animate('气息贯通 · '+STAGES[s().stage],4);},true);
 }
 function jobButtons(){const d=s(),job=d.flags.accepted;if(job){if(d.flags['jobwin:'+job])add('交付'+{research:'研究站样本',dojo:'武馆检验',freelance:'民间清场'}[job],()=>commit('job',job),true);else{const place={research:'cargo',dojo:'dojo',freelance:'cargo'}[job];if(modelArea!==place)add('前往委托地点',()=>area(place),true);else interactButton('开始本次委托',()=>begin('job-'+job));}return;}
  for(const [id,label] of [['research','研究站样本'],['dojo','武馆检验'],['freelance','民间清场']])add(label+(d.jobs[id]?' · 重复':' · 首次 160'),()=>commit('accept',id),!d.jobs[id],d.daily[id]===Math.floor(d.hours/24));
 }
 function animate(label,seconds,finish){stop();ceremony={label,seconds,left:seconds,finish};$('.ceremony').hidden=false;renderCeremony();}
 function renderCeremony(){const c=ceremony;if(!c)return;const phase=c.left/c.seconds>.66?'引气：稳定经脉中的灵气':c.left/c.seconds>.33?'凝聚：气海形成，力量收束':'稳定：道基初成，新的力量已掌握';$('.ceremony').innerHTML=`<small>诸天万界系统 · 状态记录</small><h2>${c.label}</h2><p>${c.label.includes('筑基')?phase+'。旧功法与修炼成果全部保留。':'稳住呼吸，让灵气沿经脉运行。'}</p><div class="hold"><i style="width:${100*(1-c.left/c.seconds)}%"></i></div><button>收束并继续</button>`;$('.ceremony button').onclick=finishAnimation;}
 function finishAnimation(){if(!ceremony)return;const fn=ceremony.finish;ceremony=null;$('.ceremony').hidden=true;fn?.();lastSignature='';}
 function panel(kind){if(battle&&kind!=='pause'){note('战斗中不能换装或接驳');return;}stop();modal=kind;paused=kind==='pause'||!!battle;renderPanel();}
 function modalButton(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=()=>{fn();if(modal)renderPanel();lastSignature='';};$('.modal').append(b);return b;}
 function renderPanel(){const d=s(),box=$('.modal');box.hidden=!modal;if(!modal)return;box.replaceChildren();const h=document.createElement('h2');h.textContent={map:'已知地点 · 免费接驳',skills:'功法与配招',bag:'修行记录与背包',traits:'境界特性 · 安全处可重配',foundation:'第一次筑基 · 消耗与结果',pause:'已暂停',route:'修炼路线 · 炼气至金丹',realm:'境界突破 · 消耗与成长',goldenTraits:'本命道印 · 安全处可重配',jobs:'本地资源委托'}[modal];box.append(h);
  if(modal==='entry'&&request){
    h.textContent='进入副本 · '+(EXPEDITIONS[request.id]?.label||PLACES[modelArea].label);
    const info=document.createElement('p');info.textContent='结算或撤退后返回此入口。';box.append(info);
    modalButton('确认进入副本',confirmEntry);
  }
  goldenPanel(modal,d,{box,button:modalButton,commit,animate,close:()=>{modal='';paused=false;},area});
  if(modal==='map'){
   modalButton('打开上海全城线路',()=>{streetTo(s().city?.site||destination(modelArea),{restore:true});city.map();});
   const p=document.createElement('p');p.textContent=CITY_RECIPES.filter(v=>v.stage===d.stage).map(v=>NAMES[v.id]+'：'+SITES[v.from].label+' → '+SITES[v.at].label).join('；');box.append(p);
  }
  if(modal==='map')for(const [id,place] of Object.entries(PLACES)){const b=modalButton(place.label,()=>{area(id);modal='';paused=false;});b.disabled=!!battle||id==='island'&&!d.contract||['station','viaduct','clinic','tower'].includes(id)&&(!d.flags.goldenBrief||d.stage<({station:5,viaduct:7,clinic:8,tower:9}[id]));}
  if(modal==='skills'){const desc=document.createElement('p');desc.textContent='基础剑诀：近身剑气最多 4 层；贯锋消耗剑气，灵力 10 / 冷却 6 秒。引雷诀：远程叠加最多 3 层雷印；落雷消耗雷印，灵力 10 / 冷却 6 秒。游身步：位移 2.2 米，冷却 2 秒；并非全程无敌。震灵：筑基 / 结晶 / 金丹半径分别为 3 / 3.5 / 4 米，灵力 35 / 冷却 24 秒。';box.append(desc);if(d.flags.returningBlade||d.flags.weaknessRead){const p=document.createElement('p');p.textContent=BRANCHES[d.branch].effect+(d.flags.returningBlade&&d.stage>=7?' 凝晶后命中回灵六点。':'')+(d.coreForm?' 已成'+d.coreForm+'。':'');box.append(p);}for(const id of d.learned)modalButton((Object.values(d.equipped).includes(id)?'✓ ':'')+NAMES[id]+(d.mastery[id]?' · 熟练度 '+d.mastery[id]:''),()=>commit('equip',id));if(d.flags.field)modalButton('领取雷系入门两法',()=>commit('claimLightning'));if(d.stage>=4){if(d.stage===10)modalButton('调整本命道印',()=>{modal='goldenTraits';});modalButton('调整境界特性',()=>{modal='traits';});modalButton('进入特性试用场',trial);}}
  if(modal==='traits')for(const [id,[name,desc]] of Object.entries(TRAITS)){const t=document.createElement('p');t.textContent=desc;box.append(t);modalButton((d.trait===id?'✓ ':'')+name,()=>{commit('trait',id);modal='';});}
  if(modal==='bag'){if(store.error)modalButton('恢复上一份完整备份',()=>{try{store.restore();note('已恢复备份，损坏原档已另存');}catch(e){note(e.message);}});const text=document.createElement('p');text.textContent=`攻击 ${stats(d).atk} / 防御 ${stats(d).def} · ${STAGES[d.stage]} · 信用点 ${d.credits} · 第 ${Math.floor(d.hours/24)+1} 天\n`+Object.entries(d.items).filter(([,v])=>v>0).map(([id,n])=>`${NAMES[id]} × ${n}`).join(' / ');box.append(text);const log=document.createElement('p');log.textContent=`实战 ${d.metrics.encounters.length} 次 · 最近：`+d.metrics.encounters.slice(-4).map(e=>`${({duel:'护具对练',field:'货场见习','job-research':'样本委托','job-dojo':'武馆检验','job-freelance':'清场委托','island-a':'灵植点','island-b':'设施入口','facility-a':'矿物设备区','facility-b':'水样设备区',boss:'核心首领',final:'独立清场'})[e.id]||'实战'} ${e.seconds} 秒 ${({won:'完成',lost:'救援返程',withdrawn:'主动撤退'})[e.outcome]||'已结束'}`).join(' / ');box.append(log);if(modelArea==='lab')for(const [id,price] of [['health',30],['mana',30],['meridian',100]])modalButton('购买'+NAMES[id]+' · '+price,()=>commit('buy',id));else modalButton('去研究站购买补给',()=>{area('lab');modal='bag';});if(!battle){modalButton('免费休息 · 2 小时',()=>commit('rest'));if(modelArea==='school')modalButton('周岚 · 基础教学补给',()=>commit('supply'));else modalButton('返回学校领取基础补给',()=>{area('school');});}if(d.flags.foundation){const used=document.createElement('p');used.textContent='已用于本次筑基：'+(d.consumed||MATERIALS).map(k=>NAMES[k]).join('、');box.append(used);modalButton('回看筑基演出',()=>{modal='';animate('筑基前期 · 气海初成',20);});}modalButton('导出当前存档',exportSave);}
  if(modal==='foundation'){const p=document.createElement('p');p.textContent='消耗：'+MATERIALS.map(k=>NAMES[k]+' × 1').join('、')+'。\n信用点 0；游戏时间 6 小时；标准方案确定成功。气血 180→260，灵力 55→80，攻击 32→50，防御 9→14。';box.append(p);modalButton('确认筑基',()=>{if(commit('foundation')){modal='';animate('筑基前期 · 气海初成',20);}}).className='primary';}
  if(modal==='jobs'){buttons.length=0;jobButtons();for(const b of buttons){modalButton(b.text,()=>{modal='';b.fn();}).disabled=b.disabled;}}
  if(modal==='pause'){modalButton(sound.muted?'开启音效':'关闭音效',()=>sound.toggle());modalButton('继续游戏',()=>{modal='';paused=false;});modalButton('导出存档',exportSave);modalButton('导入修行存档',chooseSave);modalButton('退出到上海漫游',()=>{modal='';paused=false;leave();});}
  modalButton('关闭',()=>{modal='';paused=false;});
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
 root.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>{if(b.dataset.action==='street'){streetTo(s().city?.site||destination(modelArea),{restore:true});return;}panel(b.dataset.action);});
 function primary(){if(modal||ceremony||film)return;const b=buttons.find(b=>!b.disabled);b?.fn();}
 function key(code,down,repeat=false){if(!active)return false;if(down)sound.unlock();if(!down)keys.delete(code);if(film){if(down&&code==='Escape')finishFilm();return true;}if(code==='Escape'&&down&&!repeat){if(modal){modal='';paused=false;}else panel('pause');return true;}if(modal||ceremony)return true;if(code==='KeyQ'&&battle&&!battle.outcome){if(down&&!repeat){aiming=true;aimPoint=null;note('移动鼠标选择落点；松开 Q 施放，右键取消。');}else if(!down&&aiming){aiming=false;battle.command('special',{},aimPoint);aimPoint=null;}return true;}if(down)keys.add(code);if(down&&!repeat){
  if(code==='KeyC'){panel('skills');return true;}
  if(battle&&!battle.outcome){const type={KeyJ:'basic',KeyQ:'special',KeyK:'dodge',Digit1:'health',Digit2:'mana',KeyR:'divine'}[code];if(type)battle.command(type,movement());}
  else if(code==='KeyE'&&quest(s())!==1)primary();
  else if(code==='KeyJ'&&s().stage>0&&near(0,-3,2.5)){sound.play('sword');r.motion('slash-1',true,2.4);actionTime=.5;fx=.3;commit('lesson','attackLesson');note('剑锋命中训练桩');}
  else if(code==='KeyK'&&s().stage>0){commit('lesson','dodgeLesson');sound.play('dodge');r.motion('dodge-back',true,1.5);actionTime=.4;p.z=clamp(p.z+1.5,-9,9);}
  else if(code==='KeyR'&&s().stage>=4&&near(0,-3,3)){r.motion('skill-3',true,1.4);actionTime=1.2;fx=1.2;commit('lesson','divineLesson');note('震灵命中 · 新力量已掌握');}
 }return true;}
 for(const [label,code] of [['↑','KeyW'],['←','KeyA'],['↓','KeyS'],['→','KeyD'],['攻击','KeyJ'],['绝技','KeyQ'],['身法','KeyK'],['互动','KeyE'],['神通','KeyR'],['回血','Digit1'],['回灵','Digit2']]){const b=document.createElement('button');b.textContent=label;b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);key(code,true);};b.onpointerup=b.onpointercancel=()=>key(code,false);$('.pad').append(b);}
 function renderUI(){if(!active)return;const d=s(),q=quest(d),v=battle?.p||d,a=stats(d);$('.location').textContent=battle?(battleBase?'街面实战 · ':'副本 · ')+instanceLabel:(SITES[d.city?.site]?.label||PLACES[modelArea].label)+(modelArea==='island'?' / '+['外围','设施区','核心区'][islandSite]:'');$('.stage').textContent=STAGES[d.stage];$('.vitals').textContent=`气血 ${Math.ceil(v.hp)}/${a.hp}　灵力 ${Math.floor(v.mp)}/${a.mp}　信用点 ${d.credits}`;$('.xp i').style.width=(a.cap?Math.min(100,d.xp/a.cap*100):d.stage>=4?100:0)+'%';$('.progress').textContent=a.cap?`修为 ${Math.floor(d.xp)}/${a.cap}　·　第 ${Math.floor(d.hours/24)+1} 天`:d.stage>=4?STAGES[d.stage]+' · 本次开放上限':'尚未觉醒 · 走近引气台';$('.notice').textContent=last;$('.keys').innerHTML=battle?`J ${NAMES[d.equipped.basic]}${d.equipped.basic==='sword'?' · 剑气 '+battle.p.sword+'/4':''} · Q ${NAMES[d.equipped.special]} ${battle.cd.special>0?battle.cd.special.toFixed(1)+'s':'就绪'}<br>K 游身步 ${battle.cd.dodge>0?battle.cd.dodge.toFixed(1)+'s':'就绪'} · 1 回血 ${Math.max(0,Math.min(3,battle.training?3:d.items.health||0)-battle.used.health)} / 2 回灵 ${Math.max(0,Math.min(3,battle.training?3:d.items.mana||0)-battle.used.mana)} ${battle.cd.medicine>0?Math.ceil(battle.cd.medicine)+'s':'可用'}${d.stage>=4?'<br>R 震灵 '+(battle.cd.divine>0?Math.ceil(battle.cd.divine)+'s':'就绪'):''}`:'WASD 移动 · 右键拖动镜头 · J 基础攻击 · Q 按住瞄准 / 松开施放 · K 游身步<br>1 / 2 药品 · R 神通 · E 互动 · C 配招 · Esc 暂停';$('.enemy').textContent=battle&&!battle.outcome?battle.enemies.filter(e=>e.hp>0).map(e=>`${e.name} ${e.hp}/${e.max}${battle.exposed(e)?' · 腹甲弱点':''}${e.mark?' · 雷印 '+e.mark:''}　${{gather:'蓄势',plant:'方向锁定',strike:'攻击',recover:'收势',approach:'接近'}[e.phase]}`).join(' / '):'';
  root.dataset.panel=String(!!modal||!!ceremony);root.dataset.battle=String(!!battle);const content=prompt(),sig=JSON.stringify([q,content,buttons.map(b=>[b.text,b.disabled]),modal,!!battle?.outcome]);if(sig!==lastSignature){$('.task').textContent=`上海篇 · ${Math.min(q,31)} / 31`;$('.title').textContent=content.title;$('.journey-card p').textContent=content.body;$('.choices').replaceChildren();for(const b of buttons){const el=document.createElement('button');el.textContent=b.text;el.disabled=b.disabled;el.className=b.primary?'primary':'';el.onclick=()=>{b.fn();lastSignature='';renderUI();};$('.choices').append(el);}lastSignature=sig;}
  $('.modal').hidden=!modal;$('.hold').hidden=!(q===1&&near());$('.hold i').style.width=Math.min(100,hold/2*100)+'%';
 }
 function movement(){const x=+keys.has('KeyD')-+keys.has('KeyA'),z=+keys.has('KeyS')-+keys.has('KeyW');return {x:x*Math.cos(orbit)+z*Math.sin(orbit),z:z*Math.cos(orbit)-x*Math.sin(orbit)};}
 function tick(dt){if(!active)return false;clock+=dt;prep();if(film)return true;const startX=p.x,startZ=p.z;
  if(!paused&&!modal&&!ceremony){if(battle){if(!battle.outcome){battle.update(dt,{...movement(),attack:keys.has('KeyJ')&&!aiming});afterBattle();}}
   else{idleTime+=dt;idleCommit+=dt;if(idleCommit>=5){commit('elapsed',null,{seconds:idleCommit,recovery:Math.min(idleCommit,Math.max(0,idleTime-5))});idleCommit=0;}let {x,z}=movement(),n=Math.hypot(x,z)||1;p.x=clamp(p.x+x/n*3.4*dt,modelArea==='home'?-4.5:-9,modelArea==='home'?4.5:9);p.z=clamp(p.z+z/n*3.4*dt,outdoor(modelArea)?-4.55:-8.5,8.5);if(x||z){const delta=Math.atan2(x,z)-p.yaw;p.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*16));}if(quest(s())===1&&near()&&keys.has('KeyE')){hold+=dt;if(hold>=2){commit('awake');stop();fx=1.3;note('炼气前期 · 气血、灵力与基础功法已开放');}}else hold=0;}
  }
  if(ceremony&&!paused){ceremony.left-=dt;renderCeremony();if(ceremony.left<=0)finishAnimation();}
  fx=Math.max(0,fx-dt);actionTime=Math.max(0,actionTime-dt);
  const at=city.stops[s().city?.site],field=at&&outdoor(modelArea)&&at.id!=='island',origin=field?[at.x,at.y,at.z+3]:PLACES[modelArea].base,base=battle?(battleBase||[0,0,0]):modelArea==='island'&&!field?[origin[0]+(islandSite?35:0),origin[1],origin[2]-(islandSite===2?35:0)]:origin,wx=base[0]+p.x,wy=base[1],wz=base[2]+p.z;
  const indoor=['school','dojo','lab','home'].includes(modelArea);
  let cp={x:wx,z:wz},dist=modelArea==='home'?2.45:indoor?4.8:6.3,up=modelArea==='home'?1.6:indoor?2.9:3.9;
  if(battle){
   const live=battle.enemies.filter(e=>e.hp>0);
   const warning=e=>['gather','plant','strike'].includes(e.phase);
   const nearest=live.reduce((n,e)=>!n||Math.hypot(e.x-p.x,e.z-p.z)<Math.hypot(n.x-p.x,n.z-p.z)?e:n,null);
   const group=live.filter(e=>e===nearest||warning(e)||Math.hypot(e.x-p.x,e.z-p.z)<8);
   let left=p.x,right=p.x,front=p.z,back=p.z;
   for(const e of group){left=Math.min(left,e.x);right=Math.max(right,e.x);front=Math.min(front,e.z);back=Math.max(back,e.z);}
   const x=wx+((left+right)/2-p.x)*.83,z=wz+((front+back)/2-p.z)*.83;
   const sx=Math.sin(orbit),cx=Math.cos(orbit),aspect=innerWidth/innerHeight;
   let desired=indoor?5.8:6.4;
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
   cp=followCenter;dist=followCenter.dist;up=1.1+dist*((indoor?.51:.60)+.36*followCenter.lift);
  }else{followBattle=null;followCenter=null;}
  const pitch=clamp(Math.atan2(up-1.1,dist)+tilt,.18,1.15),height=1.1+Math.tan(pitch)*dist,eye=[cp.x+Math.sin(orbit)*dist,wy+height,cp.z+Math.cos(orbit)*dist];cameraState={eye,base,pitch};r.camera(eye,cameraQ(orbit,pitch),innerWidth/innerHeight);if(!battle||bodyYaw===null)bodyYaw=p.yaw;else bodyYaw+=Math.atan2(Math.sin(p.yaw-bodyYaw),Math.cos(p.yaw-bodyYaw))*(1-Math.exp(-dt*(p.action?27:16)));r.actor([wx,wy,wz],bodyYaw,true);
  const moved=Math.hypot(p.x-startX,p.z-startZ),move=moved>dt*.10&&moved<1;
  const forward=p.dx*Math.sin(p.yaw)+p.dz*Math.cos(p.yaw),right=p.dx*Math.cos(p.yaw)-p.dz*Math.sin(p.yaw);
  const dodgeClip=Math.abs(right)>Math.abs(forward)?(right>0?'dodge-right':'dodge-left'):(forward>0?'dodge-forward':'dodge-back');
  let role=ceremony?'meditate-idle':battle?.p.dodge?dodgeClip:battle?.p.action?(battle.p.action.type==='divine'?'skill-3':battle.p.action.type==='bolt'||battle.p.action.type==='storm'?'skill-2':'slash-1'):move?'Running':'Idle';if(!paused&&!modal){if(move&&!battle?.p.action){footstep-=dt;if(footstep<=0){sound.play('step');footstep=.34;}}if(battle?.p.action&&lastAction!==battle.p.action){lastAction=battle.p.action;r.motion(role,true);sound.play(battle.p.action.type);}if(battle?.p.dodge>0&&!lastDodge)sound.play('dodge');lastDodge=!!battle?.p.dodge;}
  if(!actionTime)r.motion(role);r.blend(dt);sim.position(wx,wy,wz);
  hide(!!battle);const hand=r.hand('hand_r')||[wx+.25,wy+1,wz];if(s().stage>0)r.pose(blade,[hand[0]+Math.sin(bodyYaw)*.35,hand[1],hand[2]+Math.cos(bodyYaw)*.35],[0,Math.sin(bodyYaw/2),0,Math.cos(bodyYaw/2)],[.05,.05,.95]);if(!battle&&modelArea!=='home')teacher(base[0]-4,wy,base[2]-5);r.pose(target,[base[0],wy+.85,base[2]-3],identity,[.4,1.7,.4]);r.pose(ring,[base[0],wy+.035,base[2]-3],[.7071,0,0,.7071],[1.2,1.2,1.2]);
  if(fx||ceremony)r.pose(glow,[wx,wy+.15,wz],[.7071,0,0,.7071],[1.3+Math.sin(clock*5)*.25,1.3+Math.sin(clock*5)*.25,1.3]);
  if(!battle&&modelArea==='cargo'){const done=s().flags.chapter;r.pose(gate,[base[0]+(done?7:0),wy+1.05,base[2]-9.5],[0,done?.7071:0,0,done?.7071:1],[4.5,.16,.12]);if(done){crew[0](base[0]+3.3,wy,base[2]-6.4,.7);crew[1](base[0]-5,wy,base[2]-8,-.5);r.pose(barrierLight,[base[0]+2.7,wy+1.25,base[2]-9.5],identity,[.2,.2,.2]);}}
  if(modelArea==='home')r.pose(target,[0,-900,0],identity,[.01,.01,.01]);
  if(battle){r.pose(ring,[0,-900,0],identity,[.01,.01,.01]);r.pose(target,[0,-900,0],identity,[.01,.01,.01]);for(let i=0;i<battle.enemies.length;i++){const e=battle.enemies[i],f=figures[i];if(e.hp<=0)continue;if(heardPhase.get(e)!==e.phase){heardPhase.set(e,e.phase);if(e.phase==='gather')sound.play(e.kind);}const variant=[e.kind,e.theme,e.rank].join('/');const draw=f[variant]??(f[variant]=enemyFigure(r,e.kind,e.theme,e.rank));const hitAge=e.impact?battle.seconds-e.impact.at:1;
   const recoil=hitAge<.18?Math.sin(Math.PI*hitAge/.18)*(e.kind==='boss'?.08:.16):0;
   draw(base[0]+e.x+recoil*(e.impact?.dx||0),wy,base[2]+e.z+recoil*(e.impact?.dz||0),e.yaw,{phase:e.phase,time:e.time,duration:e.duration||1,attack:e.attack,age:battle.seconds-(e.born||0)});if(['gather','plant','strike'].includes(e.phase)){const locked=e.phase!=='gather',progress=locked?1:clamp(e.time/e.duration,0,1);
    const tellHeight=e.rank==='crown'?3.94:e.rank==='crystal'?(e.kind==='boss'?3.35:2.77):e.rank==='foundation'&&e.kind==='machine'?1.91:e.kind==='boss'?3.05:e.kind==='student'?2.1:e.kind==='machine'?1.65:e.kind==='armor'?1.85:1.52;
    r.pose(tells[i][locked?1:0],[base[0]+e.x,wy+tellHeight,base[2]+e.z],[0,Math.sin(orbit/2),0,Math.cos(orbit/2)],[.24+.65*progress,locked?.16:.10,.12]);
    const radius=e.attack==='slam'?3.5:e.attack==='sweep'?3:e.kind==='armor'?2:0;if(radius)r.pose(radials[i],[base[0]+e.x,wy+.05,base[2]+e.z],[.7071,0,0,.7071],[radius,radius,radius]);else{const length=e.kind==='machine'?5:e.kind==='spore'?10:['rat','boss'].includes(e.kind)?4.5:1.7,width=e.kind==='machine'?1.2:e.kind==='spore'?1.1:3.4;if(!e.rank||e.rank==='earth'||e.kind==='spore')r.pose(markers[i],[base[0]+e.x+Math.sin(e.yaw)*length*.5,wy+.035,base[2]+e.z+Math.cos(e.yaw)*length*.5],[0,Math.sin(e.yaw/2),0,Math.cos(e.yaw/2)],[width,.025,length]);if(e.kind==='spore')for(const [slot,offset] of [[4,-.35],[5,.35]]){const angle=e.yaw+offset;r.pose(markers[slot],[base[0]+e.x+Math.sin(angle)*5,wy+.035,base[2]+e.z+Math.cos(angle)*5],[0,Math.sin(angle/2),0,Math.cos(angle/2)],[1.1,.025,10]);}}}}
   if(battle.ally?.hp>0)(figures[3].student??(figures[3].student=enemyFigure(r,'student')))(base[0]+battle.ally.x,wy,base[2]+battle.ally.z,Math.PI,{phase:'approach',time:clock});
   for(let i=0;i<Math.min(6,battle.shots.length);i++){const sh=battle.shots[i];r.pose(projectiles[i],[base[0]+sh.x,wy+.8,base[2]+sh.z],identity,[.14,.14,.3]);}
   for(let i=0;i<Math.min(6,battle.flashes.length);i++){const f=battle.flashes[i];if(!heard.has(f)){heard.add(f);sound.play(f.amount<0?'hurt':'hit');}r.pose(sparks[i],[base[0]+f.x,wy+1.2+(1-f.ttl)*.5,base[2]+f.z],identity,[.08+f.ttl*.34,.08+f.ttl*.34,.08+f.ttl*.34]);}
   if(battle.p.action?.type==='divine'||battle.zones.length){const z=battle.zones[0]||p;r.pose(glow,[base[0]+z.x,wy+.12,base[2]+z.z],[.7071,0,0,.7071],Array(3).fill(battle.zones.length?1.5:s().stage>=10?4:s().stage>=7?3.5:3));}
  }
  if(battle)spellFx.draw(battle,base,orbit);
  if(aiming&&battle){const at=aimPoint||{x:p.x+Math.sin(p.yaw)*4,z:p.z+Math.cos(p.yaw)*4};if(s().equipped.special==='edge'){const yaw=Math.atan2(at.x-p.x,at.z-p.z),length=s().trait==='blade'?5:4;r.pose(markers[3],[wx+Math.sin(yaw)*length*.5,wy+.04,wz+Math.cos(yaw)*length*.5],[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],[1,.025,length]);}else r.pose(glow,[base[0]+at.x,wy+.09,base[2]+at.z],[.7071,0,0,.7071],[1.5,1.5,1.5]);}
  renderUI();return true;
 }
 return {open,previewEncounter(){if(gridPreview){open();begin(previewId);}},enterSite,locked,command:commit,data:s,resume(){if(s().city?.mode==='street'){city.show(s().city.target,{restore:true});}else open();},active:()=>active,key,tick,blur(){stop();if(active&&!film)panel('pause');},inspect:()=>({active,paused,modal,film,aiming,orbit,ceremony:ceremony?.label,quest:quest(s()),area:modelArea,instance:instanceLabel||null,streetBattle:battleBase,position:[p.x,p.z],goal:modelArea==='home'?Math.hypot(p.x+3.1,p.z+2.23):Math.hypot(p.x,p.z+3),stage:s().stage,branch:s().branch,coreForm:s().coreForm,goldenTrait:s().goldenTrait,realmCap:stats(s()).cap,xp:s().xp,credits:s().credits,hp:battle?.p.hp??s().hp,mp:battle?.p.mp??s().mp,flags:{...s().flags},items:{...s().items},equipped:{...s().equipped},jobs:{...s().jobs},accepted:s().flags.accepted,trait:s().trait,wins:[...s().wins],samples:[...s().samples],battle:battle?{id:s().active?.id,outcome:battle.outcome,dodgeCasts:battle.dodgeCasts,hits:[...battle.hits],time:battle.seconds,branchHits:{...battle.branchHits},used:{...battle.used},cooldowns:{...battle.cd},player:{...battle.p},enemies:battle.enemies.map(e=>({kind:e.kind,rank:e.rank,theme:e.theme,attack:e.attack,x:e.x,z:e.z,hp:e.hp,phase:e.phase,time:e.time,duration:e.duration,yaw:e.yaw})),score:[...battle.score]}:null}),dispose(){video.pause();hide();sound.dispose();for(const [name,fn] of pointerListeners)window.removeEventListener(name,fn);root.remove();}};
}
