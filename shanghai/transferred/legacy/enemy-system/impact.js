// All directions are in the XZ plane, pointing from the player toward the opponent.
export function describeImpact({skill,amount,nominal=amount,from,to,heading=0,armored=false,killed=false,incoming=false,heavy=false,target}){
  const dx=(to?.x??from.x)-from.x,dz=(to?.z??from.z)-from.z;
  const distance=Math.hypot(dx,dz);
  const direction=distance>.001?{x:dx/distance,z:dz/distance}:{x:Math.sin(heading),z:Math.cos(heading)};
  let kind='magic';
  if(incoming)kind='hurt';
  else if(skill?.startsWith('slash-')||skill?.startsWith('rapier-skill-'))kind='blade';
  else if(['punch','charged-punch','fist'].includes(skill))kind='blunt';
  const finisher=heavy||skill==='slash-3'||skill==='charged-punch';
  const strength=Math.min(1,Math.max(finisher ? .88 : 0,killed ? .83 : 0,.22+nominal/58));
  return {kind,skill,amount,strength,direction,distance,armored,killed,heavy:finisher,target};
}

// Peak rotations in radians, relative to the orbit camera. Focus is a temporary
// zoom multiplier delta: drawing a hit never moves the camera into geometry.
const cameraPulses={
  water:    {duration:.112,pitch:.0048, yaw:.0028,roll:.0026,focus:.005},
  fire:     {duration:.133,pitch:.0070, yaw:.0036,roll:.0040,focus:.007},
  blade:    {duration:.180,pitch:.0210, yaw:.0180,roll:.0140,focus:.014},
  blunt:    {duration:.180,pitch:.0250, yaw:.0120,roll:.0090,focus:.014},
  magic:    {duration:.160,pitch:.0170, yaw:.0110,roll:.0080,focus:.011},
  finisher: {duration:.220,pitch:.0330, yaw:.0210,roll:.0190,focus:.028},
  hurt:     {duration:.215,pitch:-.0300,yaw:-.0250,roll:-.0220,focus:-.018},
};

function priority(hit){
  if(hit.kind==='hurt')return 3;
  if(hit.killed||hit.heavy)return 2;
  return 1;
}

function strongest(first,next){
  if(!first||priority(next)>priority(first))return next;
  return priority(first)===priority(next)&&next.strength>first.strength?next:first;
}

export function createImpactFeedback({audio}={}){
  let outgoing,incoming,pendingRelease,last,lastHurt;
  let enemyHits,playerHits,accents,audioPlayed;
  let cooldown,hold,kickTime,kickPower,kickSide,hurtTime,pulse,pulsePriority;
  function settle(){
    outgoing=incoming=lastHurt=pendingRelease=pulse=null;
    cooldown=hold=kickTime=kickPower=kickSide=hurtTime=pulsePriority=0;
    audio?.reset();
  }
  function reset(){
    settle();last=null;enemyHits=playerHits=accents=audioPlayed=0;
  }
  reset();
  function record(hit){
    if(!(hit.amount>0))return;
    last=hit;
    if(hit.kind==='hurt'){
      playerHits++;
      incoming=strongest(incoming,hit);
    }else{
      enemyHits++;
      outgoing=strongest(outgoing,hit);
    }
  }
  function release(event){
    if(event?.element==='water'||event?.element==='fire')pendingRelease=event;
  }
  function startPulse(profile,power,side,rank){
    pulse=profile;
    kickTime=profile.duration;
    kickPower=power;
    kickSide=side;
    pulsePriority=rank;
  }
  function finishFrame(yaw,reducedMotion){
    if(reducedMotion){hold=0;kickTime=0;}
    const releaseEvent=pendingRelease;
    pendingRelease=null;
    if(!outgoing&&!incoming){
      if(releaseEvent&&!reducedMotion&&!kickTime){
        startPulse(cameraPulses[releaseEvent.element],1,Math.sin(releaseEvent.heading-yaw),0);
      }
      return;
    }
    if(incoming){
      lastHurt=incoming;hurtTime=.31;
      if(audio?.play(incoming))audioPlayed++;
    }
    if(outgoing&&audio?.play(outgoing))audioPlayed++;
    const contact=incoming??outgoing,rank=priority(contact);
    // The player's own injury or a killing blow may interrupt a lighter
    // accent; simultaneous victims still get just one camera response.
    if(!cooldown||rank>pulsePriority){
      accents++;
      cooldown=.13;
      pulsePriority=rank;
      if(!reducedMotion&&(contact.kind!=='magic'||contact.distance<=3.25)){
        const remote=contact.kind!=='hurt'&&contact.distance>3.25;
        const profile=rank===2?cameraPulses.finisher:cameraPulses[contact.kind];
        const power=.49+.51*contact.strength;
        const side=contact.direction.x*Math.cos(yaw)-contact.direction.z*Math.sin(yaw);
        startPulse(profile,power*(remote ? .47 : 1),side,rank);
        if(!remote)hold=Math.max(hold,.009+.031*contact.strength);
      }
    }
    incoming=outgoing=null;
  }
  function frameDelta(simDt,realDt=simDt,reducedMotion=false){
    if(realDt<=0)return 0;
    const held=Math.min(realDt,hold);
    hold-=held;cooldown=Math.max(0,cooldown-realDt);
    kickTime=Math.max(0,kickTime-realDt);hurtTime=Math.max(0,hurtTime-realDt);
    if(reducedMotion){hold=kickTime=0;return simDt;}
    return simDt*(1-.85*held/realDt);
  }
  function kick(camera){
    if(!kickTime)return 0;
    const t=1-kickTime/pulse.duration;
    // One clean accent and one soft return, independent of frame rate.
    const envelope=(1-t)*(1-t);
    const rotation=kickPower*envelope*Math.cos(t*5.7);
    camera.rotateX(pulse.pitch*rotation);
    camera.rotateY(-pulse.yaw*kickSide*rotation);
    camera.rotateZ(pulse.roll*kickSide*rotation);
    return pulse.focus*kickPower*envelope;
  }
  function withCamera(camera,draw){
    if(!kickTime)return draw();
    const rotation=camera.quaternion;
    const {x,y,z,w}=rotation,zoom=camera.zoom;
    try{
      camera.zoom=zoom*(1+kick(camera));
      camera.updateProjectionMatrix();
      return draw();
    }finally{
      rotation.set(x,y,z,w);
      camera.zoom=zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
  }
  return {record,release,finishFrame,frameDelta,kick,withCamera,settle,reset,
    get hurtLevel(){return lastHurt&&hurtTime>0?(hurtTime/.31)**1.5*(.35+.46*lastHurt.strength):0;},
    get hurtDirection(){return lastHurt?.direction;},
    snapshot(){return {enemyHits,playerHits,accents,audioPlayed,last,hold,kickTime,hurtTime};},
  };
}
