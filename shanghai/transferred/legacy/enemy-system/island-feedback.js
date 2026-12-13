import * as T from 'three';
import {createIslandHorizon} from './island-horizon.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const turn=Math.PI*2;
const sat=n=>Math.min(1,Math.max(0,n));
const ice='#61dfff',thunder='#8accff',gold='#ffce72',jade='#79ffdb';
const accents={
  'skill-1':ice,'skill-2':thunder,'skill-3':'#ff894b',
  'rapier-skill-1':ice,'rapier-skill-2':'#ff9042','rapier-skill-3':gold,
  'slash-1':gold,'slash-2':gold,'slash-3':gold,punch:gold,'charged-punch':gold,
  thunder,rift:'#ff76a2',flare:'#ff8a48',gravity:'#ad96ff',fist:gold,palm:jade,sword:ice,
};

function paint(size,draw){
  const canvas=globalThis.document?.createElement?.('canvas');
  if(!canvas?.getContext)return null;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  draw(ctx,size);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

// A worn stone surface on the original island mesh. The same vertices, edges,
// elevation and collision surface are used by the normal cave route.
function stoneWash(scene){
  const land=scene.getObjectByName('浮空主岛');
  if(!land)return {};
  const old=land.material,previous=land.geometry.getAttribute('uv');
  const map=paint(2048,(c,size)=>{
    let state=7421;
    const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    c.fillStyle='#668798';c.fillRect(0,0,size,size);
    for(let i=0;i<6900;i++){
      const r=rand()**4*53+.8,x=rand()*size,y=rand()*size;
      c.fillStyle=i%3?'#476a880e':'#d8ebe813';
      c.fillRect(x,y,r*1.5,r);
    }
    // Sparse mineral veins, with a narrow bright lip on the lit edge.
    for(let i=0;i<188;i++){
      let x=rand()*size,y=rand()*size,a=rand()*turn;
      c.beginPath();c.moveTo(x,y);
      for(let k=0;k<14;k++){
        a+=rand()-.5;x+=Math.cos(a)*9;y+=Math.sin(a)*9;
        c.lineTo(x,y);
      }
      c.lineWidth=1.2;c.strokeStyle='#33485e45';c.stroke();
      c.save();c.translate(0,1.4);c.strokeStyle='#d2e9e43a';c.stroke();c.restore();
    }
    c.translate(size/2,size/2);
    c.scale(size/CAVE_LAYOUT.boss.width,size/CAVE_LAYOUT.boss.depth);
    for(let i=0;i<8;i++){
      c.rotate(turn/8);c.fillStyle='#ecc689ce';
      for(let j=0;j<3;j++){
        const r=6.98+j*.55;
        if(i>>j&1)c.fillRect(-1.47,r,2.94,.25);
        else{c.fillRect(-1.47,r,1.21,.25);c.fillRect(.26,r,1.21,.25);}
      }
      c.beginPath();c.moveTo(0,2.45);c.lineTo(.25,5.1);c.lineTo(0,6.55);c.lineTo(-.25,5.1);
      c.closePath();c.fill();
    }
    c.strokeStyle='#f3ce91ce';
    for(const r of [2.1,2.43,6.45,6.7,8.71,9.4,9.55,10.7,10.95,19.8,20.2,29.6]){
      c.beginPath();c.arc(0,0,r,0,turn);c.lineWidth=.092;c.stroke();
    }
    for(let i=0;i<144;i++){
      c.rotate(turn/144);
      c.fillStyle='#f6da9de0';c.fillRect(-.039,9.59,.078,i%6===0?.96:.35);
      if(i%6===0){
        c.fillStyle='#4861736b';c.fillRect(-.04,11,.08,8.76);
        c.fillStyle='#ddd6bb80';c.fillRect(-.12,19.4,.24,.46);
      }
    }
  });
  if(!map)return {};
  const pos=land.geometry.getAttribute('position'),uv=[];
  for(let i=0;i<pos.count;i++)uv.push(.5+pos.getX(i)/CAVE_LAYOUT.boss.width,.5+pos.getZ(i)/CAVE_LAYOUT.boss.depth);
  land.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const uniforms={map:{value:map},a:{value:new T.Vector3()},b:{value:new T.Vector3()},
    time:{value:0},phase:{value:0},progress:{value:0},glyph:{value:0},isActive:{value:0},shape:{value:0}};
  land.material=new T.ShaderMaterial({uniforms,side:T.DoubleSide});
  land.material.userData.effectFamily='island-stone';
  function draw(time,feet,burst,state,bladeGlow){
    uniforms.time.value=time;
    uniforms.a.value.copy(feet);
    uniforms.b.value.copy(burst?.to??feet);
    uniforms.phase.value=burst?Math.max(0,time-burst.start):2;
    uniforms.glyph.value=burst?.role==='skill-2'?2:burst?.role==='skill-1'?1:0;
    uniforms.progress.value=state?.flash??0;
    uniforms.isActive.value=bladeGlow;
    uniforms.shape.value=state?.phase==='windup'?state.progress:0;
  }
  return {draw,dispose(){
    land.material.dispose();land.material=old;map.dispose();
    if(previous)land.geometry.setAttribute('uv',previous);else land.geometry.deleteAttribute('uv');
  }};
}

function stamp(c,size){
  c.translate(size/2,size/2);c.strokeStyle=c.fillStyle='white';
  for(const radius of [79,87,113,123]){
    c.beginPath();c.arc(0,0,radius,0,turn);c.lineWidth=radius===87?3:1.5;c.stroke();
  }
  for(let i=0;i<8;i++){
    for(let j=0;j<3;j++){
      if(i>>j&1)c.fillRect(-19,92+j*7,38,4);
      else{c.fillRect(-19,92+j*7,16,4);c.fillRect(3,92+j*7,16,4);}
    }
    c.beginPath();c.moveTo(-7,74);c.lineTo(0,58);c.lineTo(7,74);c.closePath();c.stroke();
    c.rotate(turn/8);
  }
}

// Batch moving fragments and trails, without spawning scene nodes on each frame.
function streaks(root,capacity,name){
  const material=new T.MeshBasicMaterial({color:'white',transparent:true,opacity:.84,
    blending:T.AdditiveBlending,depthWrite:false});
  const trail=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,capacity);
  trail.name=name;trail.count=0;trail.frustumCulled=false;
  root.add(trail);
  const part=new T.Object3D();
  return {
    begin(color,gain=2.45){
      trail.count=0;
      material.color.set(color).multiplyScalar(gain);
    },
    add(a,b,width){
      if(width<.001||trail.count>=capacity)return;
      part.position.lerpVectors(a,b,.5);part.lookAt(b);
      part.scale.set(width,width,Math.max(width,a.distanceTo(b)+.006));
      part.updateMatrix();trail.setMatrixAt(trail.count++,part.matrix);
    },
    end(){trail.visible=trail.count>0;trail.instanceMatrix.needsUpdate=true;},
  };
}

