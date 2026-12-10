import {Quaternion,Vector3} from 'three';

const smooth=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
const names={
  CyberRat:['pelvis','spine_01','neck_01','head','jaw','front_upper_l','front_upper_r','front_paw_l','front_paw_r'],
  ThunderSpider:['carapace','head_sensor','antenna_L','antenna_R','antenna_tag_L','antenna_tag_R',
    'upper_port_L','upper_port_R','side_arm_L','side_arm_R','side_arm_tip_L','side_arm_tip_R',
    'mandible_L','mandible_R','leg_L_front_hip','leg_L_front_claw'],
};

// Small joint-only accents preserve the baked skin/foot fit and AI transform.
// Restore exact pre-layer quaternions before every mixer update, including when
// a clip has constant/omitted tracks or a cast is interrupted.
export function createEnemyPoseLayer(object,model){
  const entries=new Map(),active=[],delta=new Quaternion(),world=new Quaternion();
  object.updateMatrixWorld(true);
  for(const name of names[model]??[]){
    const bone=object.getObjectByName(name);if(!bone)continue;
    bone.getWorldQuaternion(world);world.invert();
    entries.set(name,{bone,base:new Quaternion(),touched:false,
      pitch:new Vector3(1,0,0).applyQuaternion(world),
      yaw:new Vector3(0,1,0).applyQuaternion(world),
      roll:new Vector3(0,0,1).applyQuaternion(world)});
  }
  function turn(name,axis,angle){
    if(Math.abs(angle)<1e-6)return;
    const entry=entries.get(name);if(!entry)return;
    if(!entry.touched){entry.base.copy(entry.bone.quaternion);entry.touched=true;active.push(entry);}
    delta.setFromAxisAngle(entry[axis],angle);entry.bone.quaternion.multiply(delta);
  }
  function restore(){for(const entry of active){entry.bone.quaternion.copy(entry.base);entry.touched=false;}active.length=0;}
  function apply(role,sample){
    const stage=sample.stage,progress=sample.progress;
    if(model==='ThunderSpider'&&role==='Overload'&&sample.charging){
      const intensity=sample.chargeIntensity,phase=sample.chargePhase,envelope=smooth(sample.chargeElapsed/.3);
      const body=(.006+.030*intensity)*envelope,antenna=(.018+.090*intensity)*envelope;
      turn('carapace','roll',Math.sin(phase)*body);
      turn('carapace','pitch',Math.sin(phase*.83+.4)*body*.5);
      turn('head_sensor','pitch',Math.sin(phase+.6)*body*.65);
      turn('antenna_L','roll',-.03*progress-Math.sin(phase+.3)*antenna);
      turn('antenna_R','roll',.03*progress+Math.sin(phase-.3)*antenna);
      turn('antenna_tag_L','yaw',Math.sin(phase+.8)*antenna*.9);
      turn('antenna_tag_R','yaw',-Math.sin(phase-.8)*antenna*.9);
      turn('side_arm_L','yaw',Math.sin(phase+.9)*body*.7);
      turn('side_arm_R','yaw',-Math.sin(phase-.9)*body*.7);
      return;
    }
    if(!sample.phased||!['Windup','Active','Recovery'].includes(stage))return;
    const charge=stage==='Windup'?smooth(progress):stage==='Active'?1:1-smooth(progress);
    if(model==='CyberRat'){
      if(role==='ClawPounce'){
        const coil=stage==='Windup'?Math.sin(progress*Math.PI):0;
        turn('spine_01','pitch',.055*coil);turn('neck_01','pitch',.12*coil);
        turn('front_upper_l','pitch',.09*coil);turn('front_upper_r','pitch',.09*coil);
        if(stage==='Active'){turn('neck_01','pitch',-.065);turn('jaw','pitch',.08);}
        if(stage==='Recovery'){
          const planted=(1-progress)**2;
          turn('front_paw_l','pitch',.09*planted);turn('front_paw_r','pitch',.09*planted);
        }
      }else if(role==='AcidSpit'){
        turn('neck_01','pitch',-.12*charge);turn('head','pitch',-.025*charge);
        turn('jaw','pitch',.20*charge);
        if(stage==='Recovery'){
          const shake=Math.sin(progress*Math.PI*4)*(1-progress);
          turn('head','yaw',.075*shake);turn('neck_01','roll',.025*shake);
        }
      }
      return;
    }
    if(model!=='ThunderSpider')return;
    if(role==='BurstShot'){
      if(stage!=='Active')return;
      let recoil=0;
      for(const shot of [0,.25,.5]){
        const age=sample.activeElapsed-shot;
        if(age>=-1e-7&&age<.18)recoil+=Math.exp(-Math.max(0,age)/.045);
      }
      turn('head_sensor','pitch',-.018*recoil);
      turn('upper_port_L','pitch',-.025*recoil);turn('upper_port_R','pitch',-.025*recoil);
    }else if(role==='Reinforce'){
      const pulse=stage==='Active'?Math.sin(progress*Math.PI*4)*.07:0;
      turn('antenna_L','roll',-.12*charge-pulse);turn('antenna_R','roll',.12*charge+pulse);
      turn('antenna_tag_L','yaw',.07*charge);turn('antenna_tag_R','yaw',-.07*charge);
    }else if(role==='StunBaton'){
      const strike=stage==='Active'?Math.sin(progress*Math.PI):0;
      turn('leg_L_front_hip','yaw',-.09*charge);turn('leg_L_front_claw','roll',.22*strike);
    }else if(role==='Stomp'){
      turn('carapace','pitch',stage==='Windup'?-.025*Math.sin(progress*Math.PI):.025*(1-progress));
    }else if(role==='Siphon'){
      turn('head_sensor','pitch',.025*charge);
      turn('side_arm_L','yaw',-.07*charge);turn('side_arm_R','yaw',.07*charge);
    }else if(role==='Deposit'){
      const grip=stage==='Active'?1:charge;
      turn('side_arm_L','yaw',.14*grip);turn('side_arm_R','yaw',-.14*grip);
      turn('side_arm_tip_L','pitch',-.10*grip);turn('side_arm_tip_R','pitch',-.10*grip);
      turn('mandible_L','roll',.10*grip);turn('mandible_R','roll',-.10*grip);
    }
  }
  return {restore,apply};
}
