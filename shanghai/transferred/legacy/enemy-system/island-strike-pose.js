import {MathUtils,Quaternion,Vector3} from 'three';
import {swordEnergy} from '../nyc-sword-projectiles.js';

const ramp=(a,b,t)=>MathUtils.smoothstep(t,a,b);
const beat=(start,peak,end,t)=>ramp(start,peak,t)*(1-ramp(peak,end,t));
// Signed travel across the fitted character at the cut, vertical travel,
// then weight. The fire clip turns twice in one direction before reversing.
const shortThrust=[.22,0,.65],returnThrust=[-.22,0,.65];
const phrases={
  'slash-1':{cuts:[[-1,-.72,.86]]},
  'slash-2':{cuts:[[-1,.34,.95]]},
  'slash-3':{cuts:[[-1,-1,1.25]]},
  'rapier-skill-1':{
    clip:2.466667,markers:swordEnergy['rapier-skill-1'].releases,
    cuts:[[-1,.72,.9],[1,-.78,1],[-1,.15,1.24]],
  },
  'rapier-skill-2':{
    clip:2.8,markers:swordEnergy['rapier-skill-2'].releases,
    cuts:[[-1,0,.8],[-1,.13,.95],[1,1,1.05],[-1,-.22,1.27]],
  },
  // Keep R on one clock as the melee marker advances to the next hit.
  'rapier-skill-3':{
    clip:3.333333,markers:[.26,.53,.86,1.16,1.43,2.1],
    cuts:[shortThrust,returnThrust,shortThrust,returnThrust,shortThrust,[-.4,-.45,1.28]],
  },
};
const castRoles=new Set(['skill-1','skill-2','skill-3','palm','thunder','punch','charged-punch','sword','rift']);

