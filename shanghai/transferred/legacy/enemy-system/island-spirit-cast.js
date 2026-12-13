import * as T from 'three';
import {wristMotion} from './island-wrist-motion.js';

const tau=Math.PI*2;
const clamp=n=>Math.min(1,Math.max(0,n));
const fade=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const p=new T.Vector3(),v=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3();
const Y=new T.Vector3(0,1,0);

// The aperture of the palm opens towards +Z, so flexion about the local
// X axis brings a fingertip towards the viewer before turning it earthward.
// Joint lengths, widths and wrist offsets are in units of the damage radius.
const digits=[
  // base x/y/z, base width, three phalanges, fan, middle and tip curl
  [-.334,.055,.012, .202, .330,.225,.173, .297,.24,.18],
  [-.109,.096,-.016,.214, .369,.248,.186, .083, .20,.15],
  [ .117,.073,-.012,.204, .337,.225,.168,-.139,.34,.23],
  [ .314,.005,.006, .174, .258,.168,.145,-.396,.46,.31],
  [-.307,-.415,.078,.244, .348,.273,.204,1.19, .25,.27],
];
const handOrigin=new T.Vector3(),joint=new T.Vector3(),worldPiece=new T.Vector3();
const heelPoint=new T.Vector3();
const handFrame=new T.Quaternion(),partFrame=new T.Quaternion(),jointFrame=new T.Quaternion();
const localRotation=new T.Quaternion(),axes=new T.Euler();
const bevel=[-1,1];
const handFrameAt=(x,y,z,order='XYZ')=>localRotation.setFromEuler(axes.set(x,y,z,order));

// The same three peaks are cut into the raised palm and the grounded
// impression. The centre stroke is also the exact strike position.
export function mountain(stroke){
  stroke(0,0,.025,.259);
  stroke(0,.145,.044,.021);
  for(const sign of bevel){
    stroke(sign*.114,-.022,.021,.175);
    stroke(sign*.063,-.101,.12,.021);
    stroke(sign*.095,.063,.056,.018);
    stroke(sign*.064,.039,.016,.063);
    stroke(sign*.052,-.148,.079,.014);
    stroke(sign*.149,.137,.078,.014);
    stroke(sign*.181,.106,.014,.065);
  }
}

// Reach first, set the shoulder, then snap the wrist. The locked motion
// samples the same .22 seconds used for the strike and the ground shadow.
export function sealPose(s,m){
  const down=m.locked&&s.phase!=='windup';
  const fall=down?m.status==='impact'?1:clamp(s.elapsed/.22):0;
  const wind=down?1:clamp(s.progress);
  const sweep=fade(.29,.89,wind),brace=fade(.73,1,wind);
  const draw=1-fade(.18,.63,wind);
  const hold=1-fall,drop=fall*fall;
  const angle=.22+.29*sweep+.17*brace;
  return {
    // Let the apparition fill the sky. Only its last contact contracts
    // onto the etched seal, with the combat radius unchanged.
    fall,scale:1+(1.51+.19*brace)*(1-fade(.05,.97,fall)),
    x:(m.x??0)-(4.5-2.88*sweep+.11*brace)*hold,
    z:m.z-(12.7-7.16*sweep-.72*brace)*hold,
    y:.26+(4.84+2.9*draw+.45*Math.sin(sweep*Math.PI)+.18*brace)*(1-drop),
    yaw:(.55-.23*sweep)*hold,
    roll:(.43-.22*sweep+.06*brace)*hold,
    angle:angle+(Math.PI*.5-angle)*fall*(.63+.37*fall),
  };
}

