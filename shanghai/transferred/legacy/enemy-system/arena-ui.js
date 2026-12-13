import {dungeonName,dungeonSectors} from './dungeon.js';
import {MEMORY_CAVE_CLUE,MEMORY_CAVE_TORCHES} from './memory-cave-progress.mjs';
import {slotKeys} from '../combat-skills/loadout.js';
import {spiritUnits} from './island-vitality.js';

const stateNames={Idle:'待机',Chase:'追击',Windup:'攻击前摇',Active:'攻击生效',Recovery:'收招',Returning:'脱战回位',ArmorRestart:'护甲重启',Overload:'炉心过载',GrabHold:'钩爪束缚',Dead:'死亡'};
const statusNames={Bleeding:'流血',Corrosion:'腐蚀',Slow:'减速',Paralysis:'麻痹',Tinnitus:'耳鸣',Grabbed:'束缚',Staggered:'硬直',DivineSuppression:'神念威压',Vulnerable:'破绽'};

const spiritSkills={
  seal:'镇灵印　掌心收紧时侧闪',
  sweep:'涤魂潮　跃过灵火波纹',
  orb:'返心珠　临身击回，连中两次破势',
  pillars:'三叩星阵　走出脚下的印圈',
};
const lastLesson={
  orb:'返心珠近身时出手，连击两珠破势',
  sweep:'越过潮头，击碎金裂灵火可截断余浪',
  seal:'等掌印锁定，再向侧面闪避',
  pillars:'逐次避开星印，末印亮起后变向',
  wristSweep:'破腕后看住低扫，起跳越过掌缘',
  bloodTide:'入金环站稳，结印后再离开',
  clasp:'先触碰火种，再引燃相邻火种',
  ClawPounce:'变异鼠扑击　向侧面闪开利爪',
  AcidSpit:'变异鼠喷吐　绕到侧面避开腐液',
  BurstShot:'清道夫三连射　横移到最后一发落空',
  StunBaton:'清道夫近身电击　退到三米外再出手',
  AcidPool:'酸池灼伤　离开腐液再施法',
  Bleeding:'流血　避开变异鼠的第二次扑击',
  Corrosion:'腐蚀　避开变异鼠正面的喷吐',
};

// The same form may be on a different key after an equipment change.
function formKey(arts,id,touch,name){
  const index=arts.findIndex(button=>button.dataset.art===id);
  if(index<0)return '';
  return touch?name:slotKeys[index]?.split('/').at(-1).trim()||name;
}

function casting(view){
  return view.role?.replace(/^(?:rapier-)?skill-([123])$/,'form-$1');
}
function accepting(view){
  return !view.queuedArt&&(!view.role||view.recoveryLeft<=view.followWindow&&!/^(hurt|rise|knockdown)$/.test(view.role));
}
function canCharge(view){
  return view.energy>=20&&!view.cooldown;
}
function clock(seconds){
  return (Math.max(1,Math.ceil(seconds*10))/10).toFixed(1);
}

