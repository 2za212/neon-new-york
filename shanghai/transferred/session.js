import {statusMarkup} from '../status-markup.js';
import * as T from 'three';
import {loadPlayerAvatar} from './legacy/nyc-player-avatar.js';
import {createInputs} from './legacy/nyc-controls.js';
import {createEquipment} from './legacy/nyc-equipment.js';
import {createArtLoadout} from './legacy/combat-skills/loadout.js';
import {createArtLoadoutUI} from './legacy/combat-skills/loadout-ui.js';
import {skillBindings} from './legacy/combat-skills/runtime.js';
import {prepareReturningBlade} from './legacy/combat-skills/returning-blade.js';
import {createEnemyArena} from './legacy/enemy-system/arena.js';
import {sealedEntry} from './legacy/enemy-system/island-sealed-entry.js';
import {createImpactAudio} from './legacy/enemy-system/impact-audio.js';
import {cameraClearance} from './legacy/nyc-motor.js';
import {findDungeonCameraFallback} from './legacy/enemy-system/dungeon-camera.js';
import {configureLegacyAssets,legacyAssetDiagnostics} from './legacy/native-assets.js';

const modes=new Map([['practice','practice'],['enemy-arena','practice'],['arena','practice'],
  ['dungeon','dungeon'],['dungeon-1','dungeon'],['memory-cave','memory-cave'],['memory-cave-boss','memory-cave-boss']]);
export function transferredMode(value='practice'){
  const mode=modes.get(value);if(!mode)throw new Error('Unknown transferred encounter: '+value);return mode;
}

// Own only the transferred interface. The city retains its canvas, renderer,
// timeline and return coordinates. Legacy selectors resolve inside this host.
function createHost(canvas,exitLabel,portrait){
  const doc=canvas.ownerDocument,root=doc.createElement('section'),style=doc.createElement('style');
  root.id='trial-hud';root.className='scroll-hud transferred-ui';root.dataset.transferredHost='';root.hidden=true;
  root.innerHTML=`${statusMarkup(portrait,false)}
    <nav class="nav" aria-label="副本菜单"><button type="button" data-transfer="arts"><i class="glyph satchel"></i><span>功法背包</span></button><button type="button" data-transfer="pause"><i class="glyph tiles"></i><span>菜单</span></button></nav>
    <section id="pause" class="modal scroll menu-card" data-page="pause" role="dialog" aria-label="副本菜单" hidden><header class="sheet-heading"><h2>已暂停</h2></header><p class="menu-subtitle"></p><button id="resume" class="primary resume" type="button">继续游戏</button><button type="button" class="menu-tile" data-transfer="weapon">装备细剑</button><button id="reset" type="button">重新挑战</button><button type="button" data-transfer="pause-exit">返回上海</button></section>
    <div id="art-bar" class="action-wheel" hidden><div data-art-slots class="combat-dock"></div></div>
    <dialog id="art-dialog" aria-labelledby="art-title"><header><small id="art-count"></small><h2 id="art-title">功法背包</h2><button type="button" data-art-close>返回</button></header><p>先选栏位，再选择功法；选择已携带功法可交换位置。</p><div class="art-picker"></div><div class="art-list"></div><footer><span class="art-status" role="status"></span><button type="button" data-art-clear>卸下当前栏位</button></footer></dialog>
    <div id="loading" class="ceremony" hidden role="status"><p>正在准备副本与角色动画…</p><button type="button" data-transfer="cancel">返回上海</button></div>`;
  style.textContent=`.transferred-ui #art-dialog{width:min(880px,94vw);max-height:88vh;overflow:auto;border:1px solid #729295;background:#152933;color:#e6eee9;padding:22px;pointer-events:auto}.transferred-ui #art-dialog::backdrop{background:#050a10b0}.transferred-ui #art-dialog header{display:flex;align-items:center;gap:18px}.transferred-ui #art-dialog h2{margin:0;flex:1}.transferred-ui .art-picker{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:15px 0}.transferred-ui .art-list{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.transferred-ui .art-list button,.transferred-ui .art-picker button{display:flex;flex-direction:column;text-align:left}.transferred-ui .art-list span{font-size:12px;color:#a9c4c7}.transferred-ui [aria-pressed=true]{border-color:#edbf80;background:#3b4848}.transferred-ui #art-dialog footer{display:flex;justify-content:space-between;gap:10px;margin-top:16px}`;
  for(const key of ['pause-exit','cancel'])root.querySelector(`[data-transfer=${key}]`).textContent=exitLabel;
  (doc.getElementById?.('game-ui')??doc.body).append(root);doc.head.append(style);
  const scoped={body:root,head:doc.head,defaultView:doc.defaultView,createElement:doc.createElement.bind(doc),
    querySelector:root.querySelector.bind(root),querySelectorAll:root.querySelectorAll.bind(root)};
  return {root,document:scoped,find:selector=>root.querySelector(selector),dispose(){root.remove();style.remove();}};
}

