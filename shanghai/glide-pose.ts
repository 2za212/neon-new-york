import {AnimationTargetId} from '@forgeax/engine/animation';
import type {EntityHandle,World} from '@forgeax/engine/ecs';
import {ChildOf,Transform} from '@forgeax/engine/scene';
import type {AnimationClip,AnimationTargetIdValue} from '@forgeax/engine/types';

type Q=[number,number,number,number];
type JointAngle=[hoverPitch:number,cruisePitch:number,hoverRoll?:number,cruiseRoll?:number];

// Angles are in the resident's fitted body axes, not the per-bone axes of the source rig.
const posture:Record<string,JointAngle>={
 spine_02:[.07,.18],spine_03:[.04,.09],
 neck_01:[-.12,-.36],head:[-.05,-.25],
 upperarm_l:[.31,.79,.25,.16],upperarm_r:[.34,.85,-.25,-.16],
 lowerarm_l:[-.46,-.16],lowerarm_r:[-.41,-.11],
 thigh_l:[.13,.32,.05,.04],thigh_r:[.19,.39,-.06,-.06],
 calf_l:[.25,.43],calf_r:[.34,.52],foot_l:[.08,.23],foot_r:[.11,.26]
};
function multiply([x,y,z,w]:Q,[a,b,c,d]:Q):Q{
 return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
}
function inverse([x,y,z,w]:Q):Q{return [-x,-y,-z,w];}
function rotation(pitch:number,roll=0):Q{
 const sx=Math.sin(pitch/2),cx=Math.cos(pitch/2),sz=Math.sin(roll/2),cz=Math.cos(roll/2);
 return [sx*cz,-sx*sz,cx*sz,cx*cz];
}

export function glidePose(world:World,reference:AnimationClip,joints:ReadonlyMap<string,EntityHandle>):AnimationClip{
 const channels=reference.channels.flatMap(channel=>{
  if(channel.property==='property')return [];
  const {input,output,interpolation}=channel.sampler;
  if(!(output instanceof Float32Array))return [];
  const factor=interpolation==='CUBICSPLINE'?3:1;
  const size=output.length/(input.length*factor);
  const first=output.slice(factor===3?size:0,factor===3?size*2:size);
  return [{...channel,sampler:{input:new Float32Array([0]),output:first,interpolation:'STEP' as const}}];
 });
 const rotations=new Map(channels.filter(c=>c.property==='rotation').map(c=>[c.targetId,c]));
 const basis=new Map<EntityHandle,Q>();
 function orientation(joint:EntityHandle):Q{
  const cached=basis.get(joint);if(cached)return cached;
  const target=world.get(joint,AnimationTargetId);
  const reference=target.ok?rotations.get(target.value.value as AnimationTargetIdValue):undefined;
  const q=reference?.sampler.output??world.get(joint,Transform).unwrap().quat;
  const local=Array.from(q) as Q;
  const edge=world.get(joint,ChildOf);
  const result=edge.ok?multiply(orientation(edge.value.parent as EntityHandle),local):local;
  basis.set(joint,result);
  return result;
 }
 const edits=new Map(Array.from(Object.entries(posture),([name,angles])=>{
  const joint=joints.get(name);
  if(joint===undefined)throw Error('Glide pose needs joint '+name);
  const target=world.get(joint,AnimationTargetId).unwrap().value;
  return [target,{angles,basis:orientation(joint)}] as const;
 }));
 return {kind:'animation-clip',duration:1,channels:channels.map(channel=>{
  const edit=edits.get(channel.targetId);
  if(!edit||channel.property!=='rotation')return channel;
  const [hover,cruise,hoverRoll,cruiseRoll]=edit.angles;
  const q=Array.from(channel.sampler.output) as Q;
  const rotate=(pitch:number,roll?:number)=>multiply(q,multiply(inverse(edit.basis),multiply(rotation(pitch,roll),edit.basis)));
  return {...channel,sampler:{
   input:new Float32Array([0,1]),
   output:new Float32Array([...rotate(hover,hoverRoll),...rotate(cruise,cruiseRoll)]),
   interpolation:'LINEAR' as const
  }};
 })};
}
