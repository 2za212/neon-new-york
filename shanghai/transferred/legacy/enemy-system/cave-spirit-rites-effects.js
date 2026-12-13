import * as T from 'three';
import {createRiteStrokes,outerSurge} from './island-rite-strokes.js';

const tau=Math.PI*2;
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*91.713+.83)*43758.13,1);
const uniform=value=>({value});
const colorEnd=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const noise=`
  float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.545);}
  float noise2(vec2 v){vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;
const ordinary=`
  varying vec3 local,world; varying vec2 st;
  void main(){local=position;st=uv;vec4 w=modelMatrix*vec4(position,1.);
    world=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

function shader(uniforms,vertexShader,fragmentShader,extra={}) {
  return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,...extra});
}
function group(parent,name) {
  const g=new T.Group();g.name=name;parent.add(g);return g;
}
function mesh(parent,geo,material,order=1) {
  const m=new T.Mesh(geo,material);m.renderOrder=order;parent.add(m);return m;
}
// Point sprites have no native draw entity. Share one small cube batch for
// contact accents. The breaking wave and failed clasp already have voxel FX.
function contactChips(root){
  const geometry=new T.BoxGeometry(),normal=geometry.attributes.normal,rgb=[];
  for(let i=0;i<normal.count;i++){
    const k=.78+.22*normal.getY(i)-.18*normal.getX(i);
    rgb.push(k,k,k);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const batch=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({vertexColors:true}),20);
  batch.name='神念 · 碎玉';batch.count=0;batch.visible=false;batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(batch);
  const item=new T.Object3D(),origin=new T.Vector3();
  const jade=new T.Color('#85e8bc'),rose=new T.Color('#ff7391'),gold=new T.Color('#ffc15e');
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  function scatter(at,t,color,count,size,reach,radius=0){
    if(!(t>0&&t<1)||reduced)return;
    const fade=smooth(0,.09,t)*(1-smooth(.48,1,t)),travel=1-(1-t)**2;
    for(let i=0;i<count&&batch.count<batch.instanceMatrix.count;i++){
      const angle=tau*i/count+.38*random(i),speed=random(i+7);
      const d=radius+reach*travel*(.49+.51*speed);
      const lift=reach*(t*(.7+random(i+19))-(radius ? .59 : 1.18)*t*t);
      const side=size*(.57+.43*speed)*fade;
      item.position.set(at.x+Math.cos(angle)*d,at.y+lift,at.z+Math.sin(angle)*d);
      item.rotation.set(angle+t*3.2,angle,angle*.6-t*4.2);
      item.scale.set(side,side*.72,side*1.38);item.updateMatrix();
      batch.setMatrixAt(batch.count,item.matrix);
      batch.setColorAt(batch.count++,i%4?color:gold);
    }
  }
  return {
    clear(){batch.count=0;batch.visible=false;},
    spark(hit,age){scatter(hit,age/.38,rose,8,.28,2.38);},
    palm(pivot,p){
      // Match the local origin of the raised palm crack, including recoil.
      origin.set(0,-4.2,1.45).multiply(pivot.scale).applyQuaternion(pivot.quaternion).add(pivot.position);
      scatter(origin,p/.62,jade,6,.31,4.4);
    },
    ward(seed,p){
      origin.set(seed.x,.15,seed.z);
      scatter(origin,(p-.32)/.6,gold,12,.108,1.25,seed.radius);
    },
    finish(){
      if(!batch.count)return;
      batch.visible=true;batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true;
    },
  };
}

