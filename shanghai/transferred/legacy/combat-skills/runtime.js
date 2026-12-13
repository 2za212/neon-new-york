import * as T from 'three';
import {attackSpecs,createAttackVariant} from './attack-variations.js';
import {legacySkillSpecs,timeLegacySkills,createLegacyVariant} from './legacy-skills.js';
import {createAimGuide,createCastPlanner} from './targeting.js';
import {prepareReturningBlade} from './returning-blade.js';
import {placeRiftStep,riftTiming} from './rift-strike.js';

const martial=[
  {id:'rift',kind:'dash',range:5.3,min:1.05,recover:1.13,damage:[42]},
  {id:'flare',kind:'line',hold:true,range:8,min:.65,width:1.26,recover:1.31,damage:[37],follow:24},
  {id:'fist',kind:'dash',range:4.05,min:.65,recover:1.53,damage:[12,15,28]},
  {id:'gravity',kind:'area',hold:true,range:6.6,min:1.1,recover:1.87,damage:[46],follow:25,radius:2.45},
].map(skill=>({...attackSpecs[skill.id],...skill}));

const up=new T.Vector3(0,1,0);
// Movement, clip playback, hit events and effects all sample the same authored clock.
const defaultCastRate=1.22;
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const riftSpec=martial.find(skill=>skill.id==='rift');
export function riftCandidate(target,from,yaw){
  if(!target.hp||target.counterable)return false;
  const point=target.actor.position;
  const x=point.x-from.x,z=point.z-from.z,d=Math.hypot(x,z);
  return Math.abs(point.y-from.y)<=1.05&&d>=riftSpec.min&&d<=riftSpec.range&&
    -x*Math.sin(yaw)-z*Math.cos(yaw)>.34*d;
}
export const skillBindings=[...martial,...legacySkillSpecs].map(({id,title,hold})=>({id,title,hold}));

export function prepareMysticAssets(renderer){
  const assets={blade:null,bladeFailed:false};
  prepareReturningBlade(renderer).then(blade=>{assets.blade=blade;},error=>{
    assets.bladeFailed=true;
    console.error('[NYC] Unable to load the returning blade',error);
  });
  return assets;
}

