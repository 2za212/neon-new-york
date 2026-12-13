import * as T from 'three';
import {sealPose,starPose} from './island-spirit-cast.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';
import {createSpiritRitesEffects} from './cave-spirit-rites-effects.js';
import {emberSize} from './island-rite-strokes.js';
import {carvePalm} from './island-palm.js';

const turn = Math.PI * 2;
const flat = -Math.PI / 2;
const saturate = n => T.MathUtils.clamp(n, 0, 1);
const smooth = (a,b,v) => T.MathUtils.smoothstep(v,a,b);
const fract = n => n - Math.floor(n);
const hash = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const commonVertex = `
  varying vec3 p;
  varying vec2 st;
  void main(){p=position;st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const shaderEnd = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The projection and its imprint share this exact silhouette. Local +Y is the
// middle finger; the thumb and separated fingertips stay legible at ground level.
function openHand() {
  const s = new T.Shape();
  s.moveTo(-.37,-.88);
  s.bezierCurveTo(-.50,-.68,-.56,-.49,-.64,-.36);
  s.lineTo(-1.02,.02); s.bezierCurveTo(-1.13,.17,-.98,.32,-.86,.21);
  s.lineTo(-.57,-.005); s.quadraticCurveTo(-.49,-.015,-.50,.14);
  s.lineTo(-.60,.72); s.bezierCurveTo(-.64,.93,-.45,.99,-.40,.79);
  s.lineTo(-.26,.26); s.quadraticCurveTo(-.22,.22,-.21,.32);
  s.lineTo(-.22,1.02);s.bezierCurveTo(-.22,1.22,-.015,1.23,-.005,1.03);
  s.lineTo(.035,.35);s.quadraticCurveTo(.06,.27,.08,.37);
  s.lineTo(.19,.95);s.bezierCurveTo(.22,1.14,.42,1.08,.39,.91);
  s.lineTo(.34,.27);s.quadraticCurveTo(.36,.19,.40,.26);
  s.lineTo(.60,.67);s.bezierCurveTo(.68,.85,.85,.73,.78,.58);
  s.lineTo(.61,.05);s.bezierCurveTo(.57,-.13,.61,-.42,.45,-.64);
  s.lineTo(.29,-.88);s.bezierCurveTo(.11,-.98,-.20,-.99,-.37,-.88);
  return s;
}

// Each strip has independent winding and a real width; all inward streams
// around the casting palm render in one draw.
function currentStrips() {
  const vertices=[], uvs=[], indices=[];
  for(let k=0;k<10;k++){
    const start=vertices.length/3;
    for(let i=0;i<=48;i++){
      for(const side of [-1,1]){
        vertices.push(i/48,side,k);uvs.push(i/48,(side+1)/2);
      }
      if(i>0){const a=start+(i-1)*2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(indices);
  return g;
}

export function createCaveSpiritEffects(scene) {
  const root=new T.Group();root.name='神念 · 法术显形与岛面冲击';scene.add(root);
  const geometries=new Set(), materials=new Set();
  function geometry(g){geometries.add(g);return g;}
  function material(m){materials.add(m);return m;}
  function lit(color,opacity=1){
    return material(new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  }
  function shader(uniforms,vertexShader,fragmentShader,extra={}){
    return material(new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,
      side:T.DoubleSide,toneMapped:false,...extra}));
  }
  function group(parent){
    const g=new T.Group();parent.add(g);return g;
  }
  function mesh(parent,g,m){
    const o=new T.Mesh(g,m);parent.add(o);return o;
  }
  function plane(parent,g,m,height){
    const o=mesh(parent,g,m);o.rotation.x=flat;o.position.y=height;return o;
  }
  function slots(make){
    const list=[];
    return (items,draw)=>{
      for(let i=0;i<items.length;i++){
        if(!list[i])list[i]=make();
        list[i].root.visible=true;draw(list[i],items[i],i);
      }
      for(let i=items.length;i<list.length;i++)list[i].root.visible=false;
    };
  }
  const planeGeo=geometry(new T.PlaneGeometry(2,2));
  const orbGeo=geometry(new T.SphereGeometry(1,22,16));
  const narrowTorus=geometry(new T.TorusGeometry(1,.018,5,64));
  const bandGeo=geometry(new T.PlaneGeometry(1,1,160,9));
  const flameGeo=geometry(new T.SphereGeometry(1,18,19));
  const palmShape=openHand();
  const handGeo=geometry(carvePalm(palmShape));
  const rites=createSpiritRitesEffects(scene,root,handGeo,CAVE_LAYOUT.boss);
  // The seal is cast with the right hand. Only the shadow and scorch
  // share this outline. The two palms in the clasp keep their own poses.
  const printGeo=geometry(new T.ShapeGeometry(palmShape,8).scale(-1,1,1));
  const crystal=geometry(new T.OctahedronGeometry(1));
  const cube=geometry(new T.BoxGeometry(1,1,1));
  const hot=lit('#ecffde'),mint=lit('#98ffd9',.68);
  const V=(value=0)=>({value});

  const updateMarks=slots(()=>{
    const base=group(root);
    const m=shader({t:V(),fill:V(),locked:V(),seal:V()},commonVertex,`
      uniform float t,fill,locked,seal;varying vec3 p;
      void main(){
        vec2 k=p.xy;float r=length(k);if(r>1.)discard;
        float a=atan(k.y,k.x),aa=max(fwidth(r),.002);
        float rim=1.-smoothstep(.012,.012+2.*aa,abs(r-.978));
        float limit=mix(.91,.15,fill);
        float inward=(1.-smoothstep(.012,.028+aa,abs(r-limit)))*(.4+.4*fill);
        float divs=step(.74,cos(a*mix(6.,10.,seal)+t*.8))*smoothstep(.76,.85,r)*(1.-smoothstep(.88,.92,r));
        float field=.10+.10*fill+.07*cos(r*34.-t*3.)*fill;
        vec3 color=mix(vec3(.94,.39,.115),vec3(1.,.86,.48),max(rim,locked*.66));
        float aout=clamp(field+.90*rim+.55*divs+inward+locked*.12,0.,1.);
        gl_FragColor=vec4(color,aout);`+shaderEnd);
    const footprint=plane(base,planeGeo,m,.052);footprint.name='神念 · 落点界线';
    return {root:base,m};
  });

  const handMaterial=shader({t:V(),alpha:V()},commonVertex,`
    varying vec3 p;uniform float t,alpha;
    void main(){
      float h=sin(p.y*12.+p.x*5.-t*12.+1.8*sin(7.*p.x+t*2.));
      float veins=pow(max(0.,h),9.);
      float edge=1.-smoothstep(.08,.24,abs(p.z-.011));
      float edgeLight=step(.11,p.z)*.18;
      vec3 tint=mix(vec3(.03,.48,.34),vec3(.74,1.,.74),veins*.94+edgeLight);
      gl_FragColor=vec4(tint,alpha*(.36+.22*edge+.33*veins));`+shaderEnd);
  handMaterial.userData.effectFamily="seal-hand";
  // Only the far casting hand wears the wind ring. Its seal takes shape
  // independently above the island.
  const sealCuff=mesh(root,geometry(new T.TorusGeometry(1,.085,4,12)),handMaterial);
  sealCuff.name='镇灵印 · 腕轮';
  const shadow=plane(root,printGeo,lit('#08161b',0),.032);
  shadow.rotation.x=Math.PI*.5;
  const updatePrints=slots(()=>{
    const g=group(root),m=shader({age:V(),life:V(6)},commonVertex,`
      uniform float age,life;varying vec3 p;
      float noise2(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.545);}
      void main(){
        float grain=noise2(floor(p.xy*96.));
        float scorch=smoothstep(0.,.1,age)*(1.-smoothstep(life*.42,life,age));
        float engraving=pow(max(0.,cos(p.y*26.+p.x*12.+2.8*sin(p.x*6.))),13.);
        vec3 charcoal=mix(vec3(.009,.015,.017),vec3(.07,.094,.083),grain*.5+engraving*.45);
        gl_FragColor=vec4(charcoal,scorch*(.34+.09*grain));`+shaderEnd);
    const hand=plane(g,printGeo,m,.037);hand.rotation.x=Math.PI*.5;
    return {root:g,m,hand};
  });

  const charge=group(root);
  const currentMaterial=shader({time:V(),fill:V()},`
    uniform float time,fill;varying vec2 st;varying float stream;
    void main(){
      float u=position.x,side=position.y,k=position.z;
      float a=k*2.39996+sin(k*3.1)*.7+(1.-u)*(2.05+.55*sin(k))+fill*.32;
      float r=.12+pow(1.-u,.88)*(5.1+mod(k*2.7,4.2))*(.78+.22*fill);
      float d=(.12+.24*sin(3.14159*u)+.30*(1.-u))*(.8+.48*fill)*side;
      vec3 point=vec3(cos(a)*(r+d),sin(a)*(r+d)*.63, (r+d)*sin(a*.9+k)*.35);
      point.y+=.7*sin(u*3.14159+k*.61);
      st=uv;stream=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);}`,`
    uniform float time,fill;varying vec2 st;varying float stream;
    void main(){
      float travelling=fract(st.x*1.7-time+stream*.23);
      float trail=pow(1.-travelling,2.2);
      float edge=1.-smoothstep(.25,1.,abs(2.*st.y-1.));
      float ends=smoothstep(0.,.11,st.x)*(1.-smoothstep(.93,1.,st.x));
      vec3 color=mix(vec3(.055,.52,.37),vec3(.81,1.,.78),trail*.88+st.x*.10);
      gl_FragColor=vec4(color,(.23+trail*.77)*edge*ends*(.56+.44*fill));`+shaderEnd);
  const strips=mesh(charge,geometry(currentStrips()),currentMaterial);strips.frustumCulled=false;
  const pearl=mesh(charge,orbGeo,hot),pearlGlow=mesh(charge,orbGeo,lit('#64ffc6',.15));
  const chargeFire=group(charge);
  const flameMat=shader({time:V()},`
    uniform float time;varying float h,theta;
    void main(){
      h=position.y*.5+.5;theta=atan(position.z,position.x);
      vec3 pt=position;
      float taper=1.-.69*h;
      pt.xz*=taper*(.92+.10*sin(theta*3.+h*8.-time*5.));
      pt.y=h*2.35-.72;
      pt.x+=pow(h,2.)*(.47*sin(time*3.+h*5.)+.2*cos(theta*2.));
      pt.z+=pow(h,2.)*.30*cos(time*2.+h*5.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);}`,`
    uniform float time;varying float h,theta;
    void main(){
      float heat=clamp(1.-h+.2*cos(theta*3.-h*12.+time*4.),0.,1.);
      vec3 color=mix(vec3(.035,.70,.42),vec3(1.,.97,.55),smoothstep(.18,.86,heat));
      gl_FragColor=vec4(color,.58+.34*heat);`+shaderEnd,{side:T.FrontSide});
  mesh(chargeFire,flameGeo,flameMat);

  const updateFires=slots(()=>{
    const g=group(root),flame=group(g);flame.name='涤魂潮 · 灵火';
    mesh(flame,flameGeo,flameMat);
    for(const sign of [-1,1]){
      const tongue=mesh(flame,flameGeo,flameMat);
      tongue.position.set(.41*sign,-.18,.15*sign);tongue.rotation.z=-sign*.28;
      tongue.scale.set(.50,.64,.48);
    }
    const shieldMat=shader({time:V(),fill:V()},`
      varying vec3 n,v;varying vec2 st;void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal);v=normalize(-mv.xyz);st=uv;gl_Position=projectionMatrix*mv;}`,`
      varying vec3 n,v;varying vec2 st;uniform float time,fill;
      void main(){
        float rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.3);
        float longitude=pow(max(0.,cos(st.x*50.265+2.2*sin(st.y*9.))),30.);
        float band=pow(max(0.,cos(st.y*38.-time*(2.+4.*fill))),13.);
        vec3 tint=mix(vec3(.055,.42,.60),vec3(.55,.99,.9),rim+.18*band);
        gl_FragColor=vec4(tint,.035+.57*rim+.16*longitude+.11*band);`+shaderEnd,{side:T.FrontSide});
    shieldMat.userData.effectFamily="ember-shield";
    const shield=mesh(g,orbGeo,shieldMat);shield.name='涤魂潮 · 蕴气';
    const halo=mesh(g,narrowTorus,mint);halo.rotation.x=flat;
    const wick=mesh(g,crystal,hot);
    return {root:g,flame,shield,shieldMat,halo,wick};
  });

  const updateRings=slots(()=>{
    const g=group(root);
    const m=shader({r:V(),width:V(),t:V(),strength:V()},`
      varying vec2 st;uniform float r,width,t;
      void main(){
        st=uv;float a=uv.x*6.283185;
        float ridge=.72+.16*sin(a*13.+t*3.)+.11*cos(a*28.-t*5.);
        float d=uv.y;
        float radius=max(.001,r-d*max(.65,width*2.4));
        float h=sin(pow(1.-d,2.4)*3.14159)*ridge;
        vec3 pt=vec3(cos(a)*radius,.07+h,sin(a)*radius);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);}`,`
      varying vec2 st;uniform float t,strength;
      void main(){
        float ridge=exp(-pow((st.y-.16)*7.2,2.));
        float crest=.5+.5*sin(st.x*100.+t*3.);
        vec3 color=mix(vec3(.05,.49,.41),vec3(.80,1.,.81),ridge);
        float opacity=(.09+.36*(1.-st.y)+ridge*.5)*(.80+.2*crest);
        gl_FragColor=vec4(color,opacity*strength);`+shaderEnd);
    const band=mesh(g,bandGeo,m);band.frustumCulled=false;band.name='涤魂潮 · 浪锋';
    return {root:g,m};
  });

  const orbMat=shader({time:V()},`
    varying vec3 n,v;varying vec2 st;
    void main(){st=uv;vec4 mv=modelViewMatrix*vec4(position,1.);
    n=normalize(normalMatrix*normal);v=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,`
    varying vec2 st;varying vec3 n,v;uniform float time;
    void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.);
      float band=pow(max(0.,sin(st.y*28.+2.4*sin(st.x*12.-time*3.)-time*7.)),4.);
      vec3 color=mix(vec3(.06,.55,.46),vec3(.89,1.,.78),.25+.48*band+.27*rim);
      gl_FragColor=vec4(color,.90+.1*rim);`+shaderEnd,{side:T.FrontSide});
  orbMat.userData.effectFamily="returning-pearl";
  const returned=material(orbMat.clone());
  returned.uniforms.glyph={value:1};
  const tailGeo=geometry(new T.ConeGeometry(1,1,10,1,true));
  // The cone's wide base stays inside the head of the comet.
  tailGeo.translate(0,.5,0);
  const trailMat=shader({},commonVertex,`
    varying vec2 st;void main(){
      float filament=.5+.5*cos(st.x*37.);
      gl_FragColor=vec4(mix(vec3(.07,.59,.48),vec3(.71,1.,.75),filament),(.60-.37*st.y)*(.55+.4*filament));
    `+shaderEnd);
  const updateOrbs=slots(()=>{
    const g=group(root),body=group(g),nucleus=mesh(body,orbGeo,orbMat);
    const gyre=mesh(body,narrowTorus,mint); gyre.scale.setScalar(1.27);
    const gyre2=mesh(body,narrowTorus,hot);gyre2.scale.setScalar(1.14);
    const tail=mesh(g,tailGeo,trailMat);
    return {root:g,body,nucleus,gyre,gyre2,tail};
  });

  const pillarMat=shader({time:V()},`
    varying vec3 n;varying vec2 st;
    void main(){n=normal;st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
    varying vec3 n;varying vec2 st;uniform float time;
    void main(){
      float facet=.5+.5*dot(normalize(n),normalize(vec3(-.6,.25,.7)));
      float current=pow(max(0.,cos(st.x*56.55+4.*st.y+2.*sin(8.*st.y-time*7.))),8.);
      float upward=pow(max(0.,cos(st.y*27.+st.x*7.-time*15.)),10.);
      vec3 tint=mix(vec3(.015,.29,.25),vec3(.22,.83,.57),facet);
      tint=mix(tint,vec3(.82,1.,.73),.5*current+.22*upward+.20*(1.-st.y));
      gl_FragColor=vec4(tint,.50+.20*facet+.26*current);`+shaderEnd,{side:T.FrontSide});
  pillarMat.userData.effectFamily="star-pillar";
  // The luminous veins sit in the recess between the carved jade ribs.
  const updatePillars=slots(()=>{
    const pair=group(root);
    const veins=[-1,1].map(sign=>{
      const vein=mesh(pair,cube,pillarMat);
      vein.name='三叩 · 碑心';
      return {vein,sign};
    });
    return {root:pair,veins};
  });

  // One dynamic draw for loose terrain voxels across every overlapping hazard.
  // Ring chips appear only over the island and coast outward behind the front.
  const stone=material(new T.MeshStandardMaterial({color:0xffffff,roughness:.96,flatShading:true}));
  const rubble=new T.InstancedMesh(cube,stone,160);rubble.frustumCulled=false;
  rubble.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(rubble);
  const shades=['#9b9185','#746e69','#a99e8b','#5f6064','#908a83'].map(c=>new T.Color(c));
  const transform=new T.Object3D(),axisY=new T.Vector3(0,1,0),direction=new T.Vector3();
  const impactSeeds=Array.from({length:80},(_,i)=>({
    a:turn*hash(i+.21),r:hash(i+5.9),speed:hash(i+28.8),size:hash(i+144.6),lift:hash(i+86.3)
  }));
  let chips=0;
  function chip(x,y,z,size,a,stretch,shade){
    if(chips>=rubble.instanceMatrix.count||size<.015)return;
    transform.position.set(x,y,z);transform.rotation.set(a*.77,a,a*.4);
    transform.scale.set(size*stretch,size*.84,size);transform.updateMatrix();
    rubble.setMatrixAt(chips,transform.matrix);rubble.setColorAt(chips,shades[shade%shades.length]);chips++;
  }
  const island=CAVE_LAYOUT.boss;
  function onRock(x,z){return ((x-island.center.x)/(island.width*.48))**2+((z-island.center.z)/(island.depth*.48))**2<1;}
  function waveStones(wave,time){
    const count=38,density=Math.min(1,(6+wave.radius*1.28)/count);
    const speed=wave.speed??22;
    for(let i=0;i<count;i++){
      if(hash(i+569)>density)continue;
      const q=impactSeeds[i%impactSeeds.length],cycles=time/.39+q.r;
      const t=fract(cycles),age=t*.39,base=wave.radius-age*speed;
      if(base<=.25)continue;
      const angle=(i+hash(i+Math.floor(cycles)*17)*.77)*turn/count;
      const x0=wave.x+Math.cos(angle)*base,z0=wave.z+Math.sin(angle)*base;
      if(!onRock(x0,z0))continue;
      const dist=base+age*(4.4+q.speed*4.6);
      chip(wave.x+Math.cos(angle)*dist,.034+(.17+q.lift*.22)*4*t*(1-t),wave.z+Math.sin(angle)*dist,
        (.047+.073*q.size)*(1-smooth(.58,1,t)),angle+t*4.2,1.21,i);
    }
  }
  const echoes=new T.InstancedMesh(crystal,mint,26);echoes.frustumCulled=false;root.add(echoes);
  const echoFrom=new T.Vector3();let echoAge=2,lastHit=0;
  function updateEcho(dt,s){
    if(s.hitSerial!==lastHit && s.lastBossHit?.kind==='ember'){
      echoFrom.set(s.lastBossHit.x,s.lastBossHit.y,s.lastBossHit.z);echoAge=0;
    }
    lastHit=s.hitSerial;echoAge+=dt;echoes.visible=echoAge<.64;
    if(!echoes.visible)return;
    const heart=s.sockets?.core??s.origin;
    for(let i=0;i<echoes.count;i++){
      const t=saturate(echoAge/.52-i*.009),pulse=Math.sin(Math.PI*t);
      transform.position.lerpVectors(echoFrom,heart,t);transform.position.y+=4*pulse;
      transform.rotation.set(0,0,0);transform.scale.setScalar(.025+(.37-i*.012)*pulse);
      transform.updateMatrix();echoes.setMatrixAt(i,transform.matrix);
    }
    echoes.instanceMatrix.needsUpdate=true;
  }

  function update(dt,s) {
    rites.update(s);
    const {time,phase,skill,progress}=s;
    const circles=s.circles??[],impacts=s.impacts??[],fires=s.fires??[],rings=s.rings??[],orbs=s.orbs??[];
    flameMat.uniforms.time.value=orbMat.uniforms.time.value=pillarMat.uniforms.time.value=time;
    updateMarks(circles.filter(m=>m.status==='warn'),(v,e)=>{
      v.root.position.set(e.x,0,e.z);v.root.scale.set(e.radius,1,e.radius);
      const u=v.m.uniforms;
      // Thin the fill on concurrent pillars. The physical edge is the outer
      // voxel rail, so neither spike movement nor a new warning can move it.
      v.m.opacity=e.kind==='pillar'?.59+.18*smooth(.65,1,e.progress):1;
      u.t.value=time;u.fill.value=e.progress;u.locked.value=e.locked&&e.kind==='seal'?1:0;u.seal.value=e.kind==='seal'?1:0;
    });

    const seal=circles.find(m=>m.kind==='seal');
    const down=skill==='seal'&&phase==='active';
    shadow.visible=!!seal&&seal.status==='warn'&&(progress>.23||down);
    if(shadow.visible){
      const focus=down?1:smooth(.23,.98,progress);
      const pose=sealPose(s,seal);
      shadow.material.opacity=.28*focus;
      shadow.position.set(seal.x+((pose.x??seal.x)-seal.x)*.85,.032,pose.z);
      shadow.scale.setScalar(seal.radius*(1.44-.47*focus));
    }
    sealCuff.visible=!!seal&&!down&&progress>.10;
    if(sealCuff.visible){
      sealCuff.position.copy(s.sockets?.right??s.origin);
      sealCuff.rotation.set(.74,0,time*.55);
      sealCuff.scale.setScalar(2.4+1.9*smooth(.1,.72,progress));
      handMaterial.uniforms.alpha.value=.72*smooth(.1,.48,progress)*(1-smooth(.79,1,progress));
      handMaterial.uniforms.t.value=time;
    }

    updatePrints(impacts.filter(e=>e.kind==='seal'),(v,e)=>{
      v.root.position.set(e.x,0,e.z);v.hand.scale.setScalar(e.radius*.95);
      v.m.uniforms.age.value=e.age;
    });
    charge.visible=phase==='windup'&&(skill==='seal'||skill==='sweep');
    if(charge.visible){
      const isSeal=skill==='seal',socket=s.sockets?.[isSeal?'right':'left']??s.origin;
      charge.position.copy(socket);
      const growth=.12+.88*smooth(.02,.47,progress);
      charge.scale.setScalar((isSeal?1.65:.78)*growth);
      charge.rotation.z=isSeal?-.10:.12;
      currentMaterial.uniforms.fill.value=progress;
      // Increasing slope of this phase visibly accelerates the inward sparks.
      currentMaterial.uniforms.time.value=.4*progress+4.25*progress*progress*progress;
      const size=.20+1.05*progress+.065*Math.sin(progress*progress*42.);
      pearl.scale.setScalar(size);pearl.visible=isSeal;
      pearlGlow.scale.setScalar(size*1.5);
      chargeFire.visible=!isSeal;chargeFire.scale.setScalar(size*1.55);
    }

    updateFires(fires,(v,e)=>{
      const flying=e.stage==='flying',charged=e.shielded&&!flying;
      v.root.position.set(e.x,e.y,e.z);
      const active=charged&&(!s.surge||s.surge.fireKey===e.key);
      const size=emberSize(e,s.surge,s.player);
      const pulse=Math.sin(time*4.3+(e.order??0)*1.71);
      const pressure=active?e.progress:0;
      // The arm throws a wisp. On contact, the solid jade setting carries
      // the silhouette; its flame gathers down into the outgoing wave.
      const width=flying?.58:charged?.30+.038*pressure:.105;
      const height=flying?.81:charged?.37+.10*(active?1-pressure:0):.12;
      v.flame.scale.set(size*width,size*height*(1+.07*pulse),size*width);
      v.flame.position.y=flying?0:size*(.105-.177*pressure);
      v.flame.rotation.y=time*.84+e.x;
      v.shield.visible=e.shielded;
      const aura=size*(flying?.57:.37+.044*pressure);
      v.shield.scale.set(aura,aura*(1.08-.49*pressure),aura);
      v.shield.position.y=flying?0:-.09-.16*pressure;
      v.shieldMat.uniforms.time.value=time;v.shieldMat.uniforms.fill.value=e.progress;
      v.halo.visible=active;v.halo.position.y=-e.y+.101;
      v.halo.scale.setScalar(size*(1.11-.61*pressure));
      v.wick.visible=!e.shielded&&s.surge?.target?.key===e.key;
      v.wick.scale.set(.067*size,.112*size,.067*size);
      v.wick.position.y=(.305+pulse*.032)*size;v.wick.rotation.y=time*1.5;
    });

    chips=0;
    updateRings(rings,(v,r)=>{
      const distance=s.player?Math.hypot(s.player.x-r.x,s.player.z-r.z):r.radius;
      const delta=distance-r.radius;
      const half=r.width*.5+.20;
      const passed=r.passed||delta< -half;
      const approach=1-smooth(4,18,delta);
      const end=r.maxRadius?1-smooth(.90,1,r.radius/r.maxRadius):1;
      const strength=end*(passed?.12*(1-smooth(0,3,-delta)):(.31+.4*approach));
      v.root.visible=strength>.008;
      if(!v.root.visible)return;
      v.root.position.set(r.x,.046,r.z);
      v.root.scale.y=passed?.081:.19+.086*approach;
      // Native spirit-ring projects a band from r down to r-width*2.4.
      // Fit both edges to the collision test including the actor padding.
      v.m.uniforms.r.value=r.radius+half;
      v.m.uniforms.width.value=half*2/2.4;
      v.m.uniforms.t.value=time;
      v.m.uniforms.strength.value=strength*smooth(0,.35,r.radius);
      if(!passed&&delta<17)waveStones(r,time);
    });
    updatePillars(impacts.filter(e=>e.kind==='pillar'&&e.age<.67),(v,e)=>{
      const {offset,z,height,width,lean}=starPose(e);
      for(const {vein,sign} of v.veins){
        vein.position.set(e.x+sign*(offset+Math.sin(lean)*height*.43),height*.43*Math.cos(lean),z+width*.337);
        vein.rotation.z=-sign*lean;
        vein.scale.set(width*.079,Math.max(.001,height*.48),.053);
      }
    });
    rubble.count=chips;rubble.visible=chips>0;
    if(chips){rubble.instanceMatrix.needsUpdate=true;rubble.instanceColor.needsUpdate=true;}

    updateOrbs(orbs,(v,e,i)=>{
      const firing=e.stage==='flying'||e.stage==='returning';
      v.root.position.set(e.x,e.y,e.z);
      const scale=e.stage==='forming'?smooth(0,1,e.progress):1;
      // The pearls contract into pointed projectiles as they accelerate.
      const size=(firing?.536:1.12+.19*(e.stage==='ready'?e.progress:0))*scale;
      v.nucleus.material=e.stage==='returning'?returned:orbMat;
      returned.uniforms.time.value=time;
      v.body.scale.setScalar(size);
      v.nucleus.rotation.y=time*1.7+i;
      v.gyre.visible=v.gyre2.visible=!firing;
      v.gyre.rotation.set(.69,time*2.7+i,.36+time*.3);
      v.gyre2.rotation.set(-.4,time*1.4-i,.88);
      v.tail.visible=firing&&e.stage!=='returning';
      if(firing){
        direction.subVectors(e.from,e.to).normalize();
        v.tail.quaternion.setFromUnitVectors(axisY,direction);
        const travelled=Math.hypot(e.x-e.from.x,e.y-e.from.y,e.z-e.from.z);
        v.tail.scale.set(size*.53,Math.min(travelled,4.85),size*.53);
      }
    });
    updateEcho(dt,s);
  }

  return {update,dispose(){
    rites.dispose();
    root.removeFromParent();rubble.dispose();echoes.dispose();
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
  }};
}
