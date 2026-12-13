import {MathUtils} from 'three';

// These beats belong to the fight's advancing clock. Loading, a menu or a
// cold renderer may hold any pose for several real seconds.
export const arrivalDuration=3.8,rematchDuration=1.6;
const taut=.54,awaken=.732;
const ease=(a,b,p)=>MathUtils.smoothstep(p,a,b);

export function sealedEntry(p,quiet=false){
  const rise=ease(.075,taut,p);
  const restraint=ease(.26,taut,p)*(1-ease(taut,.666,p));
  const caught=ease(taut,.599,p)*(1-ease(.599,.734,p));
  const settle=ease(.689,.977,p);
  const wake=ease(awaken-.02,awaken+.062,p);
  const ignition=wake*(1-ease(.8,.992,p));
  const lean=1-settle;
  const response=quiet?0:1;
  return {
    form:ease(0,.495,p),
    advance:rise+response*(.56*restraint-.33*caught),
    height:-16.8*(1-rise)+response*(2.67*restraint-2.03*caught),
    pitch:.196*lean+response*(.12*restraint-.201*caught),
    bank:(-.09+.104*rise)*lean+.054*caught*response,
    bow:.106+.26*(1-ease(.6,.824,p))+response*(.078*caught-.21*ignition),
    // The sleeves try to prise apart. The elbows are checked first and
    // the free ends continue through the arc for a few more frames.
    body:lean,spread:ease(.195,.55,p)*(1-ease(.551,.78,p)),
    drag:ease(.236,.58,p)*(1-ease(.58,.81,p)),
    eyes:wake+ignition*(quiet?.26:1.53),
    heart:.18+.82*ease(.19,.54,p)+(1.6*restraint+.73*ignition)*response,
    light:.45*restraint+.54*ignition,
    // Draw back to show the moorings, then let the gaze fill the frame.
    wide:response*ease(.05,.41,p)*(1-ease(.6,.93,p)),
    close:response*ignition,
  };
}

const beats=[[.091,'sealDepth',.8],[.376,'chainRasp',.62],[taut,'chainCatch',.98],[awaken,'sealAwake',.86]];
export function soundArrival(previous,state,audio){
  if(state.phase!=='forming'||state.progress<=previous)return;
  for(const [at,kind,strength] of beats){
    if(at>previous&&at<=state.progress)audio?.play?.({kind,strength});
  }
}
export function chainImpact(state){
  const t=state.elapsed-taut*state.duration;
  return t<0||t>.38?0:.026*Math.cos(36*t)*Math.exp(-9*t);
}