export function createMysticSkills({world,scene,motor,avatar,renderer,camera,assets,enemy,enemies=enemy?[enemy]:[],hit,feedback,islandSpirit,quickTarget,onThunder,castRate=defaultCastRate}){
  const skills=new Map([...martial,...timeLegacySkills(avatar)].map(skill=>[skill.id,skill]));
  const planCast=createCastPlanner(world,world.spawn,avatar.walkingSpeed,enemies);
  const drawAim=createAimGuide(scene);
  const empty=new T.Group();
  empty.add(new T.Group());
  const ray=new T.Raycaster(),screenCenter=new T.Vector2(0,-.10),floor=new T.Plane(up,0);
  const ground=new T.Vector3(),headingVector=new T.Vector3(),step=new T.Vector3();
  const handPoint=new T.Vector3(),bonePoint=new T.Vector3();
  const hands=[];
  avatar.group.traverse(node=>{if(node.isBone&&/^hand_[lr]$/.test(node.name))hands.push(node);});
  const right=hands.find(node=>node.name==='hand_r');
  let aimSkill=null,cast=null,last=null;

  // The body is off the island. Commit an on-ground step in the original
  // rift animation, then send the cut from the live hand to the exposed core.
  function pursuit(skill,yaw){
    if(skill.id!=='rift')return null;
    const spirit=islandSpirit?.();
    const state=spirit?.getState?.();
    if(!state?.opening||state.opening.remaining<.4||state.opening.spent)return null;
    const from=motor.position.clone();
    const rite=['clasp','bloodTide','ember'].includes(state.opening.reason);
    const heading=rite?Math.atan2(state.origin.x-from.x,state.origin.z-from.z):yaw+Math.PI;
    if(!spirit.aimedAtHeart('rift',from,heading))return null;
    const forward=new T.Vector3(Math.sin(heading),0,Math.cos(heading));
    const side=new T.Vector3(-forward.z,0,forward.x);
    const to=new T.Vector3().copy(state.origin);
    const moveAt=(time,out)=>placeRiftStep(out,from,forward,side,2.35,time);
    const landing=moveAt(riftTiming.landing,new T.Vector3());
    const clear=(!world.isPlayable||world.isPlayable(landing.x,landing.z,.65));
    return {skill,from,to,heading,forward,side,events:[],pursuit:true,
      moveAt:clear?moveAt:undefined,landing:clear?landing:from};
  }

  // The quick seal follows the same target as the HUD. A heart cast
  // does not require a spare patch of floor beyond the island edge.
  function quickThunder(skill,yaw){
    const aim=quickTarget?.('thunder',yaw);
    if(!aim)return null;
    const from=motor.position.clone(),{heading,point,target}=aim;
    const forward=new T.Vector3(Math.sin(heading),0,Math.cos(heading));
    if(target){
      const gap=horizontal(from,point);
      if(gap<skill.min)return planCast(skill,from,null,ground.copy(from).addScaledVector(forward,skill.min+.03));
      return planCast(skill,from,target);
    }
    if(!islandSpirit?.()?.aimedAtHeart(skill.id,from,heading))return null;
    return {skill,from,heading,forward,side:new T.Vector3(-forward.z,0,forward.x),
      to:new T.Vector3().copy(point),events:[],heart:true};
  }

  function makePlan(skill,yaw,aimed){
    const from=motor.position;
    const direction=headingVector.set(-Math.sin(yaw),0,-Math.cos(yaw));
    if(aimed){
      camera.updateMatrixWorld();
      ray.setFromCamera(screenCenter,camera);
      if(skill.kind==='line'){
        direction.copy(ray.ray.direction).setY(0).normalize();
        return planCast(skill,from,null,null,direction);
      }
      floor.constant=-from.y;
      const point=ray.ray.intersectPlane(floor,ground);
      if(point&&point.distanceTo(camera.position)<=36)return planCast(skill,from,null,point);
      return planCast(skill,from,null,ground.copy(from).addScaledVector(direction,skill.range));
    }
    const candidates=enemies.filter(target=>{
      if(skill.id==='rift'&&islandSpirit?.())return riftCandidate(target,from,yaw);
      if(!target.hp)return false;
      const offset=step.subVectors(target.actor.position,from).setY(0),distance=offset.length();
      return distance>=skill.min&&distance<=skill.range&&offset.dot(direction)>.34*distance;
    }).sort((a,b)=>horizontal(a.actor.position,from)-horizontal(b.actor.position,from));
    for(const target of candidates){
      const targetPlan=planCast(skill,from,target);
      if(!targetPlan.issue&&targetPlan.events.length)return targetPlan;
    }
    if(skill.kind==='dash')return null;
    if(skill.kind==='line')return planCast(skill,from,null,null,direction);
    for(const range of [3.1,2.35,1.55]){
      const p=planCast(skill,from,null,ground.copy(from).addScaledVector(direction,range));
      if(!p.issue)return p;
    }
    return null;
  }

  function stop(){
    if(cast?.locked)avatar.clearAction();
    cast?.variant.dispose();
    cast=null;aimSkill=null;drawAim(null);
  }

  function start(request,yaw){
    if(cast?.locked)return;
    const skill=skills.get(request.id);
    if(!skill)return;
    if(skill.id==='sword'&&!assets.blade){
      feedback(assets.bladeFailed?'飞剑资源读取失败':'飞剑正在载入');return;
    }
    const thunder=skill.id==='thunder'&&!request.aimed?quickThunder(skill,yaw):null;
    const plan=thunder??pursuit(skill,yaw)??makePlan(skill,yaw,request.aimed);
    if(!plan?.to||plan.issue||!plan.forward){
      if(skill.id==='rift'&&islandSpirit?.()){
        feedback(islandSpirit().getState().opening?'面向法相胸口追击':'瞬斩需近敌，或等法相露出破绽');
        return;
      }
      feedback(plan?.issue||(skill.kind==='dash'?'前方没有可突进的目标':'没有可用落点'));
      return;
    }
    stop();
    const {from,to,forward,side,heading,primary,rear}=plan;
    // Quick-cast the four descending strokes into the heart only when
    // the ground plan has no local victim. Holding the key keeps manual aim.
    const heart=plan.pursuit||plan.heart||skill.id==='thunder'&&!request.aimed&&!plan.events.some(e=>!e.target.counterable)
      &&islandSpirit?.()?.aimedAtHeart(skill.id,from,heading);
    const target=primary?.actor??empty;
    if(target===empty){
      empty.position.copy(to);
      empty.rotation.y=heading+Math.PI;
      empty.updateMatrixWorld(true);
    }
    const beamEnd=skill.kind==='line'?to.clone().addScaledVector(up,1.13):undefined;
    const impact=skill.kind==='line'?target.position.clone():to;
    const variant=!plan.pursuit&&Object.hasOwn(attackSpecs,skill.id)?
      createAttackVariant(skill.id,scene,{from,to:impact,forward,side,target,
        secondaryTarget:rear?.actor??null,beamEnd,reactTarget:false}):
      createLegacyVariant(scene,renderer,assets.blade,plan,target,heart);
    const rate=thunder?Math.max(castRate,skill.contact/.52):castRate;
    cast={skill,plan,variant,heart,rate,elapsed:0,heading,locked:true,frame:0,clip:null,
      struck:false,indicator:request.aimed||heart?null:{...plan,brief:true},
      events:heart?[]:plan.events.map(event=>({...event})),hits:[]};
    feedback('施放 '+skill.title);
  }

  function beforeMove(dt,input,impulse,yaw,allowed){
    aimSkill=allowed&&!cast?.locked?skills.get(input.skillAim)??null:null;
    if(allowed&&impulse.mystic)start(impulse.mystic,yaw);
    if(!cast?.locked)return null;
    const {plan,skill}=cast;
    const elapsed=cast.elapsed+dt*cast.rate;
    const travel=plan.moveAt?.(elapsed,step)??motor.position;
    if(skill.id==='rift'&&!plan.pursuit&&elapsed>riftTiming.landing-.03){
      const toward=Math.atan2(plan.to.x-travel.x,plan.to.z-travel.z)-plan.heading;
      cast.heading=plan.heading+Math.atan2(Math.sin(toward),Math.cos(toward))*
        T.MathUtils.smoothstep(elapsed,riftTiming.landing-.03,1.135);
    }
    return {actionMove:{x:travel.x-motor.position.x,z:travel.z-motor.position.z,heading:cast.heading}};
  }

  function inContact(a,event){
    const {skill,plan}=a,position=event.target.actor.position;
    const radius=event.target.hitRadius??0;
    if(!event.target.hp||Math.abs(position.y-plan.from.y)>1.05)return false;
    if(skill.kind==='dash')return horizontal(position,motor.position)<1.76+radius;
    if(skill.kind==='area')return horizontal(position,plan.to)<=skill.radius+.05+radius;
    const offset=step.subVectors(position,plan.from);
    const along=offset.dot(plan.forward);
    return along>=skill.min-.12-radius&&along<=horizontal(plan.from,plan.to)+.35+radius&&
      Math.abs(offset.dot(plan.side))<=skill.width/2+.05+radius;
  }

  function update(dt,canAdvance){
    if(!cast||!canAdvance)return;
    const a=cast;
    const elapsed=a.elapsed+=dt*a.rate;
    if(a.heart&&!a.released&&elapsed>=a.skill.contact){
      a.released=true;
      a.struck=!!islandSpirit?.()?.releaseArt(a.skill.id,handPoint,a.heading);
      if(a.plan.pursuit&&!a.struck)feedback('破绽已合');
    }
    if(a.skill.id==='thunder'&&!a.charged&&elapsed>=a.skill.contact&&(!a.heart||a.struck)){
      a.charged=true;
      onThunder?.();
    }
    while(a.frame<a.events.length&&a.events[a.frame].at<=elapsed){
      const event=a.events[a.frame++];
      if(!inContact(a,event))continue;
      const accepted=hit(event.damage,event.target,{skill:a.skill.id,lightning:a.skill.id==='thunder',source:planOrigin(a),heading:a.heading});
      if(accepted===false)continue;
      a.struck=true;
      a.hits.push(event.damage);
    }
    if(a.locked&&elapsed>=a.skill.recover){
      a.locked=false;
      avatar.clearAction();
    }
    if(a.locked){
      const clip=a.variant.animation(elapsed);
      if(a.clip!==clip.start&&elapsed>=clip.start){
        avatar.playAction(clip.role,{duration:clip.duration/a.rate,hold:true});
        a.clip=clip.start;
      }
    }
    if(elapsed>=a.skill.loop-.15){
      last={id:a.skill.id,hits:a.hits,landing:motor.position.toArray()};
      a.variant.dispose();cast=null;
    }
  }

  function planOrigin(a){return a.plan.from.clone();}

  function afterAvatar(yaw,allowed){
    if(!allowed){drawAim(null);return;}
    if(aimSkill&&!cast?.locked){
      drawAim(makePlan(aimSkill,yaw,true));
    }else if(cast?.indicator&&cast.elapsed<.31){
      drawAim(cast.indicator,1-T.MathUtils.smoothstep(cast.elapsed,.16,.31));
    }else drawAim(null);
    if(!cast)return;
    const a=cast;
    if(a.locked){
      avatar.group.updateMatrixWorld(true);
      handPoint.copy(avatar.group.position).addScaledVector(a.plan.forward,.39).addScaledVector(up,1.11);
      let distance=-Infinity;
      for(const hand of a.skill.id==='rift'&&right?[right]:hands){
        hand.getWorldPosition(bonePoint);
        const reach=bonePoint.dot(a.plan.forward);
        const height=bonePoint.y-motor.position.y;
        if(reach<=distance||height<.40||height>1.91)continue;
        distance=reach;handPoint.copy(bonePoint);
      }
    }
    if(a.heart)return;
    const hitPoint=a.skill.kind==='area'||(a.elapsed<a.skill.contact&&a.events.length>0)||a.struck;
    a.variant.play(a.elapsed,handPoint,hitPoint,camera);
    a.variant.captureBackdrop?.(camera);
  }

  return {beforeMove,update,afterAvatar,stop,
    get canRecover(){
      if(!cast?.locked)return false;
      if(cast.heart)return cast.released&&cast.elapsed>=(cast.plan.pursuit?riftTiming.landing:cast.skill.contact+.09);
      return cast.skill.id==='thunder'&&cast.frame===cast.events.length&&cast.elapsed>=cast.skill.contact+.09;
    },
    get aiming(){return aimSkill?.id??null;},
    get presentation(){
      if(!cast?.locked)return null;
      const {skill,elapsed,heading,rate}=cast;
      return {role:skill.id,heading,age:elapsed/rate,duration:skill.recover/rate,
        contact:skill.contact/rate,heart:cast.heart};
    },
    get action(){return cast?.locked?cast.skill.id:null;},
    get heading(){return cast?.heading??null;},
    get state(){return {id:cast?.skill.id??null,aiming:aimSkill?.id??null,
      hits:cast?.hits.slice()??null,planned:cast?.plan.landing?.toArray()??null,last};},
  };
}
