import {dungeonName,dungeonSectors} from './dungeon.js';
import {MEMORY_CAVE_CLUE,MEMORY_CAVE_TORCHES} from './memory-cave-progress.mjs';

const stateNames={Idle:'待机',Chase:'追击',Windup:'攻击前摇',Active:'攻击生效',Recovery:'收招',Returning:'脱战回位',ArmorRestart:'护甲重启',Overload:'炉心过载',GrabHold:'钩爪束缚',Dead:'死亡'};
const statusNames={Bleeding:'流血',Corrosion:'腐蚀',Slow:'减速',Paralysis:'麻痹',Tinnitus:'耳鸣',Grabbed:'束缚',Staggered:'硬直',DivineSuppression:'神念威压',Vulnerable:'破绽'};

const spiritSkills={
  seal:'镇灵印　留意高举的手掌，灵弧收紧时向侧面闪避',
  sweep:'涤魂潮　留意落地的灵火，跃过它发出的波纹',
  orb:'返心珠　面向来珠，临身时按左键击回',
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
  if(boss.targets?.some(t=>t.id==='orb'))return '返心珠　此时按左键击回';
  if(boss.orbs.some(o=>o.stage==='returning'))return '灵珠已弹回，正飞向尊上的胸口';
  if(boss.combo?.skill==='pillars'&&boss.skill==='orb'&&boss.phase!=='recover')return '返心珠 · 三叩星阵　离开柱印，留意迎面来珠';
  if(boss.phase==='windup'||boss.phase==='active')return spiritSkills[boss.skill]??'';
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
  const root=document.body;
  const find=selector=>document.querySelector(selector);
  const make=(tag,cls)=>{const node=document.createElement(tag);if(cls)node.className=cls;return node;};
  const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const stage=find('.stage'),day=find('.day'),pauseReset=find('#reset'),pauseSubtitle=find('#pause .menu-subtitle');
  const row=make('label','trial-opponent');row.textContent='试炼对手';
  const select=make('select');select.id='enemy-arena-select';select.setAttribute('aria-label','选择试炼对手');
  for(const definition of definitions){const option=make('option');option.value=definition.id;option.textContent=definition.name;select.append(option);}
  select.onchange=()=>onSelect(select.value);row.append(select);find('#pause').append(row);

  const names=new Map(definitions.map(d=>[d.id,d.name]));
  const stats=make('section','enemy'),progress=make('output','rift-progress'),notice=make('div','notice');
  const state=make('strong'),detail=make('div');stats.append(state,detail);notice.setAttribute('role','status');
  const caveContext=make('div','notice'),caveFeedback=make('p'),caveAction=make('button');
  caveAction.id='memory-cave-interact';caveAction.type='button';caveAction.onclick=onInvestigate;
  caveContext.append(caveFeedback,caveAction);
  const caveBattle=make('div','enemy'),caveBattleText=make('strong'),caveRetry=make('button'),spiritHint=make('p'),waypoint=make('p'),spiritHP=make('progress');
  caveRetry.type='button';caveRetry.textContent='从检查点重试';caveRetry.onclick=onCaveRetry;spiritHP.setAttribute('aria-label','神念气血');
  caveBattle.append(caveBattleText,spiritHP,spiritHint,waypoint,caveRetry);
  const caveRestart=make('button');caveRestart.type='button';caveRestart.textContent='重新探索洞窟';caveRestart.onclick=onCaveRestart;find('#pause').append(caveRestart);
  const interact=make('button','orb');interact.type='button';interact.dataset.interact='';interact.textContent='互动';interact.onclick=onInteract;
  const hurtEdge=make('div','trial-hurt');hurtEdge.setAttribute('aria-hidden','true');
  const owned=[row,stats,progress,notice,caveContext,caveBattle,caveRestart,interact,hurtEdge];
  root.append(stats,progress,notice,caveContext,caveBattle,interact,hurtEdge);
  for(const node of owned)node.hidden=true;
  function showHurt(level,direction,yaw){
    hurtEdge.hidden=!level||!direction;if(hurtEdge.hidden)return;
    const cos=Math.cos(yaw),sin=Math.sin(yaw),x=50+50*(direction.x*cos-direction.z*sin),y=50+50*(direction.x*sin+direction.z*cos);
    hurtEdge.style.backgroundImage='radial-gradient(ellipse 48% 48% at '+x+'% '+y+'%, #de6952 0%, #ad443694 35%, transparent 85%)';hurtEdge.style.opacity=String(level);
  }
  const meters=['hp','mp'].map(cls=>[find('.'+cls+' b'),find('.'+cls+' i')]);
  function meter(index,current,max){
    const [text,bar]=meters[index];put(text,Math.ceil(current)+' / '+max);
    const width=Math.round(100*Math.max(0,Math.min(1,current/Math.max(1,max))))+'%';if(bar.style.width!==width)bar.style.width=width;
  }
  let noticeTime=0,mode=null;
  const touchControls=!!document.defaultView?.matchMedia?.('(pointer:coarse)')?.matches;
  const torchNames=new Map(MEMORY_CAVE_TORCHES.map(torch=>['torch:'+torch.id,torch.name]));
  const caveMessages={
    clue:MEMORY_CAVE_CLUE,wrong:'次序不对，火炬全部熄灭了。可以重新点燃。',lit:'火炬亮了。',
    'already-lit':'这支火炬已经点亮。',lava:'热浪灼伤了你，已回到岸上。',
    'exit-unbound':'传送阵已经开启，目的地尚未显现。',victory:'神念消散，岛心的传送阵亮了。',
    'door-shake':'石门在震动，身后传来细碎的爪声。',
    'right-blocked':'黑雾封住了去路。左边的洞口透着银光。',
  };
  const actionNames={'stone-door':'调查石门','right-portal':'踏入传送阵','exit-portal':'调查岛心传送阵'};
  function setCaveBattle(view){
    let text='';
    if(view){
      meter(0,view.hp,view.maxHP??100);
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
  function setCaveHint(hint,event,litTorches=[]){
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
    meter(0,player.playerHP,player.maxPlayerHP);meter(1,energy,100);
    const phase=stateNames[first?.state]??'准备',hp=first?Math.ceil(first.hp)+' / '+first.maxHP:'';
    const tags=statuses.map(s=>(statusNames[s.id]??s.id)+' '+s.remaining.toFixed(1)+'s');
    put(state,first?[names.get(first.type),first.attack?.name||phase,hp].filter(Boolean).join(' · '):'');
    put(detail,tags.join(' · ')||(!player.playerHP?'角色倒下 · 菜单内可重新挑战':!alive?'敌人已击败':player.feedback||''));
    if(dungeon){
      const {sector,phase,defeated,total,elapsed}=dungeon,elite=first?.type==='Overseer',controls='';
      put(progress,(sector+1)+' / 3　'+dungeonSectors[sector].name+'　·　已击败 '+defeated+' / '+total);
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
    interact.textContent=statuses.some(s=>s.id==='Grabbed')?'连按挣脱 · E':'互动 E';
    if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)notice.hidden=true;}
  }
  function phaseName(s){return stateNames[s.state]??s.state;}
  return {panel:stats,select,message,update,showHurt,setCaveHint,setCaveBattle,dispose(){for(const node of owned)node.remove();},setLoading(value){select.disabled=value;},
    show(next){
      mode=next;const cave=mode==='memory-cave',dungeon=mode==='dungeon';
      const title=cave?'记忆洞窟':dungeon?dungeonName:'敌人试炼场';
      put(day,'上海 · '+(cave||dungeon?'副本':'试炼'));put(stage,title);put(pauseSubtitle,title);
      put(pauseReset,cave?'回到当前检查点':dungeon?'重新挑战副本':'重置当前试炼');
      row.hidden=mode!=='practice';progress.hidden=!dungeon;stats.hidden=cave;caveRestart.hidden=!cave;interact.hidden=cave;
      find('.mp').hidden=cave;meter(0,100,100);meter(1,100,100);
      put(detail,'');put(state,'');put(progress,'');notice.hidden=true;noticeTime=0;
      root.classList.add('enemy-testing');root.classList.toggle('memory-cave',cave);
    },
    hide(){for(const node of owned)node.hidden=true;lastCaveHint=lastNotice=lastTorches=undefined;root.classList.remove('enemy-testing','memory-cave');}
  };
}