function seal(s,sockets,marker,reduced,{box,glowAt,project},motion=null){
  const impact=!motion&&marker.status==='impact',age=impact?marker.progress*.57:0;
  const wind=marker.locked&&s.phase!=='windup'?1:clamp(s.progress);
  const gathering=motion?1-motion.withdraw:fade(.17,.61,wind);
  const density=gathering*(1-fade(0,.27,age));
  if(density<=.01)return;
  const pose=sealPose(s,marker);
  // The avatar keeps its own right hand. It projects the same mountain
  // seal over the warning, rather than stretching a limb across the island.
  const {fall,scale}=pose;
  const clench=motion?.clench??0;
  const unit=marker.radius*scale*(1+.28*(1-gathering))*(1-.124*clench);
  if(motion){
    const {side,press,loaded,recoil,follow,withdraw}=motion;
    pose.angle-=.29*recoil+.046*loaded+.66*clench+.41*withdraw-.005*press;
    pose.yaw+=side*(.79*clench+.39*follow-.34*loaded);
    pose.roll+=side*(.17*recoil-.034*loaded+.036*follow);
    handFrame.copy(handFrameAt(pose.angle,pose.yaw,pose.roll,'YXZ'));
    handOrigin.set(0,.819,.257).multiplyScalar(unit).applyQuaternion(handFrame).add(s.wrist.point);
    // On release the impression evaporates locally, including on a missed
    // break. Never pull a foreshortened fist through the intervening air.
    handOrigin.y+=withdraw*1.56+.16*clench*(1-withdraw);
    handOrigin.z-=withdraw*.55;
  }else{
    handOrigin.set(pose.x,pose.y+(1-gathering)*.93,pose.z);
    handFrame.copy(handFrameAt(pose.angle,pose.yaw,pose.roll,'YXZ'));
  }
  const broken=s.wristBroken||s.wrist?.broken;
  const wet=motion?.bound&&s.wrist.wet;
  const time=reduced?0:s.time??0;
  const heel=heelPoint.set(0,-.819,-.01).multiplyScalar(unit).applyQuaternion(handFrame).add(handOrigin);
  const lift=1-.82*clench;
  const echo=motion?.bound?.5+.5*Math.sin(time*2.6):0;
  const openSeal=!impact&&!motion;
  if(openSeal&&sockets.right){
    const origin=sockets.right;
    // A small echo on the true palm identifies the hand casting the spell.
    // A negative-space gap remains from here to the near impression.
    const pulse=gathering*(1-fade(.12,.63,fall));
    if(pulse>.01)mountain((x,y,w,h)=>box('sun',origin.x+x*5.3,origin.y+y*5.3,origin.z+.08,
      w*5.3*pulse,0,0,0,h*5.3*pulse,.1*pulse));
    glowAt(2,origin,'#ffd48c',2.92,(.14+.28*pulse)*gathering);
  }
  project?.(heel,unit,density,lift,wet,broken,time,motion,handFrame);
  // A few ribbons lift off the floor where the spell meets the seal.
  const curl=motion?.drag??0;
  for(let j=0;j<7;j++){
    const lateral=(j-3)*.073;
    const side=j%2?1:-1;
    const rise=.41+.06*Math.cos(j*7.4)+.16*(1-Math.abs(j-3)/3);
    const seed=j*2.39996;
    const span=unit*density;
    const run=rise*(.86+.12*Math.sin(time*2+seed)+.08*echo)*lift;
    for(let i=0;i<3;i++){
      const f=(i+.5)/3;
      const w=(.25-.13*f)*span;
      worldPiece.set(lateral*(1-.44*f)+.11*f*f*Math.sin(time+seed),-.038-i*.123,-.016*side)
        .multiplyScalar(span).applyQuaternion(handFrame).add(heel);
      worldPiece.y+=span*(run*f*f+.025);
      worldPiece.x+=span*f*f*(.09*Math.sin(2*time+j*.43)-curl*.22);
      box('wisp',worldPiece.x,worldPiece.y,worldPiece.z,w,0,side*.53,side*.22+.17*Math.sin(time+seed),
        (.37-.11*f+.03*side)*span,.01);
    }
    if(reduced||clench>.85)continue;
    for(let i=0;i<3;i++){
      const u=(.62*time+seed+i/3)%1;
      const spill=u*run;
      const fadeOut=(1-u)*(1-clench);
      const size=(.031+.018*Math.sin(seed+i*1.7))*span*fadeOut;
      const x=heel.x+span*(lateral+.084*Math.sin(seed+u*3.25)+.21*u*u);
      const y=heel.y+span*(.15+run*.81+spill*1.38);
      const z=heel.z-span*(.32+.082*side+.25*u);
      box('wisp',x,y,z,size,0,seed+u,0,size*(1.3+2*u),size);
    }
  }
  let serial=0;
  function relief(color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const index=serial++,seed=Math.sin(78.919*index+3);
    const open=fade(.153+.14*seed,.82+.18*seed,gathering);
    if(!open)return;
    worldPiece.set(x,y,z).applyQuaternion(jointFrame).add(joint);
    // Right palm facing the player. Mirror local carvings and their axes,
    // never the world marker, the wrist contact or the sweep path.
    worldPiece.x=-worldPiece.x;
    const u=worldPiece.x,v=worldPiece.y;
    worldPiece.multiplyScalar(unit).applyQuaternion(handFrame).add(handOrigin);
    partFrame.copy(jointFrame);
    if(rx||ry||rz)partFrame.multiply(handFrameAt(rx,ry,rz));
    partFrame.y*=-1;partFrame.z*=-1;
    partFrame.premultiply(handFrame);
    let gain=open;
    if(impact){
      // The heel plants first. A missed bind spreads out in separate
      // wisps. The stamp loses its light before the last vapour lifts.
      const t=Math.max(0,age-.034*(v+.72));
      const impulse=t*(2.45+1.52*seed);
      worldPiece.x+=u*unit*impulse;
      worldPiece.z+=v*unit*impulse;
      worldPiece.y=Math.max(.026,worldPiece.y+((1.5+1.74*seed)-9*t)*t);
      const flight=t*Math.min(1,12*t)*(reduced?.22:1);
      partFrame.multiply(handFrameAt(flight*seed*9,flight*(6-index%11),flight*seed*6));
      const vapor=color==='print'||color==='dew';
      gain*=1-fade(.025,vapor?.285+.036*seed:.13,t);
    }
    if(gain<.01)return;
    axes.setFromQuaternion(partFrame,'XYZ');
    const size=gain*unit;
    box(color,worldPiece.x,worldPiece.y,worldPiece.z,w*size,axes.x,axes.y,axes.z,h*size,d*size);
  }

  joint.set(0,0,0);jointFrame.identity();
  const plant=fade(.54,1,fall)*(1-clench);
  // Broad intersecting clouds in hand space. The transverse curls stay
  // visible when the palm turns edge-on and flattens over the island.
  const breath=.018*Math.sin(time*2.6);
  const reach=1-.23*clench;
  relief('print',0,-.252,-.038*plant,1.24*reach,.93*reach,.01);
  relief('print',0,-.56,.021,.86,.85,.01,.14);
  for(const sign of bevel){
    relief('print',sign*.255,-.189,breath,.625,.887*reach,.01,0,sign*.43,sign*.16);
    relief('print',sign*.239,-.275,-.035,.49,.96*reach,.01,0,sign*1.4,.024);
    relief('print',0,-.36+sign*.218,-.028,1.15*reach,.50,.01,1.51+sign*.27);
  }
  relief('print',0,-.701,0,.74,.475,.01,1.39);
  // The glowing strokes are a seal in the apparition, not a wrist plate.
  // Centre the middle stroke on the exact hit socket, in every orientation.
  joint.set(0,-.819,-.257);
  jointFrame.copy(handFrameAt(.81,0,0));
  if(!broken&&(motion||fall>.23)){
    const inlay=wet?'ice':'sun';
    mountain((x,y,w,h)=>{
      relief(wet?'blue':'amber',x,-y,.028,w+.009,h+.009,.04);
      relief(inlay,x,-y,0,w,h,.026);
    });
    for(const sign of bevel){
      relief(wet?'ice':'amber',sign*.191,.01,.017,.013,.205,.022);
      relief(wet?'ice':'amber',0,.187*sign,.022,.248,.012,.02);
      if(wet)relief('white',sign*.142,.139,.008,.043,.018,.017,0,0,-sign*.6);
    }
  }else if(broken){
    // A jagged gap in the stamp leaves a final hot seam.
    for(let i=0;i<5;i++){
      const x=-.061+i*.031+(i%2)*.032;
      relief('rift',x,-.144+i*.071,.021,.07,.096,.035,0,0,i%2?.56:-.56);
      relief(i===2?'sun':'ember',x,-.144+i*.071,-.004,.018,.077,.025,0,0,i%2?.56:-.56);
    }
  }
  joint.set(0,0,0);jointFrame.identity();
  // The sign on the open palm matches the caster. It disappears against
  // the floor when the back of the hand and the breakable rune turn up.
  if(fall<.98)mountain((x,y,w,h)=>relief('sun',x,-.26+y,.122,w,h,.015));

  // Finger bases fan independently, then close over the target. Each joint
  // inherits its parent's twist. Distal sections lag the heel during release.
  for(let finger=0;finger<digits.length;finger++){
    const [x,y,z,width,a,b,c,fan,bend,tip]=digits[finger];
    const thumb=finger===4;
    const unfurl=fade(.28+finger*.028,.73+finger*.026,wind);
    const pressure=fade(.69,1,wind)*(1-fade(.21,.98,fall));
    const curl=(1.45*(1-unfurl)+.47+.71*pressure)*(1-fade(.38,1,fall));
    joint.set(x,y,z);
    if(thumb){
      joint.x+=.16*clench;
      joint.y+=.17*clench;
      joint.z-=.093*plant;
    }
    // The back of the hand faces skyward on the ground. Fold the distal
    // joints back into the silhouette before the travelling disk launches.
    // Lift the back of the hand first, then close the tips toward the palm.
    const grip=clench*clench*(thumb?.81:1-.016*finger);
    const splay=(motion?.recoil??0)*.19;
    jointFrame.copy(handFrameAt(.065*curl+1.54*grip-.116*splay,thumb?-.38+.29*plant:.02,fan*(.78+.32*unfurl+splay-.61*grip),'ZXY'));
    for(let n=0;n<3;n++){
      const span=n===0?a:n===1?b:c;
      const w=width*(n===0?1:n===1?.89:.76);
      if(n>0){
        // Plant the distal pads on the island while keeping the knuckles
        // high. The opposed thumb untwists before taking the same load.
        const contact=plant*(thumb?.078:finger===0?.082:.117);
        jointFrame.multiply(handFrameAt((n===1?bend:tip)*curl+(n===1?1.65:1.08)*grip+contact,0,thumb?-.245:-.11*fan));
      }
      // Three overlapping sheets carry the same flowing field across
      // each bend. A cross-section fills the end-on view on impact.
      const spread=w*(1.75-.51*clench),length=span*(1.64-.54*clench);
      for(let plane=-1;plane<=1;plane++){
        relief('print',0,span*.5,0,spread,length,.01,0,plane*Math.PI/3);
      }
      relief('print',0,span*.59,0,spread*.93,spread*.85,.01,Math.PI*.5);
      if(n===2)relief('dew',0,span*1.044,.007,w*.59,w*.533,.012,Math.PI*.5);
      joint.add(worldPiece.set(0,span,0).applyQuaternion(jointFrame));
    }
  }
  if(motion?.bound){
    const pulse=.19+.06*Math.sin(s.wrist.age*5);
    glowAt(1,worldPiece.copy(s.wrist.point),wet?'#7cecff':'#ffe4a1',wet?1.35:1.02,pulse);
    if(sockets.right)glowAt(2,sockets.right,wet?'#8de3ec':'#ffce75',2.68,pulse*.7);
  }else if(!impact&&!motion){
    worldPiece.set(0,-.269,.175).multiplyScalar(unit).applyQuaternion(handFrame).add(handOrigin);
    glowAt(1,worldPiece,'#ffe1a9',unit*.89,(.17+.38*fall)*gathering);
  }
}

