import * as T from 'three';
import {loadEnemyAvatar} from './avatar.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const scale = 46.5;
const footY = -36.6;
const auraScale = scale / 34;
const smooth = (low, high, value) => T.MathUtils.smoothstep(value, low, high);
const phaseUniforms = () => ({
  uTime:{value:0}, uForm:{value:0}, uFade:{value:1}, uFlash:{value:0},
  uCharge:{value:0}, uAnchor:{value:new T.Vector3()},
  uPalmL:{value:new T.Vector3()},uPalmR:{value:new T.Vector3()},
  uEyeL:{value:new T.Vector3()},uEyeR:{value:new T.Vector3()},uHeart:{value:new T.Vector3()},
});

const noiseGLSL = `
  float hash21(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    a+=dot(a,a.yzx+19.19);
    return fract((a.x+a.y)*a.z);
  }
  float noise2(vec2 p) {
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
  }
  float mist(vec2 p){
    float big=noise2(p);p=mat2(.8,-.6,.6,.8)*p*2.08+1.7;
    return big*.56+noise2(p)*.29+noise2(p*2.05+3.4)*.15;
  }`;

// The source texture contributes value contrast alone. Crown, face, robes,
// and the old handheld prop all use the same jade / malachite radiance.
function bodyMaterial(source, uniforms) {
  return new T.ShaderMaterial({
    uniforms:{...uniforms, uRelief:{value:source.map},uMeters:{value:scale}},
    transparent:true, depthWrite:true, toneMapped:false,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uMeters;varying vec2 tex;varying vec3 wp,wn,rest;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 w=modelMatrix*vec4(transformed,1.);
        wp=w.xyz;wn=normalize(mat3(modelMatrix)*objectNormal);tex=uv;rest=position*uMeters;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform sampler2D uRelief;uniform vec3 uAnchor,uEyeL,uEyeR,uHeart;
      uniform float uTime,uForm,uFade,uCharge,uFlash;
      varying vec2 tex;varying vec3 wp,wn,rest;
      ${noiseGLSL}
      void main(){
        vec3 p=wp-uAnchor,n=normalize(wn),v=normalize(cameraPosition-wp);
        vec2 s=p.xy+vec2(.31*p.z,.12*p.z);
        float vapor=noise2(s*.64+vec2(.16*uTime,-.22*uTime));
        float cut=p.y+2.5*vapor+1.25*sin(p.x*.49+uTime*.64);
        // The old robe is one glued skin. When a sleeve pulls far away,
        // let only the stretched membrane unravel into thin strands of qi.
        float baseArea=length(cross(dFdx(rest),dFdy(rest)));
        float liveArea=length(cross(dFdx(wp),dFdy(wp)));
        float strain=smoothstep(1.40,2.35,liveArea/max(.000001,baseArea));
        if(cut<-.25)discard;
        float waist=smoothstep(-.25,8.5,cut);
        float front=max(length((p-vec3(0.,13.,2.))*vec3(.036,.025,.036)),smoothstep(12.,47.,p.y)*.98);
        float edge=smoothstep(.10,1.,uForm)-clamp(front,.06,.95)+(vapor-.5)*.15;
        float reveal=mix(smoothstep(-.06,.07,edge),1.,smoothstep(.91,1.,uForm));
        float alpha=reveal*waist*uFade;
        float filament=pow(.5+.5*sin(p.y*1.7+4.*noise2(s*.23-vec2(0.,uTime*.12))),8.);
        alpha*=mix(1.,.045+.44*filament,strain);
        if(alpha<.015)discard;
        vec3 src=texture2D(uRelief,tex).rgb;
        float value=pow(clamp(dot(src,vec3(.23,.68,.09)),.0001,1.),.52);
        float facing=clamp(dot(n,v),0.,1.);
        float rim=pow(1.-facing,2.1);
        float sideLight=clamp(.46+.52*dot(n,normalize(vec3(-.48,.78,.65))),0.,1.);
        float shade=clamp(.66*value+.23*sideLight+.09*vapor,0.,1.);
        // Broad moving gaps show the sky through the torso. Sparse ridges of
        // concentrated qi describe the surface between them.
        float t=uTime*.34;
        vec2 flow=s*vec2(.145,.102);
        flow.x+=.76*sin(flow.y*.92-t)+.27*sin(flow.y*2.+t*.7);
        flow.y-=t;
        float curl=mist(flow);
        float mass=smoothstep(.31,.76,curl);
        float sheath=exp(-abs(curl-.60)*26.);
        float strand=exp(-abs(sin(flow.x*3.8+flow.y*1.7+curl*12.-t))*12.);
        float grain=hash21(floor((s+.43*p.z)*5.6));
        float glint=smoothstep(.989,1.,grain)*(.22+.78*pow(.5+.5*sin(t*4.7+grain*810.+p.x*.75),4.));
        vec3 col=mix(vec3(.019,.32,.205),vec3(.23,.87,.50),shade);
        col+=vec3(.28,.53,.40)*(sheath*.85+strand*.65+rim*.86+glint);
        vec3 eyeScale=vec3(.58,2.6,.91);
        float eye=min(length((wp-uEyeL)*eyeScale),length((wp-uEyeR)*eyeScale));
        float eyeLight=exp(-eye*eye*1.3)*smoothstep(.15,.8,n.z);
        vec3 h=abs(wp-uHeart);
        float heart=exp(-dot(h,h)*.31);
        float face=exp(-dot((wp-(uEyeL+uEyeR)*.5)*vec3(.082,.10,.145),
                            (wp-(uEyeL+uEyeR)*.5)*vec3(.082,.10,.145)));
        float features=smoothstep(.20,.87,value)*face;
        // Keep eye sockets and brows legible against passing clouds. The
        // eyes are the most concentrated source of light in the whole face.
        col=mix(col,mix(vec3(.008,.13,.102),vec3(.17,.64,.34),shade),face*.58);
        col+=vec3(.68,1.35,.84)*(eyeLight+heart*(.49+.34*uCharge));
        col+=vec3(.31,.79,.46)*(1.-smoothstep(.03,.22,abs(edge)))*(1.-smoothstep(.82,1.,uForm));
        col+=vec3(.12,.32,.18)*(uFlash*(.4+rim)+uCharge*rim*.45);
        float density=.07+.27*mass+.39*sheath+.18*strand+.31*rim+.27*face+.12*features+.72*eyeLight+.47*heart+.44*glint;
        gl_FragColor=vec4(col,alpha*clamp(density,.045,.91));
        #include <colorspace_fragment>
      }`,
  });
}

function createAureole(group, uniforms) {
  const geometry=new T.PlaneGeometry(68,47);
  const material=new T.ShaderMaterial({
    uniforms, transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float uTime,uForm,uFade,uCharge,uFlash;varying vec2 p;
      ${noiseGLSL}
      void main(){
        vec2 q=p*vec2(1.40,1.);q.y-=.16;
        float r=length(q),a=atan(q.y,q.x),t=uTime*.13;
        float noise=.62*noise2(q*3.3+vec2(t,-t))+.38*noise2(q*8.9+vec2(-t,.5*t));
        float scallop=.024*sin(a*5.+t)+.015*sin(a*11.-t)+.07*(noise-.5);
        float ring=.60+scallop;
        float wake=exp(-abs(r-ring)*16.)*(.23+.77*noise);
        float rail=exp(-abs(r-ring+.012*sin(19.*a+1.4*t))*185.);
        rail*=smoothstep(.24,.75,.5+.5*sin(3.*a-1.8*t)+.7*(noise-.5));
        float dust=exp(-abs(r-(ring+.09))*43.)*pow(noise,3.);
        float runnel=.22*exp(-abs(r-ring-.08*sin(2.*a+noise*5.+t))*32.);
        float aura=smoothstep(.08,.9,uForm)*uFade;
        float strength=(wake*.29+rail*.17+dust*.65+.66*runnel+exp(-r*4.)*.15)*aura;
        strength*=1.-smoothstep(.80,1.,abs(p.y));
        gl_FragColor=vec4(mix(vec3(.008,.23,.12),vec3(.18,.72,.41),rail),strength*(1.+uCharge*.27+uFlash*.22));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(0,14.9,-5.7).multiplyScalar(auraScale);mesh.scale.setScalar(auraScale);
  mesh.renderOrder=-3;group.add(mesh);
  return ()=>{geometry.dispose();material.dispose();};
}

function createCurrents(group, uniforms) {
  const count=1700,seeds=new Float32Array(count*4);
  for(let i=0;i<seeds.length;i++){
    const n=Math.sin((i+1)*43.173)*4219.132;
    seeds[i]=n-Math.floor(n);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute('seed',new T.BufferAttribute(seeds,4));
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    vertexShader:`
      uniform float uTime,uForm,uCharge,uFade;attribute vec4 seed;varying float opacity,bright;
      const float tau=6.2831853;
      void main(){
        float t=uTime;float arc=floor(seed.w*8.);
        float phase=fract(seed.x+t*(.065+.043*seed.y));
        float angle=arc*tau/8.+phase*(1.5+seed.y*.48)+sin(arc+t*.20)*.28;
        float radius=mix(26.+8.*seed.w,3.3,phase)+sin(phase*7.+arc)*1.5;
        float above=step(5.,arc);
        float sourceY=mix(-7.+3.*sin(arc),30.+12.*seed.y,above);
        float sinkY=mix(8.+8.*seed.w,13.+12.*smoothstep(.38,.88,uForm),above);
        float rise=mix(sourceY,sinkY,phase);
        vec3 flow=vec3(cos(angle)*radius,rise+sin(phase*7.+arc)*2.2,sin(angle)*radius*.50);
        flow+=vec3(seed.y-.5,seed.z-.5,seed.w-.5)*(1.+3.*sin(phase*3.14159));
        vec4 mv=modelViewMatrix*vec4(flow,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((50.+120.*seed.z)/max(2.,-mv.z),1.,8.);
        float envelope=sin(phase*3.14159);
        opacity=uFade*min(1.,uForm*9.)*envelope*mix(1.,.73,smoothstep(.58,1.,uForm))*(.4+seed.y*.6);
        bright=seed.z+.25*uCharge;
      }`,
    fragmentShader:`varying float opacity,bright;void main(){
      vec2 s=gl_PointCoord*2.-1.;float d=dot(s,s);
      if(d>1.)discard;
      gl_FragColor=vec4(mix(vec3(.05,.49,.16),vec3(.57,1.,.70),bright),opacity*exp(-3.*d));
      #include <colorspace_fragment>
    }`,
  });
  const dust=new T.Points(geometry,material);dust.frustumCulled=false;dust.scale.setScalar(auraScale);group.add(dust);
  return ()=>{geometry.dispose();material.dispose();};
}

// Four translucent filaments hang around the broken lower silhouette. Their
// roots and crests move at different rates, like currents feeding the figure.
function createVeil(group,uniforms){
  const geometry=new T.PlaneGeometry(1,1,5,60);
  const materials=[];
  for(const side of [-1,1])for(const layer of [0,1]){
    const material=new T.ShaderMaterial({
      uniforms:{...uniforms,sideSign:{value:side},layer:{value:layer}},
      transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      vertexShader:`
        varying vec2 st;uniform float uTime,uCharge,sideSign,layer;
        void main(){
          st=uv; float t=uv.y,phase=uTime*.36+layer*2.4+sideSign*.9;
          float curve=sin(t*3.14159),rip=sin(t*6.9-phase)*curve;
          float radius=mix(5.+layer*5.,9.+layer*3.,t)+curve*(8.3+3.*layer)+rip*(1.1+uCharge);
          float across=(uv.x-.5)*(.15+curve)*mix(9.,3.,layer);
          vec3 pos=vec3(sideSign*(radius+across),-6.4+t*(22.+2.*layer)+rip*1.6,
            .8+layer*2.+curve*3.7+cos(t*6.2-phase)*1.2+across*.43);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:`
        varying vec2 st;uniform float uTime,uForm,uFade,uCharge,layer;
        ${noiseGLSL}
        void main(){
          float t=st.y,s=st.x*2.-1.,n=noise2(vec2(st.x*3.+3.*st.y,st.y*6.-uTime*.22));
          float edge=abs(s+.23*sin(t*9.-uTime*.4)+.24*(n-.5));
          float body=exp(-edge*edge*6.)*mix(.35,1.,n);
          float contour=exp(-abs(edge-.28-.09*sin(t*8.-uTime*.24))*30.);
          float strands=pow(.5+.5*sin(25.*s+7.*t+4.*n-uTime*.8),6.);
          float weight=smoothstep(.0,.19,st.y)*(1.-smoothstep(.74,1.,st.y))*smoothstep(.07,.65,uForm)*uFade;
          float strength=(.31*body+.38*contour+.17*strands*body)*(1.+.55*uCharge)*weight;
          gl_FragColor=vec4(mix(vec3(.015,.43,.13),vec3(.25,.93,.47),contour+layer*.3),strength);
          #include <colorspace_fragment>
        }`,
    });
    material.userData.effectFamily="spirit-veil";
  const veil=new T.Mesh(geometry,material);veil.frustumCulled=false;veil.renderOrder=1;veil.scale.setScalar(auraScale);group.add(veil);materials.push(material);
  }
  return ()=>{geometry.dispose();for(const m of materials)m.dispose();};
}

// Two instanced draws put soft, evolving cloud banks behind and in front of
// the projection. Hand clouds travel with the animation, including the slam.
function createMistBanks(group,uniforms){
  // Position in projection space, billboard dimensions, hand anchor.
  const back=[
    [-21,19,-5,27,15,0],[22,16,-4,30,19,0],[-12,31,-7,20,20,0],
    [12,33,-7,20,20,0],[0,19,-10,34,27,0],[-28,6,-3,24,13,0],
    [25,7,-3,26,16,0],[0,2,-5,36,13,0],[0,43,-4,18,12,0],
  ];
  const front=[
    [-18,8,7,22,12,0],[19,12,7,22,11,0],[-8,2,8,24,9,0],
    [10,4,9,21,10,0],[0,0,0,14,11,1],[0,0,0,14,11,2],
  ];
  const layers=[];
  for(const [layer,banks] of [back,front].entries()){
    const quad=new T.PlaneGeometry(1,1);
    const geometry=new T.InstancedBufferGeometry().copy(quad);
    quad.dispose();
    const centers=[],sizes=[];
    banks.forEach(([x,y,z,w,h,anchor],i)=>{
      centers.push(x,y,z,anchor);sizes.push(w,h,(i+layer*.55)*3.731);
    });
    geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(centers),4));
    geometry.setAttribute('cloud',new T.InstancedBufferAttribute(new Float32Array(sizes),3));
    geometry.instanceCount=banks.length;
    const mat=new T.ShaderMaterial({
      uniforms:{...uniforms,frontLayer:{value:layer}},transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        uniform float uTime;uniform vec3 uAnchor,uPalmL,uPalmR;
        attribute vec4 origin;attribute vec3 cloud;varying vec2 st;varying float seed;
        void main(){
          st=uv*2.-1.;seed=cloud.z;
          vec3 o=origin.xyz+uAnchor;
          if(origin.w>.5)o=origin.w>1.5?uPalmR:uPalmL;
          float t=uTime*.27+seed;
          o+=vec3(1.2*sin(t),.91*sin(t*.71),.54*cos(t));
          vec4 eye=viewMatrix*vec4(o,1.);
          eye.xy+=position.xy*cloud.xy*1.25;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float uTime,uForm,uFade,uCharge,frontLayer;varying vec2 st;varying float seed;
        ${noiseGLSL}
        void main(){
          vec2 p=st;float t=uTime*.21;
          float d=dot(p,p);
          if(d>1.13)discard;
          vec2 drift=vec2(t*.7-seed,t*.57+seed*.7);
          vec2 curl=vec2(noise2(p*2.1+drift),noise2(p*2.4-drift.yx));
          float rolling=mist(p*2.8+curl*1.5+vec2(seed,-t));
          float bank=1.-smoothstep(.08,.94,d+(rolling-.52)*.76);
          float plume=smoothstep(.30,.69,rolling);
          float lace=exp(-abs(rolling-.62)*21.)*plume;
          float strength=bank*(.08+.47*plume+.23*lace)*mix(.93,.69,frontLayer);
          strength*=smoothstep(.025,.61,uForm)*uFade*(1.+.16*uCharge);
          vec3 tint=mix(vec3(.035,.28,.205),vec3(.25,.70,.45),plume+.12*lace);
          gl_FragColor=vec4(tint,strength);
          #include <colorspace_fragment>
        }`,
    });
    mat.userData.effectFamily="spirit-cloud";
  const cloud=new T.Mesh(geometry,mat);cloud.frustumCulled=false;cloud.renderOrder=layer?2:-4;
    group.add(cloud);layers.push(cloud);
  }
  return ()=>{for(const cloud of layers){cloud.geometry.dispose();cloud.material.dispose();}};
}

// Pose targets are world directions in the stationary projection's frame.
// Retain the wrist twist and secondary sleeve motion from the authored clip.
const poses={
  seal:{
    wind:[[.64,-.35,.63],[-.83,.49,.42],[-.52,.89,-.01],[.16,.99,.07]],
    release:[[.94,-.21,.26],[.75,-.34,.58],[-.32,-.38,.91],[.13,-.75,.77]],
  },
  sweep:{
    wind:[[.48,-.68,.54],[-.83,.48,.25],[-.71,-.37,.57],[.85,.60,.21]],
    release:[[.40,.19,.96],[-.19,.17,1.],[-.87,.05,.53],[-.72,.23,.63]],
  },
  orb:{
    wind:[[.95,.26,.20],[.43,.89,.21],[-.95,.26,.20],[-.43,.89,.21]],
    release:[[.38,-.12,.95],[-.48,.11,.98],[-.38,-.12,.95],[.48,.11,.98]],
  },
  pillars:{
    wind:[[.73,.63,.23],[-.14,.96,.26],[-.73,.63,.23],[.14,.96,.26]],
    release:[[.52,-.78,.30],[-.45,-.48,.76],[-.52,-.78,.30],[.45,-.48,.76]],
  },
  clasp:{
    wind:[[.57,-.56,.52],[-.74,.47,.33],[-.57,-.56,.52],[.74,.47,.33]],
    release:[[.71,-.52,.42],[-.81,.51,.31],[-.71,-.52,.42],[.81,.51,.31]],
  },
  bloodTide:{
    wind:[[.88,.36,.23],[.15,.97,.18],[-.88,.36,.23],[-.15,.97,.18]],
    release:[[.50,-.41,.77],[-.45,-.43,.78],[-.50,-.41,.77],[.45,-.43,.78]],
  },
};
const ready=[[.53,-.72,.4],[-.13,.13,.96],[-.68,-.49,.45],[.08,.58,.82]];

function createConductingRig(model){
  const nodes=['upperarm_l','lowerarm_l','upperarm_r','lowerarm_r'].map(name=>model.getObjectByName(name));
  const ends=['lowerarm_l','hand_l','lowerarm_r','hand_r'].map(name=>model.getObjectByName(name));
  const saves=nodes.map(()=>new T.Quaternion());
  const clavicle=model.getObjectByName('clavicle_r'),wrist=model.getObjectByName('hand_r');
  const chest=model.getObjectByName('spine_02'),leftWrist=ends[1];
  const accentNodes=[chest,leftWrist,wrist],accentBases=accentNodes.map(()=>new T.Quaternion());
  const positions=[clavicle,nodes[3],wrist];
  const basePositions=positions.map(()=>new T.Vector3());
  const a=new T.Vector3(),b=new T.Vector3(),to=new T.Vector3(),offset=new T.Vector3();
  const rot=new T.Quaternion(),invParent=new T.Quaternion(),world=new T.Quaternion();
  const shoulder=new T.Vector3(),elbow=new T.Vector3(),hand=new T.Vector3();
  const center=new T.Vector3(),goal=new T.Vector3(),axis=new T.Vector3(),pole=new T.Vector3(),joint=new T.Vector3();
  const uprightBasis=new T.Matrix4(),palmUp=new T.Vector3(0,1,0),palmNormal=new T.Vector3(),palmTangent=new T.Vector3();
  let claspSeparation=0,claspRecoil=0;
  function aimSegment(bone,tip,destination){
    bone.getWorldPosition(a);tip.getWorldPosition(b).sub(a).normalize();
    to.subVectors(destination,a).normalize();
    bone.getWorldQuaternion(world);
    world.premultiply(rot.setFromUnitVectors(b,to));
    bone.parent.getWorldQuaternion(invParent).invert();
    bone.quaternion.multiplyQuaternions(invParent,world);
  }
  function closePalms(weight,separation,recoil){
    const left=nodes[0],right=nodes[2];
    if(!left||!right)return;
    left.getWorldPosition(center).add(right.getWorldPosition(a)).multiplyScalar(.5);
    for(const [i,sign] of [[0,1],[2,-1]]){
      const upper=nodes[i],lower=nodes[i+1],palm=ends[i+1];
      if(!lower||!palm)continue;
      upper.getWorldPosition(shoulder);lower.getWorldPosition(elbow);palm.getWorldPosition(hand);
      const upperLength=shoulder.distanceTo(elbow),lowerLength=elbow.distanceTo(hand);
      const palmInset=(i===0?5.1:5.4)*palm.getWorldScale(a).y;
      goal.set(center.x+sign*(palmInset+separation),center.y+1.5+7*recoil,center.z+12-7*recoil);
      goal.lerpVectors(hand,goal,weight);
      axis.subVectors(goal,shoulder);
      const distance=T.MathUtils.clamp(axis.length(),Math.abs(upperLength-lowerLength)+.01,upperLength+lowerLength-.01);
      axis.normalize();goal.copy(shoulder).addScaledVector(axis,distance);
      // Solve each arm separately; the source rig has unequal forearm lengths.
      pole.set(sign,-1,.13).addScaledVector(axis,-(sign*axis.x-axis.y+.13*axis.z)).normalize();
      const along=(upperLength*upperLength-lowerLength*lowerLength+distance*distance)/(2*distance);
      joint.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
      aimSegment(upper,lower,joint);aimSegment(lower,palm,goal);
      palmNormal.set(-sign,0,0);
      palmTangent.crossVectors(palmNormal,palmUp);
      uprightBasis.makeBasis(palmTangent,palmNormal,palmUp);
      palm.getWorldQuaternion(world).slerp(rot.setFromRotationMatrix(uprightBasis),weight);
      palm.parent.getWorldQuaternion(invParent).invert();
      palm.quaternion.multiplyQuaternions(invParent,world);
    }
  }
  let applied=false;
  return {
    restore(){
      if(applied){
        nodes.forEach((n,i)=>{if(n)n.quaternion.copy(saves[i]);});
        positions.forEach((n,i)=>{if(n)n.position.copy(basePositions[i]);});
        accentNodes.forEach((n,i)=>{if(n)n.quaternion.copy(accentBases[i]);});
      }
      applied=false;
    },
    apply(skill,stage,p,clasp,tide){
      const gesture=poses[skill];
      let weight=1,release=0;
      if(stage==='windup')weight=smooth(0,skill==='seal'?.52:.66,p);
      else if(stage==='active'){
        release=smooth(0,skill==='sweep'?.42:skill==='seal'?.22/.94:.36,p);
        if(skill==='sweep')weight=1-smooth(.63,1,p);
      }else {release=1;weight=skill==='sweep'?0:1-smooth(0,stage==='exposed'?.27:.72,p);}
      if(clasp){
        weight=clasp.stage==='closing'?smooth(0,.075,clasp.closure):1;
        const opening=smooth(.10,.23,clasp.closure);
        const closing=1-smooth(.23,1,clasp.closure);
        claspRecoil=clasp.stage==='broken'?smooth(0,.28,clasp.age):0;
        claspSeparation=T.MathUtils.lerp(20*opening*closing,23,claspRecoil);
      }
      if(tide){
        weight=tide.stage==='rising'?smooth(0,.65,tide.progress):1;
        release=tide.stage==='rising'?0:tide.stage==='breaking'?smooth(.22,1,tide.progress):1;
      }
      applied=true;
      positions.forEach((n,i)=>{if(n)basePositions[i].copy(n.position);});
      accentNodes.forEach((n,i)=>{if(n)accentBases[i].copy(n.quaternion);});
      if(chest&&gesture){
        const incline=skill==='seal'?T.MathUtils.lerp(-.105,.29,release):skill==='sweep'?.14*release:
          skill==='bloodTide'?T.MathUtils.lerp(-.20,.39,release):skill==='clasp'?.14-.44*claspRecoil:.05*(release-.3);
        chest.getWorldQuaternion(world);
        a.set(1,0,0).applyQuaternion(world.invert());
        chest.quaternion.multiply(rot.setFromAxisAngle(a,incline*weight));
      }
      if(skill==='seal'&&clavicle){
        const raised=weight*(1-release);
        // A column of vapour carries the shoulder upward. Give the gathering
        // hand headroom above the crown even on this short-armed source rig.
        clavicle.parent.getWorldQuaternion(invParent).invert();
        a.set(0,16.5*raised,0).applyQuaternion(invParent);
        clavicle.position.add(a);
        if(nodes[3])nodes[3].position.multiplyScalar(1+.23*raised);
        if(wrist)wrist.position.multiplyScalar(1+.22*raised);
      }
      for(let i=0;i<nodes.length;i++){
        const n=nodes[i],end=ends[i];
        if(!n||!end)continue;
        saves[i].copy(n.quaternion);
        n.getWorldPosition(a);end.getWorldPosition(b);b.sub(a).normalize();
        let amount=release;
        if(skill==='pillars'&&stage==='active')amount=T.MathUtils.lerp(.08+.90*smooth(0,.35,.5-.5*Math.cos(p*18.85+(i<2?0:Math.PI))),1,smooth(.90,1,p));
        if(skill==='orb'&&stage==='active')amount=T.MathUtils.lerp(.13+.84*(.5-.5*Math.cos(p*18.85+(i<2?0:Math.PI))),1,smooth(.91,1,p));
        to.fromArray(ready[i]);
        if(gesture){
          offset.fromArray(gesture.wind[i]).lerp(a.fromArray(gesture.release[i]),amount);
          to.lerp(offset,weight);
        }
        to.normalize();
        n.getWorldQuaternion(world);
        rot.setFromUnitVectors(b,to);
        invParent.copy(world).premultiply(rot);
        // Face the full direction for dramatic casts. The material disperses
        // stretched sleeve connections into ribbons of passing vapour.
        const angle=world.angleTo(invParent);
        const limit=gesture?2.98:(i%2===0?1.12:1.24);
        world.slerp(invParent,Math.min(1,limit/Math.max(angle,.001)));
        n.parent.getWorldQuaternion(invParent).invert();
        n.quaternion.multiplyQuaternions(invParent,world);
      }
      if(skill==='clasp'&&weight)closePalms(weight,claspSeparation,claspRecoil);
      const hand=skill==='seal'?wrist:skill==='sweep'?leftWrist:null;
      if(hand&&weight){
        // The original left-hand jewel sits on the local +Y palm axis.
        // Turn the gathering palm skyward, then point it into the release.
        hand.getWorldQuaternion(world);
        a.set(0,1,0).applyQuaternion(world);
        to.set(0,1,0).lerp(offset.set(0,skill==='seal'?-.97:.13,skill==='seal'?.23:.99),release).normalize();
        rot.setFromUnitVectors(a,to);
        invParent.copy(world).premultiply(rot);
        world.slerp(invParent,weight);
        hand.parent.getWorldQuaternion(invParent).invert();
        hand.quaternion.multiplyQuaternions(invParent,world);
      }
    },
  };
}

export async function loadCaveSpiritAvatar(){
  const model=await loadEnemyAvatar('Nemesis',{scale});
  const group=new T.Group();group.name='无敌尊上 · 灵识';
  const island=CAVE_LAYOUT.boss;
  group.position.set(island.center.x,0,island.center.z-island.depth*.5-20);
  group.add(model.group);
  const uniforms=phaseUniforms(); uniforms.uAnchor.value.copy(group.position);
  const skins=[];
  model.group.traverse(node=>{
    if(!node.isMesh)return;
    const material=bodyMaterial(node.material,uniforms);
    skins.push(material);node.material=material;node.receiveShadow=false;node.castShadow=false;
  });
  const clearHalo=createAureole(group,uniforms),clearCurrents=createCurrents(group,uniforms);
  const clearVeil=createVeil(group,uniforms),clearMist=createMistBanks(group,uniforms);
  const rig=createConductingRig(model.group);
  const socketBones={
    left:model.group.getObjectByName('hand_l'),right:model.group.getObjectByName('hand_r'),
    core:model.group.getObjectByName('spine_03'),
  };
  const head=model.group.getObjectByName('head');
  let clock=0,flash=0,lastHit=0,neckBent=false;
  const headBase=new T.Quaternion(),tilt=new T.Quaternion(),worldHead=new T.Quaternion(),pitch=new T.Vector3();
  const anchor={x:0,y:footY,z:0};
  function update(dt,state){
    clock+=dt;
    const {phase,skill,progress=0}=state;
    group.visible=phase!=='dead';
    if(!group.visible)return;
    const dying=phase==='dying',forming=phase==='forming';
    const cast=['windup','active','exposed','recover','reflected'].includes(phase);
    let role='Idle',cycle;
    if(cast){
      role=skill==='seal'?'DivineExecution':skill==='sweep'?'Attack':'Cast';
      cycle=phase==='windup'?.47*progress:phase==='active'?.47+.28*progress:
        phase==='exposed'?.75+.03*progress:.78+.22*progress;
    }
    rig.restore();
    if(neckBent){head.quaternion.copy(headBase);neckBent=false;}
    if(state.hitSerial>lastHit){
      lastHit=state.hitSerial;
      model.hit({amount:1,direction:{x:0,z:-1},strength:.74});
    }
    model.update(dt,{position:anchor,heading:0,state:'Idle',animationRole:role,animationSerial:state.sequence,
      animationPhase:cycle});
    rig.apply(cast?skill:null,phase,progress,state.clasp,state.bloodTide);
    if(head){
      const dip=dying?.31*smooth(.0,.70,progress):forming?.19*(1-smooth(.55,1,progress)):
        skill==='seal'&&phase==='windup'?-.10*smooth(.05,.54,progress):
        skill==='seal'&&phase==='active'?.21*Math.sin(Math.PI*progress):
        phase==='exposed'?.13*Math.sin(Math.PI*progress):phase==='reflected'?-.16*Math.sin(Math.PI*progress):0;
      if(dip){
        headBase.copy(head.quaternion);head.getWorldQuaternion(worldHead);
        pitch.set(1,0,0).applyQuaternion(worldHead.invert());
        head.quaternion.multiply(tilt.setFromAxisAngle(pitch,dip));neckBent=true;
      }
      head.localToWorld(uniforms.uEyeL.value.set(6.1,15.,7.85));
      head.localToWorld(uniforms.uEyeR.value.set(-11.1,15.,7.85));
    }
    socketBones.core?.localToWorld(uniforms.uHeart.value.set(-2.4,-3.2,12.1));
    socketBones.left?.localToWorld(uniforms.uPalmL.value.set(0,5.1,0));
    socketBones.right?.localToWorld(uniforms.uPalmR.value.set(0,5.4,0));
    flash=Math.max(flash*Math.exp(-dt*7.5),state.flash||0);
    uniforms.uTime.value=clock;uniforms.uFlash.value=flash;
    uniforms.uForm.value=forming?progress:dying?1-smooth(.1,.96,progress):1;
    uniforms.uFade.value=dying?1-smooth(.08,.97,progress):1;
    uniforms.uCharge.value=phase==='windup'?progress:phase==='active'?1-progress:0;
  }
  function getSocket(name,target=new T.Vector3()){
    if(name==='eyes')return target.lerpVectors(uniforms.uEyeL.value,uniforms.uEyeR.value,.5);
    if(name==='core')return target.copy(uniforms.uHeart.value);
    if(name==='right')return target.copy(uniforms.uPalmR.value);
    if(name==='left')return target.copy(uniforms.uPalmL.value);
    return target.copy(group.position);
  }
  group.visible=false;
  return {group,height:47,update,getSocket,hit(){flash=1;},
    dispose(){rig.restore();model.dispose();clearHalo();clearCurrents();clearVeil();clearMist();for(const material of skins)material.dispose();group.removeFromParent();}};
}