// A stepped wick instead of a pickup gem. The pale centre and split
// tips remain readable when the spark turns and flies back to the spirit.
function makeWick(gold){
  const palette=gold?['#8b3913','#e79222','#ffdc64','#fff4b3']:['#932038','#db355e','#ff815d','#ffe5a0'];
  const geometry=new T.BoxGeometry(),normal=geometry.getAttribute('normal'),rgb=[];
  for(let i=0;i<normal.count;i++){
    const shade=.78+.28*normal.getY(i)+.12*normal.getZ(i)-.19*normal.getX(i);
    rgb.push(shade,shade,shade);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const wick=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),16);
  wick.name='玉盏 · 灯芯';wick.frustumCulled=false;wick.renderOrder=5;wick.count=0;
  const pose=new T.Matrix4();
  function brick(index,x,y,z,w,h,d){
    wick.setMatrixAt(wick.count,pose.makeScale(w,h,d).setPosition(x,y,z));
    wick.setColorAt(wick.count++,new T.Color(palette[index]).multiplyScalar(index===3?2.6:index===2?1.49:1.04));
  }
  brick(0,0,-.372,0,.28,.092,.28);
  brick(1,0,-.248,0,.39,.17,.34);
  brick(2,0,-.08,0,.34,.212,.29);
  brick(3,0,-.139,0,.154,.316,.365);
  brick(3,0,-.149,0,.397,.235,.14);
  brick(3,.019,.041,0,.162,.15,.147);
  brick(2,.058,.198,0,.184,.232,.183);
  brick(1,.008,.362,0,.127,.16,.143);
  brick(2,-.043,.48,0,.074,.123,.073);
  brick(1,-.182,-.023,.036,.106,.291,.14);
  brick(2,-.21,.165,.039,.071,.112,.077);
  brick(1,.162,-.031,-.123,.134,.211,.115);
  brick(2,.207,.108,-.159,.068,.128,.076);
  return wick;
}
function createBeacon(parent,gold) {
  const root=group(parent,gold?'金色护种':'绛色火种'),lamp=group(root,'种芯');
  const color=new T.Color(gold?'#ffbd36':'#f23465');
  const bright=new T.Color(gold?'#fff6a4':'#ffb96d');
  const wick=makeWick(gold);lamp.add(wick);
  const corona=shader({color:uniform(color),tip:uniform(bright),t:uniform(0)},`
    varying vec2 st;uniform float t;
    void main(){st=uv;float y=uv.y,a=uv.x*6.28318+4.7*y-t*2.;
      float r=.11+.38*sin(y*3.14159)+.05*sin(a*3.+t);
      vec3 p=vec3(cos(a)*r,y*1.58-.55,sin(a)*r);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,`
    varying vec2 st;uniform vec3 color,tip;uniform float t;
    void main(){float strand=smoothstep(.34,.91,cos(st.x*18.8496));
      float flame=sin(st.y*3.14159);float light=pow(max(0.,cos(st.y*9.-t*5.)),4.);
      gl_FragColor=vec4(mix(color,tip,light*.76),strand*flame*(.56+.42*light));`+colorEnd);
  corona.userData.effectFamily="seed-corona";
  const curl=mesh(lamp,new T.PlaneGeometry(1,1,36,15),corona,6);curl.frustumCulled=false;
  const ground=group(root,'地面指引');
  const signal=shader({color:uniform(color),t:uniform(0)},ordinary,`
    varying vec2 st;uniform vec3 color;uniform float t;
    void main(){vec2 p=st*2.-1.;float d=length(p),a=atan(p.y,p.x);
      float band=exp(-abs(d-.90)*105.)+exp(-abs(d-.77)*100.)*smoothstep(.24,.72,cos(a*8.-t*.72));
      float rays=smoothstep(.78,.94,cos(a*8.-t*.72))*(1.-smoothstep(.63,.74,d))*smoothstep(.49,.65,d);
      gl_FragColor=vec4(color*(1.1+.3*band),min(1.,band+rays+.09*(1.-smoothstep(.2,.9,d))));`+colorEnd);
  const ring=mesh(ground,new T.PlaneGeometry(2,2),signal,5);ring.rotation.x=-Math.PI/2;
  const beamMat=shader({color:uniform(color),t:uniform(0)},ordinary,`
    varying vec2 st;uniform vec3 color;uniform float t;
    void main(){float beam=.12+.56*pow(max(0.,cos(st.x*18.8496+st.y*2.-t*1.1)),9.);
      gl_FragColor=vec4(color,beam*pow(1.-st.y,1.3)*smoothstep(0.,.06,st.y));`+colorEnd);
  beamMat.userData.effectFamily="seed-beam";
  const beam=mesh(ground,new T.CylinderGeometry(.15,.31,1,18,1,true),beamMat,4);
  beam.scale.y=gold?9:5.7;beam.position.y=beam.scale.y*.5;
  return {root,update(item,time,focused=true){
    const moving=item.stage==='seeking',hit=item.stage==='hit';
    root.visible=!hit;
    root.position.set(item.x,item.y,item.z);
    lamp.rotation.y=time*.92;lamp.position.y=moving?0:.051*Math.sin(time*3.1+item.x);
    wick.scale.y=moving?1:.98+.08*Math.sin(time*6+item.x)+.046*Math.sin(time*11.1+item.z);
    ground.visible=!moving&&!hit;ground.position.y=.065-item.y;ring.scale.setScalar(gold?item.radius:1.35);
    corona.uniforms.t.value=signal.uniforms.t.value=beamMat.uniforms.t.value=time;
    // Only the current pickup carries a full-height beacon. Once inside
    // the ward keep the caster, not the gold column, in the foreground.
    beam.visible=focused;
    curl.visible=focused||moving;
    lamp.scale.setScalar(moving?1+item.progress*2.15:focused?1.07:gold?.46:.84);
  }};
}

function palmCrack(pivot,sign){
  // Recessed lines split out from the emblem as a returning spark lands.
  const crack=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
    color:new T.Color('#ffcd71').multiplyScalar(1.8),transparent:true,opacity:0,depthWrite:false,
  }),16);
  crack.name='天掌 · 崩纹';crack.visible=false;crack.frustumCulled=false;crack.renderOrder=4;
  const segment=new T.Object3D();
  for(let i=0;i<4;i++){
    let x=0,y=-4.2;
    for(let j=0;j<4;j++){
      const a=i*1.57+sign*.44+Math.sin(8*i+3*j)*.42;
      const dx=Math.cos(a)*2.9,dy=Math.sin(a)*3.6;
      segment.position.set(x+dx*.5,y+dy*.5,2.17);
      segment.rotation.z=Math.atan2(dy,dx);
      segment.scale.set(Math.hypot(dx,dy)+.06,.26-j*.051,.095);
      segment.updateMatrix();crack.setMatrixAt(i*4+j,segment.matrix);
      x+=dx;y+=dy;
    }
  }
  pivot.add(crack);
  return crack;
}

function createPairedHands(root,handGeo,layout,chips) {
  const clasp=group(root,'合掌天狱');
  const hands=[];
  for(const sign of [-1,1]){
    const pivot=group(clasp,'天掌');
    const mat=shader({t:uniform(0),opacity:uniform(1),charge:uniform(0)},ordinary,`
      varying vec3 local,world;uniform float t,opacity,charge;
      `+noise+`
      void main(){
        vec2 p=local.xy;
        float patina=noise2(p*8.)*.68+noise2(p*32.)*.32;
        float vein=exp(-abs(patina-.56)*66.);
        float lit=max(0.,local.z-.08);
        vec3 col=mix(vec3(.004,.017,.025),vec3(.03,.26,.22),patina*patina+lit);
        col+=vec3(.79,.32,.061)*vein*(.12+.39*charge);
        gl_FragColor=vec4(col,opacity*(.72+.19*patina));`+colorEnd);
    mat.userData.effectFamily="clasp-hand";
    const hand=mesh(pivot,handGeo,mat);hand.scale.set(-sign*layout.depth*.58,31.5,10);
    hands.push({pivot,mat,sign,crack:palmCrack(pivot,sign)});
  }
  const explosionMat=shader({t:uniform(0)},ordinary,`
    varying vec2 st;uniform float t;void main(){vec2 p=st*2.-1.;float a=atan(p.y,p.x),r=length(p);
      float burst=smoothstep(.0,.03,t)*(1.-smoothstep(.25,1.,t));
      float rim=exp(-abs(r-t*.98)*33.);
      float sparks=pow(max(0.,cos(a*39.+sin(a*18.)*3.)),12.)*exp(-abs(r-t*.87)*9.);
      gl_FragColor=vec4(mix(vec3(.21,.77,.59),vec3(.98,.98,.75),rim),min(1.,burst*(rim+sparks+exp(-r*r*3.)*(1.-t)*.55)));`+colorEnd);
  explosionMat.userData.effectFamily="clasp-shock";
  const shock=mesh(clasp,new T.PlaneGeometry(2,2),explosionMat,4);
  shock.rotation.x=-Math.PI/2;shock.scale.set(layout.width*.76,layout.depth*.82,1);shock.position.y=.11;
  const clashMat=shader({t:uniform(0)},ordinary,`
    varying vec3 local;uniform float t;void main(){float r=length(local.xz);
      float fan=pow(max(0.,sin(local.y*12.+atan(local.z,local.x)*18.)),7.);
      float bright=(1.-smoothstep(.03,.78,t))*(.30+.7*fan);
      gl_FragColor=vec4(mix(vec3(.38,.93,.76),vec3(1.,.98,.75),fan),bright*(.25+.67*(1.-abs(local.y))));`+colorEnd);
  clashMat.userData.effectFamily="clasp-impact";
  const collision=mesh(clasp,new T.SphereGeometry(1,40,19),clashMat,4);
  const sparks=[];
  return {update(c,time,target,player){
    clasp.visible=!!c;
    if(!c)return;
    const closing=c.stage==='closing',burst=c.stage==='burst',broken=c.stage==='broken';
    const p=c.progress,closure=c.closure??(closing?p:1);
    const formed=closing?smooth(0,.055,p):1;
    const pulse=c.pulseAge>=0?c.pulseAge:Infinity;
    const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
    const recoil=smooth(0,broken?.18:.115,pulse)*(1-smooth(.15,.57,pulse));
    const hit=c.sparks.find(s=>s.key===c.lastKey);
    if(hit?.stage==='hit')chips.spark(hit,pulse);
    const remaining=closing?1:1-smooth(0,broken?.69:.38,p);
    // Turn the palm surfaces toward the player at first, then turn them to face
    // one another as the gap runs out. Their depth spans the playable island.
    for(const h of hands){
      const distance=(1.-closure)*layout.width*.52;
      // The apparitions first flare up beyond the far rim where both complete
      // silhouettes are visible. The palms then grow into the arena from either flank.
      const approach=smooth(0.,.25,closure),size=.30+.45*approach;
      h.pivot.scale.setScalar(size);
      h.pivot.position.set(layout.center.x+h.sign*(.55+distance*(.57+.43*approach)),28.4*size,
        layout.center.z-19.*(1.-closure)-22.*(1.-approach));
      h.pivot.rotation.y=-h.sign*(.32+.63*approach+.62*smooth(.12,.95,closure));
      h.pivot.rotation.z=h.sign*.10*(1.-closure);
      const near=hit?.from&&Math.sign(hit.from.x-layout.center.x)===h.sign;
      const kick=recoil*(broken?1:near?.8:.38);
      h.pivot.position.x+=h.sign*kick*(reduced?.47:broken?8:3.8);
      h.pivot.rotation.z-=h.sign*kick*(reduced?.012:.105);
      h.crack.visible=pulse<.52&&remaining>.01;
      const gap=player?Math.abs(h.pivot.position.x-player.x):distance;
      const clearance=.23+.77*smooth(3,17,gap);
      if(h.crack.visible){
        h.crack.count=Math.min(16,4*Math.ceil(1+24*pulse));
        h.crack.material.opacity=(1-smooth(.072,.52,pulse))*remaining*clearance*(broken||near?.92:.48);
      }
      // The caster stays behind dense, sculpted silhouettes. Fade the
      // near flank independently as it crosses the player's sightline.
      const veil=(.96-.36*approach)*clearance;
      h.mat.uniforms.t.value=time;h.mat.uniforms.opacity.value=formed*remaining*(1-.38*kick)*veil;
      h.mat.uniforms.charge.value=closure;h.pivot.children[0].visible=remaining>.003;
      if(broken)chips.palm(h.pivot,p);
    }
    shock.visible=collision.visible=burst;
    if(burst){
      explosionMat.uniforms.t.value=clashMat.uniforms.t.value=p;
      const expand=1.-(1.-p)**3;collision.position.set(layout.center.x,8.5,layout.center.z);
      collision.scale.set(1.+42.*expand,15.+18.*expand,layout.depth*.55+expand*14.);
    }
    for(let i=0;i<c.sparks.length;i++){
      if(!sparks[i])sparks[i]=createBeacon(clasp,false);
      sparks[i].update(c.sparks[i],time,c.sparks[i].key===target);
      if(!closing&&c.sparks[i].stage!=='hit')sparks[i].root.visible=false;
    }
    for(let i=c.sparks.length;i<sparks.length;i++)sparks[i].root.visible=false;
  }};
}

// A spiral in the radial/height plane gives the wall a real breaking-wave
// cross-section even when seen from close range on the island. Its root
// remains planted at the irregular shoreline throughout the collapse.
const waveProfile=`
  uniform float rise,fall,t;
  uniform vec2 halfSize;
  vec3 wall(float a,float u){
    vec2 dir=vec2(cos(a),sin(a));
    float rim=.94+.029*sin(3.*a)+.034*sin(5.*a)+.016*cos(9.*a);
    float ridges=.48*sin(11.*a+t*.52)+.31*cos(18.*a-t*.79)+.21*sin(31.*a+t);
    float lift=smoothstep(0.,.96,rise);
    float angle=u*(1.62+2.02*lift+.19*ridges)+.035*sin(19.*a+7.*u-t)*u;
    float growth=.025+.975*lift;
    float outward=(11.4+2.0*ridges)*growth*sin(angle);
    float height=(12.4+3.4*ridges)*growth*(1.-cos(angle));
    float reach=clamp(fall,0.,1.);
    float tip=pow(u,1.58);
    vec2 rimPt=dir*halfSize*rim;
    vec2 xz=rimPt*(1.-reach*tip*1.026)+dir*outward*(1.-reach*.88*u);
    height*=1.-reach*tip*.982;
    xz+=dir*.38*sin(46.*a+u*5.+t*.8)*u*growth;
    return vec3(xz.x,height-.23,xz.y);
  }`;

function createTide(root,scene,layout,chips) {
  const tide=group(root,'覆岛血潮');tide.position.set(layout.center.x,0,layout.center.z);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  const U={rise:uniform(0),fall:uniform(0),t:uniform(0),opacity:uniform(0),
    halfSize:uniform(new T.Vector2(layout.width/2,layout.depth/2))};
  const wallMat=shader(U,`
    varying vec2 st;varying vec3 local;
    `+waveProfile+`
    void main(){st=uv;local=wall(uv.x*6.283185,uv.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);}`,`
    varying vec2 st;varying vec3 local;uniform float t,opacity,fall;
    `+noise+`
    void main(){
      float angle=st.x*6.283185, h=st.y;
      float drift=t*.41;
      float fold=noise2(vec2(cos(angle)*7.+sin(angle)*9.+h*.7,h*6.-drift))+
        .26*noise2(vec2(cos(angle)*23.-sin(angle)*19.,h*17.-drift*2.));
      float seam=cos(angle)*19.+sin(angle)*14.;
      vec2 flow=vec2(seam+h*2.2,h*7.-drift);
      float eddy=noise2(flow*1.7+vec2(3.*fold,-1.4*fold));
      float broken=noise2(flow*4.5+2.9*eddy);
      float ribbon=.5+.5*sin(h*37.-drift*4.+fold*8.+3.2*eddy+cos(angle*13.+h*5.));
      float filament=pow(ribbon,8.);
      float lip=smoothstep(.80,.99,h);
      float foam=pow(max(0.,cos(h*52.+sin(angle*36.+fold*2.)*2.5-drift*5.+4.*eddy)),4.)*lip;
      float sprayVeins=exp(-abs(broken-.58)*19.)*smoothstep(.60,.94,h)*(1.-smoothstep(.92,1.,h)*.45);
      float backlight=smoothstep(.16,.97,fold);
      vec3 normal=normalize(cross(dFdx(local),dFdy(local)));
      float glancing=pow(1.-abs(dot(normal,normalize(cameraPosition-local))),2.);
      vec3 col=mix(vec3(.004,.001,.007),vec3(.18,.002,.017),backlight*backlight);
      col+=vec3(.36,.006,.017)*(filament*(.14+.78*eddy)+.32*lip);
      col+=vec3(.86,.084,.065)*(foam*(.18+.71*broken)+sprayVeins*.49+glancing*.16);
      float root=smoothstep(.0,.075,h);
      gl_FragColor=vec4(col,opacity*root*(.73+.23*backlight)*(.90+.10*lip));`+colorEnd);
  wallMat.userData.effectFamily="tide-wall";
  const surface=mesh(tide,new T.PlaneGeometry(1,1,144,24),wallMat,2);surface.frustumCulled=false;
  // The second sheet uses the same native deformation and material family
  // as the first, keeping the hue and sky reflections continuous to the rim.
  const offshoreMat=wallMat.clone();
  const offshore=mesh(tide,new T.PlaneGeometry(1,1,88,14),offshoreMat,1);
  offshore.frustumCulled=false;offshore.name='血海 · 远浪';
  // Low horizon clouds and the island's actual lights turn together, leaving
  // the seed's emissive gold clearly distinct in the red scene.
  const skyMat=shader({strength:uniform(0),t:U.t},ordinary,`
    uniform float strength,t;varying vec3 local;
    `+noise+`
    void main(){vec3 d=normalize(local);vec2 uv=vec2(d.x*3.8+d.z*1.45,d.y*4.+d.z*.91);
      float cloud=noise2(uv+vec2(.04*t,0.))*.64+.36*noise2(uv*2.7+vec2(0.,t*.052));
      float glow=exp(-abs(d.y-.055-.11*cloud)*5.);
      vec3 red=mix(vec3(.021,.001,.010),vec3(.14,.003,.022),cloud);
      red+=vec3(.27,.014,.023)*glow*(.48+.52*cloud);
      gl_FragColor=vec4(red,strength*.94);`+colorEnd,{side:T.BackSide});
  skyMat.userData.effectFamily="tide-sky";
  const sky=mesh(tide,new T.SphereGeometry(114,30,18),skyMat,-4);
  const lightning=makeLightning(tide,layout);
  const seed=createBeacon(tide,true);
  const wardMat=shader({age:uniform(0),guarded:uniform(0)},`
    varying vec3 n,v,dir;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);
      n=normalize(normalMatrix*normal);v=normalize(-mv.xyz);dir=position;
      gl_Position=projectionMatrix*mv;}`,`
    varying vec3 n,v,dir;uniform float age,guarded;
    `+noise+`
    void main(){vec3 d=normalize(dir);
      float side=pow(1.-abs(dot(normalize(n),normalize(v))),1.65);
      float lat=asin(clamp(d.y,0.,1.));float longitude=atan(d.z,d.x);
      float a=abs(sin(longitude*4.))*max(.15,cos(lat));
      float inlay=exp(-a*48.)+exp(-abs(sin(lat*9.))*34.);
      float crack=abs(sin(longitude*10.+lat*12.+noise2(d.xz*8.)*5.));
      float damage=exp(-crack*26.)*smoothstep(.21,.49,age);
      float fade=1.-smoothstep(.47,.96,age);
      float pulse=exp(-abs(lat-(1.7-age*4.))*9.);
      vec3 gold=mix(vec3(.97,.46,.035),vec3(1.,.92,.49),min(1.,side+inlay+damage+pulse));
      gl_FragColor=vec4(gold,fade*min(.96,.09+.54*side+.44*inlay+.5*damage+.42*pulse)*(.86+.14*guarded));`+colorEnd);
  const ward=mesh(tide,new T.SphereGeometry(1,60,28,0,tau,0,Math.PI/2),wardMat,9);
  ward.name='金种 · 凝印护罩';surface.name='血海 · 近浪';
  const floodMat=shader({fill:uniform(0),strength:uniform(0),t:U.t},ordinary,`
    varying vec2 st;uniform float fill,strength,t;
    `+noise+`
    void main(){vec2 p=st*2.-1.;float r=length(p),a=atan(p.y,p.x);
      float perimeter=.94+.029*sin(3.*a)+.034*sin(5.*a)+.016*cos(9.*a);r/=perimeter;
      if(r>1.)discard;
      float turbulence=noise2(p*8.+vec2(.16*t,-.11*t));
      float edge=1.-fill+.022*(turbulence-.5);
      float mask=smoothstep(edge-.045,edge+.045,r);
      float foam=exp(-abs(r-edge)*37.);
      float ridge=pow(.5+.5*sin(r*65.-t*5.+9.*turbulence),12.);
      vec3 ink=mix(vec3(.055,.001,.009),vec3(.31,.010,.026),turbulence+ridge*.2);
      ink+=vec3(.66,.049,.047)*(foam+.15*ridge);
      gl_FragColor=vec4(ink,strength*min(.87,.64*mask+.32*foam));`+colorEnd);
  floodMat.userData.effectFamily="tide-flood";
  const flood=mesh(tide,new T.PlaneGeometry(layout.width,layout.depth),floodMat,2);
  flood.rotation.x=-Math.PI/2;flood.position.y=.043;
  // The seed is world-positioned. Move it relative to the island's local
  // transform so a relocated island does not offset the marker twice.
  const sceneTint=createStormTint(scene);
  return {update(event,time){
    tide.visible=!!event;
    if(!event){sceneTint.restore();return;}
    const rising=event.stage==='rising',breaking=event.stage==='breaking',impact=event.stage==='impact';
    const p=event.progress;
    const rise=rising?p:1, fall=rising?0:breaking?p*p*(3.-2.*p):1;
    const strength=(rising?smooth(0,.84,rise):1)*(impact?1.-smooth(.24,1.,p):1);
    const clock=reduced?0:time;
    U.t.value=clock;U.rise.value=rise;U.fall.value=fall;
    const outer=outerSurge(event,clock),V=offshoreMat.uniforms;
    V.t.value=outer.time;V.rise.value=outer.rise;V.fall.value=0;
    V.halfSize.value.set(layout.width*.5*outer.extent,layout.depth*.5*outer.extent);
    V.opacity.value=.78*smooth(0,.22,outer.rise)*smooth(0,.24,outer.height);
    offshore.visible=V.opacity.value>.003;
    offshore.scale.y=Math.max(.001,outer.height);
    // The transparent inner curl flattens before crossing the island.
    // Keep the player-to-heart route legible through the return strike.
    const yielding=event.returnImpactAge>=0?smooth(0,.34,event.returnImpactAge):0;
    surface.scale.y=(.318-.123*yielding)*(1-.95*smooth(0,.71,fall));
    U.opacity.value=.71*smooth(0,.12,rise)*(1-.66*fall)*(impact?1.-smooth(.04,.81,p):1);
    skyMat.uniforms.strength.value=strength;sky.visible=strength>.001;
    sceneTint.apply(strength);
    lightning.update(clock,strength,smooth(.15,.78,rise)*(1-fall),reduced);
    flood.visible=breaking||impact;
    floodMat.uniforms.fill.value=fall;floodMat.uniforms.strength.value=impact?1-smooth(.26,1.,p):1;
    const at={...event.seed,x:event.seed.x-layout.center.x,y:event.seed.y+.95,z:event.seed.z-layout.center.z};
    seed.update(at,time,!event.sheltered&&!event.absorbed);
    seed.root.visible=!impact&&!event.absorbed;
    ward.visible=!!event.absorbed;
    if(ward.visible){
      ward.position.set(at.x,.04,at.z);ward.scale.setScalar(at.radius*1.015);
      wardMat.uniforms.age.value=impact?smooth(.34,1,p):0;
      if(impact)chips.ward(event.seed,p);
      wardMat.uniforms.guarded.value=Number(event.absorbed);
    }
  },dispose:sceneTint.restore};
}

function makeLightning(root,layout){
  const pos=[],neighbour=[],side=[],edges=[],bolt=[];
  const halfW=layout.width*.5,halfD=layout.depth*.5;
  function stroke(poly,index,weight){
    for(let j=1;j<poly.length;j++){
      const from=poly[j-1],to=poly[j];
      for(const [at,other,w,edge] of [[from,to,-1,-1],[from,to,1,1],[to,from,1,-1],[from,to,1,1],[to,from,-1,1],[to,from,1,-1]]){
        pos.push(...at);neighbour.push(...other);side.push(w*weight);edges.push(edge);bolt.push(index);
      }
    }
  }
  // Reserve the opening above the head and along the return path. Fine
  // distant forks live beyond the breakers, never across the boss's face.
  for(let i=0;i<6;i++){
    const a=(i<3?0:Math.PI)+(i%3-1)*.56,span=(.107+.12*random(i+31))*(i%2?-1:1);
    const path=[];
    for(let j=0;j<=23;j++){
      const u=j/23,arc=a+span*u+.022*(random(i*100+j)-.5),r=1.71+.17*random(i+8);
      const y=41+random(i+73)*9-34*u+(random(i*24+j)-.5)*1.44;
      path.push([Math.cos(arc)*halfW*r,y,Math.sin(arc)*halfD*r]);
    }
    stroke(path,i,.218);
    for(const j of [6,14]){
      const b=path[j],c=path[j+1],s=i%2?1:-1;
      stroke([b,[c[0]+s*2.1,c[1]-1.6,c[2]-2.1],[c[0]+s*3.3,c[1]-6.4,c[2]-1.6],
        [c[0]+s*5.9,c[1]-8.3,c[2]-3.7]],i,.087);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('other',new T.Float32BufferAttribute(neighbour,3));
  g.setAttribute('widthSide',new T.Float32BufferAttribute(side,1));
  g.setAttribute('edgeSide',new T.Float32BufferAttribute(edges,1));
  g.setAttribute('bolt',new T.Float32BufferAttribute(bolt,1));
  const U={t:uniform(0),strength:uniform(0),calm:uniform(0)};
  const m=shader(U,`
    attribute vec3 other;attribute float widthSide,edgeSide,bolt;uniform float t,strength,calm;
    varying float edge,light;
    void main(){float cycle=fract(t*(.54+.043*mod(bolt,4.))+bolt*.618);
      float flick=smoothstep(.00,.07,cycle)*(1.-smoothstep(.15,.53,cycle));
      float echo=smoothstep(.23,.29,cycle)*(1.-smoothstep(.29,.36,cycle));
      light=strength*mix(clamp(flick+echo*.56,0.,1.),.24+.29*sin(bolt+t*.65)*sin(bolt+t*.65),calm);
      vec4 v=modelViewMatrix*vec4(position,1.),v2=modelViewMatrix*vec4(other,1.);
      vec2 along=v2.xy*v.z/v2.z-v.xy;vec2 crossLine=normalize(vec2(-along.y,along.x)+vec2(.00001));
      v.xy+=crossLine*widthSide*(.32+.22*light);
      edge=edgeSide;
      gl_Position=projectionMatrix*v;}`,`
    varying float edge,light;void main(){
      float rim=smoothstep(.33,.70,abs(edge));
      vec3 col=mix(vec3(.030,.001,.009),vec3(.90,.026,.069),rim);
      gl_FragColor=vec4(col,light*(1.-.25*abs(edge)));`+colorEnd);
  const lightning=mesh(root,g,m,1);lightning.frustumCulled=false;lightning.name='血海 · 远雷';
  return {update(time,strength,arrival,reduced){
    U.t.value=time;U.strength.value=reduced?0:.59*strength*arrival;U.calm.value=Number(reduced);
    lightning.visible=U.strength.value>.005;
  }};
}

function createStormTint(scene){
  const lights=scene.children.filter(o=>o.isHemisphereLight||o.isDirectionalLight);
  let original=null;
  const upper=new T.Color('#e76569'),lower=new T.Color('#642634'),fog=new T.Color('#46162b');
  function restore(){
    if(!original)return;
    for(const s of original.lights){
      s.light.color.copy(s.color);
      if(s.ground)s.light.groundColor.copy(s.ground);
    }
    if(original.fog&&scene.fog===original.fog)scene.fog.color.copy(original.fogColor);
    original=null;
  }
  function apply(strength){
    if(!original)original={fog:scene.fog,fogColor:scene.fog?.color.clone(),
      lights:lights.map(light=>({light,color:light.color.clone(),ground:light.groundColor?.clone()}))};
    for(const s of original.lights){
      s.light.color.lerpColors(s.color,upper,strength*.92);
      if(s.ground)s.light.groundColor.lerpColors(s.ground,lower,strength*.92);
    }
    if(original.fog&&scene.fog===original.fog)scene.fog.color.lerpColors(original.fogColor,fog,strength);
  }
  return {apply,restore};
}

export function createSpiritRitesEffects(scene,parent,handGeo,layout){
  const root=group(parent,'神念 · 天掌与血潮');
  const chips=contactChips(root);
  const clasp=createPairedHands(root,handGeo,layout,chips),tide=createTide(root,scene,layout,chips);
  const strokes=createRiteStrokes(root,layout);
  return {update(state){
    chips.clear();
    const target=strokes.update(state);
    clasp.update(state.clasp,state.time,target,state.player);tide.update(state.bloodTide,state.time);
    chips.finish();
  },dispose(){
    tide.dispose();
    const geometries=new Set(),materials=new Set();
    root.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry&&o.geometry!==handGeo)geometries.add(o.geometry);
      if(o.material)materials.add(o.material);
    });
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    root.removeFromParent();
  }};
}
