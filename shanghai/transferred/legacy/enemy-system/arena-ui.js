import {dungeonName,dungeonSectors} from './dungeon.js';
import {MEMORY_CAVE_CLUE,MEMORY_CAVE_TORCHES} from './memory-cave-progress.mjs';

const stateNames={Idle:'待机',Chase:'追击',Windup:'攻击前摇',Active:'攻击生效',Recovery:'收招',Returning:'脱战回位',ArmorRestart:'护甲重启',Overload:'炉心过载',GrabHold:'钩爪束缚',Dead:'死亡'};
const statusNames={Bleeding:'流血',Corrosion:'腐蚀',Slow:'减速',Paralysis:'麻痹',Tinnitus:'耳鸣',Grabbed:'束缚',Staggered:'硬直',DivineSuppression:'神念威压',Vulnerable:'破绽'};

const spiritSkills={
  seal:'镇灵印　留意高举的手掌，灵弧收紧时向侧面闪避',
  sweep:'涤魂潮　留意落地的灵火，跃过它发出的波纹',
  orb:'返心珠　面向来珠，迎着它出拳或挥剑',
  pillars:'三叩星阵　持续移动，离开脚下出现的三个印圈',
};

function spiritCue(boss){
  if(boss.phase==='forming')return '四周的灵气正向岛外汇聚';
  if(boss.phase==='dying')return '灵识正在消散';
  if(boss.clasp){
    const rite=boss.clasp;
    if(rite.stage==='broken')return '合掌已破　两道掌影正在消散';
    if(rite.stage==='burst')return '两掌相撞';
    const collected=rite.sparks.filter(s=>s.stage!=='ground').length;
    return collected===rite.total?'火种正飞向尊上':'寂灭合掌　触碰紫红火种　'+collected+' / '+rite.total;
  }
  if(boss.bloodTide){
    const tide=boss.bloodTide;
    if(tide.stage==='impact')return tide.absorbed?'金色护罩挡住了血潮':'血潮覆岛';
    return tide.sheltered?'血海覆岛　已到种子旁，守在金环内':'血海覆岛　赶到金色种子旁，留在金环内';
  }
  if(boss.combo?.skill==='pillars'&&boss.skill==='orb'&&boss.phase!=='recover')return '返心珠 · 三叩星阵　离开柱印，留意迎面来珠';
  if(boss.phase==='windup'||boss.phase==='active')return spiritSkills[boss.skill]??'';
  if(boss.orbs.some(o=>o.stage==='returning'))return '灵珠已弹回，正飞向尊上的胸口';
  if(boss.fires.some(f=>f.stage==='between'))return '灵火仍有护盾，留意第二道波纹';
  if(boss.fires.some(f=>f.stage==='exposed'))return '灵火的护盾已散　击碎灵火可重创尊上';
  return '';
}

function spiritWaypoint(boss,position,yaw){
  if(!position)return '';
  let point;
  if(boss.clasp?.stage==='closing'){
    let shortest=Infinity;
    for(const spark of boss.clasp.sparks){
      const d=Math.hypot(spark.x-position.x,spark.z-position.z);
      if(spark.stage==='ground'&&d<shortest){point=spark;shortest=d;}
    }
  }else if(boss.bloodTide&&!boss.bloodTide.sheltered&&boss.bloodTide.stage!=='impact'){
    point=boss.bloodTide.seed;
  }
  if(!point)return '';
  const dx=point.x-position.x,dz=point.z-position.z;
  const bearing=Math.atan2(dx,-dz)+yaw;
  const directions=['↑ 前方','↗ 右前','→ 右侧','↘ 右后','↓ 后方','↙ 左后','← 左侧','↖ 左前'];
  const index=(Math.round(bearing/(Math.PI/4))%8+8)%8;
  return directions[index]+'　'+Math.round(Math.hypot(dx,dz))+' 米';
}

