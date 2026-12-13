import * as T from 'three';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';
import {sealWeather} from './island-seal-tempest.js';

const ease=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);

// One closed, chamfered forging. Its opening stays hollow even seen at
// grazing angles. Adjacent eyes overlap by the width of two iron bars.
function linkGeometry(){
  const xyz=[],uv=[],indices=[];
  // Local X carries the load. The eight cuts run around the section of
  // the bar, not around the entire chain. Keep the inside edge unpolished.
  const profile=[[0,.18],[.115,.292],[.51,.292],[.62,.18],
    [.62,-.18],[.51,-.292],[.115,-.292],[0,-.18]];
  const rings=profile.map(([inset,z])=>{
    const x=2.12-inset,y=1.24-inset,b=.643-.55*inset;
    return [[x,y-b,z],[x-b,y,z],[-x+b,y,z],[-x,y-b,z],
      [-x,-y+b,z],[-x+b,-y,z],[x-b,-y,z],[x,-y+b,z]];
  });
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    const a=rings[i],b=rings[(i+1)%8],k=(j+1)%8;
    const base=xyz.length/3;
    xyz.push(...a[j],...a[k],...b[k],...b[j]);
    const lip=i===1||i===6?.006:.14;
    uv.push(.11,lip,.89,lip,.89,.82,.11,.82);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

// The seated eye on each low stele is built in island-horizon. Bind to
// that same point in island space, never to the moving avatar's origin.
function groundEye(side){
  const basis=new T.Quaternion().setFromEuler(new T.Euler(0,-side*.39,-side*.11,'ZXY'));
  return new T.Vector3(side*1.6,6.56,0).applyQuaternion(basis)
    .add(new T.Vector3(28*side,-4,-35));
}

export function createSpiritChains(group,model,uniforms){
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const root=new T.Group();root.name='镇灵 · 锁身';root.visible=false;group.add(root);
  const cube=new T.BoxGeometry(),loop=linkGeometry(),batches=[];
  function pool(name,geometry,color,capacity,metal=0){
    const material=new T.ShaderMaterial({uniforms:{
      time:uniforms.uTime,tint:{value:new T.Color(color)},glyph:{value:metal},
      progress:uniforms.uBinding,
    }});
    material.userData.effectFamily='island-jade';
    const node=new T.InstancedMesh(geometry,material,capacity);
    node.name=name;node.visible=false;node.count=0;node.frustumCulled=false;
    node.castShadow=node.receiveShadow=false;
    node.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(node);batches.push(node);return node;
  }
  const iron=pool('缚灵 · 玄铁',loop,'#353138',64,2);
  const copper=pool('缚灵 · 旧铜',loop,'#80502c',64,2);
  const hot=pool('缚灵 · 传光',loop,'#efad54',64,3);
  const wrapIron=pool('锁身 · 沉铁',loop,'#494043',124,2);
  const wrapBronze=pool('锁身 · 赤铜',loop,'#a36335',48,2);
  const yoke=pool('牵臂 · 锁索',loop,'#815334',24,2);
  const bed=pool('穿肩 · 玄铁',cube,'#272830',40);
  const rim=pool('穿肩 · 铜钉',cube,'#946139',48,1);
  const strip=pool('镇灵 · 朱符',cube,'#9d3023',16);
  const script=pool('镇灵 · 金篆',cube,'#f7c980',80,1);
  const island=CAVE_LAYOUT.boss.center;
  const spans=[-1,1].map(side=>({
    side,bone:model.getObjectByName(side<0?'upperarm_r':'upperarm_l'),
    elbow:model.getObjectByName(side<0?'lowerarm_r':'lowerarm_l'),
    top:new T.Vector3(island.x-87,81,island.z-46),
    eye:new T.Vector3(),cuff:new T.Vector3(),samples:[],
    foot:groundEye(side).add(new T.Vector3(island.x,0,island.z)),
  }));
  // Cache a sparse sample of the actual animated sleeve. Positions, unlike
  // the source vertex indices, have to be evaluated after each new pose.
  const skin=model.getObjectByName('SKM_Nemesis');
  if(skin?.isSkinnedMesh){
    const index=skin.geometry.attributes.skinIndex;
    const owners=skin.skeleton.bones.map(b=>/^(upperarm|lowerarm|sleeve|clavicle)_[rl]$/.test(b.name)?
      spans[b.name.endsWith('_r')?0:1]:null);
    for(let i=0;i<index.count;i+=13)owners[index.getX(i)]?.samples.push(i);
  }
  for(const span of spans)span.cloth=new Float32Array(span.samples.length*3);
  const stamp=new T.Object3D(),rotation=new T.Quaternion(),angles=new T.Euler();
  const heart=new T.Vector3(),base=new T.Vector3(),clasp=new T.Vector3();
  const shoulder=new T.Vector3(),tip=new T.Vector3(),pole=new T.Vector3();
  const p=new T.Vector3(),q=new T.Vector3(),tangent=new T.Vector3(),lift=new T.Vector3(),normal=new T.Vector3();
  const basis=new T.Matrix4(),pinFrame=new T.Quaternion();
  const local=new T.Matrix4();
  // Resample by distance. Uniform parameter spacing on a bowed span
  // would stretch just the end links and turn them into elastic bars.
  const samples=64,points=Array.from({length:samples+1},()=>new T.Vector3());
  const lengths=new Float64Array(samples+1);
  const chord=new T.Vector3(),down=new T.Vector3(),across=new T.Vector3();
  const fallVector=new T.Vector3(0,-1,0);
  const pulse=(s,rate)=>s<=0||s>1.48?0:Math.sin(s*rate)*Math.exp(-s*4.28);
  function write(node,w,h,d){
    if(w<=.002||h<=.002||d<=.002)return;
    stamp.scale.set(w,h,d);stamp.updateMatrix();
    node.setMatrixAt(node.count++,stamp.matrix);
  }

  // A square peg passes through both eyes, the flanged plate and the
  // robe. The suspended vermilion tablet is hinged beneath the peg head.
  function pin(side,gain,tilt,jolt,sway){
    pinFrame.setFromEuler(angles.set(-.12+jolt*.08,side*.16,tilt,'YXZ'));
    function block(pool,x,y,z,w,h,d,turn=0){
      stamp.position.set(x,y,z).multiplyScalar(gain).applyQuaternion(pinFrame).add(base);
      stamp.quaternion.copy(pinFrame);
      if(turn)stamp.quaternion.multiply(rotation.setFromEuler(angles.set(0,0,turn)));
      write(pool,w*gain,h*gain,d*gain);
    }
    block(bed,0,0,-2.9,1.64,1.64,7.8,Math.PI/4);
    block(bed,0,0,-.41,3.79,3.79,1.09,Math.PI/4);
    block(rim,0,0,.113,3.47,3.47,.32,Math.PI/4);
    block(bed,0,0,.34,3.13,3.13,.34,Math.PI/4);
    for(const k of [-1,1]){
      block(rim,0,k*2.12,.26,.71,.71,.62,Math.PI/4);
      block(rim,k*2.12,0,.26,.71,.71,.62,Math.PI/4);
      block(script,0,k*2.12,.605,.32,.32,.12,Math.PI/4);
    }
    block(rim,0,0,.99,1.22,1.22,2.4);
    // Both leads pass under the same nail cap.
    clasp.set(.32*side,0,1.31).multiplyScalar(gain).applyQuaternion(pinFrame).add(base);
    block(bed,0,0,1.96,2.33,2.33,.55,Math.PI/4);
    block(rim,0,0,2.28,1.97,1.97,.34,Math.PI/4);
    block(strip,0,0,2.54,1.35,1.35,.24,Math.PI/4);
    block(script,0,0,2.73,.63,.63,.23,Math.PI/4);
    if(side>0)return;
    // Narrow script strokes share the hanging tablet's local transform.
    base.add(tip.set(0,-.43,2.39).multiplyScalar(gain).applyQuaternion(pinFrame));
    pinFrame.multiply(rotation.setFromEuler(angles.set(-.13-.14*jolt,0,sway-tilt)));
    block(strip,0,-2.28,0,1.94,4.54,.21);
    block(rim,0,-4.47,.02,2.04,.28,.33);
    block(rim,0,-.65,.15,2.02,.25,.17);
    for(const k of [-1,1]){
      block(rim,k*.853,-2.51,.121,.088,3.75,.088);
      block(strip,k*.53,-4.91,.015,.20,.80,.13);
    }
    // 封. The two stacked 土 and the 寸 remain readable at medium distance.
    for(const y of [-1.88,-2.96]){
      block(script,-.381,y,.157,.141,.838,.102);
      block(script,-.381,y+.216,.157,.585,.142,.10);
      block(script,-.381,y-.366,.157,.699,.142,.10);
    }
    block(script,.35,-1.86,.157,.776,.157,.10);
    block(script,.491,-2.431,.157,.143,2.067,.10);
    block(script,.364,-3.410,.157,.407,.144,.10);
    block(script,.146,-2.449,.157,.154,.389,.10,.39);
    block(script,0,-3.94,.157,.39,.39,.10,Math.PI/4);
  }

  const relief=new Float32Array(samples+1),rise=new Float32Array(samples+1);
  function skirtSleeve(span,high,chordLength,strength){
    // Project the sleeve's front onto the hanging span. A contact pushes
    // neighbouring links out with it, without moving either fixed end.
    const cloth=span.cloth,limit=high?31:samples;
    relief.fill(0);
    for(let i=1;i<limit;i+=2){
      const v=points[i];
      let front=v.z;
      for(let j=0;j<cloth.length;j+=3){
        const dx=v.x-cloth[j],dy=v.y-cloth[j+1];
        const d2=dx*dx+dy*dy;
        if(d2<45)front=Math.max(front,cloth[j+2]+1.48-.4*d2);
      }
      const reach=Math.min(i,samples-i)*chordLength/samples;
      relief[i]=Math.min(front-v.z,reach*1.05,high?14:9);
    }
    for(let i=1;i<samples;i++){
      let dz=0;
      for(let j=1;j<limit;j+=2){
        const slope=i<j?i/j:(samples-i)/(samples-j);
        dz=Math.max(dz,relief[j]*slope);
      }
      rise[i]=dz;
    }
    // Round the convex corners over roughly one link pitch. Preserve both
    // ends exactly so a near contact cannot separate a link from its eye.
    const width=high?3:6;
    for(let i=1;i<samples;i++){
      const radius=Math.min(width,i,samples-i);
      let sum=0;
      for(let k=i-radius;k<=i+radius;k++)sum+=rise[k];
      points[i].z+=strength*sum/(2*radius+1);
    }
  }
  function cable(span,high,drawIn,gain,t,hit,age,shock,release,quiet,strike,ringTime,spool){
    const {side}=span,count=high?25:12,weight=high?1.24:.84;
    pole.copy(high?span.top:span.foot).applyMatrix4(local);
    chord.subVectors(pole,clasp);
    const distance=chord.length();
    chord.normalize();
    across.crossVectors(chord,fallVector).normalize();
    down.crossVectors(across,chord).normalize();

    // The island eye stays fixed. The seal takes up slack when
    // the giant strains, then pays it out as the shoulder is checked.
    // For shallow spans the excess length of a parabola is 8h²/(3L).
    const rest=high?102.9:(side<0?26.6:27.7);
    const extra=(high?9.7:1.7)*spool;
    const slack=Math.max(0,rest+extra-distance);
    const hang=Math.min(high?22:5.8,Math.sqrt(.375*distance*slack))*(1-.962*drawIn);
    const delay=high?.71:.34;
    const y=high?1:-1;
    const drive=high?1:.65;
    const live=quiet?0:1;
    const swing=live*(.294*Math.sin(t*1.98+side*1.18)+.114*Math.sin(t*3.19+side*2.74));
    points[0].copy(clasp);
    for(let i=1;i<=samples;i++){
      const f=i/samples;
      const lag=f*delay, bow=4*f*(1-f);
      const pulseTime=lag+.035*(1+side);
      const impulse=live*drive*(3.3*hit*pulse(age-pulseTime,16)+
        5.9*pulse(strike-pulseTime,15)+5.6*pulse(ringTime-pulseTime,17));
      // A reflected wave can never lead the incident pulse.
      const back=live*drive*2.83*pulse(strike-(2-f)*delay,17);
      // Draping out towards the island takes part of the lower lead's
      // slack, so the chain skirts the moving robe without growing longer.
      const swingAngle=(high?0:.58)+swing+.10*live*Math.sin(3*t-4*f+side);
      const drop=hang*Math.cos(swingAngle)+impulse-.73*back;
      const sweep=hang*Math.sin(swingAngle)+.71*impulse+.85*back;
      const v=points[i];
      v.lerpVectors(clasp,pole,f).addScaledVector(down,bow*drop)
        .addScaledVector(across,bow*sweep*side*y);
    }
    if(release<.28)skirtSleeve(span,high,distance,1-ease(.0,.28,release));
    for(let i=1;i<=samples;i++)lengths[i]=lengths[i-1]+points[i].distanceTo(points[i-1]);
    p.copy(clasp);
    let index=1;
    for(let i=0;i<count;i++){
      const f=(i+1)/count,u=(i+.5)/count;
      const at=lengths[samples]*f;
      while(index<samples&&lengths[index]<at)index++;
      q.lerpVectors(points[index-1],points[index],
        (at-lengths[index-1])/Math.max(.0001,lengths[index]-lengths[index-1]));
      const wake=age-u*delay;
      const lash=pulse(wake,22)*hit+pulse(strike-u*delay,17);
      const twist=side*(.09*Math.sin(t*2.4+i*.62)+.09*shock+.24*live*lash);
      // The shoulder sheds its irons first. The far links remain seated.
      const broken=ease(0,.30,release-u*.36);
      const intact=1-ease(.19,.96,broken),scale=gain*intact;
      if(scale>.004){
        tangent.subVectors(q,p);
        const step=tangent.length();tangent.normalize();
        lift.set(-tangent.y*side,tangent.x*side,0);
        if(lift.lengthSq()<.001)lift.set(0,-tangent.z,tangent.y);
        lift.normalize();
        lift.applyAxisAngle(tangent,(i%2?1.18:-.39)+twist);
        normal.crossVectors(tangent,lift);
        stamp.position.lerpVectors(p,q,.5);
        stamp.position.x+=side*broken*(1-u)*4;
        stamp.position.y-=broken*broken*(1-u)*11;
        stamp.quaternion.setFromRotationMatrix(basis.makeBasis(tangent,lift,normal));
        if(broken>0)stamp.quaternion.multiply(rotation.setFromEuler(angles.set(1.6*broken*side,broken*y,broken*2)));
        const lit=!quiet&&((wake>0&&wake<.091&&hit>.58)||Math.abs(shock)>.64&&i<3||
          Math.abs(strike-.06-u*delay)<.067||Math.abs(ringTime-.06-u*delay)<.065);
        const node=lit?hot:(i%4===0||i===1||i===count-1)?copper:iron;
        // The spans stay joined as they thicken out of the mist.
        write(node,intact*step/3,scale*weight,scale*weight);
      }
      p.copy(q);
    }
  }
  // The two passes return behind the robe. Their front guides leave a
  // clear channel to the heart even when the upper sleeve is lifted.
  const upperRoute=[null,[-3,5.3,4.5],[3.7,3.7,4.55],[8,1.27,3.86],
    [13,-1.3,.55],[14,-1.6,-7],[9,.4,-14],[-2,5,-17],[-11,7.5,-13],[-13,7,-4]];
  const lowerRoute=[null,[4,-4.6,4.82],[-2.8,-5.76,4.93],[-9,-4.85,4.05],
    [-13,-1.4,2.75],[-14,1,-6],[-9,2,-13],[3,-1,-16],[12,-4,-11],[14,-4,-4]];
  const waistRoute=[null,[-7,-2.75,4.68],[0,-6.7,5.15],[7,-8.02,3.92],
    [12,-7.04,-.35],[12,-6,-9],[6,-5,-15],[-5,-3,-15],[-12,-1,-10],[-14,-1,-3]];
  const guides=upperRoute.map(()=>new T.Vector3());
  const curve=new T.CatmullRomCurve3(guides,true);
  const axis=new T.Vector3(),radial=new T.Vector3(),cross=new T.Vector3();
  const lowerEye=new T.Vector3();
  function wind(count,width,gain,release,ring,offset,open=false){
    if(gain<.01)return;
    curve.closed=!open;
    for(let i=0;i<=samples;i++){
      curve.getPoint(i/samples,points[i]);
      if(i)lengths[i]=lengths[i-1]+points[i].distanceTo(points[i-1]);
    }
    let index=1;
    p.copy(points[0]);
    for(let i=0;i<count;i++){
      const at=lengths[samples]*(i+1)/count;
      while(index<samples&&lengths[index]<at)index++;
      q.lerpVectors(points[index-1],points[index],
        (at-lengths[index-1])/Math.max(.0001,lengths[index]-lengths[index-1]));
      tangent.subVectors(q,p);
      const pitch=tangent.length();
      tangent.normalize();
      lift.set(-tangent.y,tangent.x,0);
      if(lift.lengthSq()<.001)lift.set(0,-tangent.z,tangent.y);
      lift.normalize().applyAxisAngle(tangent,(i%2?1.14:-.43)+.12*ring+.045*Math.sin(i*3.4));
      normal.crossVectors(tangent,lift);
      stamp.quaternion.setFromRotationMatrix(basis.makeBasis(tangent,lift,normal));
      stamp.position.lerpVectors(p,q,.5);
      const freed=ease(0,.36,release-.14*(1-Math.cos(i*2*Math.PI/count)));
      stamp.position.y-=freed*freed*14;
      const w=width*gain*(1-freed);
      write(open?yoke:(i+offset)%5===0?wrapBronze:wrapIron,pitch*(1-freed)/3,w,w);
      p.copy(q);
    }
  }
  function robePoint(out,[x,y,z],tension,ring){
    out.set(x,y+.44*tension-.23*ring,z-.36*tension+.22*ring).add(heart);
  }
  function torso(route,eye,tension,ring){
    guides[0].copy(eye);
    for(let i=1;i<guides.length;i++)robePoint(guides[i],route[i],tension,ring);
  }
  const centre=new T.Vector3(),probe=new T.Vector3(),skinSpace=new T.Matrix4();
  const directions=Array.from({length:20},(_,i)=>
    new T.Vector2(Math.cos(i*Math.PI/10),Math.sin(i*Math.PI/10)));
  const support=new Float32Array(directions.length);
  function sleeve(span,tension,ring){
    const {side,elbow}=span;
    if(!elbow)return false;
    elbow.getWorldPosition(axis).applyMatrix4(local).sub(shoulder);
    const length=axis.length();
    if(length<.01)return false;
    axis.normalize();
    centre.copy(shoulder).addScaledVector(axis,length*(side<0?.53:.39));
    // The cuff is oblique to the upper arm. Give the front links a
    // stable orientation when the elbow points directly at the viewer.
    axis.y+=side*.16;
    axis.normalize();
    const plane=side>0?uniforms.uCuffL.value:uniforms.uCuffR.value;
    probe.copy(centre).applyMatrix4(group.matrixWorld);
    plane.set(axis.x,axis.y,axis.z,-probe.dot(axis));
    radial.set(0,0,1);
    if(Math.abs(axis.z)>.97)radial.set(0,1,0);
    radial.addScaledVector(axis,-radial.dot(axis)).normalize();
    cross.crossVectors(axis,radial);
    // A tight loop runs around the convex section of the folded cloth,
    // spanning creases. A soft slice keeps contacts continuous between voxels.
    support.fill(3.75);
    let cursor=0;
    for(const index of span.samples){
      skin.getVertexPosition(index,probe).applyMatrix4(skinSpace);
      probe.toArray(span.cloth,cursor);cursor+=3;
      probe.sub(centre);
      const dz=Math.abs(probe.dot(axis));
      if(dz>5.4)continue;
      const x=probe.dot(radial),y=probe.dot(cross);
      const cost=.34*dz*dz;
      for(let j=0;j<support.length;j++){
        const d=directions[j];
        support[j]=Math.max(support[j],x*d.x+y*d.y-cost);
      }
    }
    for(let i=0;i<guides.length;i++){
      const ray=directions[i*2];
      let radius=13;
      for(let j=0;j<support.length;j++){
        const projection=ray.dot(directions[j]);
        if(projection>.05)radius=Math.min(radius,support[j]/projection);
      }
      radius+=.87-.4*tension+.14*ring;
      guides[i].copy(centre).addScaledVector(radial,radius*ray.x)
        .addScaledVector(cross,radius*ray.y);
    }
    span.cuff.copy(guides[0]);
    return true;
  }
  function bindArm(span,tension,ring,gain,release){
    const distance=span.cuff.distanceTo(clasp);
    const slack=Math.min(2.9,.22*distance)*Math.max(.06,1-tension-.06*Math.max(0,distance-10));
    for(let i=0;i<guides.length;i++){
      const f=i/(guides.length-1),bow=4*f*(1-f);
      const point=guides[i].lerpVectors(clasp,span.cuff,f);
      point.y-=bow*(slack-ring*.44);
      point.z+=bow*(1.25+slack*.32);
    }
    wind(6,.79,gain,release,ring,1,true);
    clasp.copy(span.cuff);
  }
  function hide(){root.visible=false;for(const node of batches){node.visible=false;node.count=0;}}
  function update(state){
    uniforms.uBinding.value=0;
    const dying=state.phase==='dying',forming=state.phase==='forming';
    const progress=state.progress??0;
    const a=forming?progress:1,death=dying?progress:0;
    // Wait for the shoulder surface to emerge. At this beat the reveal
    // front has passed the nails, but the loose sleeves are still forming.
    if(state.phase==='dead'||a<=.239||death>=.79){hide();return;}
    const quiet=!!reduced?.matches,t=quiet?0:uniforms.uTime.value;
    const release=Math.max(0,death-.115),gain=ease(.239,.334,a);
    const snap=ease(.28,.54,a),relax=ease(.54,.74,a);
    const ripple=quiet||!forming?0:Math.sin(38*Math.max(0,a-.535))*Math.exp(-Math.max(0,a-.53)*8);
    const impact=state.lastBossHit;
    const age=impact?Math.max(0,(state.time??0)-(impact.at??0)):9;
    const hit=impact&&age<1.35?Math.min(1,(impact.amount??0)/23):0;
    const pull=quiet?0:Math.sin(22*age)*Math.exp(-5*age)*hit;
    const storm=sealWeather(state);
    const strike=storm?.age??-1;
    const ringTime=forming?(a-.54)*(state.duration??3.8):-1;
    const strain=state.phase==='windup'?ease(.07,.83,progress):
      state.phase==='active'?1-ease(.02,.45,progress):0;
    const effort=Math.max(storm?.pull??0,strain*.76);
    const ring=quiet?0:ripple+pull*.54+pulse(strike,17);
    uniforms.uBinding.value=gain*(1-ease(.03,.36,release))*
      Math.min(1,.12+.5*effort+.51*(snap-relax)+Math.abs(ring)*.75+hit*(1-ease(0,.38,age))*.5);
    const spool=1-snap;
    const gainPin=gain*(1-ease(.035,.31,release));
    local.copy(group.matrixWorld).invert();
    if(skin?.isSkinnedMesh){
      // SkinnedMesh refreshes its inverse bind in updateMatrixWorld.
      model.updateMatrixWorld(true);
      skinSpace.multiplyMatrices(local,skin.matrixWorld);
    }
    heart.copy(uniforms.uHeart.value).applyMatrix4(local);
    for(const node of batches)node.count=0;
    for(const span of spans){
      const {side,bone}=span;
      if(bone)bone.getWorldPosition(shoulder).applyMatrix4(local);
      else shoulder.copy(heart).add(tip.set(15*side,7,-8));
      // One high fetter on the left, one low catch on the right ribs.
      // Follow the robe more closely than the elbow during a palm cast.
      base.lerpVectors(heart,shoulder,side<0?.26:.12);
      base.x+=side*(side<0?5.6:8.87);
      base.y+=side<0?4.72:-4.11;
      base.z+=(side<0?4.11:2.99)+.62*(1-snap)-.37*ring;
      base.y-=release*release*62;
      const tilt=side*(.11+.018*(shoulder.y-heart.y-7)+.088*ring);
      const sway=quiet?0:side*(.094*Math.sin(2.65*t+side)+.34*ripple+.21*pull+.77*pulse(strike-.057,12)
        -.19*effort+.39*hit*pulse(age-.05,13));
      pin(side,gainPin,tilt,ring,sway);
      span.eye.copy(clasp);
      const draw=snap-relax;
      const check=strike<0?0:1-ease(0,.43,strike);
      const upper=Math.max(draw,check,effort*(side<0?.48:.82));
      const lower=Math.max(draw,check*.55,effort*(side<0?1:.62));
      const hasCuff=sleeve(span,lower,ring);
      if(side<0){
        cable(span,true,upper,gain,t,hit,age,ring,release,quiet,strike,ringTime,spool);
        robePoint(lowerEye,lowerRoute[4],lower,ring);
        clasp.copy(lowerEye);
      }
      if(hasCuff){
        wind(22,side<0?1.02:.9,gain,release,ring,side+2);
        bindArm(span,lower,ring,gain,release);
      }
      cable(span,false,lower,gain,t,hit,age,ring,release,quiet,strike,ringTime,spool);
    }
    torso(upperRoute,spans[0].eye,effort,ring);
    wind(32,.96,gain,release,ring,0);
    torso(lowerRoute,spans[1].eye,Math.max(snap-relax,effort),ring);
    guides[4].copy(lowerEye);
    wind(30,.82,ease(.275,.388,a),release,ring,2);
    torso(waistRoute,lowerEye,effort,ring);
    wind(30,.64,ease(.31,.445,a),release,ring,3);
    root.visible=true;
    for(const mesh of batches)if(mesh.count){
      mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;
    }else mesh.visible=false;
  }
  return {update,hide,dispose(){
    hide();root.removeFromParent();cube.dispose();loop.dispose();
    for(const mesh of batches){mesh.material.dispose();mesh.dispose();}
  }};
}