function pearl(s,o,sockets,reduced,fx){
  const {box,glowAt,sound,once}=fx;
  const coming=o.stage==='flying',out=o.stage==='returning';
  const age=-o.launchIn;
  if(!Number.isFinite(age))return;
  const ready=!coming&&!out;
  const beat=ready?fade(-.56,0,age):0;
  const counter=s.canCounter!==false&&s.targets.some(t=>t.key===o.key);
  const phase=o.index*2.4+s.time*(reduced?0:2.6);
  const start=o.from;
  v.subVectors(o.to,start).normalize();side.crossVectors(v,Y).normalize();up.crossVectors(side,v).normalize();
  const hot=counter||out?'sun':beat>.5?'amber':'mint';
  // The shell is built in the actual flight plane. It contracts to the
  // projectile radius after release. The centre remains visible to parry.
  const w=ready?(.35+1.06*fade(.04,.99,o.progress))*(o.stage==='ready'?1.45:1):out?.71:.66;
  const shell=ready?(o.stage==='forming'?o.progress:1):1;
  const position=(base,x,y,z)=>p.copy(base).addScaledVector(side,x).addScaledVector(up,y).addScaledVector(v,z);
  for(let j=0;j<16;j++){
    const a=phase+tau*j/16,cs=Math.cos(a),sn=Math.sin(a);
    const radius=w*((counter?.87:1.06)+.075*Math.sin(phase+j));
    const sz=w*shell*(j%4===0?.37:.225);
    position(o,cs*radius,sn*radius,w*.22*Math.cos(2*a+phase));
    box(j%4===0?hot:j%2===0?out?'amber':'jade':out?'bronze':'green',p.x,p.y,p.z,sz,a,phase,a,sz,sz*1.15);
    if(counter&&j%4===0){
      const tick=tau*j/16;
      position(o,Math.cos(tick)*w*1.39,Math.sin(tick)*w*1.39,w*.37);
      box('sun',p.x,p.y,p.z,.26,0,0,tick,.052,.066);
    }
  }
  if(counter)glowAt(-1,o,'#fff2af',3.15,.85,.058);
  if(ready||coming&&age<.43){
    const close=coming?1-fade(0,.43,age):beat;
    if(close<=0)return;
    const radius=coming?3.64+age*11:6.8-3.16*beat;
    const hand=(o.index%2?sockets.left:sockets.right)??sockets.core;
    if(ready&&!reduced){
      for(let j=0;j<27;j++){
        const u=(j/27+s.time*1.86)%1,angle=u*11+s.time*8.4;
        p.lerpVectors(hand,start,u);
        p.x+=Math.sin(angle)*(1-u)*1.43;p.y+=Math.sin(u*Math.PI)*2.2;
        box(j%3?'green':'sun',p.x,p.y,p.z,(.12+.29*u)*beat,angle,angle,0);
      }
    }
    for(let j=0;j<32;j++){
      const a=tau*j/32+phase*.4,cs=Math.cos(a),sn=Math.sin(a);
      position(start,cs*radius,sn*radius,-.48);
      const size=(j%4===0?.48:.23)*close;
      box(j%4?'amber':'sun',p.x,p.y,p.z,size,0,0,a,size*(j%4===0?2.28:1.92),size);
      if(j%4===0){
        position(start,cs*(radius+1.11),sn*(radius+1.11),-.46);
        box('mint',p.x,p.y,p.z,size*.73,0,0,a+.785);
      }
    }
    glowAt(0,start,'#ffad45',11,close*.42);
    if(coming){
      glowAt(-1,start,'#fff3b5',15+age*9,close*.92,.061);
      once('launch/'+o.key,age,()=>sound('pearlRelease',.67));
    }
  }
  if(ready)return;
  const dist=Math.hypot(o.x-start.x,o.y-start.y,o.z-start.z);
  const span=Math.min(out?13.5:7.6,dist);
  for(let i=0;i<3;i++){
    for(let j=1;j<=17;j++){
      const t=j/18,theta=phase+tau*i/3-t*3.9,r=w*(.76+.46*Math.sin(t*Math.PI))*(1-.64*t);
      position(o,r*Math.cos(theta),r*Math.sin(theta),-span*t);
      const size=(1-t)*(.12+.086*Math.sin(j*8.73)**2)*Math.min(1,span*.9);
      box(j%4===0?hot:out?'amber':i===0?'jade':'green',p.x,p.y,p.z,size,theta,theta,phase);
    }
  }
}