/** Pure Three simulation + host input. Rendering belongs to the native bridge. */
export function createTransferredSession({canvas,actors,world,assets,onExit=()=>{},onPause=()=>{},
  onWorldChanged=()=>{},onStateChanged,onEquipmentChanged=()=>{},cityMaterials,
  avatar:providedAvatar,equipment:providedEquipment,artLoadout:providedLoadout,bossOpeningSkill,
  exitLabel='返回上海',portrait='',restartCaveOnEntry=false}={}){
  if(!canvas?.ownerDocument)throw new TypeError('Transferred session requires the host canvas.');
  const doc=canvas.ownerDocument,win=doc.defaultView,host=createHost(canvas,exitLabel,portrait);
  const camera=new T.PerspectiveCamera(55,1,.14,600),drawCamera=camera.clone();
  const parking=new T.Scene(),audio=createImpactAudio();
  const target=new T.Vector3(),currentTarget=new T.Vector3(),desired=new T.Vector3(),orbit=new T.Vector3(),lookTarget=new T.Vector3();
  const cleanup=[];let restoreAssets,initPromise,avatar=providedAvatar,equipment=providedEquipment,loadout=providedLoadout;
  let arena=null,inputs=null,artPanel=null,active=false,loading=false,paused=false,disposed=false,generation=0,mode='practice';
  let yaw=0,pitch=.215,zoom=6.95,cameraDistance=zoom,aimView=0,spiritTilt=0,revealCancelled=false,lastWorld=null,hudTime=0;
  let wristPan=0;
  const still=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const focus=()=>canvas.focus({preventScroll:true});
  function listen(node,type,handler,options){node.addEventListener(type,handler,options);cleanup.push(()=>node.removeEventListener(type,handler,options));}
  // A cold renderer may still be compiling the island and retinue when
  // the rig is ready. Keep submitting the forming pose, without using up
  // the first parry. A missing draw receipt alone never stops gameplay.
  let preparingSince=null;
  listen(win,'forgeax:frame-completed',event=>{
    const reason=event.detail?.presentationPendingReason?.code;
    if(active&&(reason==='scene-pipeline-preparation'||reason==='material-pipeline-preparation')&&
       arena?.spiritViewState?.phase==='forming'){
      preparingSince??=performance.now();
    }else preparingSince=null;
  },true);
  function clearInput(){inputs?.clear();arena?.combat?.clearBufferedDodge?.();arena?.cancelFollowUp();arena?.settleImpact();}
  function notifyWorld(){
    if(arena?.world===lastWorld)return;lastWorld=arena?.world??null;
    if(lastWorld)onWorldChanged({scene:lastWorld.scene,world:lastWorld,mode:arena.getState().mode});
  }
  function resetView(nextMode=mode,facing=Math.PI){
    preparingSince=null;
    const cave=nextMode==='memory-cave'||nextMode==='memory-cave-boss',island=cave&&arena?.caveViewState?.zone==='boss';
    yaw=facing-Math.PI;pitch=cave?(island ? .152 : .09):.215;zoom=cameraDistance=cave?(island?7.64:5.9):nextMode==='dungeon'?5.45:6.95;
    aimView=spiritTilt=wristPan=0;revealCancelled=false;inputs?.clear();notifyWorld();
    if(arena?.motor){avatar.group.position.copy(arena.motor.position);currentTarget.copy(arena.motor.position).y+=1.25;positionCamera(0,true);}
  }
  async function init(){
    if(disposed)throw new Error('Transferred session has been disposed.');
    if(initPromise)return initPromise;
    initPromise=(async()=>{
      restoreAssets??=configureLegacyAssets(actors);
      await actors.preload?.();
      avatar??=await loadPlayerAvatar(parking);
      if(disposed)throw new Error('Transferred session was disposed while loading.');
      if(!avatar.getActionDuration||avatar.group.userData.avatar?.source==='original')throw new Error('原生角色与完整 UE 动画尚未就绪。');
      if(!avatar.hasWeapon?.('rapier'))throw new Error('原生细剑动画、通知或贴图未完整加载，请检查资产诊断。');
      loadout??=createArtLoadout(skillBindings);
      equipment??=createEquipment({canChange:()=>!active||!!arena?.combat?.canChangeEquipment()&&!arena.loading&&!arena.caveInputLocked,
        apply:weapon=>avatar.setWeapon?.(weapon)===true});
      avatar.setWeapon(equipment.weapon??null);loadout.setWeapon(equipment.weapon??null);
      const blade=await prepareReturningBlade(null);
      if(disposed)throw new Error('Transferred session was disposed while loading.');
      const mysticContext={renderer:null,camera,assets:{blade,bladeFailed:false}};
      arena=createEnemyArena({avatar,mysticContext,equipment,impactAudio:audio,cityMaterials,bossOpeningSkill,
        returnToLab:restartCaveOnEntry,onRetry:retry,
        uiDocument:host.document,focusCanvas:focus,
        onExit:()=>leave({reason:'exit'}),onCaveExit:destination=>leave({reason:'cave-exit',destination}),
        onPause:()=>setPaused(!paused),onCaveInvestigated:()=>inputs?.clear(),onDungeonRestart:resetView});
      refreshEquipment();return api;
    })().catch(error=>{initPromise=null;throw error;});
    return initPromise;
  }
  function refreshEquipment(){
    const weapon=equipment?.weapon??null,button=host.find('[data-transfer=weapon]');
    const label=weapon==='rapier'?'卸下细剑':'装备细剑';if(button.textContent!==label){button.textContent=label;button.setAttribute('aria-pressed',String(weapon==='rapier'));}
    button.disabled=!avatar?.hasWeapon?.('rapier')||!equipment?.canChange();
    if(button.dataset.weapon!==(weapon??'')){button.dataset.weapon=weapon??'';inputs?.setWeapon(weapon);loadout?.setWeapon(weapon);}
  }
  function setWeapon(value){
    if(!equipment||!equipment.setWeapon(value))return false;
    avatar.setWeapon(value);clearInput();refreshEquipment();onEquipmentChanged(value);return true;
  }
  function setPaused(value){
    paused=!!value;host.find('#pause').hidden=!paused||!active;host.root.classList.toggle('is-paused',paused);host.root.dataset.panel=String(paused);
    clearInput();inputs?.mouseLook?.setEnabled(active&&!paused&&!arena?.loading&&!arena?.caveInputLocked);
    if(paused&&active)host.find('#resume').focus({preventScroll:true});else if(active)focus();
    onPause(paused);
  }
  function attachInput(){
    const owners=[...new Set([doc.head,doc.body,canvas.parentElement,host.root,
      host.find('[data-art-slots]'),host.find('.art-picker'),host.find('.art-list'),host.find('#resume')?.parentElement].filter(Boolean))];
    const before=new Map(owners.map(node=>[node,new Set(node.children)]));
    const canOpen=()=>active&&!loading&&!handoff&&!doc.hidden&&!arena.loading&&!arena.caveInputLocked;
    try{
      inputs=createInputs(canvas,{hudRoot:host.root,attackLabel:'',punchEnabled:true,combatEnabled:true,artLoadout:loadout,
        canPlay:()=>!paused&&!artPanel?.opened&&canOpen(),
        // An incoming bead must also be catchable on the click that relocks
        // the camera after switching weapons. Menu clicks never reach canvas.
        strikeOnCapture:()=>!!arena.spiritViewState&&arena.combat.counterReady(yaw),
        onMouseUnlock(){
          if(inputs?.cancelSkill()){inputs.setSkillAiming(false);return;}
          if(active&&!paused)setPaused(true);
        }});
      inputs.setWeapon(equipment.weapon);inputs.mouseLook.setEnabled(false);
      artPanel=createArtLoadoutUI({loadout,inputs,canvas,document:host.document,enabled:true,
        canOpen,isPaused:()=>paused,setPaused});
    }catch(error){
      artPanel?.dispose?.();artPanel=null;inputs?.dispose();inputs=null;
      for(const node of owners)for(const child of [...node.children])if(!before.get(node).has(child))child.remove();
      throw error;
    }
  }
  let handoff=null;
  function presented(){
    if(!handoff)return true;
    const frame=canvas.forgeaxFrameProgress?.completed;
    // A completed simulation step may still have a pending GPU presentation.
    // Require distinct ready frames. Keep cancel available through shader warmup.
    if(!frame||frame.frameId===handoff.last)return false;
    handoff.last=frame.frameId;
    const fresh=frame.worldIdentity!==handoff.worldIdentity||frame.frameId>=handoff.frameId+4;
    handoff.streak=fresh&&frame.presentation==='ready'?handoff.streak+1:0;
    if(handoff.streak<3)return false;
    handoff=null;host.find('#loading').hidden=true;
    return true;
  }
  async function enter(nextMode='practice',{enemyType}={}){
    if(disposed)throw new Error('Transferred session has been disposed.');
    if(active)return false;
    mode=transferredMode(nextMode);const serial=++generation;active=loading=true;paused=false;host.root.dataset.panel='false';host.root.hidden=false;
    const portrait=doc.querySelector('#cultivation .realm-seal img')?.getAttribute?.('src');if(portrait)host.find('.realm-seal img').src=portrait;
    host.find('#loading').hidden=false;host.find('#pause').hidden=true;
    const caption=host.find('#loading p');
    if(caption)caption.textContent=mode==='dungeon'?'回收通道　·　正在接通卸货区电源…':'正在准备副本与角色动画…';
    try{
      await init();if(serial!==generation||!active)return false;
      attachInput();arena.prepare(mode,{restartCave:restartCaveOnEntry});arena.world.scene.add(avatar.group);avatar.clearAction();resetView(mode);
      const ready=arena.enter();notifyWorld();
      await ready;if(serial!==generation||!active)return false;
      if(enemyType&&mode==='practice')await arena.select(enemyType);
      resetView(mode);refreshEquipment();focus();
      // Keep the curtain and pause encounters until the owner has presented the
      // new scene. A ready asset promise can precede the first rendered frame.
      const frame=canvas.forgeaxFrameProgress?.completed;
      if(Number.isFinite(frame?.frameId)&&frame.presentation!==undefined)
        handoff={worldIdentity:frame.worldIdentity,frameId:frame.frameId,last:frame.frameId,streak:0};
      return true;
    }catch(error){
      if(serial===generation){
        try{leave({reason:'load-error',error});}
        catch(cleanupError){onStateChanged?.({error:error.message,cleanupError:cleanupError.message});}
      }
      throw error;
    }
    finally{if(serial===generation){loading=false;host.find('#loading').hidden=!handoff;}}
  }
  function leave({reason='exit',destination,error,notify=true}={}){
    if(!active&&!loading)return false;
    const state=getState();++generation;handoff=null;active=loading=false;paused=false;
    artPanel?.dispose?.();artPanel=null;inputs?.dispose();inputs=null;
    arena?.leave();avatar?.clearAction();if(avatar?.group)parking.add(avatar.group);
    host.find('#art-bar').hidden=true;host.find('#pause').hidden=true;host.find('#loading').hidden=true;
    host.root.hidden=true;host.root.classList.remove('is-paused');lastWorld=null;audio.reset();
    if(notify)onExit({reason,destination,error,state,weapon:equipment?.weapon??null,loadout:loadout?.slots??[]});
    return true;
  }
  async function retry(){
    if(!active||loading||arena.loading)return false;
    const serial=generation;clearInput();setPaused(false);loading=true;host.find('#loading').hidden=false;
    try{await arena.reset();if(serial!==generation||!active)return false;resetView(arena.getState().mode);return true;}
    finally{if(serial===generation){loading=false;host.find('#loading').hidden=true;}}
  }
  function positionCamera(dt,snap=false){
    if(!arena?.motor)return;
    const motor=arena.motor,p=motor.position,size=canvas.getBoundingClientRect(),aspect=size.width/Math.max(1,size.height);
    const spirit=arena.spiritViewState;
    target.copy(p).y+=1.25;
    // Keep the plane of the low sweep in view as the player rises above it.
    if(spirit?.wrist?.sweep&&!motor.grounded&&!still?.matches){
      target.y-=motor.vaulting?Math.max(0,p.y)*.84:Math.min(.72,Math.max(0,p.y)*.72);
    }
    if(snap)currentTarget.copy(target);else currentTarget.lerp(target,1-Math.exp(-dt*18));
    const aiming=!!arena.combat.skillAiming&&!paused;
    aimView=T.MathUtils.lerp(aimView,Number(aiming),1-Math.exp(-dt*12));
    const aimPitch=pitch+aimView*.22;
    orbit.set(Math.sin(yaw)*Math.cos(aimPitch),Math.sin(aimPitch),Math.cos(yaw)*Math.cos(aimPitch));
    desired.copy(currentTarget).addScaledVector(orbit,zoom*(aspect<1?1.12:1));
    desired.x+=Math.cos(yaw)*.76*aimView;desired.z-=Math.sin(yaw)*.76*aimView;
    if(aimView>.001)orbit.subVectors(desired,currentTarget).normalize();
    let solids=arena.world.colliders,allowed=cameraClearance(currentTarget,desired,solids);
    if(allowed<1.1){const fallback=findDungeonCameraFallback(currentTarget,desired,arena.world);if(fallback){desired.copy(fallback.position);orbit.subVectors(desired,currentTarget).normalize();allowed=cameraDistance=fallback.distance;solids=fallback.colliders;}}
    if(snap||allowed<cameraDistance)cameraDistance=allowed;else cameraDistance=T.MathUtils.lerp(cameraDistance,allowed,1-Math.exp(-dt*5));
    camera.position.copy(currentTarget).addScaledVector(orbit,cameraDistance);
    for(let i=0;i<2;i++){
      camera.position.y=Math.max(camera.position.y,motor.groundAt(camera.position.x,camera.position.z,currentTarget.y)+.28);
      const distance=currentTarget.distanceTo(camera.position),safe=cameraClearance(currentTarget,camera.position,solids);
      if(safe>=distance-.0001)break;camera.position.lerp(currentTarget,1-safe/Math.max(distance,.0001));cameraDistance=Math.min(cameraDistance,safe);
    }
    lookTarget.copy(currentTarget);lookTarget.y+=Math.max(0,-pitch-.08)*3.2;
    lookTarget.x+=Math.cos(yaw)*.66*aimView;lookTarget.z-=Math.sin(yaw)*.66*aimView;
    const defaultFov=aspect<1?64:55;let fov=defaultFov,lift=0,pan=0;
    if(spirit){
      const dx=spirit.origin.x-camera.position.x,dz=spirit.origin.z-camera.position.z,distance=Math.hypot(dx,dz);
      const facing=-(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/Math.max(distance,.01);
      const focus=spirit.phase==='forming'?T.MathUtils.smoothstep(spirit.progress,0,.5):1;
      const overhead=spirit.skill==='seal'&&spirit.phase==='windup'?T.MathUtils.smoothstep(spirit.progress,0,.42):0;
      const frameBoss=T.MathUtils.smoothstep(facing,.48,.92)*focus*(1-aimView);
      const storm=still?.matches?0:overhead;
      fov+=frameBoss*(1.4+4*overhead+4.6*storm+18*(1-T.MathUtils.smoothstep(distance,27,61)));
      lift=frameBoss*Math.min(.47,(17.65+5.2*overhead+3.3*storm)/Math.max(distance,1));
      // Rise from the island rim with the shoulders. The lens releases
      // when the caster reaches the end of the chains. Manual look wins.
      if(spirit.phase==='forming'&&!revealCancelled&&!still?.matches){
        const entry=sealedEntry(spirit.progress);
        fov+=frameBoss*(11.4*entry.wide-5.1*entry.close);
        lift+=frameBoss*(.05*entry.wide+.064*entry.close);
        pan=frameBoss*(entry.wide*1.29-entry.close*.26);
      }
      // Keep the moving hands and the route on the same screen without
      // changing the heading used for running, sidestepping or manual aim.
      const clasp=spirit.clasp,tide=spirit.bloodTide;
      if((clasp||tide)&&!still?.matches){
        const seeking=clasp?.stage==='closing'||tide&&!tide.absorbed;
        const weight=frameBoss*T.MathUtils.smoothstep(cameraDistance,2.5,6);
        fov+=(seeking?8.5:3)*weight;
        if(seeking){
          const dest=tide?.seed??clasp?.linkTarget;
          if(dest){
            const across=(dest.x-p.x)*Math.cos(yaw)-(dest.z-p.z)*Math.sin(yaw);
            pan=T.MathUtils.clamp(across*.17,-1.45,1.45)*weight;
          }
          lift=T.MathUtils.lerp(lift,.20,.55*weight);
        }
      }
      // Ease down with the falling palm. Compose the player and the fixed
      // cuff together without chasing the fast-moving sweep or rotating input.
      const w=spirit.wrist;
      if(w&&!still?.matches){
        const ground=w.stage==='trace'?T.MathUtils.smoothstep(w.progress,.66,.97):
          w.stage==='recover'?1-T.MathUtils.smoothstep(w.progress,.05,.94):1;
        const weight=frameBoss*ground*T.MathUtils.smoothstep(cameraDistance,2,6);
        const center=w.sweep?.from??w.point;
        const across=(center.x-p.x)*Math.cos(yaw)-(center.z-p.z)*Math.sin(yaw);
        pan=T.MathUtils.clamp(across*.42,-2.15,2.15)*weight;
        lift=T.MathUtils.lerp(lift,.209,weight);
        fov+=weight*(w.stage==='windup'||w.stage==='sweep'?8:4);
      }
    }
    wristPan=T.MathUtils.damp(wristPan,pan,7.5,dt);
    if(!aiming){lookTarget.x+=Math.cos(yaw)*wristPan;lookTarget.z-=Math.sin(yaw)*wristPan;}
    camera.aspect=aspect;camera.fov=snap?fov:T.MathUtils.lerp(camera.fov,fov,1-Math.exp(-dt*4));camera.updateProjectionMatrix();
    spiritTilt=T.MathUtils.lerp(spiritTilt,lift,1-Math.exp(-dt*4));
    if(arena.caveViewState?.zone==='boss')lookTarget.y+=spiritTilt*cameraDistance;
    camera.lookAt(lookTarget);camera.updateMatrixWorld();avatar.group.visible=cameraDistance>.62;
  }
  function tick(dt,{realDt=dt,advance=true,input,impulse:externalImpulse}={}){
    if(!active||!arena||loading)return false;
    const forming=arena.spiritViewState?.phase==='forming';
    if(!forming)preparingSince=null;
    // Never require presentation events on hosts without a render feed.
    const preparing=preparingSince!=null&&performance.now()-preparingSince<45000;
    const step=Math.min(.05,Math.max(0,Number(dt)||0)),running=presented()&&advance&&!paused&&!doc.hidden&&!preparing;
    inputs?.mouseLook.setEnabled(running&&!arena.loading&&!arena.caveInputLocked&&!artPanel?.opened);
    if(running){
      const combatDt=arena.frameDelta(step,Math.max(step,realDt)),impulse=externalImpulse??inputs.consume();
      if(!arena.caveInputLocked){
        yaw-=(impulse.lookX??0)*.0038;pitch=T.MathUtils.clamp(pitch+(impulse.lookY??0)*.0032,-.65,.92);
        zoom=T.MathUtils.clamp(zoom+(impulse.zoom??0)*.004,2.7,12);
        const spirit=arena.spiritViewState;
        if(spirit?.phase==='forming'){
          if(impulse.lookX||impulse.lookY)revealCancelled=true;
          if(!revealCancelled){const p=arena.motor.position,azimuth=Math.atan2(p.x-spirit.origin.x,p.z-spirit.origin.z),delta=Math.atan2(Math.sin(azimuth-yaw),Math.cos(azimuth-yaw));yaw+=delta*(1-Math.exp(-step*2.4));}
        }
      }
      if(impulse.mystic?.aimed)positionCamera(0);
      const previousMotor=arena.motor;
      let state=previousMotor.update(combatDt,arena.beforeMove(combatDt,input??inputs.state,impulse,yaw),yaw);
      state.heading=arena.update(combatDt,state,true);
      if(arena.motor!==previousMotor)state=arena.motor.update(0,{moveX:0,moveZ:0},yaw);
      avatar.group.position.copy(arena.motor.position);
      avatar.update({...state,dt:combatDt,verticalSpeed:arena.motor.velocity.y,velocityX:state.travelX,velocityZ:state.travelZ,speed:Math.hypot(state.travelX,state.travelZ)});
      positionCamera(step);
    }else{inputs.clear();arena.update(0,{heading:avatar.group.rotation.y},false,preparing);}
    notifyWorld();inputs.setSkillAiming(running&&!arena.loading&&!!arena.combat.skillAiming);
    arena.afterAvatar(yaw,running&&!arena.loading);
    arena.withCamera(camera,()=>{drawCamera.copy(camera);drawCamera.updateMatrixWorld();arena.frameIslandCast(drawCamera,cameraDistance);});
    hudTime+=step;if(hudTime>.08){hudTime=0;refreshEquipment();onStateChanged?.(getState());}
    return true;
  }
  function getState(){
    return {active,loading:loading||!!handoff||!!arena?.loading,paused,mode,weapon:equipment?.weapon??null,loadout:loadout?.slots??[],
      position:arena?.motor?.position?.toArray()??null,yaw,pitch,zoom,cameraDistance,
      camera:{position:drawCamera.position.toArray(),quaternion:drawCamera.quaternion.toArray(),fov:drawCamera.fov,aspect:drawCamera.aspect},
      combat:arena?.combat?.getState(),arena:arena?.getState(),assets:legacyAssetDiagnostics()};
  }
  function key(event){
    if(!active||event.isComposing||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
    if(event.code!=='Escape'&&event.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(artPanel?.opened)return;
    if(event.code==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      if(inputs?.cancelSkill()){inputs.setSkillAiming(false);return;}setPaused(!paused);return;
    }
    if(loading||paused||!arena)return;
    const cave=arena.caveViewState;
    if(event.code==='Enter'&&cave?.zone==='boss'&&(!arena.combat.playerHP||restartCaveOnEntry&&cave.exitOpen)){
      event.preventDefault();event.stopImmediatePropagation();
      void retry().then(focus).catch(error=>onStateChanged?.({error:error.message}));
    }else if(event.code==='KeyF'){
      event.preventDefault();event.stopImmediatePropagation();
      if(arena.investigateCave())clearInput();else arena.combat.meditate?.();
    }else if(event.code==='KeyE'&&arena.interact({quiet:true})){
      event.preventDefault();event.stopImmediatePropagation();clearInput();
    }
  }
  listen(win,'keydown',key,true);
  listen(win,'blur',()=>{if(active){clearInput();setPaused(true);}});
  listen(doc,'visibilitychange',()=>{if(doc.hidden&&active){clearInput();setPaused(true);}});
  listen(canvas,'pointerdown',()=>{if(active)void audio.unlock();},{passive:true});
  listen(win,'keydown',()=>{if(active)void audio.unlock();});
  host.find('#resume').onclick=()=>{setPaused(false);};
  host.find('#reset').onclick=()=>{void retry().catch(error=>onStateChanged?.({error:error.message}));};
  host.find('[data-transfer=pause]').onclick=()=>setPaused(!paused);
  host.find('[data-transfer=weapon]').onclick=()=>setWeapon(equipment?.weapon==='rapier'?null:'rapier');
  host.find('[data-transfer=arts]').onclick=()=>artPanel?.open();
  for(const selector of ['[data-transfer=pause-exit]','[data-transfer=cancel]'])host.find(selector).onclick=()=>leave();
  function dispose(){
    if(disposed)return;leave({notify:false});disposed=true;++generation;
    cleanup.splice(0).forEach(remove=>remove());arena?.dispose();audio.dispose();avatar?.group?.removeFromParent();host.dispose();restoreAssets?.();
  }
  const api={init,enter,leave,retry,reset:retry,tick,dispose,getState,inspect:getState,setPaused,setWeapon,
    interact:()=>active&&arena?.interact(),investigate:()=>active&&arena?.investigateCave(),
    get active(){return active;},get loading(){return loading||!!arena?.loading;},get paused(){return paused;},
    get scene(){return active?arena?.world?.scene??null:null;},get camera(){return drawCamera;},get aimCamera(){return camera;},
    get avatar(){return avatar;},get arena(){return arena;},get motor(){return arena?.motor;},get combat(){return arena?.combat;},
    get equipment(){return equipment;},get artLoadout(){return loadout;},get host(){return host.root;}};
  return api;
}