export function createIslandStrikePose(avatar){
  const {group}=avatar;
  const offsets=[];
  function bind(...names){
    for(const name of names){
      const node=group.getObjectByName(name);
      if(!node?.parent)continue;
      const link={node,base:new Quaternion(),changed:false};
      offsets.push(link);
      return link;
    }
  }
  const waist=bind('spine_02','spine_01'),chest=bind('spine_04','spine_03');
  const neck=bind('neck_01','head'),guard=bind('upperarm_l'),shoulder=bind('clavicle_r');
  const leadHip=bind('thigh_l'),leadKnee=bind('calf_l'),leadAnkle=bind('foot_l');
  const backHip=bind('thigh_r'),backKnee=bind('calf_r'),backAnkle=bind('foot_r');
  const swordArm=bind('upperarm_r'),swordElbow=bind('lowerarm_r'),freeElbow=bind('lowerarm_l');
  const toeL=group.getObjectByName('ball_l'),toeR=group.getObjectByName('ball_r');
  const head=group.getObjectByName('head');
  const handL=group.getObjectByName('hand_l'),handR=group.getObjectByName('hand_r');
  const inverse=new Quaternion(),delta=new Quaternion(),axis=new Vector3();
  const facing=new Quaternion(),identity=new Quaternion(),origin=new Vector3(),line=new Vector3();
  function restorePose(){
    for(const link of offsets){
      if(!link.changed)continue;
      link.node.quaternion.copy(link.base);
      link.changed=false;
    }
  }
  // Guide the existing jump, preserving bone lengths and twist. Working in
  // the facing frame keeps both the unarmed and sword rigs in the same arc.
  function steer(link,tip,x,y,z,weight){
    if(!link||!tip||weight<=0)return;
    const {node,base}=link;
    node.parent.getWorldQuaternion(inverse).invert();
    node.getWorldPosition(origin);
    tip.getWorldPosition(line).sub(origin).normalize().applyQuaternion(inverse);
    axis.set(x,y,z).normalize().applyQuaternion(facing).applyQuaternion(inverse);
    delta.setFromUnitVectors(line,axis).slerp(identity,1-weight);
    base.copy(node.quaternion);
    link.changed=true;
    node.quaternion.premultiply(delta);
  }
  function vault(t){
    group.getWorldQuaternion(facing);
    // Left knee leads. The trailing shoe leaves last, tucks at the
    // crest, and reaches down early to catch the landing.
    const tuck=ramp(0,.29,t)*(1-ramp(.59,.97,t));
    const trail=ramp(.045,.43,t)*(1-ramp(.53,.9,t));
    const sweep=ramp(.025,.34,t)*(1-ramp(.54,.96,t));
    const lean=beat(.005,.38,.995,t);
    const open=ramp(.28,.7,t);
    steer(leadHip,leadKnee?.node,.45+.22*open,.5-.28*open,.91,tuck);
    steer(leadKnee,leadAnkle?.node,.09,-.61,-.79,tuck);
    steer(leadAnkle,toeL,.08,-.43,.9,tuck);
    steer(backHip,backKnee?.node,-.55,-.8,-.32+.29*open,trail);
    steer(backKnee,backAnkle?.node,-.23,.05-.42*open,-.97,trail);
    steer(backAnkle,toeR,-.05,-.83,.56,trail);
    steer(waist,chest?.node,.49,.73,.76,lean);
    steer(chest,neck?.node,.25,.91,.57,lean);
    steer(neck,head,-.06,1,.09,lean);
    steer(guard,freeElbow?.node,.87,-.1,.54,sweep);
    steer(freeElbow,handL,.48,.33,.8,sweep);
    steer(swordArm,swordElbow?.node,-.73,-.24-.31*open,-.75,sweep);
    steer(swordElbow,handR,-.39,-.22,-.91,sweep);
  }
  function accentPose(pose,vaultProgress){
    restorePose();
    if(!pose&&vaultProgress>0&&vaultProgress<1){
      vault(vaultProgress);
      return;
    }
    if(!waist||!pose)return;
    const {role,age,heading,contact,duration=.5}=pose;
    if(!Number.isFinite(age+heading+duration)||duration<=0||age<0)return;
    let pitch=0,yaw=0,bank=0,reach=0,brace=0;
    const travel=Math.sin(Math.PI*MathUtils.clamp(age/duration,0,1));
    const phrase=phrases[role];
    if(phrase){
      // The mixer can stop on an exact blade sample for one render tick.
      // Follow that sample even when elapsed has crossed a trail marker.
      const {markers,cuts}=phrase;
      const clip=avatar.getAuthoredActionDuration?.(role)??phrase.clip??duration;
      const time=(avatar.getActionProgress?.(role)??age/duration)*clip;
      for(let i=0;i<cuts.length;i++){
        const at=markers?markers[i]:contact*clip/duration;
        const last=i===cuts.length-1,stab=role==='rapier-skill-3'&&!last;
        const [side,rise,weight]=cuts[i];
        const dt=time-at;
        const start=swordEnergy[role]?avatar.getBladeTrailStart?.(role,at)??at-.055:at;
        const lead=stab?.132:Math.min(at,.225);
        const tail=stab?.122:last?(markers?.428:.222):.188;
        if(dt<=-lead||dt>=tail)continue;
        // Shoulder and spine cross neutral just as the sampled blade
        // separates. The free hand can still brace throughout the release.
        const load=beat(-lead,-lead*.5,start-at,dt);
        // Finishers carry their weight longer, but still land inside the
        // same short contact window as the cuts that preceded them.
        const drive=beat(0,Math.min(.064,tail*.29),tail*.85,dt);
        const settle=beat(tail*.53,tail*.79,tail,dt);
        const turn=weight*(drive-.79*load-.21*settle);
        pitch+=weight*((.116-.085*rise)*drive-(.065-.096*rise)*load-.037*settle);
        yaw+=side*.176*turn;
        bank-=side*(.094+.026*rise)*turn;
        reach+=.052*turn;
        brace+=weight*side*beat(-lead*.8,.014,tail*.81,dt);
      }
    }else if(role?.startsWith('dodge-')){
      pitch=travel*(role==='dodge-back'?-.13:.16);
      yaw=travel*(role==='dodge-left'?-.16:role==='dodge-right'?.16:0);
    }else if(role==='hurt'){
      pitch=-.215*beat(0,.085,.22,age)+.077*beat(.19,.25,.38,age);
      yaw=-.09*travel;
    }else if(castRoles.has(role)&&Number.isFinite(contact)){
      const frost=role==='skill-1',bolt=role==='skill-2'||role==='thunder';
      const side=frost?-1:1,dt=age-contact;
      const lead=Math.max(.01,contact);
      const tail=Math.min(.31,Math.max(.035,(pose.duration??contact+.32)*(role.startsWith('skill-')?.86:1)-contact));
      const load=beat(-lead,-lead*.4,0,dt);
      const drive=beat(-Math.min(.096,lead),0,tail*.84,dt);
      const settle=beat(tail*.41,tail*.77,tail,dt);
      pitch=(role==='rift'?.29:bolt?.24:frost?.16:.164)*drive-(bolt?.17:.095)*load-.046*settle;
      yaw=side*(.21*load-(role==='rift'?.39:frost?.235:.148)*drive+.037*settle);
      bank=side*(.097*load-.071*drive);
      reach=(bolt?.105:.063)*(drive-load);
      brace=side*(.83*drive-.64*load);
    }else return;

    // Use the aim frame in world space. Convert each axis into its current
    // parent after the preceding joint has moved. Feet and root stay planted.
    const c=Math.cos(heading),s=Math.sin(heading);
    function turn(link,x,y,z){
      if(!link||!Number.isFinite(x+y+z)||Math.abs(x)+Math.abs(y)+Math.abs(z)<1e-6)return;
      const {node,base}=link;
      base.copy(node.quaternion);
      link.changed=true;
      node.parent.getWorldQuaternion(inverse).invert();
      axis.set(c*x+s*z,y,-s*x+c*z).applyQuaternion(inverse);
      const angle=axis.length();
      node.quaternion.premultiply(delta.setFromAxisAngle(axis.normalize(),angle));
    }
    const low=chest?.62:1;
    turn(waist,pitch*low,yaw*low,bank*low);
    turn(chest,pitch*(1-low),yaw*(1-low),bank*(1-low));
    turn(neck,-pitch*.67,-yaw*.68,-bank*.56);
    // Let the sword arm lag the chest. Its trail is sampled on the
    // unmodified rig, so a full second rotation would pull it off the arc.
    if(phrase)turn(shoulder,-pitch*.61+reach*.24,-yaw*.63,-bank*.52);
    else turn(shoulder,reach,0,0);
    turn(guard,-.086*Math.abs(brace),-.135*brace,.107*brace);
  }
  return {accentPose,restorePose};
}
