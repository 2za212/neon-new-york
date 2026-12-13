import * as T from 'three';
import {wristMotion} from './island-wrist-motion.js';
import {mountain} from './island-spirit-cast.js';
import {riteMotion} from './island-rite-motion.js';
import {createSpiritCollapse} from './island-spirit-collapse.js';
import {createSpiritChains} from './island-spirit-chains.js';
import {sealedEntry} from './island-sealed-entry.js';
import {sealWeather} from './island-seal-tempest.js';
import {loadEnemyAvatar} from './avatar.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const scale = 57.4;
const footY = -45.55;
const auraScale = scale / 34;
const smooth = (low, high, value) => T.MathUtils.smoothstep(value, low, high);
const phaseUniforms = () => ({
  uTime:{value:0}, uForm:{value:0}, uFade:{value:1}, uFlash:{value:0},
  uCharge:{value:0}, uAnchor:{value:new T.Vector3()},uHeartLight:{value:1},uGaze:{value:1},
  uPalmL:{value:new T.Vector3()},uPalmR:{value:new T.Vector3()},
  uEyeL:{value:new T.Vector3()},uEyeR:{value:new T.Vector3()},uHeart:{value:new T.Vector3()},
  uCuffL:{value:new T.Vector4()},uCuffR:{value:new T.Vector4()},
  uBinding:{value:0},uRupture:{value:0},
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
      uniform float uTime,uForm,uFade,uCharge,uFlash,uHeartLight,uGaze;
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
        col+=vec3(.68,1.35,.84)*(eyeLight*uGaze+heart*(.49+.34*uCharge)*uHeartLight);
        col+=vec3(.065,.33,.28)*(1.-smoothstep(.008,.115,abs(edge)))*(1.-smoothstep(.8,1.,uForm))*(.36+.5*mass+.47*rim);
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

// Eight currents, in the same local coordinates and clock as the aureole.
// Native draws use two fixed jade batches instead of a point-sprite shader.
function createCurrents(group,uniforms){
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const geometry=new T.BoxGeometry(),stamp=new T.Object3D();
  const tangent=new T.Vector3(),forward=new T.Vector3(0,0,1),mask=new T.Vector3();
  const batches=['#123b40','#42796e'].map((tint,i)=>{
    const material=new T.ShaderMaterial({uniforms:{
      tint:{value:new T.Color(tint)},time:uniforms.uTime,glyph:{value:0},
    }});
    material.userData.effectFamily='island-jade';
    const mesh=new T.InstancedMesh(geometry,material,72);
    mesh.name=i?'灵识流尘 · 青玉':'灵识流尘 · 墨玉';
    mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  });
  const hash=i=>{
    const n=Math.sin((i+1)*43.173)*4219.132;
    return n-Math.floor(n);
  };
  const seeds=Array.from({length:144},(_,i)=>{
    const arc=i%8,lane=Math.floor(i/8);
    const y=hash(i*4+1),w=(arc+hash(i*4+3))/8;
    return {arc,batch:batches[(lane+arc)%2],offset:(lane+hash(i*4))/18,
      y,z:hash(i*4+2),w,source:arc>=5?30+12*y:-7+3*Math.sin(arc)};
  });
  function update(death=0){
    for(const mesh of batches){mesh.visible=false;mesh.count=0;}
    const t=uniforms.uTime.value,form=uniforms.uForm.value;
    const fade=uniforms.uFade.value*Math.min(1,form*9)*(1-smooth(.02,.30,death));
    if(reduced?.matches||fade<=0)return;
    mask.lerpVectors(uniforms.uEyeL.value,uniforms.uEyeR.value,.5).sub(group.position);
    const crown=13+12*smooth(.38,.88,form);
    for(const {arc,batch,offset,y,z,w,source} of seeds){
      const phase=(offset+t*(.065+.043*y))%1;
      const turn=1.5+y*.48,angle=arc*Math.PI/4+phase*turn+Math.sin(arc+t*.2)*.28;
      const sn=Math.sin(angle),cs=Math.cos(angle),bend=phase*7+arc;
      const radius=T.MathUtils.lerp(26+8*w,3.3,phase)+Math.sin(bend)*1.5;
      const rise=(arc>=5?crown:8+8*w)-source;
      const pulse=Math.sin(phase*Math.PI),spread=1+3*pulse;
      const pos=stamp.position.set(cs*radius+(y-.5)*spread,
        source+rise*phase+Math.sin(bend)*2.2+(z-.5)*spread,
        sn*radius*.5+(w-.5)*spread).multiplyScalar(auraScale);
      // Feather the perimeter of the moving mask and mute the back arc.
      const clear=smooth(9,16,Math.hypot(pos.x-mask.x,pos.y-mask.y));
      const depth=.72+.28*smooth(-12,12,pos.z);
      const length=(.099+.048*z+.011*uniforms.uCharge.value)*Math.sqrt(pulse)*depth*fade*clear;
      if(length<.025)continue;
      const dr=3.3-(26+8*w)+Math.cos(bend)*10.5;
      tangent.set(cs*dr-sn*radius*turn,rise+15.4*Math.cos(bend),.5*(sn*dr+cs*radius*turn));
      stamp.quaternion.setFromUnitVectors(forward,tangent.normalize());
      stamp.scale.set(length*.33,length*.22,length);
      stamp.updateMatrix();batch.setMatrixAt(batch.count++,stamp.matrix);
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  return {update,dispose(){
    for(const mesh of batches){mesh.removeFromParent();mesh.dispose();mesh.material.dispose();}
    geometry.dispose();
  }};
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
    wind:[[.64,-.35,.63],[-.83,.49,.42],[-.68,.69,.38],[.24,.88,.48]],
    release:[[.94,-.21,.26],[.75,-.34,.58],[-.32,-.28,.94],[.18,-.68,.83]],
  },
  sweep:{
    wind:[[.48,-.68,.54],[-.83,.48,.25],[-.71,-.37,.57],[.85,.60,.21]],
    release:[[.40,.19,.96],[-.19,.17,1.],[-.87,.05,.53],[-.72,.23,.63]],
  },
  orb:{
    wind:[[.88,.37,.35],[-.08,.87,.58],[-.89,-.18,.55],[-.44,.61,.73]],
    release:[[.45,-.29,.91],[-.32,.06,1.],[-.44,-.27,.93],[.23,-.03,1.]],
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
    wind:[[.73,-.26,.53],[-.42,.81,.48],[-.87,-.24,.40],[.31,.75,.63]],
    release:[[.62,-.28,.76],[-.55,-.37,.82],[-.63,-.37,.73],[.39,-.58,.72]],
  },
};
// The distant hand conducts a separate seal. Keep the elbow outside the
// chest and the palm above the fog line, where the player can see it turn.
const projectSeal={
  wind:[[-.66,.66,.40],[.52,.79,.38]],
  release:[[-.72,-.51,.54],[.58,.11,.88]],
};
// Shoulder recoil leads, fingers lose tension, both forearms sweep back
// in to protect the sternum before returning to the combat stance.
const broken=[[.86,-.54,.30],[.05,-.83,.58],[-.75,-.64,.39],[-.31,-.85,.47]];
const guard=[[.57,-.60,.59],[-.91,.46,.36],[-.55,-.64,.51],[.85,.37,.58]];
const ready=[[.53,-.72,.4],[-.13,.13,.96],[-.68,-.49,.45],[.08,.58,.82]];
const tethered=[[.67,-.68,.26],[-.41,-.57,.65],[-.47,-.78,.35],[.53,-.45,.61]];
const strainPose=[[.95,.14,.28],[.16,.67,.75],[-.87,.31,.38],[-.31,.6,.78]];
const scoop=[[.79,-.60,.43],[-.20,-.32,.94],[-.71,-.61,.43],[.33,-.40,.89]];
const deflect=[[.96,-.23,.32],[.15,.69,.59],[-.68,-.60,.36],[-.43,-.62,.78]];
const spent=[[.64,-.54,.51],[-.56,.03,.72],[-.87,-.33,.48],[-.09,-.54,.86]];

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
  const tilt=new T.Quaternion();
  const rebound=new T.Quaternion(),backAxis=new T.Vector3();
  function aimSegment(bone,tip,destination){
    bone.getWorldPosition(a);tip.getWorldPosition(b).sub(a).normalize();
    to.subVectors(destination,a).normalize();
    bone.getWorldQuaternion(world);
    world.premultiply(rot.setFromUnitVectors(b,to));
    bone.parent.getWorldQuaternion(invParent).invert();
    bone.quaternion.multiplyQuaternions(invParent,world);
  }
  function closePalms(weight,rite){
    const left=nodes[0],right=nodes[2];
    if(!left||!right)return;
    left.getWorldPosition(center).add(right.getWorldPosition(a)).multiplyScalar(.5);
    for(const [i,sign] of [[0,1],[2,-1]]){
      const upper=nodes[i],lower=nodes[i+1],palm=ends[i+1];
      if(!lower||!palm)continue;
      upper.getWorldPosition(shoulder);lower.getWorldPosition(elbow);palm.getWorldPosition(hand);
      const upperLength=shoulder.distanceTo(elbow),lowerLength=elbow.distanceTo(hand);
      const palmInset=(i===0?5.1:5.4)*palm.getWorldScale(a).y;
      // The struck side opens first. The other hand follows the force
      // through the shoulders a few frames later, then fights it back.
      const kick=sign===rite.side?rite.shock:rite.echo*.61;
      const lift=sign===rite.side?1:-.46;
      const spread=rite.separation+kick*6.1*(1-rite.split);
      goal.set(center.x+sign*(palmInset+spread),center.y+1.5+lift*(kick*4.5+rite.split*5.1),
        center.z+12+rite.release*4-rite.split*6-kick*3.4);
      goal.lerpVectors(hand,goal,weight);
      axis.subVectors(goal,shoulder);
      const distance=T.MathUtils.clamp(axis.length(),Math.abs(upperLength-lowerLength)+.01,upperLength+lowerLength-.01);
      axis.normalize();goal.copy(shoulder).addScaledVector(axis,distance);
      // Solve each arm separately; the source rig has unequal forearm lengths.
      pole.set(sign,-1,.13).addScaledVector(axis,-(sign*axis.x-axis.y+.13*axis.z)).normalize();
      const along=(upperLength*upperLength-lowerLength*lowerLength+distance*distance)/(2*distance);
      joint.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
      aimSegment(upper,lower,joint);aimSegment(lower,palm,goal);
      palmNormal.set(-sign,0,kick*.41+rite.split*.63).normalize();
      palmTangent.crossVectors(palmNormal,palmUp);
      uprightBasis.makeBasis(palmTangent,palmNormal,palmUp);
      palm.getWorldQuaternion(world).slerp(rot.setFromRotationMatrix(uprightBasis),weight);
      palm.parent.getWorldQuaternion(invParent).invert();
      palm.quaternion.multiplyQuaternions(invParent,world);
    }
  }
  let applied=false,heldStrain=0;
  return {
    restore(){
      if(applied){
        nodes.forEach((n,i)=>{if(n)n.quaternion.copy(saves[i]);});
        positions.forEach((n,i)=>{if(n)n.position.copy(basePositions[i]);});
        accentNodes.forEach((n,i)=>{if(n)n.quaternion.copy(accentBases[i]);});
      }
      applied=false;
    },
    // Called after gameplay sockets have been sampled. The strike cannot
    // move the target of another projectile already travelling toward it.
    recoil(hit,force){
      if(!chest||hit<=0)return;
      const bend=hit*Math.sin((1-hit)*Math.PI*1.4);
      chest.getWorldQuaternion(rebound);
      backAxis.set(1,0,0).applyQuaternion(rebound.invert());
      chest.quaternion.multiply(rebound.setFromAxisAngle(backAxis,-.32*bend*force));
    },
    apply(skill,state,motion,rite,stance){
      const {phase:stage,progress:p=0,orbs=[],enraged,elapsed,wristBroken:brokenWrist}=state;
      const gesture=poses[skill],exposed=stage==='exposed'&&!rite;
      const stagger=exposed?smooth(0,.11,p)*(1-smooth(.71,.96,p)):0;
      const cover=exposed?smooth(.65,.89,p)*(1-smooth(.89,1,p)):0;
      let weight=1,release=0;
      if(stage==='windup')weight=smooth(0,skill==='seal'?.68:.66,p);
      else if(stage==='active'){
        release=smooth(0,skill==='sweep'?.42:skill==='seal'?.22/.75:.36,p);
        if(skill==='sweep')weight=1-smooth(.63,1,p);
      }else {release=1;weight=skill==='sweep'?0:1-smooth(0,stage==='exposed'?.27:.72,p);}
      if(skill==='seal'&&stage==='active'&&Number.isFinite(elapsed))release=smooth(0,.22,elapsed);
      if(motion){release=1;weight=1-motion.withdraw;}
      if(rite){weight=rite.engage;release=rite.release;}
      const projecting=skill==='seal'&&state.wrist;
      // The seal checks the shoulder at impact, then the caster strains
      // against the bind. A broken seal gets a separate recoil below.
      if(motion?.bound){
        const {age,progress}=state.wrist;
        const hit=state.lastBossHit;
        const since=hit?.atWrist?state.time-hit.at:Infinity;
        const impact=smooth(0,.055,since)*(1-smooth(.055,.19,since));
        heldStrain=(smooth(.32,.94,age)+.49*impact)*(1-smooth(.69,1,progress));
      }else if(!motion?.coil)heldStrain=0;
      const strain=motion?.coil?heldStrain*(1-smooth(0,.11,state.wrist.age)):heldStrain;
      applied=true;
      positions.forEach((n,i)=>{if(n)basePositions[i].copy(n.position);});
      accentNodes.forEach((n,i)=>{if(n)accentBases[i].copy(n.quaternion);});
      const entry=stance.entry;
      if(chest&&(gesture||stance.fury||entry)){
        const incline=skill==='seal'?T.MathUtils.lerp(-.105,.29,release):skill==='sweep'?.14*release:
          skill==='bloodTide'?.43:skill==='clasp'?.24:skill==='orb'?.087+.12*release:.05*(release-.3);
        const pitch=entry?.pitch??rite?.pitch??(incline*weight+stagger*(.29-.62*(1-smooth(.085,.3,p)))-cover*.14);
        const lean=(.066*stance.fury+.071*stance.last-.143*stance.flare)*(1-stagger);
        const bank=(entry?.bank??rite?.bank??0)-.071*stance.last;
        chest.getWorldQuaternion(world);
        a.set(1,0,0).applyQuaternion(world.invert());
        b.set(0,0,1).applyQuaternion(world);
        chest.quaternion.multiply(rot.setFromAxisAngle(a,pitch+lean)).multiply(tilt.setFromAxisAngle(b,bank));
      }
      if(chest&&motion){
        const {side,press,recoil,loaded,follow}=motion;
        chest.getWorldQuaternion(world);
        a.set(0,1,0).applyQuaternion(world.invert());
        chest.quaternion.multiply(rot.setFromAxisAngle(a,side*(.29*follow-.23*loaded)));
        chest.getWorldQuaternion(world);
        a.set(1,0,.26).normalize().applyQuaternion(world.invert());
        chest.quaternion.multiply(rot.setFromAxisAngle(a,.085*press-.25*recoil-.135*loaded+.061*follow-.053*strain));
      }
      if(skill==='seal'&&clavicle){
        const raised=weight*(1-release);
        // A column of vapour carries the shoulder upward. Give the gathering
        // hand headroom above the crown even on this short-armed source rig.
        clavicle.parent.getWorldQuaternion(invParent).invert();
        a.set(-1.9*raised,6.1*raised,2.5*raised);
        if(motion){
          a.x+=motion.side*(3.7*motion.follow-2.4*motion.loaded);
          a.y+=1.7*motion.recoil-.7*motion.press;
          a.z+=1.5*motion.press+3.2*motion.follow-2.7*motion.loaded;
        }
        a.applyQuaternion(invParent);
        clavicle.position.add(a);
        if(!projecting){
          if(nodes[3])nodes[3].position.multiplyScalar(1+.23*raised);
          if(wrist)wrist.position.multiplyScalar(1+.22*raised);
        }
      }
      for(let i=0;i<nodes.length;i++){
        const n=nodes[i],end=ends[i];
        if(!n||!end)continue;
        saves[i].copy(n.quaternion);
        n.getWorldPosition(a);end.getWorldPosition(b);b.sub(a).normalize();
        let amount=release;
        if(skill==='pillars'&&stage==='active')amount=T.MathUtils.lerp(.08+.90*smooth(0,.35,.5-.5*Math.cos(p*18.85+(i<2?0:Math.PI))),1,smooth(.90,1,p));
        if(skill==='orb'&&(stage==='active'||stage==='windup')){
          // The alternating wrists lead the shot, follow through, then open
          // again. Take the cue from that pearl's own flight, including #1.
          amount=.045;
          for(const bead of orbs){
            if(bead.index%2!==(i<2?1:0))continue;
            const age=-bead.launchIn;
            const push=smooth(-.32,.018,age)*(1-smooth(.092,.61,age));
            amount=Math.max(amount,push);
          }
          if(stage==='active')amount=T.MathUtils.lerp(amount,1,smooth(.91,1,p));
        }
        to.fromArray(ready[i]);
        if(entry){
          offset.fromArray(tethered[i]).lerp(a.fromArray(strainPose[i]),i%2?entry.drag:entry.spread);
          to.lerp(offset,entry.body);
        }
        // At half health, guard the heart. In the last quarter the good
        // forearm stays up and the weight shifts off the damaged wrist.
        if(stance.fury){
          to.lerp(a.fromArray(guard[i]),.49*stance.fury);
          to.lerp(a.fromArray(i<2?guard[i]:broken[i]),.68*stance.last);
        }
        if(gesture){
          if(projecting&&i>=2){
            // The elbow starts the downstroke ahead of the wrist.
            const down=i===2?1-(1-amount)**1.45:amount**1.26;
            offset.fromArray(projectSeal.wind[i-2]).lerp(a.fromArray(projectSeal.release[i-2]),down);
          }else offset.fromArray(gesture.wind[i]).lerp(a.fromArray(gesture.release[i]),amount);
          if(rite?.kind==='bloodTide'){
            const lift=rite.lift*(i<2?1:rite.lift);
            offset.lerp(a.fromArray(scoop[i]),1-lift);
          }
          to.lerp(offset,weight);
        }
        if(rite){
          if(rite.kind==='bloodTide')to.lerp(a.fromArray(deflect[i]),rite.shock);
          to.lerp(a.fromArray(spent[i]),rite.drop);
        }
        if(motion){
          const {loaded,follow,recoil,side}=motion;
          if(i<2)to.lerp(a.fromArray(guard[i]),.72*loaded+.44*recoil);
          if(i===2){to.x+=side*(.22*follow-.28*loaded);to.y+=.19*recoil+.20*loaded+.068*strain;}
          if(i===3){to.x+=side*(.22*follow-.32*loaded);to.y+=.13*recoil+.06*loaded-.12*follow-.10*motion.press;}
        }else if(brokenWrist&&i>=2){
          to.lerp(a.fromArray(broken[i]),.48*(1-weight));
        }
        if(exposed){
          // Let the wrists follow the upper arms by a few frames.
          const delay=(i%2)*.047;
          to.lerp(a.fromArray(broken[i]),smooth(0,.17,p-delay)*(1-smooth(.68,.96,p)));
          to.lerp(a.fromArray(guard[i]),cover);
        }else if(enraged&&stage==='recover')to.lerp(a.fromArray(guard[i]),.65*Math.sin(Math.PI*p));
        // The high shoulder checks first, the opposite cuff a beat later.
        // Release before the authored strike or any palm IK is evaluated.
        if(stage==='windup'&&!rite&&!motion&&i%2===0&&!stance.quiet){
          const u=p-(i===2?0:.084);
          const check=smooth(.43,.58,u)*(1-smooth(.6,.89,u));
          const arrest=check*(1-.48*stance.last);
          to.y-=arrest*(i===2?.17:.11);
          to.z-=arrest*.145;
          to.x+=arrest*(i===2?-.08:.06);
        }
        to.normalize();
        n.getWorldQuaternion(world);
        rot.setFromUnitVectors(b,to);
        invParent.copy(world).premultiply(rot);
        // Face the full direction for dramatic casts. The material disperses
        // stretched sleeve connections into ribbons of passing vapour.
        const angle=world.angleTo(invParent);
        const limit=gesture?2.98:(i%2===0?1.12:1.24)+(entry?.body??0)*1.67;
        world.slerp(invParent,Math.min(1,limit/Math.max(angle,.001)));
        n.parent.getWorldQuaternion(invParent).invert();
        n.quaternion.multiplyQuaternions(invParent,world);
      }
      if(rite?.ik)closePalms(rite.ik,rite);
      else if(skill==='clasp'&&!rite&&weight)closePalms(weight,{side:1,shock:0,echo:0,split:0,separation:0,release:1});
      if(rite?.kind==='bloodTide'&&rite.intent>0){
        // Roll both palms skyward to lift the wave. The broken-wrist
        // side trails, then turns sharply down at the breaking crest.
        for(let i=1;i<=3;i+=2){
          const palm=ends[i];
          if(!palm)continue;
          palm.getWorldQuaternion(world);
          a.set(0,1,0).applyQuaternion(world);
          const lift=i===1?rite.lift:rite.lift*rite.lift;
          to.set(i===1?-.36:.36,-.6+1.46*lift-1.73*rite.release,.57).normalize();
          rot.setFromUnitVectors(a,to);
          invParent.copy(world).premultiply(rot);
          world.slerp(invParent,rite.intent);
          palm.parent.getWorldQuaternion(invParent).invert();
          palm.quaternion.multiplyQuaternions(invParent,world);
        }
      }
      const hand=skill==='seal'?wrist:skill==='sweep'?leftWrist:null;
      if(hand&&weight&&projecting){
        // In the source skeleton +Y is the palm normal, +Z the fingers.
        // Rotate the entire hand down through the near horizon; blending
        // opposing normals alone flips the palm halfway through the drop.
        const yaw=.32+(motion?motion.side*(.58*motion.follow-.54*motion.loaded):0);
        const angle=.08+1.06*release+(motion?.press??0)*.16-(motion?.recoil??0)*.49-.11*strain;
        palmNormal.set(Math.sin(yaw)*Math.cos(angle),-Math.sin(angle),Math.cos(yaw)*Math.cos(angle));
        palmTangent.set(-Math.cos(yaw),0,Math.sin(yaw));
        uprightBasis.makeBasis(palmTangent,palmNormal,a.crossVectors(palmTangent,palmNormal));
        hand.getWorldQuaternion(world).slerp(rot.setFromRotationMatrix(uprightBasis),weight);
        hand.parent.getWorldQuaternion(invParent).invert();
        hand.quaternion.multiplyQuaternions(invParent,world);
      }else if(hand&&weight){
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

// The source skin ends at a square sleeve. hand_r is a steering bone
// with no finger joints. Grow the distant casting hand out of that cuff;
// the imprint in the arena has its own pose, scale and collision.
function sealHand(group,wrist,uniforms){
  const hand=new T.Group(),cube=new T.BoxGeometry();
  hand.name='镇灵印 · 本体右掌';hand.visible=false;group.add(hand);
  const basis=new T.Quaternion(),hinge=new T.Quaternion(),euler=new T.Euler();
  const point=new T.Vector3(),tip=new T.Vector3(),stamp=new T.Object3D();
  function layer(name,hex,capacity){
    const material=new T.ShaderMaterial({uniforms:{
      time:uniforms.uTime,tint:{value:new T.Color(hex)},glyph:{value:0},
    }});
    material.userData.effectFamily='island-jade';
    const mesh=new T.InstancedMesh(cube,material,capacity);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    hand.add(mesh);return mesh;
  }
  const jade=layer('掌骨','#0a3539',56),edge=layer('指腹','#13544e',32);
  const sign=layer('掌心山纹','#ffd98b',20);
  sign.material.uniforms.glyph.value=1;
  function cell(pool,x,y,z,w,h,d){
    stamp.position.set(x,y,z).applyQuaternion(basis).add(point);
    stamp.quaternion.copy(basis);stamp.scale.set(w,h,d);stamp.updateMatrix();
    pool.setMatrixAt(pool.count++,stamp.matrix);
  }
  // Local +Y is the casting face. Index and middle lead the seal.
  const digits=[
    [-2.63,2.46,1.46,5.46,-.17,.12],
    [-.86,2.69,1.54,6.03,-.03,.07],
    [.92,2.49,1.48,5.25,.13,.26],
    [2.62,2.06,1.29,4.09,.33,.38],
    [-2.79,-1.52,1.83,4.52,-1.02,.28],
  ];
  function update(state,motion){
    const w=state.wrist;
    const strength=state.skill==='seal'&&w&&wrist?(motion?1-motion.withdraw:state.phase==='active'?1:smooth(.04,.43,w.progress)):0;
    hand.visible=strength>.001;
    if(!hand.visible)return;
    const clench=motion?.clench??0;
    wrist.getWorldPosition(hand.position);
    group.worldToLocal(hand.position);
    wrist.getWorldQuaternion(hand.quaternion);
    group.getWorldQuaternion(hinge).invert();
    hand.quaternion.premultiply(hinge);
    hand.scale.setScalar(strength*(1-.12*clench));
    jade.count=edge.count=sign.count=0;
    // A short, angled heel fills the mouth of the sleeve. Tip the
    // knuckles up to keep the silhouette clear over the descending seal.
    point.set(0,2.65,1.78);
    basis.setFromEuler(euler.set(-.59,0,0));
    cell(jade,0,0,0,5.48,3.92,6.31);
    const turn=motion?1:state.phase==='active'?smooth(0,.22,state.elapsed??0):0;
    const lift=.51*turn-.15*clench;
    point.set(0,4.15,5.43);
    basis.setFromEuler(euler.set(lift,0,0));
    cell(jade,0,0,-.1,6.12,2.66,5.48);
    cell(jade,0,.03,.19,7.16,2.17,4.42);
    cell(jade,0,.03,.13,6.66,2.49,5.05);
    cell(edge,-2.26,1.15,-.55,1.65,.78,2.81);
    cell(edge,2.69,1.12,-.29,1.03,.56,3.08);
    cell(edge,0,1.37,.16,2.91,.25,2.88);
    // The seal transfers from the outstretched palm onto the island. Hold
    // it with two fingers together. Release them before the counter-swing.
    const hold=turn*(motion?.coil?1-smooth(0,.25,w.progress):
      motion?.returning||motion?.arc?0:1);
    sign.visible=hold>.04;
    if(sign.visible){
      sign.material.uniforms.tint.value.set(w.wet?'#77e4f4':'#ffd589');
      const size=6.65*hold;
      mountain((x,y,width,height)=>cell(sign,-x*size,1.55,.16+y*size,width*size,.089,height*size));
      sign.instanceMatrix.needsUpdate=true;
    }
    // Sample the visible face, not the hidden wrist pivot.
    tip.set(0,1.82,.16).applyQuaternion(basis).add(point);
    hand.localToWorld(tip);
    uniforms.uPalmR.value.lerp(tip,strength);
    const flex=(motion?.press??0)*.14+.76*clench;
    for(let i=0;i<digits.length;i++){
      const [x,z,width,length,fan,curl]=digits[i];
      basis.setFromEuler(euler.set(lift,0,0));
      point.set(x,0,z).applyQuaternion(basis);point.y+=4.15;point.z+=5.43;
      const aimed=i===0?.023:i===1?-.012:i===4?.41:.075;
      const fold=i<2?.04:i===4?.46:i===2?.85:.97;
      const close=i<2?.065:i===4?.94:1.17;
      const angle=T.MathUtils.lerp(fan*(1-.44*clench),aimed,hold);
      basis.multiply(hinge.setFromEuler(euler.set(-T.MathUtils.lerp(curl*.23,fold,hold),angle,0,'YXZ')));
      for(let j=0;j<3;j++){
        const span=length*(j===0?.42:j===1?.32:.26),size=width*(1-.093*j);
        if(j)basis.multiply(hinge.setFromEuler(euler.set(-T.MathUtils.lerp(curl+flex,close,hold)*(j===1?1:.88),0,0)));
        cell(jade,0,0,.47*span,size,.79*size,span*1.11);
        cell(jade,0,0,.47*span,.77*size,.98*size,span*1.11);
        cell(edge,0,.44*size,.5*span,.76*size,.16*size,span*.82);
        if(j===2)cell(edge,0,.03,span,.76*size,.72*size,.25*size);
        point.add(tip.set(0,0,span).applyQuaternion(basis));
      }
    }
    jade.instanceMatrix.needsUpdate=edge.instanceMatrix.needsUpdate=true;
  }
  return {update,hide(){hand.visible=false;},dispose(){
    hand.removeFromParent();cube.dispose();
    for(const mesh of [jade,edge,sign]){mesh.dispose();mesh.material.dispose();}
  }};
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
  const clearHalo=createAureole(group,uniforms),currents=createCurrents(group,uniforms);
  const clearVeil=createVeil(group,uniforms),clearMist=createMistBanks(group,uniforms);
  const rig=createConductingRig(model.group);
  const socketBones={
    left:model.group.getObjectByName('hand_l'),right:model.group.getObjectByName('hand_r'),
    core:model.group.getObjectByName('spine_03'),
  };
  const head=model.group.getObjectByName('head');
  const castingHand=sealHand(group,socketBones.right,uniforms);
  const chains=createSpiritChains(group,model.group,uniforms);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let clock=0,flash=0,lastHit=0,neckBent=false,rage=0,reach=0,returnAt;
  const headBase=new T.Quaternion(),tilt=new T.Quaternion(),worldHead=new T.Quaternion(),pitch=new T.Vector3();
  const anchor={x:0,y:footY,z:0};
  const collapse=createSpiritCollapse(group,model.group,uniforms);
  function sampleSockets(){
    head?.localToWorld(uniforms.uEyeL.value.set(6.1,15.,7.85));
    head?.localToWorld(uniforms.uEyeR.value.set(-11.1,15.,7.85));
    socketBones.core?.localToWorld(uniforms.uHeart.value.set(-2.4,-3.2,12.1));
    socketBones.left?.localToWorld(uniforms.uPalmL.value.set(0,5.1,0));
    socketBones.right?.localToWorld(uniforms.uPalmR.value.set(0,5.4,0));
  }
  function update(dt,state){
    clock+=dt;
    const {phase,skill,progress=0}=state;
    // Keep the actual interrupted gesture. Returning to Idle here used to
    // lift both arms and reset the head before the blow had even landed.
    if(phase==='dying'){
      castingHand.hide();
      if(!group.visible){
        model.update(0,{position:anchor,heading:0,state:'Idle',animationRole:'Idle'});
        sampleSockets();
      }
      group.visible=true;
      uniforms.uTime.value=clock;
      collapse.update(progress,state.duration??1.6);
      sampleSockets();
      currents.update(progress);
      chains.update(state);
      return;
    }
    collapse.reset();
    group.visible=phase!=='dead';
    if(!group.visible){chains.hide();return;}
    const forming=phase==='forming';
    const entry=forming?sealedEntry(progress,reduced?.matches):null;
    const cast=['windup','active','exposed','recover','reflected'].includes(phase);
    const motion=wristMotion(state.wrist);
    if(state.bloodTide?.returnImpactAge>=0)returnAt=state.time-state.bloodTide.returnImpactAge;
    else if(state.opening?.reason!=='bloodTide')returnAt=undefined;
    else if(state.lastBossHit?.reaction==='tideReturn')returnAt=state.lastBossHit.at;
    const rite=riteMotion(state,returnAt);
    const age=state.realmAge??1;
    const last=state.realm==='last';
    const fury=last||state.realm==='fury'||state.enraged;
    const change=smooth(0,.17,age)*(1-smooth(.17,.71,age));
    const stance={entry,quiet:!!reduced?.matches,fury:last?1:fury?smooth(0,.55,age):0,last:last?smooth(0,.68,age):0,
      flare:fury&&!motion?change*(rite?.42:1):0};
    let role='Idle',cycle;
    if(cast){
      role=skill==='seal'?'DivineExecution':skill==='sweep'?'Attack':'Cast';
      cycle=phase==='windup'?.47*progress:phase==='active'?.47+.28*progress:
        phase==='exposed'?.75+.03*progress:.78+.22*progress;
    }
    if(rite){
      // A hit must not restart the source clip as the ritual changes
      // stage. Let the upper-body correction carry the impact itself.
      const gather=rite.kind==='clasp'?.32*rite.engage:.48*rite.lift;
      cycle=gather+.20*rite.release-.085*rite.shock+.17*rite.drop;
      if(phase==='exposed')cycle=T.MathUtils.lerp(cycle,1,smooth(.63,1,progress));
    }
    if(skill==='seal'&&phase==='active'&&Number.isFinite(state.elapsed)){
      cycle=.47+.17*smooth(0,.22,state.elapsed);
    }
    if(motion){
      cycle=.64+.05*motion.press-.12*motion.recoil-.1*motion.loaded+.13*motion.follow;
      cycle=T.MathUtils.lerp(cycle,1,motion.withdraw);
    }
    rig.restore();
    // The mountain-sized apparition rises out of the chasm, then leans
    // across the rim. Its heart, eyes, palms and robe share this transform.
    const lunge=skill==='orb'&&phase==='active'?Math.sin(progress*Math.PI)**2:0;
    const pressure=entry?.advance??1;
    const broken=phase==='exposed'&&!rite;
    const shock=broken?smooth(0,.093,progress)*(1-smooth(.093,.32,progress)):0;
    const sag=broken?smooth(.11,.38,progress)*(1-smooth(.69,.98,progress)):0;
    rage=T.MathUtils.lerp(rage,fury?1:0,1-Math.exp(-dt*3));
    reach=T.MathUtils.lerp(reach,lunge,1-Math.exp(-dt*13));
    group.position.z=island.center.z-island.depth*.5-25+pressure*7.8+2.9*reach+4*rage-4.1*shock+2.5*sag;
    anchor.y=footY+(entry?.height??0)-1.46*reach+.46*Math.sin(clock*1.39)+.95*shock-2.75*sag;
    group.position.z+=2.6*stance.last-1.64*stance.flare+(rite?.advance??0);
    anchor.y+=1.23*stance.flare-1.39*stance.last+(rite?.heave??0);
    // A pulse starts at the shoulder before each release. Use the actual
    // launch clock, including delayed beads in a mixed cast.
    if(!reduced?.matches&&skill==='orb'&&cast&&!broken){
      let load=0,throwWeight=0;
      for(const o of state.orbs??[]){
        if(!Number.isFinite(o.launchIn))continue;
        const t=-o.launchIn;
        load=Math.max(load,smooth(-.5,-.21,t)*(1-smooth(-.21,-.025,t)));
        throwWeight=Math.max(throwWeight,smooth(-.18,.052,t)*(1-smooth(.052,.58,t)));
      }
      group.position.z+=2.78*throwWeight-1.11*load;
      anchor.y+=.72*load-1.19*throwWeight;
    }
    // Pull the shoulder back to cast, then let the upper anchors catch
    // the weight of the robe. The casting hand and eye sockets follow it.
    const storm=sealWeather(state);
    if(storm&&!reduced?.matches){
      const push=storm.age<0?storm.fall:1-smooth(0,.36,storm.age);
      const stop=storm.age<0?0:Math.sin(16*storm.age)*Math.exp(-storm.age*5);
      anchor.y+=1.81*storm.pull-2.29*push+1.9*stop;
      group.position.z+=-2.64*storm.pull+4.6*push-3.1*stop;
    }
    if(motion){
      const {press,recoil,loaded,follow}=motion;
      group.position.z+=1.2*press-2.1*recoil-1.3*loaded+2.6*follow;
      anchor.y-=1.65*press-1.24*recoil-.72*loaded+1.07*follow;
    }
    uniforms.uAnchor.value.copy(group.position);
    if(neckBent){head.quaternion.copy(headBase);neckBent=false;}
    if(state.hitSerial>lastHit){
      lastHit=state.hitSerial;
      if(!state.lastBossHit?.atWrist)model.hit({amount:1,direction:{x:0,z:-1},strength:Math.min(.83,.19+(state.lastBossHit?.amount??24)*.038)});
    }
    model.update(dt,{position:anchor,heading:0,state:'Idle',animationRole:role,animationSerial:state.sequence,
      animationPhase:cycle});
    rig.apply(cast?skill:null,state,motion,rite,stance);
    if(head){
      const bow=entry?entry.bow:
        rite?rite.nod:skill==='seal'&&phase==='windup'?-.10*smooth(.05,.54,progress):
        motion?.bound?.20+.06*Math.sin(state.wrist.age*4.2):
        motion?(.2-.33*motion.recoil-.12*motion.loaded+.08*motion.follow)*(1-motion.withdraw):
        skill==='seal'&&phase==='active'?-.10+.30*smooth(0,.22,state.elapsed??0):
        phase==='exposed'?.32*sag-.19*shock:phase==='reflected'?-.16*Math.sin(Math.PI*progress):.106+.091*lunge;
      const dip=bow-.14*stance.flare-.055*stance.last;
      if(dip){
        headBase.copy(head.quaternion);head.getWorldQuaternion(worldHead);
        pitch.set(1,0,0).applyQuaternion(worldHead.invert());
        head.quaternion.multiply(tilt.setFromAxisAngle(pitch,dip));neckBent=true;
      }
    }
    sampleSockets();
    castingHand.update(state,motion);
    if(!state.lastBossHit?.atWrist)rig.recoil(state.flash??0,Math.min(1,.23+(state.lastBossHit?.amount??24)*.049)*(1-(rite?.shock??0)));
    // Drain the distant core as the seal takes form. Locally struck jade
    // reacts at the hand, never with a simultaneous full-body white flash.
    const w=state.wrist;
    const transfer=w?.stage==='trace'?smooth(.06,.57,w.progress):motion?1-motion.withdraw:0;
    const recoil=rite?.shock??0;
    const glare=1+.12*stance.fury+.14*stance.last+.29*stance.flare-.44*recoil-.26*(rite?.drop??0);
    uniforms.uGaze.value=entry?.eyes??glare*(1-transfer*.34);
    uniforms.uHeartLight.value=entry?.heart??1-.95*transfer+.43*recoil+.17*(rite?.drop??0);
    const pulse=state.lastBossHit?.atWrist?0:state.flash*Math.min(.85,.12+.029*(state.lastBossHit?.amount??0));
    flash=Math.max(flash*Math.exp(-dt*10),pulse||0);
    uniforms.uTime.value=clock;uniforms.uFlash.value=flash;
    uniforms.uRupture.value=stance.fury*.46+stance.last*.54;
    uniforms.uForm.value=entry?.form??1;
    uniforms.uFade.value=1;
    uniforms.uCharge.value=entry?entry.light:phase==='windup'?progress:phase==='active'?1-progress:.22*rage;
    currents.update();
    chains.update(state);
  }
  function getSocket(name,target=new T.Vector3()){
    if(name==='eyes')return target.lerpVectors(uniforms.uEyeL.value,uniforms.uEyeR.value,.5);
    if(name==='core')return target.copy(uniforms.uHeart.value);
    if(name==='right')return target.copy(uniforms.uPalmR.value);
    if(name==='left')return target.copy(uniforms.uPalmL.value);
    return target.copy(group.position);
  }
  group.visible=false;
  return {group,height:scale,update,getSocket,hit(){flash=1;},
    dispose(){chains.dispose();castingHand.dispose();collapse.dispose();rig.restore();model.dispose();clearHalo();currents.dispose();clearVeil();clearMist();for(const material of skins)material.dispose();group.removeFromParent();}};
}