export function spiritCue(boss,view,arts,touch){
  if(boss.phase==='forming')return view.preparing?'法相凝聚中　首招尚未开始':'神念受缚';
  if(boss.phase==='dying')return '神念消散';
  const has=id=>arts.some(button=>button.dataset.art===id);
  const active=casting(view),ready=accepting(view);
  if(boss.opening){
    if(view.queuedArt==='rift')return '破绽　瞬斩已蓄';
    if(active==='rift')return '瞬斩追击';
    if(boss.opening.spent)return '心口破绽未合';
    const broken={bloodTide:'血潮逆转',clasp:'合掌已破',ember:'灵火已破'}[boss.opening.reason];
    if(broken){
      const rift=formKey(arts,'rift',touch,'瞬斩');
      return broken+(rift&&view.pursuit&&ready?'　'+rift+' 追击心口':'');
    }
    if(view.pursuit&&has('rift'))return ready?'破绽　折界·瞬斩可追击':'心口破绽';
    return boss.opening.remaining>.4?'破绽　面向胸口追击':'破绽将合';
  }
  if(boss.stagger>0)return '碎霜　施法受阻';
  const wrist=boss.wrist;
  if(wrist?.stage==='trace'){
    if(wrist.locked){
      const step=touch?'向侧面闪避':'A / D + Ctrl　侧闪';
      return (wrist.aligned?'掌印已定　':'离开落点　')+step;
    }
    if(!wrist.aligned)return '回到金纹，引掌入阵';
    return ready&&has('thunder')&&canCharge(view)&&boss.duration-boss.elapsed>.65?
      '镇灵印　引雷截掌，或守住金纹':'引掌入阵　等落点锁定';
  }
  if(wrist?.stage==='bound'){
    if(!wrist.near)return '法阵锁腕　靠近掌根';
    if(!has('form-1')||!has('form-2'))return '法阵锁腕　趁机攻心';
    const formed=view.rapier?wrist.element==='water':wrist.element==='frost';
    const form=formed?'form-2':'form-1';
    if(!ready||active===form)return formed?(view.rapier?'水痕入玉':'霜痕入玉'):'法阵锁腕';
    const key=touch?'':formKey(arts,form,touch,'')+' ';
    if(view.rapier)return formed?'水痕入玉　'+key+'接火剑气':'法阵锁腕　'+key+'水剑气开印';
    if(formed&&!canCharge(view))return view.energy<20||view.cooldown>wrist.duration-wrist.age?'霜痕入玉　攻其心口':'霜痕入玉　引雷调息';
    return formed?'霜痕入玉　'+key+'接引雷':'法阵锁腕　'+key+'破冰开印';
  }
  if(view.vaultCue&&(wrist?.stage==='windup'||wrist?.stage==='sweep')){
    if(view.vaultCue==='clear')return '横扫　已离掌缘';
    if(view.vaultCue==='over')return '横扫　凌空越掌';
    if(view.vaultCue==='jump')return touch?'横扫　起跳':'横扫　空格起跳';
    return '腕印已破　提防低扫';
  }
  if(wrist?.stage==='windup'){
    if(wrist.duration-wrist.age>.41)return '腕印已破　提防低扫';
    return touch?'横扫　起跳':'横扫　空格起跳';
  }
  if(wrist?.stage==='sweep')return '掌影横扫';
  if(boss.clasp){
    const rite=boss.clasp;
    if(rite.stage==='broken')return '合掌已破　两道掌影正在消散';
    if(rite.stage==='burst')return '两掌相撞';
    const collected=rite.sparks.filter(s=>s.stage!=='ground').length;
    const count='　'+collected+' / '+rite.total;
    if(collected===rite.total)return '火种归心　'+rite.landed+' / '+rite.total;
    if(!rite.linkTarget&&boss.arts?.some(shot=>shot.sparkKey&&!shot.hit))return '寂灭合掌　引火入阵'+count;
    const key=formKey(arts,'form-1',touch,view.rapier?'水剑气':'破冰');
    // The first cut still owns this spark until it leaves the blade.
    // Its recovery window can start a few frames before that release.
    if(rite.linkTarget&&key)return ready&&active!=='form-1'?'寂灭合掌　'+key+' 引燃下一颗'+count:'寂灭合掌　引火入阵'+count;
    if(collected&&boss.arts?.some(shot=>shot.sparkKey))return '寂灭合掌　火种飞向心口'+count;
    return '寂灭合掌　'+(collected?'靠近下一颗':'触碰紫红火种')+count;
  }
  if(boss.bloodTide){
    const tide=boss.bloodTide;
    if(view.queuedArt==='rift')return '逆潮攻心　瞬斩已蓄';
    if(view.tideFollow&&ready&&has('rift'))return '逆潮攻心　'+formKey(arts,'rift',touch,'瞬斩')+' 追击心口';
    if(tide.countered)return tide.returnImpactAge>=0?'逆潮攻心　浪退后追击':'金印逆流　借潮攻心';
    const key=formKey(arts,'form-1',touch,view.rapier?'水剑气':'破冰');
    if(tide.primed&&key)return !ready||active==='form-1'?'金印已成　可离环':'金印已成　'+key+' 借潮反击';
    if(tide.stage==='impact')return tide.absorbed?'金印护身　血潮已挡':'血潮覆岛';
    if(tide.absorbed)return '血海覆岛　金印已成，可离环';
    if(tide.sheltered)return '守住金环　结印 '+Math.floor((tide.hold??0)*100)+'%';
    return tide.stage==='breaking'?'血潮将至　立刻入环':'血海覆岛　赶到金环内结印';
  }
  if(boss.surge&&!view.canCounter){
    const wave=boss.surge;
    if(wave.stage==='punish'){
      const art=emberArt(view,arts);
      if(!ready||art&&active===art)return '灵火裸露';
      if(!art)return '灵火裸露　靠近击碎';
      const name=art==='form-1'?(view.rapier?'水剑气':'破冰'):(view.rapier?'火剑气':'引雷');
      return (view.grounded===false?'落地　':'潮退　')+formKey(arts,art,touch,name)+' 击碎灵火';
    }
    const count='涤魂潮　'+wave.index+' / '+wave.total+' · ';
    if(wave.inRange&&wave.jumpNow&&view.grounded!==false)return count+(touch?'起跳':'空格起跳');
    if(canBreakWave(wave,view)){
      const art=emberArt(view,arts);
      if(art&&ready&&active!==art){
        const name=art==='form-1'?(view.rapier?'水剑气':'破冰'):(view.rapier?'火剑气':'引雷');
        return count+(view.grounded===false?'落地接 ':'')+formKey(arts,art,touch,name)+' 碎火断浪';
      }
      if(!wave.canQ&&!wave.canE)return count+'靠近金裂灵火';
    }
    if(!wave.inRange)return count+'已离潮线';
    return count+(view.grounded===false?'越潮':wave.eta<.16?'潮至':'看准潮头');
  }
  const floor=boss.circles?.find(m=>m.status==='warn');
  // An impact is no longer a dodge prompt, even while the animation
  // finishes. The next live warning always supersedes an older strike.
  if(!floor&&boss.phase==='active'&&(boss.skill==='seal'||boss.skill==='pillars'))return '';
  if(floor?.kind==='seal'&&floor.locked)return '镇灵印　落点已定，侧闪';
  if(view.canCounter)return boss.counterChain?'返心珠　再中一珠破势':'返心珠　连中两珠破势';
  if(boss.counterChain&&boss.orbs.length)return '返心珠　已中一珠，接续击回';
  if(boss.skill==='seal'&&boss.phase==='windup'&&ready&&has('thunder')&&canCharge(view)&&boss.duration-boss.elapsed>1)
    return '镇灵印　点按镇脉可打断';
  if(floor?.kind==='pillar'&&view.position){
    const safe=Math.hypot(floor.x-view.position.x,floor.z-view.position.z)>floor.radius;
    const beat=Number(floor.key.split('/').at(-1))+1;
    return (beat===4?'星阵追击　余震':'三叩星阵　'+(['一叩','二叩','三叩'][beat-1]??''))+(safe?' · 已离印':' · 向侧面移步');
  }
  if(boss.orbs.some(o=>o.stage==='returning'))return '返心珠　逆转攻心';
  if(boss.combo?.skill==='pillars'&&boss.skill==='orb'&&boss.phase!=='recover')return '返心珠 · 三叩星阵　离开柱印，留意迎面来珠';
  if(boss.skill==='orb'&&boss.phase==='windup')return '返心珠　连击两珠可破势';
  if(boss.phase==='windup'||boss.phase==='active')return spiritSkills[boss.skill]??'';
  if(boss.fires.some(f=>f.stage==='between'))return '灵火仍有护盾，留意第二道波纹';
  if(boss.fires.some(f=>f.stage==='exposed'))return '灵火的护盾已散　击碎灵火可重创尊上';
  return '';
}

