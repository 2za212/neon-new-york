import {Vector3,MathUtils} from './spatial.js';
const vector=()=>new Vector3(),ease=MathUtils.smoothstep,show=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));const phase=show;
export const riftTiming={push:.379,contact:.584,release:.632,landing:.804};

export function placeRiftStep(out,from,forward,side,range,t) {
  const {push,contact,release,landing}=riftTiming;
  const weight=phase(t,.105,.329,push,.435);
  const drive=ease(t,push,contact);
  const pass=ease(t,release,landing);
  out.copy(from).addScaledVector(forward,-.162*weight+(range-.50)*drive+1.51*pass);
  out.addScaledVector(side,-.096*weight+.72*drive+.63*pass+.09*Math.sin(Math.PI*pass));
  out.y-=.061*weight+.038*phase(t,landing-.027,landing+.031,landing+.103,landing+.23);
  return out;
}

export const attackSpecs = {
  rift:{title:'折界·瞬斩',role:'skill-2',duration:.94,contact:riftTiming.contact,loop:2.35,still:.67},
  flare:{title:'离火·贯星',role:'skill-1',duration:1.31,contact:.78,loop:2.56,still:.87},
  fist:{title:'玄流·三叩',role:'dodge-forward',duration:.45,contact:1.22,loop:2.60,still:1.32},
  gravity:{title:'坠岳·磁狱',role:'skill-3',duration:1.76,contact:1.16,loop:2.93,still:1.29},
};
export const flareFollowDelay=.084;export const fistHitTimes=[.60,.89,attackSpecs.fist.contact];
export function sampleAttackMotion(position,skill,from,forward,side,range,t) {
  position.copy(from);
  if(skill==='rift')return placeRiftStep(position,from,forward,side,range,t);
  if(skill==='fist'){
    position.addScaledVector(forward,(range-1.19)*ease(t,.09,.49)+.18*ease(t,1.04,1.25));
    position.addScaledVector(side,.15*show(t,.45,.60,.68,.82)-.20*show(t,.736,.89,.96,1.073)
      +.11*show(t,1.06,1.23,1.31,1.47));
    position.y-=.029*show(t,.75,.88,.92,1.04)+.034*show(t,1.035,1.18,1.23,1.36);
  }
  return position;
}

const bladeScale = 1.09;
const departSide=2.14,sweepSide=2.40,sweepLead=.42;
const tipLength = 1.08546066 * bladeScale;
function cubic(out, a, b, c, d, t) {
  const k = 1 - t;
  return out.copy(a).multiplyScalar(k*k*k).addScaledVector(b,3*k*k*t)
    .addScaledVector(c,3*k*t*t).addScaledVector(d,t*t*t);
}

export function returningBladeGroundRoute(from,to,forward,side){
  const receive=from.clone().addScaledVector(forward,.42);
  const depart=to.clone().addScaledVector(forward,-tipLength*.72).addScaledVector(side,departSide);
  const sweep=receive.clone().addScaledVector(side,sweepSide).addScaledVector(forward,sweepLead);
  return Array.from({length:21},(_,i)=>cubic(vector(),to,depart,sweep,receive,i/20));
}

const strikeNodes=[
  {across:-1.55,along:.90,delay:-.146},
  {across:1.86,along:-.66,delay:-.076},
  {across:.35,along:2.34,delay:.079},
];

export function thunderStrikePoints(ground,forward,side){
  return [{at:ground,delay:0},...strikeNodes.map(({across,along,delay})=>({
    at:ground.clone().addScaledVector(side,across).addScaledVector(forward,along),delay,
  }))];
}

export const legacySkillSpecs=[
  {id:'palm',title:'截流掌',kind:'line',hold:true,subtitle:'推浪冲击',role:'punch',
    range:5.2,min:.66,width:1.54,cap:1,damage:[36],strike:.43,defaultDuration:.83,tail:.83},
  {id:'sword',title:'御剑·回鞘',kind:'line',hold:true,subtitle:'飞剑往返',role:'skill-2',
    range:7.3,min:1.35,width:1.08,cap:1,damage:[51],strike:.57,defaultDuration:1.55,tail:1.02},
  {id:'thunder',title:'引雷·镇脉',kind:'area',hold:true,subtitle:'四重落雷',role:'skill-3',
    range:7.4,min:1.1,radius:2.8,damage:[60],follow:35,strike:.67,defaultDuration:1.92,tail:1.28},
];

const start=.08;
export function timeLegacySkills(avatar){
  return legacySkillSpecs.map(spec=>{
    const clip=avatar.getActionDuration(spec.role)||spec.defaultDuration;
    const duration=spec.id==='thunder'?Math.min(clip,1.92):clip;
    const contact=start+duration*spec.strike;
    const sustain=spec.id==='sword'?.90:spec.id==='palm'?.42:.33;
    const recover=Math.max(start+duration,contact+sustain);
    return {...spec,duration,contact,recover,loop:Math.max(recover+.24,contact+spec.tail)+.15};
  });
}

