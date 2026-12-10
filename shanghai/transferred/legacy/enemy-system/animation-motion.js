// Source-pose landmarks. FSM state time owns the visual clock, including early
// recovery and attack-speed changes; the animation never advances the AI root.
const ratProfiles={
  ClawPounce:{clipRole:'Attack',windupEnd:.50,activeEnd:.73,units:'fraction'},
  AcidSpit:{clipRole:'Cast',windupEnd:.50,activeEnd:.52,units:'fraction'},
};
const spiderProfiles={
  Overload:{clipRole:'Cast'},
  BurstShot:{clipRole:'BurstShot',windupEnd:.65,activeEnd:1.35,units:'seconds'},
  Stomp:{clipRole:'Stomp',windupEnd:.5,activeEnd:.75,units:'seconds'},
  Siphon:{clipRole:'Siphon',windupEnd:.3,activeEnd:3.3,units:'seconds'},
  Reinforce:{clipRole:'Cast',windupEnd:.50,activeEnd:.65,units:'fraction'},
  StunBaton:{clipRole:'Attack',windupEnd:.34,activeEnd:.68,units:'fraction'},
  Deposit:{clipRole:'Cast',windupEnd:.45,activeEnd:.60,units:'fraction'},
};
const clamp=value=>Math.max(0,Math.min(1,value));
const preparedClips=new WeakMap();

export function enemyMotionProfile(model,role){
  return model==='CyberRat'?ratProfiles[role]:model==='ThunderSpider'?spiderProfiles[role]:undefined;
}

export function enemyVisualRole(state,model){
  if(state.state==='Dead')return 'Death';
  if(model==='ThunderSpider'&&state.state==='Overload')return state.explosionRemaining<0?'Idle':'Overload';
  const role=state.animationRole??(state.state==='Chase'||state.state==='Returning'?'Walk':'Idle');
  // Recovery can finish one tick before AI chooses the next locomotion clip.
  if((state.state==='Chase'||state.state==='Returning')&&enemyMotionProfile(model,role))return 'Walk';
  return role;
}

export function sampleEnemyMotion(state,model,role,duration,out={}){
  out.time=0;out.phased=false;out.stage=state.state;out.progress=0;out.activeElapsed=0;
  out.charging=false;out.chargePhase=0;out.chargeIntensity=0;out.chargeElapsed=0;
  const profile=enemyMotionProfile(model,role);
  if(profile&&role==='Overload'&&state.state==='Overload'&&!(state.explosionRemaining<0)){
    const elapsed=Math.max(0,state.elapsed??state.animationTime??0);
    const remaining=Math.max(0,state.explosionRemaining??state.remaining??0),total=Math.max(.001,elapsed+remaining);
    const progress=clamp(elapsed/total);
    out.phased=true;out.time=Math.min(duration,elapsed);out.progress=progress;out.charging=true;
    out.chargeElapsed=elapsed;out.chargeIntensity=progress**3;
    // Integrate frequency from 0.8Hz to 3.6Hz. The snapshot clock also freezes
    // these accents on pause; no independent wall clock or gameplay timer.
    out.chargePhase=Math.PI*2*(.8*elapsed+.7*total*progress**4);
    return out;
  }
  if(profile&&Number.isFinite(profile.windupEnd)&&['Windup','Active','Recovery'].includes(state.state)){
    const elapsed=Math.max(0,state.elapsed??0),remaining=Math.max(0,state.remaining??0);
    const total=elapsed+remaining;
    const progress=total>1e-6?clamp(elapsed/total):1;
    const factor=profile.units==='fraction'?duration:1;
    const contact=Math.min(duration,profile.windupEnd*factor),release=Math.min(duration,profile.activeEnd*factor);
    out.progress=progress;out.phased=true;
    if(state.state==='Windup')out.time=contact*progress;
    else if(state.state==='Active'){
      out.activeElapsed=elapsed;out.time=contact+(release-contact)*progress;
    }else out.time=release+(duration-release)*progress;
    return out;
  }
  const phase=state.animationPhase??(state.animationDuration>0?state.animationTime/state.animationDuration:undefined);
  if(Number.isFinite(phase)&&role!=='Idle'&&role!=='Walk'){
    out.phased=true;out.progress=clamp(phase);out.time=out.progress*duration;
  }
  return out;
}

// Shared clips are immutable mixer inputs. Only clips needing horizontal root
// correction are copied, once per loaded asset rather than once per enemy.
export function prepareEnemyClips(animations,rootBone){
  let roots=preparedClips.get(animations);
  if(!roots){roots=new Map();preparedClips.set(animations,roots);}
  const key=rootBone??'';
  if(roots.has(key))return roots.get(key);
  const clips=animations.map(source=>{
    const track=rootBone&&source.tracks.find(t=>t.name===rootBone+'.position');
    if(!track)return source;
    let moving=false;
    for(let i=3;i<track.values.length;i+=3)if(track.values[i]!==track.values[0]||track.values[i+2]!==track.values[2]){moving=true;break;}
    if(!moving)return source;
    const clip=source.clone(),position=clip.tracks.find(t=>t.name===rootBone+'.position');
    for(let i=0;i<position.values.length;i+=3){position.values[i]=track.values[0];position.values[i+2]=track.values[2];}
    return clip;
  });
  roots.set(key,clips);return clips;
}
