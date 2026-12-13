import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Time,Update,type World} from '@forgeax/engine/ecs';
import * as T from 'three';
import {mountLandscape} from '../landscape.js';
import {createNativeBridge,type LegacyNode} from '../transferred/bridge.ts';
import {Duel,total,clamp,moves,type Command,type Pulse} from './duel.ts';
import {makeSky} from './sky.ts';
import {makeHero} from './hero.ts';
import {makeGuardian} from './guardian.ts';
import {makeEffects} from './effects.ts';
import {disposeTree,haze} from './stone.ts';
import {soundscape} from './sound.ts';
import './battle.css';

const commands:Record<string,Command>={KeyJ:'cut',Space:'dash',ShiftLeft:'dash',ShiftRight:'dash',KeyK:'dash',KeyQ:'burst',KeyL:'burst'};
const dirs:Record<string,number[]>={KeyW:[0,-1],KeyS:[0,1],KeyD:[1,0],KeyA:[-1,0],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
export function mountEclipse(world:World,assets:AssetRegistry,canvas:HTMLCanvasElement){
  const doc=canvas.ownerDocument,win=doc.defaultView!,ui=doc.getElementById('game-ui')!;
  const release=mountLandscape(),sound=soundscape();
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,16/9,.09,322);
  scene.background=new T.Color('#293752');
  const soft=haze(),smoke=haze(true);
  const sky=makeSky(scene,soft,smoke),guardian=makeGuardian(scene,soft,smoke);
  const hero=makeHero(scene,soft),effects=makeEffects(scene,soft);
  const key=new T.DirectionalLight('#ffe5cd',1.53);key.position.set(8,15,-9);
  scene.add(key,new T.HemisphereLight('#b2d6ff','#708dbe',1.08));
  const bridge=createNativeBridge(world,assets,{cinematic:true});
  const root=doc.createElement('section');
  root.id='eclipse';
  root.innerHTML=`
   <div class="shade"></div><div class="wash"></div>
   <div class="location"><b>虚空岛</b><span>蚀 日 天 阙</span></div>
   <div class="boss">
     <strong>无 相 镇 守</strong>
     <div class="hp"><i></i><b></b></div><div class="stance"><b></b></div>
     <span class="warning"></span>
   </div>
   <nav>
    <button class="volume" aria-label="静音"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14"/></svg></button>
    <button class="pause" aria-label="暂停"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg></button>
   </nav>
   <div class="number"></div><div class="feedback"></div><div class="chain"></div>
   <div class="vitals"><em>剑</em><div><label>气血 <span></span></label><div class="life"><b></b></div><div class="dash"><b></b></div></div></div>
   <div class="intro">按住 <b>左键</b> 或 <b>J</b> 出剑迎战</div>
   <div class="skills">
    <span class="movement">W A S D　移动</span>
    <button data-skill="cut"><kbd>J</kbd>连斩</button>
    <button data-skill="dash"><kbd>空格</kbd>闪避</button>
    <button data-skill="burst"><kbd>Q</kbd>归墟 <small>0%</small></button>
   </div>
   <div class="stick"><i></i></div>
   <div class="curtain" hidden><div><h2></h2><p></p>
    <button class="resume">继续</button><button class="restart">再战</button>
    <a href="?play=combat-lab">返回调试场</a>
   </div></div>`;
  ui.append(root);
  const get=(q:string)=>root.querySelector<HTMLElement>(q)!;
  const hp=get('.hp b'),trail=get('.hp i'),guard=get('.stance b'),life=get('.life b'),lifeText=get('.vitals span'),dash=get('.dash b');
  const intro=get('.intro'),numbers=get('.number'),feedback=get('.feedback'),warning=get('.warning'),chain=get('.chain');
  const burst=get('[data-skill=burst]'),charge=get('small'),wash=get('.wash'),stick=get('.stick');
  const curtain=get('.curtain'),resume=get('.resume');
  const dodgeButton=get('[data-skill=dash]'),stickKnob=get('.stick i');
  const keys=new Set<string>(),pointers=new Set<number>();
  let t=0,paused=false,ended=0,fury=0,shake=0,punch=0,red=0,white=0,zoom=0,delay=0,amount=0;
  let trackingX=-.14,trackingZ=4,priorHP=1,stickId=-1,touchX=0,touchZ=0;
  const reduce=win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const listeners=new AbortController(),opts={signal:listeners.signal};
  function event(e:Pulse){
    sound.play(e);
    const name={perfect:'瞬闪  ·  反击',break:'破势',phase:'二式  ·  天倾',burst:'归墟',hurt:'',cut:'',hit:'',dash:'',warn:'',impact:'',won:'',lost:''}[e.kind];
    if(name){feedback.textContent=name;delay=e.kind==='phase'?1.24:.79;}
    if(e.kind==='hit'){
      amount=.64;numbers.textContent=String(e.power);
      numbers.classList.toggle('heavy',e.power>=54);
      white=e.power>80?.085:.022;
    }
    if(e.kind==='hurt')red=.73;
    if(e.kind==='perfect'||e.kind==='burst'||e.kind==='break')white=.24;
    if(e.kind==='cut')punch=.57;
    if(e.kind==='dash')punch=-2.4;
    const impulse={cut:.012,hit:e.power>=54?.094:.042,impact:.141,hurt:.19,perfect:.078,dash:.015,burst:.112,phase:.2,break:.18,won:.24,lost:.08,warn:0};
    shake=Math.max(shake,impulse[e.kind]);
  }
  let d=new Duel(event),occluded=false;
  function clear(){
    keys.clear();pointers.clear();stickId=-1;touchX=touchZ=0;stick.style.removeProperty('transform');stickKnob.style.transform='';
    d.clear();
  }
  function overlay(){
    const over=d.state==='won'||d.state==='lost';
    curtain.hidden=!paused&&!over;
    get('.curtain h2').textContent=over?(d.state==='won'?'劫 灭':'折 剑'):'暂 停';
    get('.curtain p').textContent=over?`命中 ${d.hits}　最高连击 ${d.best}　瞬闪 ${d.perfects}　用时 ${d.time.toFixed(1)} 秒`:'落掌前一瞬闪避，再出剑即可反击。击破金色架势条后伤害提高。';
    resume.hidden=over;
  }
  function pause(){
    if(d.state==='won'||d.state==='lost')return;
    paused=!paused;clear();overlay();
  }
  function restart(){
    clear();paused=false;d=new Duel(event);
    ended=fury=shake=punch=red=white=delay=amount=zoom=0;trackingX=-.14;trackingZ=4;priorHP=1;
    overlay();
  }
  get('.restart').onclick=restart;get('.pause').onclick=resume.onclick=pause;
  get('.volume').onclick=()=>{
    const mute=sound.toggle();
    get('.volume').classList.toggle('mute',mute);
    get('.volume').setAttribute('aria-label',mute?'打开声音':'静音');
  };
  function press(cmd:Command){if(!paused&&d.state!=='lost'&&d.state!=='won'){sound.wake();d.press(cmd);}}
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
  win.addEventListener('keyup',e=>keys.delete(e.code),opts);
  win.addEventListener('blur',()=>{clear();if(d.state==='fight'&&!paused)pause();},opts);
  function pointer(e:PointerEvent,cmd:Command){
    if(paused||!curtain.hidden)return;
    e.preventDefault();
    if(cmd==='cut')pointers.add(e.pointerId);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    press(cmd);
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),opts);
  // Mouse events also report the second button while the first stays held.
  canvas.addEventListener('mousedown',e=>{
    if(paused||!curtain.hidden||e.button===1)return;
    if(e.button===0){pointers.add(-1);press('cut');}
    if(e.button===2)press('dash');
  },opts);
  win.addEventListener('mouseup',e=>{if(e.button===0)pointers.delete(-1);},opts);
  root.querySelectorAll<HTMLElement>('[data-skill]').forEach(b=>{
    b.onpointerdown=e=>pointer(e,b.dataset.skill as Command);
    b.onclick=e=>{if(!e.detail)press(b.dataset.skill as Command);};
  });
  function stop(e:PointerEvent){
    pointers.delete(e.pointerId);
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
  function hud(dt:number,core:T.Vector3){
    const frac=d.hp/total;
    priorHP=Math.max(frac,priorHP-dt*.17);
    const meter=(el:HTMLElement,n:number)=>{el.style.transform='scaleX('+clamp(n)+')';};
    meter(hp,frac);meter(trail,priorHP);meter(guard,d.stagger?d.stagger/3:d.guard/100);
    meter(life,d.life/100);meter(dash,1-d.cooldown/.72);
    lifeText.textContent=d.life+' / 100';
    charge.textContent=Math.round(d.charge)+'%';
    burst.classList.toggle('lit',d.charge>=100);
    dodgeButton.classList.toggle('spent',d.cooldown>.04);
    intro.hidden=d.state!=='ready';
    const m=d.marks[0];
    warning.textContent=d.state!=='fight'?'':d.stagger?'破势 · 易伤':m?(m.move==='wave'?'断潮 · 迎浪闪避':moves[m.move]):d.phase===2?'天倾':'';
    warning.classList.toggle('safe',!!d.stagger);
    const timing=m?m.delay-m.age+(m.move==='wave'?(d.z+7)/16:0):9;
    if(m&&timing<.31&&timing>0)warning.textContent='闪 避';
    warning.classList.toggle('urgent',timing<.31&&timing>0);
    const point=core.clone().project(cam);
    numbers.style.left=(54+point.x*50)+'%';numbers.style.top=(48-point.y*50-6*clamp(1-amount/.64))+'%';
    numbers.style.opacity=String(clamp(amount*5));numbers.style.transform='scale('+(1+.5*clamp((amount-.51)*9))+')';
    feedback.style.opacity=String(clamp(delay*5));
    chain.textContent=d.state==='fight'&&d.streak>=3?d.streak+'  连击':'';
    wash.style.background=red>.01?'radial-gradient(ellipse,transparent 43%,#dc2811)':'#e7fcff';
    wash.style.opacity=String((red>.01?red:white)*(reduce?.25:1));
  }
  function draw(dt:number){
    if(paused)return;
    let x=touchX,z=touchZ;
    for(const code of keys)if(dirs[code]){x+=dirs[code][0];z+=dirs[code][1];}
    const damp=(v:number,to:number,speed:number)=>T.MathUtils.damp(v,to,speed,dt);
    white=damp(white,0,14);red=damp(red,0,5);shake=damp(shake,0,16);punch=damp(punch,0,11);
    amount=Math.max(0,amount-dt);delay=Math.max(0,delay-dt);
    d.update(dt,{x,z,held:keys.has('KeyJ')||pointers.size>0});
    const frozen=d.freeze>0;
    const speed=frozen?0:d.slow>0?.38:1;
    t+=dt*speed;fury=damp(fury,d.phase-1,2);
    if(d.state==='lost'||d.state==='won'){
      ended+=dt;
      if(ended>1.77&&curtain.hidden){clear();overlay();}
    }
    trackingX=damp(trackingX,d.x*.68+1.06,12.3);trackingZ=damp(trackingZ,d.z,12.8);
    zoom=damp(zoom,d.shield>0?3.8:d.dash>0?-3.2:d.counter>0?1.94:0,10);
    const tremor=reduce?0:shake;
    cam.position.set(trackingX+Math.cos(t*142)*tremor,3.24-.059*(trackingZ-4)+Math.sin(t*174)*tremor,15.41+.82*(trackingZ-4)+Math.max(0,d.z-trackingZ)*.61);
    cam.fov=52.25-(reduce?0:zoom+punch)+Math.max(0,4-trackingZ)*.94;
    cam.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);cam.updateProjectionMatrix();
    cam.lookAt(trackingX*.38,cam.position.y+.63,-20);cam.rotateZ(tremor*.046*Math.sin(t*86));cam.updateMatrixWorld();
    sky(t,fury);const core=guardian(t,d,d.state==='won'?clamp((ended-.16)/1.7)**2:0);
    occluded=hero(t,d,cam);effects(d,t,core);hud(dt,core);
    bridge.sync(scene as unknown as LegacyNode,cam as unknown as LegacyNode);
  }
  const name='shanghai.eclipse';
  world.addSystem(Update,{name,queries:[],fn:()=>draw(Math.min(.1,world.getResource(Time).delta))}).unwrap();
  return {
    inspect:()=>({mode:'eclipse',ready:bridge.diagnostics().frame>1,paused,occluded,...d.inspect(),native:bridge.diagnostics()}),
    dispose(){
      world.removeSystem(Update,name).unwrap();listeners.abort();bridge.dispose();disposeTree(scene);
      sound.dispose();root.remove();release();
    },
  };
}
