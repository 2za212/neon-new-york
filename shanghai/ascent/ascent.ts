import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Time,Update,type World} from '@forgeax/engine/ecs';
import * as T from 'three';
import {mountLandscape} from '../landscape.js';
import {createNativeBridge,type LegacyNode} from '../transferred/bridge.ts';
import {disposeTree,haze} from '../eclipse/stone.ts';
import {Trial,clamp,chapters,lifeMax,rites,sealMax,stepCooldown,counterWindow,smooth,type Control,type Effect} from './trial.ts';
import {immortal} from './immortal.ts';
import {realm} from './realm.ts';
import {armory,cultivator} from './swords.ts';
import {rituals} from './rituals.ts';
import {soundscape} from './zither.ts';
import '../eclipse/battle.css';
import './ascent.css';

const commands:Record<string,Control>={KeyJ:'gather',Space:'rise',KeyK:'step',ShiftLeft:'step',ShiftRight:'step',KeyQ:'array'};
const dirs:Record<string,number[]>={KeyW:[0,-1],KeyS:[0,1],KeyD:[1,0],KeyA:[-1,0],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
export function mountAscent(world:World,assets:AssetRegistry,canvas:HTMLCanvasElement){
  const doc=canvas.ownerDocument,win=doc.defaultView!,ui=doc.getElementById('game-ui')!;
  const release=mountLandscape(),sound=soundscape();
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,16/9,.09,417);
  scene.background=new T.Color('#739196');
  const soft=haze(),smoke=haze(true);
  const sky=realm(scene,soft,smoke),boss=immortal(scene,smoke,soft);
  const player=cultivator(scene,soft),swords=armory(scene,soft),spells=rituals(scene,soft,smoke);
  const bridge=createNativeBridge(world,assets,{cinematic:true});
  const root=doc.createElement('section');
  root.id='eclipse';root.className='ascent';
  root.innerHTML=`
   <div class="shade"></div><div class="wash"></div>
   <div class="location"><b>虚空岛</b><span>镜 湖 问 道</span></div>
   <div class="boss">
     <strong>太 虚 道 君</strong>
     <div class="hp"><b></b></div>
     <div class="twoseals"><span>乾</span><i><b></b></i><i><b></b></i><span>坤</span></div>
     <div class="warning"></div>
     <div class="clock"><i></i></div>
   </div>
   <nav>
    <button class="volume" aria-label="静音"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14"/></svg></button>
    <button class="pause" aria-label="暂停"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg></button>
   </nav>

   <div class="feedback"></div>
   <div class="vitals"><em>道</em><div><label>气血 <span></span></label><div class="life"><b></b></div><div class="dash"><b></b></div></div></div>
   <div class="fan-meter" hidden>${'<i></i>'.repeat(7)}</div>
   <div class="intro"></div>
   <div class="skills">
    <span class="movement">WASD　移位</span>
    <button data-skill="gather"><kbd>J</kbd>连剑</button>
    <button data-skill="rise"><kbd>空格</kbd><span>御剑</span></button>
    <button data-skill="step"><kbd>右键</kbd>遁形</button>
    <button data-skill="array"><kbd>Q</kbd>万剑<small>0%</small></button>
   </div>
   <div class="stick"><i></i></div>
   <div class="curtain" hidden><div><h2></h2><p></p>
    <button class="resume">继续</button><button class="restart">再战</button>
    <a href="?play=combat-lab">返回调试场</a>
   </div></div>`;
  ui.append(root);
  const get=(q:string)=>root.querySelector<HTMLElement>(q)!;

  const wash=get('.wash'),hp=get('.hp b'),seals=get('.twoseals'),left=get('.twoseals i:first-of-type b'),right=get('.twoseals i:last-of-type b');
  const life=get('.life b'),lifeText=get('.vitals span'),dash=get('.dash b'),stick=get('.stick'),stickKnob=get('.stick i');
  const curtain=get('.curtain'),resume=get('.resume'),intro=get('.intro'),notice=get('.warning'),timer=get('.clock'),bar=get('.clock i');
  const feedback=get('.feedback'),array=get('[data-skill=array]'),count=get('small'),rise=get('[data-skill=rise] span');
  const step=get('[data-skill=step]'),chapter=get('.location span');
  const fanMeter=get('.fan-meter'),ticks=Array.from(fanMeter.children);
  const keys=new Set<string>(),pointers=new Set<number>();
  let t=0,paused=false,shake=0,red=0,white=0,delay=0,trackingX=-.86,trackingY=0,trackingZ=3.1,stickId=-1,touchX=0,touchZ=0;
  const reduce=win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const listeners=new AbortController(),opts={signal:listeners.signal};
  function event(e:Effect){
    sound.play(e);
    if(e.kind==='wound'){red=.7;shake=.175;}
    if(e.kind==='impact')shake=.114;
    if(e.kind==='cut')shake=Math.max(shake,e.strength>200?.137:e.strength>100?.044:.01);
    if(e.kind==='reflect'||e.kind==='surge'||e.kind==='break'){white=.19;shake=.15;}
    const message=({break:(e.side===-1?'乾':'坤')+' 印 已 破',reflect:'引 雷 入 剑',dodge:'化 影',array:'万 剑 归 宗',
      surge:e.strength===2?'山 河 倒 悬':'三 九 天 劫'} as Partial<Record<Effect['kind'],string>>)[e.kind];
    if(message){feedback.textContent=message;delay=e.kind==='surge'?1.1:.7;}
  }
  let d=new Trial(event);
  function clear(){
    keys.clear();pointers.clear();stickId=-1;touchX=touchZ=0;stick.style.removeProperty('transform');stickKnob.style.transform='';
    d.clear();
  }
  function overlay(){
    const over=d.mode==='won'||d.mode==='lost';
    curtain.hidden=!paused&&!over;
    get('.curtain h2').textContent=over?(d.mode==='won'?'问 道':'劫 未 尽'):'暂 停';
    get('.curtain p').textContent=over?`命中 ${d.hits} 次　引雷 ${d.deflected} 次　万剑 ${d.bursts} 次　用时 ${d.time.toFixed(1)} 秒`:'两侧各有一印，移动换目标。按住自动连发，七剑齐时松手加强。空格升降，右键遁形。雷劫落下前放出四剑以上可引雷。';
    resume.hidden=over;
  }
  function pause(){
    if(d.mode==='won'||d.mode==='lost')return;
    paused=!paused;clear();overlay();
  }
  function restart(){
    clear();paused=false;d=new Trial(event);
    feedback.textContent='';shake=red=white=delay=0;trackingX=-.86;trackingZ=d.z;trackingY=0;
    overlay();
  }
  get('.restart').onclick=restart;get('.pause').onclick=resume.onclick=pause;
  get('.volume').onclick=()=>{
    const mute=sound.toggle();
    get('.volume').classList.toggle('mute',mute);
    get('.volume').setAttribute('aria-label',mute?'打开声音':'静音');
  };
  function press(cmd:Control){if(!paused&&d.mode!=='lost'&&d.mode!=='won'){sound.wake();d.press(cmd);}}
  win.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    const k=e.code;
    if(k==='Escape'||k==='KeyP'){if(!e.repeat)pause();return;}
    if(k==='KeyR'){if(!e.repeat)restart();return;}
    if(paused||(!commands[k]&&!dirs[k]))return;
    e.preventDefault();
    if(e.repeat)return;
    keys.add(k);
    if(commands[k])press(commands[k]);else sound.wake();
  },opts);
  function releaseSwords(){if(!keys.has('KeyJ')&&!pointers.size)d.lift();}
  win.addEventListener('keyup',e=>{keys.delete(e.code);releaseSwords();},opts);
  win.addEventListener('blur',()=>{clear();if(d.mode==='fight'&&!paused)pause();},opts);
  function pointer(e:PointerEvent,cmd:Control){
    if(paused||!curtain.hidden)return;
    e.preventDefault();
    if(cmd==='gather')pointers.add(e.pointerId);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    press(cmd);
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),opts);
  // Mouse events also report the second button while the first stays held.
  canvas.addEventListener('mousedown',e=>{
    if(e.button===1||paused||!curtain.hidden)return;
    if(e.button===0){pointers.add(-1);press('gather');}
    if(e.button===2)press('step');
  },opts);
  win.addEventListener('mouseup',e=>{if(e.button===0){pointers.delete(-1);releaseSwords();}},opts);
  root.querySelectorAll<HTMLElement>('[data-skill]').forEach(b=>{
    b.onpointerdown=e=>pointer(e,b.dataset.skill as Control);
    b.onclick=e=>{if(!e.detail){press(b.dataset.skill as Control);releaseSwords();}};
  });
  function stop(e:PointerEvent){
    pointers.delete(e.pointerId);releaseSwords();
    if(e.pointerId===stickId){touchX=touchZ=0;stickId=-1;stickKnob.style.transform='';}
  }
  win.addEventListener('pointerup',stop,opts);win.addEventListener('pointercancel',stop,opts);
  function steer(e:PointerEvent){
    if(e.pointerId!==stickId)return;
    const b=stick.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
    const r=Math.max(.36*b.width,Math.hypot(dx,dy));
    touchX=dx/r;touchZ=dy/r;
    stickKnob.style.transform=`translate(${touchX*90}%,${touchZ*90}%)`;
  }
  stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(e.pointerId);sound.wake();steer(e);};
  stick.onpointermove=steer;
  function hud(){
    const meter=(el:HTMLElement,n:number)=>{el.style.transform='scaleX('+clamp(n)+')';};
    const early=d.phase===1;
    hp.parentElement!.hidden=early;seals.hidden=!early;
    meter(hp,d.hp/lifeMax);meter(left,d.seals[0]/sealMax);meter(right,d.seals[1]/sealMax);
    seals.dataset.focus=d.side<0?'left':'right';
    meter(life,d.life/100);lifeText.textContent=d.life+' / 100';meter(dash,1-d.cooldown/stepCooldown);
    rise.textContent=d.high?'降下':'御剑';step.classList.toggle('spent',!!d.cooldown);
    array.classList.toggle('lit',d.qi>=100);count.textContent=Math.floor(d.qi)+'%';
    const c=d.casting,urgent=d.timing<=counterWindow&&d.timing>0;
    timer.hidden=!(c&&!c.hit&&!c.reflected);
    const coarse=win.matchMedia('(pointer:coarse)').matches;
    chapter.textContent='第'+['','一','二','三'][d.phase]+'境　'+chapters[d.phase];
    const prompts={tide:'御剑升空',net:'降到低处',mountain:'移出山影',sweep:c?.side===1?'移向左侧':'移向右侧',
      thunder:urgent?(d.swords>=4?'松手引雷':'遁形避雷'):'聚剑待雷'};
    notice.textContent=c&&!c.hit?rites[c.kind]+' · '+(d.safe?'已避开':prompts[c.kind]):'';
    if(c?.reflected)notice.textContent='雷劫逆转';
    notice.classList.toggle('urgent',urgent&&!d.safe);
    notice.classList.toggle('safe',d.safe);
    bar.style.background=d.safe?'#87e7d1':'#ffd695';
    if(c)meter(bar,c.age/c.delay);
    const prompt=coarse?'按住连剑，左右移位换印':'按住左键或 J 连发　·　七剑齐时松手更强';
    const need=d.side===-1?'右':'左';
    let cue='';
    if(d.mode==='ready')cue=prompt+(coarse?'':'　·　左右换印');
    else if(d.sealed)cue='向'+need+'移位，锁定'+(d.side===-1?'坤':'乾')+'印';
    else if(d.awaitingCounter)cue=urgent?prompts.thunder:'聚剑待雷';
    else if(d.qi>=100)cue='剑意已满　'+(coarse?'万剑齐发':'按 Q 放出万剑');
    else if(d.hits<2)cue=d.held?'七剑齐时松手强攻':prompt;
    intro.textContent=cue;
    intro.classList.toggle('charged',d.swords===7);
    fanMeter.hidden=d.mode!=='fight'||d.sealed;
    fanMeter.classList.toggle('counter',!!d.awaitingCounter&&urgent);
    fanMeter.classList.toggle('ready',d.swords===7);
    ticks.forEach((el,i)=>el.classList.toggle('lit',[5,3,1,0,2,4,6][i]<d.swords));
    intro.hidden=!intro.textContent||d.mode==='won'||d.mode==='lost';
    feedback.style.opacity=String(clamp(delay*4));
    wash.style.background=red>.01?'radial-gradient(ellipse,transparent 43%,#c6210b)':'#efffff';
    wash.style.opacity=String((red>.01?red:white)*(reduce?.22:1));
  }
  function draw(dt:number){
    if(paused)return;
    let x=touchX,z=touchZ;
    for(const code of keys)if(dirs[code]){x+=dirs[code][0];z+=dirs[code][1];}
    const damp=(v:number,to:number,speed:number)=>T.MathUtils.damp(v,to,speed,dt);
    shake=damp(shake,0,13);white=damp(white,0,7);red=damp(red,0,5);delay=Math.max(0,delay-dt);
    d.update(dt,x,z);t=d.sceneTime;
    if(d.mode==='fight')sound.wind(d.time,d.phase);
    if(d.finishTime>1.87&&curtain.hidden){clear();overlay();}
    trackingX=damp(trackingX,d.x*.71+.94,12);
    trackingZ=damp(trackingZ,d.z,12);
    trackingY=damp(trackingY,d.y,11.5);
    const tremor=reduce?0:shake,flight=d.journey;
    // Start high enough to see both mountain chains, then dive straight into play.
    const wide=reduce?0:1-smooth(d.time/1.08);
    const pull=reduce?0:Math.sin(Math.PI*flight)*6.9;
    const cameraHeight=3.68+trackingY*.98+flight*1.39+pull*.43+3.63*wide;
    cam.position.set(trackingX+Math.sin(167*t)*tremor,cameraHeight+Math.cos(t*121)*tremor,
      17.2+.78*(trackingZ-3.1)+pull+6.25*wide+Math.max(0,d.z-trackingZ)*.66);
    const kick=reduce?0:Math.sin(d.flourish*4.24)*3.45-d.dash*24.2;
    cam.fov=54.35+Math.max(0,3-trackingZ)*.72+pull+trackingY*.37+wide*2+flight*1.35-kick;
    cam.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);cam.updateProjectionMatrix();
    cam.lookAt(trackingX*.29,cameraHeight+1.84-trackingY*.34-.42*flight-wide*4.2-pull*.61,-29);
    if(!reduce)cam.rotateZ(-d.vx*.0023-d.dash*d.dx*.15+Math.sin(t*98)*tremor*.07);
    cam.updateMatrixWorld();
    sky(d);const targets=boss(d),pos=player(d);
    swords(d,pos,targets);spells(d,pos,targets);hud();
    bridge.sync(scene as unknown as LegacyNode,cam as unknown as LegacyNode);
  }
  const name='shanghai.ascent';
  world.addSystem(Update,{name,queries:[],fn:()=>draw(Math.min(.1,world.getResource(Time).delta))}).unwrap();
  return {
    inspect:()=>({scene:'ascent',ready:bridge.diagnostics().frame>1,paused,...d.read(),native:bridge.diagnostics()}),
    dispose(){
      world.removeSystem(Update,name).unwrap();listeners.abort();bridge.dispose();disposeTree(scene);sound.dispose();root.remove();release();
    },
  };
}
