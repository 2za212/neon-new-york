import * as T from './spatial.js';import {createMotor} from './motor.js';
import {returningBladeGroundRoute,thunderStrikePoints,sampleAttackMotion,fistHitTimes,flareFollowDelay} from './skill-motion.js';
const up=new T.Vector3(0,1,0);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const step=1/40;

export function createCastPlanner(station,spawn,walkingSpeed,targets){
  const ghost=createMotor(station,spawn,walkingSpeed);
  const ray=new T.Ray(),hit=new T.Vector3(),scratch=new T.Vector3();

  function rayLimit(from,direction,length){
    ray.origin.copy(from).addScaledVector(up,1.08);
    ray.direction.copy(direction);
    let limit=length;
    const boxes=station.cameraSolidsBetween?.(ray.origin,hit.copy(ray.origin).addScaledVector(direction,length))??station.cameraColliders??station.colliders;
    for(const box of boxes){
      if(!ray.intersectBox(box,hit))continue;
      limit=Math.min(limit,Math.max(0,ray.origin.distanceTo(hit)-.08));
    }
    return limit;
  }

  function clear(from,to){
    const span=distance(from,to);
    if(span<.001)return true;
    const direction=scratch.subVectors(to,from).setY(0).normalize();
    return rayLimit(from,direction,span)>=span-.002;
  }

  function bakeTravel(plan){
    const {skill,from,forward,side,range,heading,to}=plan;
    ghost.reset(heading);
    ghost.position.copy(from);
    const frames=[from.clone()],desired=new T.Vector3(),last=from.clone();
    const contacts=skill.id==='fist'?fistHitTimes:[skill.contact];
    let contact=0;
    const length=Math.ceil(skill.recover/step);
    for(let i=1;i<=length;i++){
      const time=i*step;
      sampleAttackMotion(desired,skill.id,from,forward,side,range,time);
      ghost.update(step,{actionMove:{x:desired.x-last.x,z:desired.z-last.z,heading}},0);
      last.copy(desired);
      frames.push(ghost.position.clone());
      if(time>=contacts[contact]){
        if(distance(ghost.position,to)>1.66)plan.issue='位移路线受阻，换个站位';
        contact++;
      }
    }
    plan.landing=frames.at(-1);
    plan.route=frames.filter((_,i)=>i%3===0||i===frames.length-1);
    plan.moveAt=(time,out)=>{
      const frame=Math.min(time/step,frames.length-1),i=Math.floor(frame);
      return out.copy(frames[i]).lerp(frames[Math.min(i+1,frames.length-1)],frame-i);
    };
  }

  let last=null;
  return (skill,origin,target,ground,direction,allowEmptyDash=false)=>{
    if(!skill)return null;
    const point=target?.actor.position??ground,actors=typeof targets==='function'?targets():targets;
    const roster=actors.map(bot=>bot.hp+':'+bot.actor.position.toArray().map(v=>v.toFixed(2)).join(',')).join('|');
    if(last?.skill===skill&&last.roster===roster&&last.previewTarget===target&&last.allowEmptyDash===allowEmptyDash&&last.from.distanceTo(origin)<.009&&
      ((!last.raw&&!point)||(last.raw&&point&&distance(last.raw,point)<.009))&&
      ((!last.direction&&!direction)||(last.direction&&direction&&distance(last.direction,direction)<.006))){
      return last;
    }
    const from=origin.clone();
    const plan={skill,from,roster,previewTarget:target,allowEmptyDash,raw:point?.clone(),direction:direction?.clone(),events:[]};
    last=plan;
    if(!point&&!direction){plan.issue='';return plan;}
    const aim=point?.clone()??from.clone().addScaledVector(direction,skill.range);
    const delta=aim.clone().sub(from).setY(0);
    const span=delta.length();
    if(span<.16){plan.to=aim;plan.issue='离角色太近，向前瞄准';return plan;}
    const forward=delta.multiplyScalar(1/span),side=new T.Vector3(-forward.z,0,forward.x);
    Object.assign(plan,{forward,side,heading:Math.atan2(forward.x,forward.z),range:span});
    const reachable=from.clone().addScaledVector(forward,Math.min(span,skill.range));
    if(skill.kind==='line'){
      const reach=rayLimit(from,forward,skill.range);
      plan.to=from.clone().addScaledVector(forward,reach);
      if(reach<skill.min){plan.issue='前方被挡住，换个方向';return plan;}
      const lane=[];
      for(const bot of actors){
        if(!bot.hp||Math.abs(bot.actor.position.y-from.y)>1.05)continue;
        const offset=bot.actor.position.clone().sub(from),along=offset.dot(forward);
        if(along>=skill.min&&along<=reach&&Math.abs(offset.dot(side))<=skill.width/2&&
          clear(from,bot.actor.position))lane.push({bot,along});
      }
      lane.sort((a,b)=>a.along-b.along);
      plan.primary=lane[0]?.bot;
      if(skill.cap===1&&plan.primary)plan.to=plan.primary.actor.position.clone();
      if(skill.id==='sword')plan.returnRoute=returningBladeGroundRoute(from,plan.to,forward,side);
      plan.rear=skill.cap===1?null:lane[1]?.bot;
      if(plan.primary)plan.events.push({at:skill.contact,target:plan.primary,damage:skill.damage[0]});
      if(plan.rear)plan.events.push({at:skill.contact+flareFollowDelay,target:plan.rear,damage:skill.follow});
      return plan;
    }
    if(skill.kind==='area'){
      plan.to=reachable;
      reachable.y=station.ground?.(reachable.x,reachable.z,from.y+.45)??from.y;
      if(station.isPlayable&&!station.isPlayable(reachable.x,reachable.z)){
        plan.issue='落点不在平台上';return plan;
      }
      if(span<skill.min){plan.issue='落点离角色太近';return plan;}
      if(!clear(from,reachable)){plan.issue='落点被遮挡';return plan;}
      if(skill.id==='thunder')plan.strikes=thunderStrikePoints(reachable,forward,side);
      for(const bot of actors){
        const offset=distance(reachable,bot.actor.position);
        if(!bot.hp||Math.abs(bot.actor.position.y-reachable.y)>1.05||offset>skill.radius||!clear(reachable,bot.actor.position))continue;
        const pulse=plan.strikes?.reduce((closest,strike)=>
          distance(strike.at,bot.actor.position)<distance(closest.at,bot.actor.position)?strike:closest);
        plan.events.push({at:skill.contact+(pulse?.delay??0),target:bot,
          damage:offset<=.85?skill.damage[0]:skill.follow,recoil:true});
      }
      plan.events.sort((a,b)=>a.at-b.at);
      return plan;
    }
    plan.to=aim;
    if(allowEmptyDash&&!target){
      if(!clear(from,aim)){plan.issue='位移路线受阻，换个方向';return plan;}
      bakeTravel(plan);return plan;
    }
    if(!target?.hp||Math.abs(aim.y-from.y)>1.05){plan.issue='选一个可达目标';return plan;}
    if(span>skill.range){plan.issue='目标太远 · '+span.toFixed(1)+' 米，需 '+skill.range+' 米内';return plan;}
    if(span<skill.min){plan.issue='离目标太近 · 后退一步';return plan;}
    if(!clear(from,aim)){plan.issue='目标被遮挡';return plan;}
    plan.primary=target;
    bakeTravel(plan);
    const times=skill.id==='fist'?fistHitTimes:[skill.contact];
    plan.events=times.map((at,i)=>({at,target,damage:skill.damage[i]}));
    return plan;
  };
}

const teal=0x79ece4, gold=0xffd08a, red=0xff7477;
const TAU=Math.PI*2;

