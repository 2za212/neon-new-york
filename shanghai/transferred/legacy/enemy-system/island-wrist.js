import * as T from 'three';
import {sweepTravel} from './island-sweep.js';

const fade=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const turn=Math.PI*2;

// The stationary binding seal and the incoming red palm have different
// centres. Only the inner seal takes a chain when the player baits a hit.
export function createWristRite({glow,show,box}){
  const shadow=glow('镇灵印 · 腕下投影','#06121c',4.2,2.76,undefined,true,true);
  const aura=glow('镇灵印 · 缚阵','#ffd37a',3.7,3.7,undefined,true);
  const at=new T.Vector3(),tip=new T.Vector3(),link=new T.Object3D();
  function reset(){shadow.visible=aura.visible=false;}

  function bind(w,reduced){
    const {rune,point,radius:r,progress:u}=w;
    const bound=w.stage==='bound',wet=w.wet;
    const light=wet?'ice':w.aligned?'sun':'amber';
    const metal=wet?'blue':w.aligned?'amber':'bronze';
    const power=w.stage==='windup'?1-fade(0,.27,w.age):1;
    if(power<=0)return;
    const x=rune.x,z=rune.z;
    show(aura,at.set(x,.054,z),power*(bound?.42:w.locked?.31:.12),wet?'#44ecff':w.aligned?'#ffae3d':'#e4953a');
    // Bronze inlay over a dark mortise. Eight pairs of broken divination
    // bars are consumed clockwise as the remaining bind time runs out.
    for(let i=0;i<48;i++){
      const a=i*turn/48,c=Math.cos(a),s=Math.sin(a);
      const px=x+r*c,pz=z+r*s;
      box('ink',px,.061,pz,.105*power,0,-a,0,.021,.202);
      box(i%6===0?light:metal,px,.082,pz,.044*power,0,-a,0,.023,.19);
      if(i%6!==0)continue;
      const active=!bound||i/48>=u-.06;
      const ink=active?light:'bronze';
      const shift=r*(bound||w.locked?.56:.52+.12*u);
      if(w.stage==='trace'&&w.locked&&w.aligned){
        // A raised notch at lock, held still until the palm drops.
        box('sun',px,.167,pz,.058*power,0,-a,0,.18,.058);
      }
      box(ink,x+shift*c,.091,z+shift*s,.056*power,0,-a,0,.035,.41);
      for(const side of [-1,1]){
        const h=shift+.117;
        box(active?metal:'ink',x+h*c-side*s*.13,.084,z+h*s+side*c*.13,.059*power,0,-a,0,.035,.17);
      }
      if(i%12===0){
        box(metal,px,.095,pz,.216*power,0,Math.PI/4,0,.051,.216*power);
        box(light,px,.131,pz,.105*power,0,Math.PI/4,0,.026,.105*power);
      }
    }
    if(!bound)return;
    // The pair of binding strokes climbs inwards from the ground seal.
    // A pulse travels to the impression while the centre remains exposed.
    const reach=fade(0,.155,w.age);
    const wave=reduced?.72:(w.age*1.24)%1;
    for(const side of [-1,1]){
      at.set(x+r*side,.11,z);
      for(let i=1;i<=12;i++){
        const t=reach*i/12;
        const arc=4*t*(1-t);
        tip.set(x+r*side+(point.x+side*.41-x-r*side)*t+side*.138*arc,
          .11+(point.y-.11)*t*t+.30*arc,z+(point.z-z)*t);
        const span=tip.distanceTo(at);
        if(span>.005){
          link.position.copy(at);link.lookAt(tip);
          const {x:rx,y:ry,z:rz}=link.rotation;
          at.lerp(tip,.5);
          const pulse=1-fade(.04,.21,Math.abs(t-wave));
          const size=.018+.014*arc+.013*pulse;
          box(pulse>.4||i===12?light:metal,at.x,at.y,at.z,size,rx,ry,rz,size*.81,span*(i%4?.99:.62));
          if(i%4===0)box(light,tip.x,tip.y,tip.z,.046+pulse*.033,rx,ry,rz+Math.PI/4,.046+pulse*.033,.044);
        }
        at.copy(tip);
      }
    }
  }

  function sweep(w,reduced){
    const {from,to,radius:r}=w.sweep;
    const angle=Math.atan2(to.x-from.x,to.z-from.z),c=Math.cos(angle),s=Math.sin(angle);
    const length=Math.hypot(to.x-from.x,to.z-from.z);
    const moving=w.stage==='sweep',recover=w.stage==='recover';
    const head=moving?sweepTravel(w.progress)*length:recover?length:0;
    // Sweep collision is a travelling disk. Both rails and both rounded
    // ends follow its radius. The warning recedes behind the passing fist.
    function stroke(ink,x,z,width,depth,y=.075,h=.026,turn=0){
      box(ink,from.x+c*x+s*z,y,from.z-s*x+c*z,width,0,angle+turn,0,h,depth);
    }
    if(!recover){
      for(const side of [-1,1]){
        const mid=(length+head)*.5;
        stroke('rift',side*r,mid,.167,length-head,.053);
        stroke('red',side*r,mid,.079,length-head);
        for(let i=0;i<16;i++){
          const a=(i+.5)*Math.PI/16;
          const x=Math.cos(a)*r,z=(side>0?length:head)+Math.sin(a)*side*r;
          stroke('rift',x,z,.161,r*.21,.053,.025,-side*a);
          stroke('red',x,z,.078,r*.20,.076,.025,-side*a);
        }
        for(let j=0;j<7;j++){
          const z=length*(j+.5)/7;
          if(z<head)continue;
          const pulse=!reduced&&Math.abs(z/length-(moving?head/length:w.progress))<.119;
          stroke(pulse?'sun':'ember',side*.21,z,.069,.63,.092,.038,-side*.82);
        }
        if(moving){
          for(let j=0;j<12;j++){
            const a=(j+.5)*Math.PI/24;
            stroke(j%3?'amber':'sun',side*Math.cos(a)*r,head+Math.sin(a)*r,.093,r*.14,.14,.16,-side*a);
          }
        }
      }
    }
    if(head<=0)return;
    // Trailing paired scrapes with displaced rock, never ahead of the hit.
    const keep=recover?1-fade(.26,.98,w.progress):1;
    for(let i=0;i<36;i++){
      const z=length*(i+.5)/36;
      if(z>head)break;
      const wave=Math.sin(i*23.6);
      const heave=reduced?0:Math.max(0,1-(head-z)/2.7);
      for(const side of [-1,1]){
        const x=side*(.74+wave*.135);
        stroke('rift',x,z,.23*keep,.42,.034,.024,wave*.38);
        stroke(heave>.61?'ember':'slate',x+side*(.17+.14*heave),z,
          (.16+.06*wave)*keep,.29,.058+.38*heave,.12*keep,wave*.32);
      }
    }
  }
  function draw(w,reduced){
    reset();
    if(!w)return;
    if(w.stage!=='trace'&&w.point){
      const weight=w.stage==='recover'?1-fade(0,.46,w.progress):1;
      show(shadow,at.set(w.point.x,.043,w.point.z),.89*weight);
    }
    if(w.rune&&['trace','bound','windup'].includes(w.stage))bind(w,reduced);
    if(w.sweep)sweep(w,reduced);
  }
  return {draw,reset};
}
