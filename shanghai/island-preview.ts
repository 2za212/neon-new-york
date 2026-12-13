import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Time,Update,type World} from '@forgeax/engine/ecs';
import {CatmullRomCurve3,MathUtils,PerspectiveCamera,Vector3} from 'three';
import {createIslandPreviewScene} from './island-preview-scene.ts';
import {mountLandscape} from './landscape.js';
import {createNativeBridge,type LegacyNode} from './transferred/bridge.ts';
import './island-preview.css';

const movement={
  KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0],
  ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],
} as const;
type MoveKey=keyof typeof movement;
const route=new CatmullRomCurve3([
  new Vector3(28,24,42),new Vector3(34,20,27),new Vector3(33,12,9),
  new Vector3(16,9,25),new Vector3(-2,14,36),
],true);
const focusRoute=new CatmullRomCurve3([
  new Vector3(-9,1,1),new Vector3(-7,.2,2),new Vector3(-4,-1,-3),
  new Vector3(-9,1,-7),new Vector3(-11,1,1),
],true);
const walkingStart=new Vector3(-29.5,2.5,21.5);
const walkingEye=1.62;

export function mountIslandPreview(world:World,assets:AssetRegistry,canvas:HTMLCanvasElement){
  const doc=canvas.ownerDocument,ui=doc.getElementById('game-ui')!;
  const window=doc.defaultView!;
  const releaseScreen=mountLandscape();
  const scenery=createIslandPreviewScene();
  const camera=new PerspectiveCamera(48,1,.12,550);
  const bridge=createNativeBridge(world,assets);
  const system='shanghai.island-preview';
  const keys=new Set<MoveKey>();
  const feet=walkingStart.clone(),look=new Vector3();
  let view:'tour'|'walk'='tour';
  let sceneTime=0,tourTime=0,paused=false,yaw=Math.PI/2,pitch=-.07,eyeY=feet.y+walkingEye;
  let drag:{id:number,x:number,y:number}|null=null;

  const root=doc.createElement('section');
  root.id='island-preview';
  root.setAttribute('aria-labelledby','island-preview-title');
  root.innerHTML=`<header>
    <h1 id="island-preview-title">记忆洞窟 · 虚空岛</h1>
    <a href="?play=combat-lab">返回战斗调试场</a>
  </header>
  <div class="island-preview-controls">
    <p aria-live="polite" data-island-hint></p>
    <button type="button" data-island-view>步行查看</button>
    <button type="button" data-island-pause>暂停导览</button>
  </div>`;
  ui.append(root);
  const hint=root.querySelector<HTMLElement>('[data-island-hint]')!;
  const toggle=root.querySelector<HTMLButtonElement>('[data-island-view]')!;
  const pause=root.querySelector<HTMLButtonElement>('[data-island-pause]')!;

  function refreshControls(){
    const walking=view==='walk';
    toggle.textContent=walking?'回到导览':'步行查看';
    pause.hidden=walking;
    pause.textContent=paused?'继续导览':'暂停导览';
    pause.setAttribute('aria-pressed',String(paused));
    hint.textContent=walking?'WASD 或方向键移动 · 拖动转向':'自动导览';
  }
  toggle.onclick=()=>{
    keys.clear();drag=null;paused=false;
    if(view==='tour'){
      view='walk';feet.copy(walkingStart);eyeY=feet.y+walkingEye;
      yaw=Math.PI/2;pitch=-.07;
    }else view='tour';
    refreshControls();
  };
  pause.onclick=()=>{paused=!paused;refreshControls();};
  refreshControls();

  function keyDown(event:KeyboardEvent){
    if(view!=='walk'||event.ctrlKey||event.metaKey||event.altKey||!Object.hasOwn(movement,event.code))return;
    keys.add(event.code as MoveKey);event.preventDefault();
  }
  function keyUp(event:KeyboardEvent){keys.delete(event.code as MoveKey);}
  function blur(){keys.clear();drag=null;}
  function down(event:PointerEvent){
    if(view!=='walk'||event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  }
  function move(event:PointerEvent){
    if(drag?.id!==event.pointerId)return;
    yaw+=(event.clientX-drag.x)*.0035;
    pitch=MathUtils.clamp(pitch-(event.clientY-drag.y)*.003,-1.05,1.05);
    drag.x=event.clientX;drag.y=event.clientY;
  }
  function up(event:PointerEvent){if(drag?.id===event.pointerId)drag=null;}
  window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',blur);
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
  canvas.addEventListener('lostpointercapture',up);

  function moveFeet(x:number,z:number){
    const ground=scenery.ground(x,z);
    if(ground!==undefined&&Math.abs(ground-feet.y)<=.51)feet.set(x,ground,z);
  }
  function walk(dt:number){
    let right=0,forward=0;
    for(const key of keys){right+=movement[key][0];forward+=movement[key][1];}
    const scale=dt*4.6/Math.max(1,Math.hypot(right,forward));
    const dx=(Math.cos(yaw)*right+Math.sin(yaw)*forward)*scale;
    const dz=(Math.sin(yaw)*right-Math.cos(yaw)*forward)*scale;
    moveFeet(feet.x+dx,feet.z);moveFeet(feet.x,feet.z+dz);
    eyeY=MathUtils.damp(eyeY,feet.y+walkingEye,16,dt);
    camera.position.set(feet.x,eyeY,feet.z);
    look.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).add(camera.position);
  }
  function draw(dt:number){
    sceneTime+=dt;scenery.animate(sceneTime);
    if(view==='walk')walk(dt);
    else{
      if(!paused)tourTime+=dt;
      const progress=(tourTime%32)/32;
      route.getPoint(progress,camera.position);focusRoute.getPoint(progress,look);
    }
    camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    camera.fov=view==='walk'?62:48;
    camera.updateProjectionMatrix();
    camera.lookAt(look);camera.updateMatrixWorld();
    bridge.sync(scenery.scene as unknown as LegacyNode,camera as unknown as LegacyNode);
  }
  bridge.setActive(true);
  world.addSystem(Update,{name:system,queries:[],fn:()=>draw(Math.min(.05,world.getResource(Time).delta))}).unwrap();

  return {
    inspect:()=>({mode:'island-preview',ready:bridge.diagnostics().frame>0,view,paused,sceneTime,tourTime,
      camera:camera.position.toArray(),position:feet.toArray(),...scenery.metrics,native:bridge.diagnostics()}),
    dispose(){
      world.removeSystem(Update,system).unwrap();
      window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',blur);
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('lostpointercapture',up);
      bridge.dispose();scenery.dispose();root.remove();releaseScreen();
    },
  };
}
