export const transferredEntrances=Object.freeze([
  {mode:'dungeon',title:'回收通道',detail:'三段战斗 · 双供电闸门'},
  {mode:'memory-cave',title:'记忆洞窟',detail:'火炬、守卫与神念首领'},
  {mode:'practice',title:'敌人试炼场',detail:'六种敌人与完整招式'},
]);

// Observe every existing city/cultivation/prologue actor call through one local
// facade. Camera and motion arguments retain the full native renderer contract.
export function observeResidentRender(render){
  let pose=null,camera=null,motion={role:'Idle',restart:false,rate:1,seek:0,serial:0},previous=null,nativePose=false;
  const view=Object.create(render);
  view.actor=(position,heading,visible=true,lean=0,bow=0,grounded=true,...options)=>{
    pose={position:[...position],heading,visible,lean,bow,grounded};
    return render.actor(position,heading,visible,lean,bow,grounded,...options);
  };
  view.motion=(role,restart=false,rate=1,seek=0,...options)=>{
    motion={role,restart,rate,seek,serial:motion.serial+Number(restart||role!==motion.role)};
    return render.motion(role,restart,rate,seek,...options);
  };
  view.flightMotion=amount=>{nativePose=true;return render.flightMotion(amount);};
  view.camera=(position,rotation,aspect,...options)=>{
    if(options[1])nativePose=true; // Includes the Jump and landing phases before/after Glide.
    camera={position:[...position],rotation:[...rotation],fov:options[0]};
    return render.camera(position,rotation,aspect,...options);
  };
  return {render:view,beginFrame(){pose=null;nativePose=false;},reset(){previous=null;},sample(dt){
    if(!pose)return null;
    const p=pose.position,span=Math.max(.00001,Math.min(.05,dt));
    const gap=previous?Math.hypot(p[0]-previous[0],p[1]-previous[1],p[2]-previous[2]):0;
    const velocity=previous&&gap<3?p.map((value,index)=>(value-previous[index])/span):[0,0,0];
    const speed=Math.hypot(velocity[0],velocity[2]),angle=pose.heading;
    previous=[...p];
    return {dt:span,...pose,nativePose,action:['Idle','Walking','Running','Jump'].includes(motion.role)?null:motion.role,
      motion:{...motion},motionSerial:motion.serial,verticalSpeed:velocity[1],velocityX:velocity[0],velocityZ:velocity[2],speed,
      moveX:speed?(velocity[0]*Math.cos(angle)-velocity[2]*Math.sin(angle))/speed:0,
      moveZ:speed?(velocity[0]*Math.sin(angle)+velocity[2]*Math.cos(angle))/speed:0,
      cameraPosition:camera?.position,cameraQuaternion:camera?.rotation,cameraFov:camera?.fov};
  }};
}

// The native city owns its return point; encounter coordinates never replace it.
// Equipment/loadout belong to the shared controller and are intentionally not
// included in this snapshot transaction.
export function createTransferredHost(controller,{capture,suspend,restore,onError=()=>{}}){
  let snapshot=null,pending=false,mode=null,lastError=null,serial=0,sawActive=false,disposed=false;
  const active=()=>!!snapshot||pending||!!controller?.active;
  function resume(){
    if(!snapshot)return;
    const previous=snapshot;snapshot=null;pending=false;sawActive=false;
    restore(previous);
  }
  async function enter(nextMode){
    if(disposed||!controller||active())return false;
    const generation=++serial;mode=nextMode;lastError=null;snapshot=capture();pending=true;sawActive=false;
    try{
      suspend(snapshot);
      const request=controller.enter(nextMode);sawActive=!!controller.active;
      const accepted=await request;
      if(generation!==serial||disposed)return false;
      pending=false;sawActive||=!!controller.active;
      if(accepted===false||!controller.active){resume();return false;}
      return true;
    }catch(error){
      if(generation!==serial||disposed)return false;
      lastError=error.message;pending=false;
      controller.leave?.();resume();onError(error);return false;
    }
  }
  function tick(dt){
    if(disposed)return false;
    if(controller?.active){sawActive=true;controller.tick?.(dt);return true;}
    if(snapshot&&(!pending||sawActive)){++serial;resume();return false;}
    return pending;
  }
  function leave(){
    if(!active())return false;
    ++serial;pending=false;controller?.leave?.();resume();return true;
  }
  return {enter,tick,leave,get active(){return active();},get pending(){return pending;},
    inspect:()=>({active:active(),pending,mode,error:lastError,hasReturnPoint:!!snapshot,session:controller?.getState?.()??null}),
    dispose(){if(disposed)return;leave();disposed=true;}};
}