// Offer the counter before the final wave, while keeping the last half
// second for evasion. The actual cast resolver determines the available key.
function canBreakWave(wave,view){
  return wave?.target&&!view.canCounter&&(!wave.inRange||wave.eta>.56);
}
function emberArt(view,arts){
  if(view.emberQ&&arts.some(b=>b.dataset.art==='form-1'))return 'form-1';
  if(view.emberE&&(view.rapier||canCharge(view))&&arts.some(b=>b.dataset.art==='form-2'))return 'form-2';
  return '';
}

// Keep the action line stable. The countdown belongs with distance and
// bearing, so the player can judge a run without looking at the hotbar.
function windowTime(boss){
  const {opening,clasp,bloodTide:tide,surge,wrist}=boss;
  if(opening)return opening.remaining;
  if(clasp?.stage==='closing'||tide&&!tide.absorbed&&tide.stage!=='impact')return boss.duration-boss.elapsed;
  if(wrist?.stage==='bound')return wrist.duration-wrist.age;
  if(surge?.stage==='punish')return surge.remaining;
}
function spiritWaypoint(boss,position,yaw){
  if(!position)return '';
  let point;
  if(boss.wrist?.stage==='bound'&&!boss.wrist.near){
    point=boss.wrist.point;
  }else if(boss.clasp?.stage==='closing'){
    if(boss.clasp.linkTarget||boss.arts?.some(shot=>shot.sparkKey&&!shot.hit))return '';
    let shortest=Infinity;
    for(const spark of boss.clasp.sparks){
      const d=Math.hypot(spark.x-position.x,spark.z-position.z);
      if(spark.stage==='ground'&&d<shortest){point=spark;shortest=d;}
    }
  }else if(boss.surge?.stage==='punish'){
    point=boss.surge.target;
  }else if(boss.bloodTide&&!boss.bloodTide.absorbed&&!boss.bloodTide.sheltered&&boss.bloodTide.stage!=='impact'){
    point=boss.bloodTide.seed;
  }
  return bearingText(point,position,yaw);
}

