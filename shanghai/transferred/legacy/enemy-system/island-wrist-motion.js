import {MathUtils} from 'three';

const ease=(a,b,t)=>MathUtils.smoothstep(t,a,b);

// Follows the fight clock, including the early exit when the lock is broken.
// The initial seal fall shares the active phase with several later actions.
// Never restart that fall just because the active timer rolled over.
export function wristMotion(w){
  if(!w||w.stage==='trace')return null;
  const {stage,progress:t,age}=w;
  const bound=stage==='bound',coil=stage==='windup',arc=stage==='sweep';
  const returning=stage==='recover',withdraw=returning?ease(.025,.91,t):0;
  const side=w.sweep?Math.sign(w.sweep.to.x-w.sweep.from.x)||1:1;
  // Leave the first quarter to the broken seal. The forearm drops back
  // onto its heel before the fingers catch, then the shoulder can load.
  const recoil=coil?ease(0,.085,t)*(1-ease(.105,.245,t)):0;
  const loaded=coil?ease(.29,.88,t):arc?1-ease(0,.57,t):0;
  // The shoulder starts the swing before the fist, then settles for the
  // first part of recovery. A planted hand carries a slight load transfer.
  const follow=coil?.12*ease(.81,1,t):arc?.12+.88*ease(0,.79,t):
    returning&&w.broken?1-ease(.065,.83,t):0;
  const press=bound?Math.sin(Math.min(1,age/.39)*Math.PI):0;
  const clench=coil?ease(.265,.81,t):arc?1:returning&&w.broken?1-ease(.29,.89,t):0;
  // Sleeve follows the elbow up over the planted fist on the through-swing.
  const lift=coil?.23*ease(.69,1,t):arc?.23+.77*ease(.08,.85,t):
    returning&&w.broken?1-ease(.18,.89,t):0;
  const drag=arc?Math.sin(Math.PI*t)**2:returning&&w.broken?-.33*Math.sin(Math.PI*ease(0,.57,t)):0;
  return {bound,coil,arc,returning,withdraw,side,loaded,recoil,follow,press,clench,lift,drag};
}