function warning(m,time,{box}){
  const t=m.progress,seal=m.kind==='seal',danger=seal?m.locked:t>.69;
  const size=t*t;
  if(!seal){
    const radius=m.radius;
    // The outer edge stays fixed at the damage radius. Eight jade rails
    // lock inward in the final third of the cast, leaving the exit clear.
    for(let i=0;i<24;i++){
      const a=i*tau/24,cs=Math.cos(a),sn=Math.sin(a);
      const reach=radius-.056,px=m.x+cs*reach,pz=m.z+sn*reach;
      const span=radius*(tau/24)*.86;
      box('ink',px,.066,pz,.113,0,-a,0,.028,span);
      box(danger?'sun':'amber',px,.092,pz,.069,0,-a,0,.026,span*.94);
      if(i%3!==0)continue;
      const r=radius*(.64+.23*size);
      box(danger?'amber':'green',m.x+r*cs,.096,m.z+r*sn,.25,0,-a,0,.059,.11);
    }
    // Gilt seams open over the two exact sockets before the pillars rise.
    const {offset,z}=starPose(m);
    for(const sign of [-1,1]){
      const x=m.x+sign*offset;
      const height=.035+.128*fade(.5,1,t);
      for(let j=-1;j<=1;j++){
        box(j?'jade':danger?'sun':'mint',x+.17*j,.07+height*.5,z,.13,0,0,0,height,j?.32:.54);
      }
    }
    return;
  }
  if(danger){
    // Once locked only eight inward bronze wedges remain. The hot broken
    // ring on the ground supplies the timing and exact outer boundary.
    for(let i=0;i<8;i++){
      const a=i*tau/8,cs=Math.cos(a),sn=Math.sin(a);
      const h=.205-.09*size;
      for(let j=0;j<3;j++){
        const reach=m.radius-.082-j*.115;
        box(j===0?'rift':j===1?'bronze':'ember',m.x+reach*cs,.049+.5*h,m.z+reach*sn,
          .122,0,-a,0,h*(1-.22*j),.335-.112*j);
      }
    }
    return;
  }
  for(let i=0;i<32;i++){
    const a=i*tau/32,cs=Math.cos(a),sn=Math.sin(a);
    const w=i%4===0?.086:.047;
    const h=(.12+size*(i%4===0?.37:.13))*(.79+.21*Math.cos(7*time+i));
    box(i%4?'bronze':'amber',m.x+cs*m.radius,h*.5+.045,m.z+sn*m.radius,w,0,-a,0,h,w);
    if(i%4===0){
      const reach=m.radius*(1.28-.28*t);
      box('amber',m.x+cs*reach,.096,m.z+sn*reach,.26,0,-a,0,.068,.119);
    }
  }
}
// Each stele rises as a single mass. Inlaid strokes move with the stone.
// Shrink the crown into the ground before the following seal resolves.
const profile=[1.18,1.11,1.04,1.16,1.23,1.06,.94,.92,.9,.87,.81,.74,.62,.48,.30,.116];
export function starPose(e){
  const age=e.age??0;
  const rise=1-(1-clamp(age/.143))**3;
  const sink=fade(.29,.67,age);
  return {offset:e.radius*.52,z:e.z-e.radius*.51,
    height:(3.83+.48*e.radius)*rise*(1-sink),width:.77+.06*e.radius,lean:.21+.054*rise};
}