// Only one art can be the next input. Suppress normal combos during a
// ritual, an evasion cue or a pending cast, even if a prior mark is live.
function nextArt(boss,view,arts){
  if(!accepting(view)||view.canCounter||view.grounded===false||boss.phase==='forming')return '';
  if(view.pursuit||view.tideFollow)return 'rift';
  const {wrist,clasp,bloodTide:tide,surge}=boss;
  if(tide||clasp)return tide?.primed||clasp?.linkTarget?'form-1':'';
  if(surge)return surge.stage==='punish'||canBreakWave(surge,view)?emberArt(view,arts):'';
  if(wrist?.stage==='bound'){
    if(!wrist.near||!['form-1','form-2'].every(id=>arts.some(b=>b.dataset.art===id)))return '';
    return wrist.element===(view.rapier?'water':'frost')?'form-2':'form-1';
  }
  if(wrist?.stage==='trace')return wrist.aligned&&!wrist.locked&&boss.duration-boss.elapsed>.65?'thunder':'';
  if(wrist||boss.circles?.some(m=>m.status==='warn'))return '';
  if(boss.skill==='seal'&&boss.phase==='windup'&&boss.duration-boss.elapsed>1)return 'thunder';
  const mark=boss.comboMark;
  if(!mark||mark.remaining<=0||mark.kind!==(view.rapier?'water':'frost'))return '';
  return arts.some(b=>b.dataset.art==='form-2')?'form-2':view.rapier?'':'thunder';
}
function bearingText(point,position,yaw){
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
  const row=make('label','trial-opponent');row.textContent='测试敌人';
  const select=make('select');select.id='enemy-arena-select';select.setAttribute('aria-label','选择测试敌人');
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
  const openingTime=make('i','opening-time'),response=make('div','duel-response');
  const statusLine=make('div','duel-status');
  const gauge=make('div','spirit-gauge');
  gauge.append(spiritHP);
  caveBattle.append(caveBattleText,gauge,openingTime,spiritHint,waypoint,caveRetry);
  const spiritEnergy=find('.mp');
  let arts=[];
  const tag=(node,key,value)=>{if(node.dataset[key]!==value)node.dataset[key]=value;};
  const caveRestart=make('button');caveRestart.type='button';caveRestart.textContent='重新探索洞窟';caveRestart.onclick=onCaveRestart;find('#pause').append(caveRestart);
  const interact=make('button','orb');interact.type='button';interact.dataset.interact='';interact.textContent='互动';interact.onclick=onInteract;
  const hurtEdge=make('div','trial-hurt');hurtEdge.setAttribute('aria-hidden','true');
  const owned=[row,stats,progress,notice,caveContext,caveBattle,statusLine,response,caveRestart,interact,hurtEdge];
  root.append(stats,progress,notice,caveContext,caveBattle,statusLine,response,interact,hurtEdge);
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
  function updateDuel(view,boss){
    const live=!!view?.island||!!boss;
    if(live!==root.classList.contains('island-duel')){
      root.classList.toggle('island-duel',live);
      spiritEnergy.hidden=!live;
      arts=live?Array.from(document.querySelectorAll('[data-art-slots] button')):[];
    }
    response.hidden=!boss||!view.canCounter;
    const wrist=boss?.wrist;
    const bound=wrist?.stage==='bound',sweeping=wrist?.stage==='windup';
    const tide=boss?.bloodTide,clasp=boss?.clasp;
    const closing=clasp?.stage==='closing';
    const charging=tide?.sheltered&&!tide.absorbed;
    const incoming=tide&&!tide.absorbed&&tide.stage!=='impact';
    const exposed=boss?.surge?.stage==='punish';
    const danger=view?.vaultCue?view.vaultCue==='jump'||view.vaultCue==='brace':sweeping;
    openingTime.hidden=!boss?.opening&&!bound&&!(sweeping&&danger)&&!closing&&!incoming&&!exposed;
    if(!live){statusLine.hidden=true;return;}
    if(!arts.length)arts=Array.from(document.querySelectorAll('[data-art-slots] button'));
    meter(1,view.energy,100);
    tag(spiritEnergy,'low',String(view.energy<20));
    if(!boss||boss.phase==='dying'){
      for(const button of arts){tag(button,'state','');tag(button,'caption','');}
      tag(caveBattle,'stance','');tag(caveBattle,'realm',boss?.realm??'');
      statusLine.hidden=true;
      return;
    }
    const open=boss.opening;
    tag(caveBattle,'realm',boss.realm??'calm');
    tag(caveBattle,'stance',danger?'sweep':bound?'pinned':open?'exposed':boss.realm==='last'?'last':boss.enraged?'fury':'steady');
    if(!openingTime.hidden){
      const fraction=open?open.remaining/open.duration:closing?1-clasp.progress:charging?tide.hold:incoming?1-boss.progress:
        exposed?boss.surge.remaining/boss.surge.window:1-wrist.progress;
      openingTime.style.setProperty('--left-time',String(Math.max(0,Math.min(1,fraction))));
    }
    if(view.canCounter)put(response,touchControls?'击回':'左键　击回');
    const link=nextArt(boss,view,arts),active=casting(view);
    const lightning=view.cooldown>0?clock(view.cooldown)+'s':view.energy<20?'需20灵力':'';
    for(const button of arts){
      const id=button.dataset.art,thunder=id==='thunder'||id==='form-2'&&!view.rapier;
      const queued=id===view.queuedArt,cast=id===active;
      const waiting=id==='rift'&&!view.near&&!view.pursuit&&!view.tideFollow;
      const turnToHeart=waiting&&open&&!open.spent&&open.remaining>=.4;
      const state=!id?'':queued?'queued':cast?'cast':thunder&&lightning?'cool':id===link?'link':waiting?'wait':'';
      tag(button,'state',state);
      tag(button,'caption',state==='queued'?'已蓄':state==='cool'?lightning:state==='wait'?(turnToHeart?'面向心口':'待破势'):'');
    }
    const reaction=boss.lastBossHit?.reaction;
    const result=boss.time-boss.lastBossHit?.at<.72&&
      ({steam:'水火相激　＋'+spiritUnits(8),shatter:'霜裂　迟滞',iceBurst:'霜裂　破体',thunder:'镇脉　截断掌印',counter:'双珠破势',rift:'瞬斩　贯心'})[reaction];
    const feedback=/^(瞬斩需|面向法相|破绽已合)/.test(view.feedback)?view.feedback:'';
    const message=wrist||boss.surge||clasp||tide||view.canCounter?'':result||(!open&&feedback)||'';
    put(statusLine,message);statusLine.hidden=!message;
  }
  function setCaveBattle(view){
    let text='';
    const won=!!view?.island&&!!view.exit&&view.hp>0;
    const lost=!!view?.island&&!view.hp&&!view.error;
    const rematch=lost||won&&view.returnToLab;
    tag(caveBattle,'result',won?'won':lost?'lost':'');
    if(view){
      meter(0,view.hp,view.maxHP??100);
      const {phase,hp,loading,error,trials,boss}=view;
      if(error)text='敌人资源载入失败。';
      else if(won)text='无敌尊上 · 神念已破';
      else if(lost)text='虚空岛 · 败阵';
      else if(!hp)text='你在记忆中倒下了。';
      else if(loading)text='正在载入守卫…';
      else if(phase.startsWith('rats-'))text='鼠群 '+phase.slice(-1)+' / 3　剩余 '+trials+'　生命 '+Math.ceil(hp);
      else if(phase==='shore')text='岸上守卫 '+trials+'　生命 '+Math.ceil(hp);
      else if(boss?.phase==='forming'&&!view.preparing)text='无敌尊上';
      else if(boss)text='无敌尊上 · '+(boss.realm==='last'?'燃魂':boss.enraged?'震怒':'神念')+'　'+spiritUnits(boss.hp)+' / '+spiritUnits(boss.maxHP);
      else if(phase==='crossing')text='穿过熔岩河　生命 '+Math.ceil(hp);
    }
    const boss=view?.hp>0&&!view.error?view.boss:null;
    updateDuel(view,boss);
    let cue=boss?spiritCue(boss,view,arts,touchControls):'';
    let direction=boss?spiritWaypoint(boss,view.position,view.yaw??0):'';
    const left=boss&&windowTime(boss);
    if(left>0){
      const remaining=clock(left);
      direction=(direction?direction+'　·　':'')+'余 '+remaining+' 秒';
    }
    if(won){
      const near=Math.hypot(view.position.x-view.exit.x,view.position.z-view.exit.z)<=view.exit.radius;
      cue=view.clearTime==null?'':[view.clearTime.toFixed(1)+' 秒',...view.feats].join(' · ');
      direction=near?'已至岛心传送阵':'岛心传送阵　'+bearingText(view.exit,view.position,view.yaw??0);
    }else if(lost)cue=lastLesson[view.defeatSkill]??'调整气息，再战尊上';
    const rite=boss?.clasp?'clasp':boss?.bloodTide?'bloodTide':'';
    if(caveBattle.dataset.rite!==rite)caveBattle.dataset.rite=rite;
    if(waypoint.textContent!==direction)waypoint.textContent=direction;
    waypoint.hidden=!direction;
    if(caveBattle.dataset.spirit!==String(!!boss))caveBattle.dataset.spirit=String(!!boss);
    const arrival=boss?.phase==='forming'&&!view.preparing;
    tag(caveBattle,'arrival',arrival?(boss.progress<.015?'still':boss.progress<.54?'rise':'bound'):'');
    if(arrival){
      // Drive the title from fight time so pausing cannot skip the reveal.
      const ink=Math.min(1,Math.max(0,(boss.progress-.025)*5.7),Math.max(0,(1-boss.progress)*8));
      caveBattle.style?.setProperty?.('--arrival-ink',ink.toFixed(3));
    }
    gauge.hidden=spiritHP.hidden=!boss||arrival;spiritHint.hidden=!cue;
    if(boss){spiritHP.max=spiritUnits(boss.maxHP);spiritHP.value=spiritUnits(boss.hp);}
    if(spiritHint.textContent!==cue)spiritHint.textContent=cue;
    caveBattle.hidden=!text;
    if(caveBattleText.textContent!==text)caveBattleText.textContent=text;
    put(caveRetry,rematch?(touchControls?'再战':'Enter　再战'):'从检查点重试');
    caveRetry.hidden=!rematch&&(!view||view.hp>0&&!view.error);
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
    hide(){for(const node of owned)node.hidden=true;lastCaveHint=lastNotice=lastTorches=undefined;root.classList.remove('enemy-testing','memory-cave','island-duel');arts=[];}
  };
}