export function createArenaUI({document=globalThis.document,definitions,onSelect,onReset,onExit,onInteract,onPause,onInvestigate,onCaveRestart,onCaveRetry}){
  const style=document.createElement('style');
  style.textContent=`
  .enemy-testing #hud .district,.enemy-testing #hud .route,.enemy-testing #combat-hud,.enemy-testing .bottom-hud,
  .enemy-testing #hud .top-actions,.enemy-testing .build-label,.enemy-testing .controls{display:none!important}
  .enemy-testing #roam-menu,.enemy-testing #replay-home,.enemy-testing #district-label,.enemy-testing #light,
  .enemy-testing #pause .input-guide{display:none!important}
  .enemy-testing #pause label:has(#ray-reflections){display:none!important}
  .enemy-arena-panel{position:fixed;z-index:8;top:12px;left:max(12px,env(safe-area-inset-left));width:min(318px,calc(100vw - 24px));padding:12px;background:#152933ed;border:1px solid #7ab5b6;color:#f1eee3;font:13px system-ui;box-sizing:border-box}
  .enemy-arena-panel[hidden]{display:none}.enemy-arena-panel h2{margin:0 0 7px;font-size:18px;font-weight:600}
  .enemy-arena-panel .arena-row{display:flex;align-items:center;gap:7px;margin-top:5px}
  .enemy-arena-panel button,.enemy-arena-panel select{min-height:44px;padding:6px 9px;background:#233e4a;color:#f1eee3;border:1px solid #729798;font:inherit}
  .enemy-arena-panel select{flex:1;min-width:0}.enemy-arena-panel button{cursor:pointer;white-space:nowrap}
  .enemy-arena-panel .arena-meters{display:grid;grid-template-columns:34px 1fr 73px;align-items:center;gap:6px;margin-top:5px;white-space:nowrap}
  .enemy-arena-panel progress{width:100%;height:8px;accent-color:#79e3d5}.enemy-arena-panel progress[data-enemy]{accent-color:#df967c}
  .enemy-arena-panel .arena-state{min-height:1.35em;color:#edbf80;margin:5px 0 0}.enemy-arena-panel .arena-detail{color:#c7dcdb;font-size:12px;margin:4px 0 0}
  .enemy-arena-notice{position:fixed;z-index:7;bottom:20px;left:50%;transform:translateX(-50%);max-width:75vw;text-align:center;background:#152933ed;color:#fff0cf;padding:9px 14px;font:14px system-ui;pointer-events:none}
  .enemy-arena-notice[hidden]{display:none}
  .enemy-arena-panel .enemy-arena-notice{position:absolute;top:100%;left:0;bottom:auto;transform:none;max-width:100%;margin:4px 0 0;text-align:left;font-size:12px;line-height:1.35}
  .enemy-hurt-edge{position:fixed;inset:0;z-index:6;pointer-events:none}
  body:not(.enemy-testing) #impact-sound{display:none}
  .enemy-arena-panel .dungeon-progress{color:#9ae0ce;font-size:13px;margin:3px 0 8px;letter-spacing:.04em}
  .enemy-arena-panel[data-mode=dungeon] .arena-meters{margin-top:3px}
  .enemy-arena-panel[data-mode=dungeon] .arena-state{font-weight:600}
  .enemy-arena-panel [hidden]{display:none!important}
  .enemy-testing #pause #first-dungeon-open,.enemy-testing #pause #enemy-arena-open,.enemy-testing #pause #memory-cave-open{display:none!important}
  #memory-cave-pause{position:fixed;z-index:8;top:max(14px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));color:#e7e9e1;background:#18242bdc;border:1px solid #72817c;border-radius:4px;min-height:40px;padding:0 14px;cursor:pointer}
  #memory-cave-pause[hidden],.is-paused #memory-cave-pause,#memory-cave-exit[hidden],#memory-cave-restart[hidden],
  #memory-cave-context[hidden],#memory-cave-context [hidden],.is-paused #memory-cave-context{display:none!important}
  #memory-cave-context{position:fixed;z-index:7;bottom:130px;left:50%;transform:translateX(-50%);width:max-content;max-width:min(84vw,32em);text-align:center;color:#e9f2f0;font:15px/1.6 system-ui;pointer-events:none}
  #memory-cave-context p,#memory-cave-context button{margin:5px auto 0;border:1px solid #6e827f;border-radius:4px;background:#15232aed;color:inherit;font:inherit;padding:7px 13px}
  #memory-cave-context p{white-space:pre-line}#memory-cave-context button{cursor:pointer;min-height:42px;pointer-events:auto}
  .mobile-preview #memory-cave-context{bottom:auto;top:max(12px,env(safe-area-inset-top));max-width:calc(100vw - 150px);font-size:13px}
  .memory-cave #toast,.memory-cave #school-notice,.memory-cave #pause .eyebrow{display:none!important}
  #memory-cave-battle{position:fixed;z-index:7;top:max(12px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));max-width:48vw;padding:6px 12px;background:#15232ae8;color:#e3ebe9;border-left:2px solid #86aca6;border-radius:2px;font:14px/1.5 system-ui}
  #memory-cave-battle p{margin:0}#memory-cave-battle button{margin-top:5px;min-height:40px;font:inherit;color:#17292b;background:#d4e5e1;border:0;cursor:pointer;border-radius:3px}
  #memory-cave-battle[hidden],#memory-cave-battle [hidden],.is-paused #memory-cave-battle{display:none!important}
  #memory-cave-battle[data-spirit="true"]{left:50%;transform:translateX(-50%);width:min(28em,65vw);max-width:65vw;text-align:center;padding:.27rem .85rem .4rem;border:0;background:linear-gradient(90deg,transparent,#102223e6 14%,#102223e6 86%,transparent);color:#e5f9e9}
  #memory-cave-battle progress{display:block;width:88%;height:4px;margin:.18em auto .25em;appearance:none;border:0;background:#213438}
  #memory-cave-battle progress::-webkit-progress-bar{background:#213438}
  #memory-cave-battle progress::-webkit-progress-value{background:linear-gradient(90deg,#60a98d,#c6ffe0)}
  #memory-cave-battle .spirit-cue{font-size:.9em;color:#bce3d4}
  #memory-cave-battle .spirit-waypoint{font-size:.88em;font-weight:650;letter-spacing:.05em}
  #memory-cave-battle[data-rite="clasp"] .spirit-waypoint{color:#ffb9e9}
  #memory-cave-battle[data-rite="bloodTide"] .spirit-waypoint{color:#ffe093}
  @media(min-width:760px) and (pointer:fine){
    #memory-cave-battle[data-spirit="true"]{left:max(14px,env(safe-area-inset-left));transform:none;width:24em;text-align:left;background:linear-gradient(90deg,#102223ec 75%,transparent)}
    #memory-cave-battle[data-spirit="true"] progress{width:90%;margin-left:0}
    body:has(#memory-cave-battle[data-spirit="true"]:not([hidden])) #art-bar{left:auto;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));transform:none}
  }
  @media(max-height:500px){.enemy-arena-panel{width:300px;padding:8px;top:8px}.enemy-arena-panel h2{font-size:15px;margin-bottom:2px}.enemy-arena-panel .arena-row{margin-top:3px}.enemy-arena-panel .arena-detail{font-size:11px}.enemy-arena-notice{bottom:8px;left:50%;font-size:12px;max-width:40vw}}
  `;document.head.append(style);
  const panel=document.createElement('section');panel.hidden=true;panel.className='enemy-arena-panel';panel.setAttribute('aria-label','敌人试炼场');
  const title=document.createElement('h2');title.textContent='零号纪元 · 敌人试炼场';panel.append(title);
  const progress=document.createElement('p');progress.className='dungeon-progress';progress.hidden=true;panel.append(progress);
  const row=document.createElement('div');row.className='arena-row';
  const select=document.createElement('select');select.id='enemy-arena-select';select.setAttribute('aria-label','选择测试敌人');
  for(const definition of definitions){const option=document.createElement('option');option.value=definition.id;option.textContent=definition.name;select.append(option);}
  const reset=document.createElement('button');reset.id='enemy-arena-reset';reset.textContent='重置';reset.type='button';reset.onclick=onReset;
  select.onchange=()=>onSelect(select.value);row.append(select,reset);panel.append(row);
  function meter(label,enemy=false){
    const row=document.createElement('div');row.className='arena-meters';
    const name=document.createElement('span');name.textContent=label;
    const progress=document.createElement('progress');if(enemy)progress.dataset.enemy='';
    const text=document.createElement('span');row.append(name,progress,text);panel.append(row);return{progress,text,name,row};
  }
  const playerMeter=meter('玩家'),enemyMeter=meter('敌人',true);
  const state=document.createElement('p');state.className='arena-state';panel.append(state);
  const detail=document.createElement('p');detail.className='arena-detail';panel.append(detail);
  const buttons=document.createElement('div');buttons.className='arena-row';
  const interact=document.createElement('button');interact.id='enemy-arena-interact';interact.textContent='禁用导管 · E';interact.onclick=onInteract;
  const pause=document.createElement('button');pause.textContent='暂停';pause.onclick=onPause;
  const exit=document.createElement('button');exit.id='enemy-arena-exit';exit.textContent='回到街区';exit.onclick=onExit;
  buttons.append(interact,pause,exit);panel.append(buttons);document.body.append(panel);
  const notice=document.createElement('div');notice.className='enemy-arena-notice';notice.setAttribute('role','status');notice.hidden=true;document.body.append(notice);
  const hurtEdge=document.createElement('div');hurtEdge.className='enemy-hurt-edge';hurtEdge.hidden=true;
  hurtEdge.setAttribute('aria-hidden','true');document.body.append(hurtEdge);
  function showHurt(level,direction,yaw){
    if(!level||!direction){if(!hurtEdge.hidden)hurtEdge.hidden=true;return;}
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const x=Math.round(50+50*(direction.x*cos-direction.z*sin));
    const y=Math.round(50+50*(direction.x*sin+direction.z*cos));
    hurtEdge.hidden=false;
    hurtEdge.style.backgroundImage='radial-gradient(ellipse 48% 48% at '+x+'% '+y+'%, #de6952 0%, #ad443694 35%, transparent 85%)';
    hurtEdge.style.opacity=String(level);
  }
  let noticeTime=0;
  const touchControls=document.body.classList.contains?.('mobile-preview')===true;
  if(touchControls)panel.append(notice);
  const pauseReset=document.querySelector('#reset'),pauseResume=document.querySelector('#resume'),pauseSubtitle=document.querySelector('#pause .menu-subtitle');
  const pauseLabels={reset:pauseReset.textContent,resume:pauseResume.innerHTML,subtitle:pauseSubtitle.textContent};
  const cavePause=document.createElement('button');cavePause.id='memory-cave-pause';cavePause.type='button';
  cavePause.textContent='暂停';cavePause.title='暂停 · Esc';cavePause.onclick=onPause;cavePause.hidden=true;document.body.append(cavePause);
  const caveExit=document.createElement('button');caveExit.id='memory-cave-exit';caveExit.type='button';
  caveExit.textContent='返回街区';caveExit.onclick=onExit;caveExit.hidden=true;document.querySelector('#pause .menu-card').append(caveExit);
  const caveRestart=document.createElement('button');caveRestart.id='memory-cave-restart';caveRestart.type='button';
  caveRestart.textContent='重新探索（重置副本）';caveRestart.onclick=onCaveRestart;caveRestart.hidden=true;document.querySelector('#pause .menu-card').append(caveRestart);
  const caveContext=document.createElement('div');caveContext.id='memory-cave-context';caveContext.hidden=true;
  const caveFeedback=document.createElement('p');caveFeedback.setAttribute('role','status');caveFeedback.hidden=true;
  const caveAction=document.createElement('button');caveAction.id='memory-cave-interact';caveAction.type='button';
  caveAction.setAttribute('aria-keyshortcuts','F');caveAction.onclick=onInvestigate;caveAction.hidden=true;
  caveContext.append(caveFeedback,caveAction);document.body.append(caveContext);
  const torchNames=new Map(MEMORY_CAVE_TORCHES.map(torch=>['torch:'+torch.id,torch.name]));
  const caveMessages={
    clue:MEMORY_CAVE_CLUE,wrong:'次序不对，火炬全部熄灭了。可以重新点燃。',lit:'火炬亮了。',
    'already-lit':'这支火炬已经点亮。',lava:'热浪灼伤了你，已回到岸上。',
    'exit-unbound':'传送阵已经开启，目的地尚未显现。',victory:'神念消散，岛心的传送阵亮了。',
    'door-shake':'石门在震动，身后传来细碎的爪声。',
    'right-blocked':'黑雾封住了去路。左边的洞口透着银光。',
  };
  const actionNames={'stone-door':'调查石门','right-portal':'踏入传送阵','exit-portal':'调查岛心传送阵'};
  const caveBattle=document.createElement('aside');caveBattle.id='memory-cave-battle';caveBattle.hidden=true;
  const caveBattleText=document.createElement('p'),caveRetry=document.createElement('button');
  caveRetry.type='button';caveRetry.id='memory-cave-retry';caveRetry.textContent='从检查点重试';caveRetry.onclick=onCaveRetry;
  const spiritHP=document.createElement('progress'),spiritHint=document.createElement('p');
  const waypoint=document.createElement('p');waypoint.className='spirit-waypoint';
  spiritHP.setAttribute('aria-label','无敌尊上神念生命');spiritHint.className='spirit-cue';
  caveBattle.append(caveBattleText,spiritHP,spiritHint,waypoint,caveRetry);document.body.append(caveBattle);
  function setCaveBattle(view){
    let text='';
    if(view){
      const {phase,hp,loading,error,trials,boss}=view;
      if(error)text='敌人资源载入失败。';
      else if(!hp)text='你在记忆中倒下了。';
      else if(loading)text='正在载入守卫…';
      else if(phase.startsWith('rats-'))text='鼠群 '+phase.slice(-1)+' / 3　剩余 '+trials+'　生命 '+Math.ceil(hp);
      else if(phase==='shore')text='岸上守卫 '+trials+'　生命 '+Math.ceil(hp);
      else if(boss)text='无敌尊上 · 神念　'+Math.ceil(boss.hp)+' / '+boss.maxHP+'　生命 '+Math.ceil(hp);
      else if(phase==='crossing')text='穿过熔岩河　生命 '+Math.ceil(hp);
    }
    const boss=view?.hp>0&&!view.error?view.boss:null;
    const cue=boss?spiritCue(boss):'';
    const direction=boss?spiritWaypoint(boss,view.position,view.yaw??0):'';
    const rite=boss?.clasp?'clasp':boss?.bloodTide?'bloodTide':'';
    if(caveBattle.dataset.rite!==rite)caveBattle.dataset.rite=rite;
    if(waypoint.textContent!==direction)waypoint.textContent=direction;
    waypoint.hidden=!direction;
    if(caveBattle.dataset.spirit!==String(!!boss))caveBattle.dataset.spirit=String(!!boss);
    spiritHP.hidden=!boss;spiritHint.hidden=!cue;
    if(boss){spiritHP.max=boss.maxHP;spiritHP.value=boss.hp;}
    if(spiritHint.textContent!==cue)spiritHint.textContent=cue;
    caveBattle.hidden=!text;
    if(caveBattleText.textContent!==text)caveBattleText.textContent=text;
    caveRetry.hidden=!view||view.hp>0&&!view.error;
  }
  let lastCaveHint,lastNotice,lastTorches;
  function setCaveHint(hint,event,litTorches){
    if(hint===lastCaveHint&&event===lastNotice&&litTorches===lastTorches)return;
    lastCaveHint=hint;lastNotice=event;lastTorches=litTorches;
    let action=actionNames[hint]??'';
    if(hint==='clue'&&event!=='clue')action='调查石碑';
    if(torchNames.has(hint)){
      const lit=litTorches.includes(hint.slice(6));
      action=(lit?'查看':'点燃')+'「'+torchNames.get(hint)+'」火炬';
    }
    const message=caveMessages[event]||(hint==='right-blocked'?caveMessages['right-blocked']:'');
    caveFeedback.textContent=message;caveFeedback.hidden=!message;
    caveAction.textContent=action?(touchControls?'':'F · ')+action:'';
    caveAction.hidden=!action;caveContext.hidden=!action&&!message;
  }
  function message(text){notice.textContent=text;notice.hidden=false;noticeTime=4;}
  function update(dt,{states,player,statuses,energy=100,dungeon,weapon}){
    const first=dungeon?(states.find(s=>s.hp>0&&s.type==='Overseer')??states.find(s=>s.hp>0)):states[0],alive=states.filter(s=>s.hp>0).length;
    const max=states.reduce((n,s)=>n+s.maxHP,0),hp=states.reduce((n,s)=>n+s.hp,0);
    playerMeter.progress.max=player.maxPlayerHP;playerMeter.progress.value=player.playerHP;
    playerMeter.text.textContent=Math.ceil(player.playerHP)+' / '+player.maxPlayerHP;
    enemyMeter.progress.max=max||1;enemyMeter.progress.value=hp;enemyMeter.text.textContent=Math.ceil(hp)+' / '+max;
    const phase=stateNames[first?.state]??first?.state??'准备';
    state.textContent=phase+(['Windup','Active','Recovery','GrabHold'].includes(first?.state)&&first?.attack?.name?' · '+first.attack.name:'')+(states.length>1?' · 存活 '+alive+'/'+states.length:'');
    const tags=statuses.map(s=>(statusNames[s.id]??s.id)+' '+s.remaining.toFixed(1)+'s');
    const controls=touchControls
      ?(weapon==='rapier'?'点挥剑接三连斩　点右侧四栏施放功法':'点冲拳攻击　点右侧四栏施放功法')
      :('点击画面后移动鼠标环视　Alt 释放鼠标　'+(weapon==='rapier'?'左键三连斩　1–4 功法　B 背包':'左键出拳　1–4 功法　Ctrl + 方向闪避'));
    detail.textContent=tags.join(' · ')||(!player.playerHP?'角色倒下 · 重置继续':!alive?'敌人已击败 · 可切换或重置':player.feedback||'走入青线内交战 · '+controls);
    if(first?.armor>0)detail.textContent+=' · 护甲 '+Math.ceil(first.armor);
    if(first?.explosionRemaining>0)detail.textContent+=' · 自爆 '+first.explosionRemaining.toFixed(1)+'s';
    if(first?.invulnerable)detail.textContent+=' · 神念不可击杀，处决有剧情保护';
    if(statuses.some(s=>s.id==='Grabbed'))detail.textContent='连按 E / 左键挣脱 · '+detail.textContent;
    if(energy<100)detail.textContent+=' · 灵能 '+Math.round(energy);
    if(dungeon){
      const {sector,phase,defeated,total,elapsed}=dungeon;
      const elite=first?.type==='Overseer';
      progress.textContent=(sector+1)+' / 3　'+dungeonSectors[sector].name+'　·　已击败 '+defeated+' / '+total;
      enemyMeter.name.textContent=elite?'精英':'敌群';
      if(elite){
        enemyMeter.progress.max=first.maxHP;enemyMeter.progress.value=first.hp;
        enemyMeter.text.textContent=Math.ceil(first.hp)+' / '+first.maxHP;
      }
      enemyMeter.row.hidden=phase!=='battle';
      if(phase==='battle'){
        state.textContent=elite?'重型清道夫 · '+(first.attack?.name&&['Windup','Active','Recovery'].includes(first.state)?first.attack.name:phaseName(first)):
          '清除'+dungeonSectors[sector].name+'的敌人　·　剩余 '+alive;
        detail.textContent=first?.explosionRemaining>0?'炉心过载 '+first.explosionRemaining.toFixed(1)+' 秒 · 远离精英或寻找掩体':
          tags.join(' · ')||player.feedback||(elite?'横向移动可脱离虹吸，收招时反击':controls);
      }else if(phase==='puzzle'){
        state.textContent='压机闸配电　'+dungeon.power+' / 2';
        detail.textContent=dungeon.power?'沿铜线去东侧继电房，踏上标记 Ⅱ 的踏板送电':'先去西侧泵房，踏上标记 Ⅰ 的踏板接通进线';
      }else if(phase==='advance'){
        state.textContent='闸门已开启';detail.textContent='沿通道向前，进入'+dungeonSectors[sector+1].name;
      }else if(phase==='won'){
        state.textContent='副本通关';detail.textContent='用时 '+Math.floor(elapsed/60)+' 分 '+Math.floor(elapsed%60)+' 秒';
      }else if(phase==='lost'||phase==='error'){
        state.textContent=phase==='lost'?'角色倒下':'敌人模型加载失败';detail.textContent='可重新挑战或回到街区';
      }
    }
    interact.disabled=!player.playerHP;
    interact.textContent=statuses.some(s=>s.id==='Grabbed')?'连按挣脱 · E':'交互/导管 · E';
    if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)notice.hidden=true;}
  }
  function phaseName(s){return stateNames[s.state]??s.state;}
  return {panel,select,message,update,showHurt,setCaveHint,setCaveBattle,dispose(){for(const node of [style,panel,notice,hurtEdge,cavePause,caveExit,caveRestart,caveContext,caveBattle])node.remove();},setLoading(value){select.disabled=reset.disabled=value;},
    show(mode){
      if(mode==='memory-cave'){
        panel.dataset.mode=mode;panel.hidden=notice.hidden=true;cavePause.hidden=caveExit.hidden=caveRestart.hidden=false;
        document.body.classList.add('enemy-testing','memory-cave');
        pauseReset.textContent='回到当前检查点';pauseResume.textContent='继续探索 →';pauseSubtitle.textContent='记忆碎片 · 雾中洞穴';
        return;
      }
      const dungeon=mode==='dungeon';panel.dataset.mode=mode;row.hidden=interact.hidden=dungeon;progress.hidden=!dungeon;
      if(dungeon)buttons.prepend(reset);else row.append(reset);
      reset.textContent=dungeon?'重新挑战':'重置';title.textContent=dungeon?dungeonName:'零号纪元 · 敌人试炼场';
      panel.setAttribute('aria-label',title.textContent);progress.textContent='卸货口';state.textContent='';detail.textContent='';
      enemyMeter.name.textContent='敌人';enemyMeter.row.hidden=false;
      panel.hidden=false;document.body.classList.add('enemy-testing');pauseReset.textContent=dungeon?'重新挑战副本':'重置当前试炼';
      pauseResume.textContent=dungeon?'继续副本 →':'继续试炼 →';pauseSubtitle.textContent=title.textContent;
    },
    hide(){panel.hidden=notice.hidden=cavePause.hidden=caveExit.hidden=caveRestart.hidden=caveContext.hidden=caveBattle.hidden=true;document.body.classList.remove('enemy-testing','memory-cave');pauseReset.textContent=pauseLabels.reset;pauseResume.innerHTML=pauseLabels.resume;pauseSubtitle.textContent=pauseLabels.subtitle;}};
}
