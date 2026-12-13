import {MathUtils} from 'three';

const ease=(a,b,t)=>MathUtils.smoothstep(t,a,b);
const pulse=(t,rise,end)=>ease(0,rise,t)*(1-ease(rise,end,t));

// Use the encounter clock, not clip progress. The blood tide can speed up
// during shelter and a spark can hit at any point in the closing gesture.
export function riteMotion(s,returnAt){
  const c=s.clasp,t=s.bloodTide;
  if(c){
    const broken=c.stage==='broken',time=broken?c.age:c.pulseAge??-1;
    const spark=c.sparks?.find(spark=>spark.key===c.lastKey);
    const side=Math.sign(spark?.from?.x??0)||(c.landed%2===1?1:-1);
    const shock=pulse(time,.115,.57);
    const echo=pulse(time-.048,.15,.71);
    const split=broken?ease(0,.218,time):0;
    const slump=broken?ease(.24,.89,time):0;
    const recover=broken?ease(.69,.99,c.progress):0;
    const hold=1-recover;
    const extend=ease(.07,.235,c.closure);
    const press=ease(.235,1,c.closure);
    const engage=c.stage==='closing'?ease(0,.067,c.closure):1;
    const separation=MathUtils.lerp(19*extend*(1-press),24,split);
    return {
      kind:'clasp',shock,echo,side,split,separation,engage:engage*hold,
      ik:engage*(1-slump),drop:slump*hold,release:press,
      pitch:(.11*engage+.13*press-.40*shock-.26*split+.57*slump)*hold,
      bank:side*(-.14*echo+.16*slump*hold),
      nod:(.08*press-.23*echo+.20*slump)*hold,
      advance:(2.7*press-2.8*shock-1.2*split+3*slump)*hold,
      heave:(.65*extend-1.5*press+1.3*echo-2.6*slump)*hold,
    };
  }
  const exposed=s.phase==='exposed'&&s.opening?.reason==='bloodTide';
  if(!t&&!exposed)return null;
  const rising=t?.stage==='rising';
  const rise=rising?t.progress:1;
  const release=rising?0:t?.stage==='breaking'?ease(.13,.90,t.progress):1;
  const scoop=ease(0,.19,rise),lift=ease(.18,.94,rise);
  const cock=ease(.5,1,t?.hold??0);
  // A late shot may land after the wave object has already retired.
  // Carry the same recoil through the opening instead of skipping the hit.
  const age=t?(t.returnImpactAge??-1):Number.isFinite(returnAt)?s.time-returnAt:1;
  const shock=pulse(age,.145,.66);
  const stagger=ease(.06,.73,age);
  const recover=exposed?ease(.64,.99,s.progress):0;
  const drop=stagger*(1-recover);
  const pull=(1-release)*lift;
  const intent=(1-stagger)*scoop;
  return {
    kind:'bloodTide',shock,drop,lift,release,intent,
    engage:scoop*(1-recover),
    pitch:(.23-.44*lift+.64*release-.10*pull*cock)*intent-.31*shock+.37*drop,
    bank:(-.12*pull+.10*release)*intent+.21*shock-.24*drop,
    nod:(.13-.23*pull+.14*release)*intent-.26*shock+.23*drop,
    advance:(1.35-2.7*lift+4.6*release)*intent-4.7*shock+1.9*drop,
    heave:(-1.49+3.26*lift-3.66*release)*intent+1.64*shock-2.63*drop,
  };
}