function eruption(e,reduced,{box,burst,once,sound}){
  const seal=e.kind==='seal',t=e.age;
  once('ground/'+e.key,t,()=>{
    burst(seal?'impact':'rock',{x:e.x,y:.11,z:e.z},seal?1.0:.76,'ground',t);
    sound(seal?'stampFall':'stoneBreak',seal?1:.7);
  });
  if(!seal&&t>.37){
    // When the ribs subside, dark sockets and split jade stay precisely
    // where their warning seams opened. Nothing here reads as live danger.
    const {offset,z}=starPose(e);
    const weight=fade(.37,.63,t)*(1-fade(.79,1.14,t));
    for(const side of [-1,1]){
      const x=e.x+offset*side;
      box('rift',x,.043,z,.89*weight,0,0,0,.027,.65);
      for(let j=-1;j<=1;j++){
        box(j?'jade':'green',x+j*.21,.065,z+.094*j,.17*weight,.05*j,side*.18,.21*j,.064*weight,.39);
      }
    }
  }
  if(t>.93)return;
  for(let j=0;j<32;j++){
    const a=j*tau/32,cs=Math.cos(a),sn=Math.sin(a);
    const radius=e.radius*(.87+.066*Math.sin(j*9.19)),ripple=clamp(t/(.26+.12*cs*cs));
    const rise=Math.sin(ripple*Math.PI);
    // Displace most stone out to the sides. The front edge of the hollow
    // remains low under the extended fingertips, even on the impact frame.
    const lip=seal?1-.65*fade(.43,.9,sn):.59;
    const h=(.086+.27*rise)*(.77+.21*Math.cos(j*31.7))*(1-fade(.28,.89,t))*lip;
    box(j%4?'slate':'ash',e.x+radius*cs,h*.45,e.z+radius*sn,h*1.37,-sn*rise*.6,-a,cs*.38*rise,h,h*1.85);
    if(ripple<1&&!reduced){
      const ring=e.radius*(.27+.73*ripple);
      const w=(1-ripple)*(seal?.112:.062);
      box(j%4?'amber':'sun',e.x+cs*ring,.105+rise*.084,e.z+sn*ring,w,0,-a,0,w,w*2.7);
    }
  }
  if(seal||t>=.67)return;
  const {height,width,offset,z,lean}=starPose(e);
  if(height<.03)return;
  const h=height/16;
  for(const sign of [-1,1]){
    const x=e.x+sign*offset;
    const sn=sign*Math.sin(lean),cs=Math.cos(lean);
    // Both veins grow from the marked rock. The facets diverge above
    // the ground, leaving the player's centre line clear for the next cue.
    function facet(c,u,y,depth,w,dy,dz,twist=0){
      box(c,x+cs*u+sn*y,cs*y-sn*u,z+depth,w,0,0,twist-sign*lean,dy,dz);
    }
    for(let row=0;row<16;row++){
      const y=h*(row+.5);
      const w=width*profile[row],d=w*.65;
      const trim=row===3;
      const color=trim?'bronze':row>11?'green':row<3?'ink':'jade';
      facet(color,0,y,0,w*.98,h*1.011,d);
      for(const side of [-1,1]){
        const outer=side===sign;
        const inlay=trim?'amber':row>=13?'mint':outer?'green':'ink';
        facet(inlay,side*w*.39,y,.33*d,w*.195,h*1.012,.51*d);
        facet(outer?'jade':'green',side*w*.196,y,.51*d,w*.223,h*1.012,.22*d);
        if(row>=4&&row<=10){
          facet(row===4?'amber':'bronze',side*w*.30,y,.632*d,.025,h*1.012,.023);
        }
        if(row===5||row===8||row===10){
          facet(row===8?'sun':'amber',side*w*.131,y,.68*d,w*.28,h*.12,.037,side*.68);
        }
      }
    }
    // Stepped gold keywork at the base and an irregular splinter cut
    // from the same mineral vein on the outside of the stone.
    for(const side of [-1,1]){
      facet('bronze',side*.43,3.88*h,.05,.185,h*2.31,.60,side*.41);
      facet('amber',side*.43,3.88*h,.368,.065,h*2.22,.04,side*.41);
      facet('amber',side*.27,h*2.29,.29,.067,h*1.51,.04);
    }
    for(let j=0;j<6;j++){
      const w=(6-j)*.072;
      facet(j===5?'mint':'jade',sign*(.41+.099*j),h*(.35+j),-.23,w,h*1.18,w*.86,-sign*.28);
    }
    if(!reduced&&t>.23){
      // A few flakes peel from the top down, travelling away from the core.
      for(let j=0;j<9;j++){
        const u=clamp((t-.23-j*.015)/.29);
        if(!u||u===1)continue;
        const len=(.08+.042*(j%3))*(1-u);
        box(j%4?'jade':'amber',x+sn*height*(.94-.042*j)+sign*(width*.42+u*(.32+j*.074)),
          height*(.94-.042*j)+u*.74,z+.24*Math.cos(j*7),len,u*2,j,u*sign*3,len*1.55,len);
      }
    }
  }
}