export function createIslandFeedback(scene,avatar,audio){
  const root=new T.Group();root.name='虚空岛 · 招式与受击';
  scene.add(root);scene.userData.islandFeedback=true;
  const stone=stoneWash(scene);
  const horizon=createIslandHorizon(scene,root,paint);
  const soft=paint(96,(c,s)=>{
    const g=c.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,'white');g.addColorStop(.4,'#ffffff7a');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,s,s);
  });
  const seal=paint(256,stamp);
  const plane=new T.PlaneGeometry(1,1);
  function glow(name,color,width,height,map=soft,flat=false,dim=false){
    const params={color,map,depthWrite:false,transparent:true,side:T.DoubleSide,
      blending:dim?T.NormalBlending:T.AdditiveBlending};
    const node=flat?new T.Mesh(plane,new T.MeshBasicMaterial(params)):new T.Sprite(new T.SpriteMaterial(params));
    if(flat)node.rotation.x=-Math.PI/2;
    node.name=name;node.scale.set(width,height,1);node.visible=false;
    root.add(node);return node;
  }
  function show(node,point,strength,ink){
    node.visible=!!node.material.map&&strength>.004;
    if(!node.visible)return;
    node.position.copy(point);
    node.material.opacity=sat(strength);
    if(ink)node.material.color.set(ink).multiplyScalar(1.8);
  }
  const shade=glow('落脚阴影','#0b1627',1.82,1.11,soft,true,true);
  const heel=glow('脚底接触','#081426',.93,.54,soft,true,true);
  const foot=glow('运气',ice,2.2,2.2,seal,true);
  const palm=[glow('左掌',ice,1.06,1.06),glow('右掌',ice,1.06,1.06)];
  const spine=avatar.group.getObjectByName('spine_02')??avatar.group.getObjectByName('spine_01');
  const baseRotation=new T.Quaternion(),accentRotation=new T.Quaternion(),axis=new T.Vector3();
  let accented=false;
  // Remove the previous render-only offset before the mixer samples the next
  // frame. Never write these rotations back into a clip or into movement.
  function restorePose(){
    if(accented)spine.quaternion.copy(baseRotation);
    accented=false;
  }
  function accentPose(pose){
    if(!spine?.parent||!pose||avatar.weapon==='rapier')return;
    const {role,contact,age,heading}=pose;
    const incoming=role==='hurt',casting=['skill-1','skill-2','skill-3','palm','thunder','punch','charged-punch','sword'].includes(role);
    if(!incoming&&!casting)return;
    const windup=Math.sin(Math.PI*sat(age/Math.max(.001,contact)));
    const snap=Math.sin(Math.PI*sat((age-contact+.075)/.29));
    const tilt=incoming?-.125*Math.sin(Math.PI*sat(age/.26)):snap*.122-windup*.078;
    if(Math.abs(tilt)<.001)return;
    baseRotation.copy(spine.quaternion);
    spine.parent.getWorldQuaternion(accentRotation).invert();
    axis.set(Math.cos(heading),0,-Math.sin(heading)).applyQuaternion(accentRotation);
    spine.quaternion.premultiply(accentRotation.setFromAxisAngle(axis,tilt));
    accented=true;
  }
  const handBones=['hand_l','hand_r'].map(name=>avatar.group.getObjectByName(name));
  const light=new T.PointLight(ice,0,4.6,2);light.name='术光';root.add(light);
  const rim=new T.DirectionalLight('#94dfff',1.38);
  rim.position.set(5,7,-11);rim.name='人物冷轮廓光';root.add(rim);
  const bodyTrail=streaks(root,72,'手势与遁影');
  const release=streaks(root,360,'冰屑与雷丝');
  const pulse=glow('术式余辉',ice,2.86,2.74);
  const sigil=glow('术式落点',ice,2,2,seal,true);
  const sparks=streaks(root,54,'接触碎光');
  const flash=glow('接触闪光',gold,2.4,2.4);
  const flare=glow('接触芒',gold,4,.18);
  const mist=glow('神念雾障','#192942',27,16,soft,false,true);
  mist.renderOrder=3;
  const vein=streaks(root,192,'引雷·电晕');
  const arcBloom=streaks(root,50,'引雷·离子辉光');
  const footFlare=glow('引雷·击地','#82cbff',5.6,3.1);
  const footSpark=glow('引雷·白热光','#ffffff',7.9,.22);
  const strikeLight=new T.PointLight('#78baff',0,12,2);
  root.add(strikeLight);
  const debris=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:'#69899c',roughness:.61}),32);
  debris.name='震起的石屑';debris.frustumCulled=false;
  const piece=new T.Object3D();
  root.add(debris);
  const branch=new T.Vector3(),fork=new T.Vector3();
  const core=glow('灵台回击',jade,16,16);
  const answer=glow('返照·碎金',gold,33,33,seal);
  const shatter=streaks(root,48,'返照·裂隙');
  const evadeWind=glow('踏虚',jade,2,2,seal,true);
  const palms=[glow('起势·左',jade,11,11),glow('起势·右',jade,11,11)];
  const orbLights=Array.from({length:7},()=>glow('返心珠·来势',gold,3.2,3.2));
  const orbTrail=streaks(root,24,'返心珠·回光');
  const a=new T.Vector3(),b=new T.Vector3(),p=new T.Vector3(),blade=new T.Vector3();
  const hands=[new T.Vector3(),new T.Vector3()];
  const history=[];
  let prior=null,burst=null,hit=null,lastTime=0,shoulder=0,lastReply=0;
  function reset(){
    restorePose();
    history.length=0;prior=burst=hit=null;lastTime=shoulder=lastReply=0;
    for(const n of root.children)n.visible=n===rim;
  }
  function contact(at,height,orb){
    hit={at:new T.Vector3(at.x,at.y+height*.6,at.z),color:orb?gold:jade,start:null};
  }
  function hurt(at){
    hit={at:new T.Vector3(at.x,at.y+.95,at.z),color:'#ff6038',start:null};
  }


  function drawActor(t,feet,pose,reduced){
    const role=pose?.role,evade=role?.startsWith('dodge-');
    const ink=evade?jade:accents[role];
    const flying=sat(feet.y*.38);
    p.set(feet.x,.019,feet.z);
    show(heel,p,.93*(1-flying));
    p.z+=.2;p.x-=.19;
    show(shade,p,.78-.37*flying);

    const fresh=role!==prior?.role||pose?.age<prior?.age;
    if(fresh||!ink)history.length=0;
    const until=pose?pose.contact-pose.age:Infinity;
    const energy=ink?sat(pose.age*9)*sat(1+until*2.2):0;
    const charge=energy*sat(1.3-until*1.46);
    const heavy=role?.includes('skill')||['thunder','sword','gravity','flare','palm'].includes(role);
    p.set(feet.x,.026,feet.z);
    show(foot,p,heavy?.67*energy:0,ink);
    const evadeAge=evade?sat(pose.age/pose.duration):1;
    show(evadeWind,p,(1-evadeAge)*.58,jade);
    evadeWind.scale.setScalar(1.2+2.4*evadeAge);evadeWind.rotation.z=t*2.4;
    foot.rotation.z=-t*1.56;foot.scale.setScalar(1.56+charge*.92);
    for(let i=0;i<2;i++){
      const hand=hands[i],bone=handBones[i];
      if(bone)bone.getWorldPosition(hand);
      else hand.set(feet.x+(i?-.34:.34),feet.y+1.1,feet.z);
      show(palm[i],hand,evade?0:energy*(heavy?.19:.11)+charge*.18,ink);
      palm[i].scale.setScalar(.32+charge*(heavy?.54:.24));
    }
    const tip=role?.startsWith('rapier-')||role?.startsWith('slash-')?avatar.getBladePosition?.(blade):null;
    if(ink&&energy>0){
      const pair=evade?[new T.Vector3(feet.x,feet.y+.38,feet.z),new T.Vector3(feet.x,feet.y+1.19,feet.z)]:[hands[0].clone(),(tip||hands[1]).clone()];
      if(!history.length||t>history[0].t)history.unshift({t,pair});
      history.length=Math.min(history.length,16);
    }
    bodyTrail.begin(ink||jade);
    const span=evade?.24:.16;
    for(let i=1;i<history.length&&!reduced;i++){
      const life=1-(t-history[i].t)/span;
      if(life<=0)break;
      for(let j=0;j<2;j++){
        a.copy(history[i-1].pair[j]);b.copy(history[i].pair[j]);
        if(a.distanceToSquared(b)>2.8)continue;
        bodyTrail.add(a,b,life*(evade?.043:.029));
        if(evade){a.y+=.15;b.y+=.15;bodyTrail.add(a,b,life*.016);}
      }
    }
    if(heavy&&charge>0&&until>0){
      for(let i=0;i<26;i++){
        const u=(t*1.56+i*.369)%1,angle=i*2.4+t*5;
        const radius=(1-u)*(.61+.17*Math.sin(i));
        const h=hands[i%2];
        a.set(h.x+radius*Math.cos(angle),h.y+radius*Math.sin(angle),h.z+radius*Math.sin(i));
        b.copy(a).lerp(h,.21);bodyTrail.add(a,b,.014*charge);
      }
    }
    bodyTrail.end();
    light.visible=!!ink&&!evade&&energy>.01;
    if(light.visible){
      light.position.lerpVectors(hands[0],hands[1],.5);
      light.position.y+=.12;
      light.position.x+=Math.cos(pose.heading)*.61;
      light.position.z-=Math.sin(pose.heading)*.61;
      light.color.set(ink);light.intensity=(reduced?.12:.41)*energy*(.27+charge);
    }

    // Only accent the attack's existing impact frame. No input, target or hit
    // is synthesized here. Interrupting the animation cancels its windup.
    if(pose&&(fresh||prior.age<pose.contact)&&until<=0&&role?.startsWith('skill-')){
      const angle=pose.heading,dir=new T.Vector3(Math.sin(angle),0,Math.cos(angle));
      const to=pose.impact??new T.Vector3().copy(feet).addScaledVector(dir,pose.range);
      burst={start:t+until,role,ink,dir,to,hand:hands[1].clone(),from:new T.Vector3().copy(feet),width:pose.width};
      if(role!=='skill-3')audio?.play?.({kind:role==='skill-1'?'frostCast':'thunderCast',strength:.66});
    }
    prior=pose;
  }

  function drawSpell(t,reduced){
    if(burst&&t-burst.start>.73)burst=null;
    pulse.visible=sigil.visible=false;
    release.begin(burst?.ink||ice,burst?.role==='skill-1'?1.64:5.2);
    vein.begin('#2675ff',reduced?.54:1.64);
    arcBloom.begin('#337fff',reduced?.037:.132);
    footFlare.visible=footSpark.visible=strikeLight.visible=debris.visible=false;
    if(burst){
      const {to,from,start,ink,role,width,dir}=burst;
      const age=t-start,u=sat(age/.73),fade=(1-u)**2;
      const chilled=role==='skill-1',bolt=role==='skill-2';
      p.copy(to);p.y+=.03;
      show(sigil,p,fade*(bolt?(reduced?.23:.12):.38),ink);
      sigil.rotation.z=age*1.25;
      sigil.scale.setScalar(width*(1.75+.35*u));
      p.y+=1.37;
      show(pulse,p,fade*(reduced?.19:bolt?.87:.46),ink);
      // Ice splits outward on the same strip of ground as the original
      // crystals. Lightning branches converge at the end of the palm arc.
      if(chilled){
        // Highlight the travelling ridge instead of placing a flash on top of
        // the caster. Both edges stay inside the original spell's width.
        for(let i=0;i<17;i++){
          const k=(i+1)/17,side=i%2?-1:1;
          const extent=sat((age+.058-.18*k)/.105)*sat((.65-age)/.23);
          const height=(.43+1.48*k*k+.28*Math.sin(i*7))*extent;
          const w=(.19+.52*k+.065*Math.sin(i*4))*side;
          a.lerpVectors(from,to,k);
          a.x+=dir.z*w;a.z-=dir.x*w;a.y+=.036;
          b.copy(a);b.y+=height;b.x+=dir.z*w*.49+dir.x*.32;b.z+=dir.z*.32-dir.x*w*.49;
          for(let j=0;j<4;j++){
            p.lerpVectors(a,b,1/(4-j));
            release.add(a,p,(.052-.012*j)*extent);
            a.copy(p);
          }
        }
      }
      if(bolt&&age<.53){
        // A single branched channel with two return strokes. Keep the lower
        // point locked and fan out high over the outside shoulder.
        const first=Math.exp(-age*8.8);
        const echo=age<.129?0:Math.exp(-12*(age-.129));
        const power=reduced?.62*(1-age/.53):Math.min(1,.34*(1-age/.53)+first+echo*.76);
        const seed=age<.129||reduced?4:6;
        const across=new T.Vector3(-dir.z,0,dir.x);
        const strength=power**.67;
        // The guide filament comes from the sampled palm, not the root.
        a.copy(burst.hand);
        for(let k=1;k<=22;k++){
          const f=k/22,w=Math.sin(Math.PI*f);
          b.lerpVectors(burst.hand,to,f).addScaledVector(across,w*.095*Math.sin(k*7.42+seed));
          b.y+=.06+w*(.36+.1*Math.cos(44.79*k));
          release.add(a,b,.028*strength);
          vein.add(a,b,.089*strength);
          a.copy(b);
        }
        a.copy(to);a.y+=.045;
        for(let k=1;k<=46;k++){
          const height=k*.348+.096*Math.sin(k*21.74);
          const spread=Math.min(1,height*.63);
          const offset=.73*height+spread*(.58*Math.sin(.57*k+seed)+.24*Math.sin(k*9.73+seed)+.12*Math.sin(k*22.7));
          b.copy(to).addScaledVector(across,offset).addScaledVector(dir,.29*Math.sin(k*7.41));
          b.y+=height;
          const size=strength*(.128+.051*Math.sin(k*2.06)+.046*spread);
          release.add(a,b,size);
          vein.add(a,b,size*2.42);
          arcBloom.add(a,b,size*5.1);
          a.copy(b);
          if(k%4!==2||k>39)continue;
          branch.copy(a);
          const side=k%8===2?1:-1;
          for(let j=0;j<10;j++){
            const theta=seed+k*5.3+j*11.42;
            fork.copy(branch).addScaledVector(across,side*(.32+.29*Math.sin(theta)));
            fork.y=Math.max(to.y+.041,branch.y-.246+.36*Math.cos(2.1*theta));
            release.add(branch,fork,strength*(.054-.005*j));
            vein.add(branch,fork,strength*(.14-.014*j));
            branch.copy(fork);
          }
        }
        // Discharge across the surface, leaving the player silhouette clear.
        for(let arm=0;arm<10;arm++){
          const angle=arm*2.4,extent=(.5+.5*Math.sin(arm*5)**2)*Math.min(1,.37+age*6);
          a.copy(to);a.y+=.046;
          for(let i=1;i<=8;i++){
            const th=angle+Math.sin(i*3.79+arm)*.78;
            b.set(Math.cos(th)*.41*extent,.014*Math.sin(i),Math.sin(th)*.41*extent).add(a);
            release.add(a,b,strength*(.065-i*.006));a.copy(b);
          }
        }
        p.copy(to);p.y+=.23;
        show(footFlare,p,power*(reduced?.35:1),'#badfff');
        show(footSpark,p,power*.94,'#ebfcff');
        strikeLight.visible=true;strikeLight.position.copy(p);strikeLight.position.y+=1.2;
        strikeLight.intensity=power*(reduced?1.2:9);
      }
      if((bolt||chilled)&&!reduced&&age<.69){
        debris.visible=true;
        for(let i=0;i<debris.count;i++){
          const angle=i*2.4;
          const f=sat(age/(.43+.24*Math.sin(i*7.6)**2));
          const r=(.29+Math.sqrt(f)*(1.16+1.3*Math.sin(i*5)**2))*width;
          piece.position.lerpVectors(from,to,bolt?1:.3+.7*(i%3)*.5);
          piece.position.x+=Math.cos(angle)*r;piece.position.z+=Math.sin(angle)*r;
          piece.position.y+=4*f*(1-f)*(.22+.94*Math.cos(i*5)**2);
          piece.rotation.set(angle+f*9,i*3.7+f*4,angle);
          const size=(.06+.19*Math.cos(i*7)**4)*(1-f);
          piece.scale.set(size,size*.73,size*.72);piece.updateMatrix();debris.setMatrixAt(i,piece.matrix);
        }
        debris.instanceMatrix.needsUpdate=true;
      }
      for(let i=0;i<63;i++){
        const angle=i*2.4,v=.46+.53*Math.sin(i*3.71)**2;
        const travel=chilled?((i*17)%63)/63:1;
        const phase=sat((age+.15*(1-travel))/.63);
        const spread=(chilled?.92:1.36)*width*Math.sqrt(phase)*v;
        a.lerpVectors(from,to,travel);
        a.x+=dir.z*Math.cos(angle)*spread;a.z-=dir.x*Math.cos(angle)*spread;
        a.y+=.03+4*phase*(1-phase)*v*(chilled?1.67:1.13);
        b.copy(a);b.y+=(1-phase)*v*(chilled?.29:.15);
        b.x+=.085*Math.cos(angle);b.z+=.085*Math.sin(angle);
        release.add(a,b,(1-phase)*(chilled?.059:.034));
      }
    }
    release.end();vein.end();arcBloom.end();
    sparks.begin(hit?.color||gold);
    flash.visible=flare.visible=false;
    if(hit){
      hit.start??=t;
      const f=sat((t-hit.start)/.39);
      show(flash,hit.at,(1-f)**3*(reduced?.31:.86),hit.color);
      show(flare,hit.at,(1-f)**4*(reduced?0:.89),hit.color);
      for(let i=0;i<45;i++){
        const angle=i*2.4,r=(.15+Math.sqrt(f)*1.44)*(.65+.38*Math.sin(i*7));
        a.set(Math.cos(angle)*r,Math.sin(angle)*r-.37*f*f,.51*Math.sin(i*29)*r).add(hit.at);
        b.copy(a).lerp(hit.at,.24*(1-f));
        sparks.add(a,b,.033*(1-f));
      }
      if(f===1)hit=null;
    }
    sparks.end();
  }

  function drawSpirit(t,state,sockets,reduced){
    const charge=state?.phase==='windup'?state.progress:0;
    const live=state&&sockets&&!state.finished;
    mist.visible=core.visible=answer.visible=false;
    shatter.begin(gold);
    for(const node of palms)node.visible=false;
    for(const node of orbLights)node.visible=false;
    orbTrail.begin(state?.returnOrb?gold:jade);
    if(live){
      const {origin,phase,progress}=state;
      const fade=phase==='forming'?progress:phase==='dying'?1-progress:1;
      p.copy(sockets.eyes??origin);
      p.x+=1.18*Math.sin(t*.84);p.y+=.5*Math.cos(t*.55);p.z+=2.8;
      show(mist,p,(.83-.16*charge)*fade);
      show(core,sockets.core,fade*(.12+charge*.22+state.flash*(reduced?.17:.67)),state.flash>0?gold:jade);
      if(state.hitSerial>lastReply){
        lastReply=state.hitSerial;
        audio?.play?.({kind:'returnBell',strength:.91});
      }
      if(state.flash>0){
        const f=state.flash;
        p.copy(sockets.core);p.z+=2.35;
        show(answer,p,f*(reduced?.13:.75),gold);
        answer.scale.setScalar(11+24*(1-f));
        for(let j=0;j<41;j++){
          const angle=j*2.4,r=(1-f**3)*(6+8*Math.sin(j*3.71)**2);
          b.set(Math.sin(angle)*r,Math.cos(angle)*r,-1.4*Math.sin(j)).add(p);
          a.copy(b).lerp(p,.34*f);shatter.add(a,b,.14*f);
        }
      }
      show(palms[0],sockets.left,.69*charge,jade);
      show(palms[1],sockets.right,.69*charge,jade);
      for(const [i,orb] of state.orbs.entries()){
        const returning=orb.stage==='returning',moving=returning||orb.stage==='flying';
        const canCounter=state.targets.some(target=>target.key===orb.key);
        const lamp=orbLights[i];if(!lamp)continue;
        const accent=returning||canCounter?gold:jade;
        show(lamp,orb,moving?.68:.19+.2*orb.progress,accent);
        lamp.scale.setScalar(canCounter?1.97:returning?4.7:3.55);
        if(!moving)continue;
        b.copy(orb);
        for(let j=1;j<=3;j++){
          a.copy(b).lerp(orb.from,.048);
          orbTrail.add(a,b,(4-j)*(returning?.075:.035));b.copy(a);
        }
      }
    }
    orbTrail.end();shatter.end();
  }
  function draw(time,feet,pose,state,sockets,reduced=false){
    if(time<lastTime)reset();
    const sideView=pose?.role==='skill-1'||pose?.role==='skill-2'||pose?.role==='skill-3';
    const casting=sideView||burst&&time-burst.start<.29;
    const target=!casting||reduced?0:1;
    shoulder=T.MathUtils.damp(shoulder,target,target?8.8:5.8,Math.min(.05,time-lastTime));
    lastTime=time;
    restorePose();
    if(!reduced)accentPose(pose);
    drawActor(time,feet,pose,reduced);
    drawSpell(time,reduced);
    drawSpirit(time,state,sockets,reduced);
    const bladeEnergy=pose?.role?.startsWith('rapier-')?Math.exp(-Math.abs(pose.age-pose.contact)*8):0;
    const bladeGlow=pose?.role==='rapier-skill-2'?-bladeEnergy:bladeEnergy;
    stone.draw?.(reduced?0:time,feet,burst,state,bladeGlow);
    const skyFlash=burst?.role==='skill-2'?Math.max(0,1-(time-burst.start)*3.4):0;
    horizon.draw(time,state,reduced,skyFlash);
  }
  function dispose(){
    restorePose();
    root.removeFromParent();delete scene.userData.islandFeedback;
    stone.dispose?.();horizon.dispose();
    const geometry=new Set();
    for(const node of root.children){
      if(node.isMesh)geometry.add(node.geometry);
      if(node.isInstancedMesh)node.dispose();
      node.material?.dispose();
    }
    for(const geo of geometry)geo.dispose();
    soft?.dispose();seal?.dispose();
  }
  reset();
  // Draw-only offset. Never change the ray used by the aiming guide.
  function frame(camera,aiming){
    if(aiming||shoulder<.003)return;
    const width=Math.min(1,camera.aspect/1.48);
    const scale=width*shoulder;
    camera.translateX(3.65*scale);
    camera.rotateY(.139*scale);
    camera.rotateX(-.027*scale);
    camera.updateMatrixWorld();
  }
  return {draw,hurt,contact,restorePose,reset,dispose,frame};
}