export function drawSpiritCast(s,sockets,feet,reduced,fx){
  const {box,once,sound,burst}=fx;
  for(const o of s.orbs??[])pearl(s,o,sockets,reduced,fx);
  const motion=wristMotion(s.wrist);
  if(motion){
    const {point}=s.wrist;
    seal(s,sockets,{x:point.x,z:point.z+1.72,radius:2.1,locked:true,status:'impact'},reduced,fx,motion);
  }
  for(const m of s.circles??[]){
    if(m.status==='warn')warning(m,s.time,fx);
    if(m.kind==='seal'&&!motion)seal(s,sockets,m,reduced,fx);
  }
  for(const e of s.impacts??[])eruption(e,reduced,fx);
  for(const fire of s.fires??[]){
    if(fire.stage!=='flying')continue;
    for(let i=0;i<16;i++){
      const t=i/16,a=i*2.4+s.time;
      p.lerpVectors(fire,fire.from,t*.19);
      p.y+=t*.67+.31*Math.cos(a);p.x+=.41*Math.sin(a);
      box(i%2?'green':'sun',p.x,p.y,p.z,.28*(1-t),a,a,0);
    }
  }
  for(const ring of s.rings??[]){
    const age=ring.radius/22;
    once('ring/'+ring.key,age,()=>{
      burst('pearl',{x:ring.x,y:.66,z:ring.z},.94,'ground',age);
      sound('stoneBreak',.64);
    });
    if(reduced||ring.passed||ring.radius<.68)continue;
    const x=feet.x-ring.x,z=feet.z-ring.z,delta=Math.hypot(x,z)-ring.radius;
    if(delta>16||delta<-.8)continue;
    const az=Math.atan2(z,x),focus=1-fade(6,16,delta);
    const count=Math.min(21,Math.ceil(tau*ring.radius/.91));
    for(let j=0;j<count;j++){
      const a=az+(j-(count-1)*.5)*Math.min(tau/count,.67/ring.radius);
      const r=ring.radius+.077*Math.cos(j*7.4);
      const h=(.062+.072*Math.cos(s.time*5+j*9)**2)*focus;
      box(j%5?'green':'mint',ring.x+r*Math.cos(a),.08+h*.5,ring.z+r*Math.sin(a),.092*focus,0,-a,0,h,.17);
    }
  }
  const palms=s.clasp;
  if(palms&&palms.stage!=='closing'){
    once('clasp/'+palms.key,palms.age,()=>{
      const broken=palms.stage==='broken';
      for(const side of [-1,1])burst(broken?'ward':'pearl',{x:feet.x+side*4,y:3.3,z:feet.z-5},1.8,'ground',palms.age);
      sound('stampFall',.94);
    });
  }
  const tide=s.bloodTide;
  if(tide?.stage==='impact'){
    once('tide/'+tide.key,tide.age,()=>{
      burst(tide.absorbed?'ward':'tide',tide.seed,1.8,'ground',tide.age);
      sound('stampFall',1);
    });
  }
}
