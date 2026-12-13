import * as T from 'three';

// Glyphs distinguish the move even when several cast indicators share a hue.
const style = {
  impact:0, pounce:1, burst:2, hook:3, siphon:4, acid:5, sweep:6, electric:7,
  overload:8, drop:9, scan:10, call:11, deposit:12, protection:13, regeneration:14,
};
const moves = {
  HammerSlam:style.impact, Stomp:style.impact, ClawPounce:style.pounce, PackPounce:style.pounce,
  BurstShot:style.burst, ExecutionHook:style.hook, Siphon:style.siphon, AcidSpit:style.acid,
  ArmSweep:style.sweep, StunBaton:style.electric, ChainExplosion:style.overload, CeilingDrop:style.drop,
  Reinforce:style.call, Deposit:style.deposit, DivineExecution:style.protection, Beam:style.regeneration,
};
const colors = [
  '#ffb07a','#ff8d70','#ffbd72','#ff8566','#df94ff','#cce663','#ffa678','#9ad9ff',
  '#ff8063','#ffae72','#72dcc8','#85e4d8','#92cfec','#dac4ff','#8dedbd',
];
// On the island, green and gold already mark the wards and spark path.
// Retinue attacks keep their exact glyphs and areas, with a copper rim
// that heats up towards contact. Acid droplets retain their own colour.
const emberFill=new T.Color('#85212b'),emberContact=new T.Color('#e54126');
const copperRim=new T.Color('#fa703e'),copperContact=new T.Color('#ffcb81');
const vertexShader = `
  uniform vec4 dimensions;
  uniform float shape, slope;
  varying vec2 floorPoint;
  void main() {
    float radius=dimensions.x, width=dimensions.y, halfAngle=dimensions.w;
    vec2 p=position.xz*radius;
    if(shape>1.5) p=vec2(position.x*width,(position.z*.5+.5)*radius);
    else if(shape>.5 && halfAngle<=1.5708)
      p=vec2(position.x*radius*sin(halfAngle),(position.z*.5+.5)*radius);
    floorPoint=p;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,slope*p.y,p.y,1.);
  }`;
const fragmentShader = `
  uniform vec3 lightTint;
  uniform vec4 dimensions;
  uniform float shape, glyph, progress, isActive, detected, shots;
  varying vec2 floorPoint;
  float stripe(float d,float halfWidth) {
    return 1.-smoothstep(halfWidth,halfWidth+max(.006,fwidth(d)*.8),abs(d));
  }
  void main() {
    vec2 p=floorPoint;
    float radius=dimensions.x, width=dimensions.y, inner=dimensions.z, angle=dimensions.w;
    float r=length(p), theta=atan(p.x,p.y+.00001);
    float inset=radius-r;
    if(shape>1.5) inset=min(width-abs(p.x),min(p.y,radius-p.y));
    else if(shape>.5 && angle<3.1415) inset=min(inset,p.y*sin(angle)-abs(p.x)*cos(angle));
    if(inner>0.) inset=min(inset,r-inner);
    if(inset<0.) discard;

    // The fixed contour marks the entire footprint from the first frame.
    // A separate line travels outward and meets it at the end of the windup.
    float edge=stripe(inset-.042,.025);
    float along=shape>1.5?p.y:r;
    float sweep=mix(inner,radius,progress);
    float clockLine=stripe(along-sweep,.038)*(.48+.52*progress)*(1.-isActive);
    float mark=0.,alpha=.115+.065*progress;
    float safeMargin=smoothstep(.065,.19,inset);
    float dash=step(.46,cos(theta*(radius>3.5?32.:20.)));
    if(glyph==10.) {
      // The current bearing comes from the same scanning sensor as detection.
      float ray=stripe(p.x,.017)*smoothstep(.16,.7,r);
      float scales=step(.82,cos(theta*40.))*stripe(inset-.14,.045);
      float bands=stripe(fract(r/2.)-.5,.014)*safeMargin;
      mark=max(scales,max(ray*.84,bands*.28));
      alpha=.032+.04*detected;
      clockLine=0.; edge*=.68;
    } else if(glyph>=11.) {
      // Calls and self-casts use a hollow marker at the caster's feet.
      float n=r/radius;
      float arcs=stripe(n-(.56+.26*progress),.037);
      float segment=step(.06,cos(theta*(glyph==11.?3.:glyph==12.?4.:6.)));
      mark=max(arcs*segment,stripe(n-.78,.025)*step(.88,cos(theta*12.)));
      alpha=.045*smoothstep(.37,.59,n);edge*=segment;clockLine=0.;
    } else if(shape>1.5) {
      float lane=max(.55,min(1.15,radius*.27));
      // The siphon points back to the caster. Pounce and hook point downrange.
      float signDir=glyph==4.?-1.:1.;
      float row=fract((p.y+signDir*.64*abs(p.x))/lane+.15);
      float arrows=stripe((row-.5)*lane,.028)*(1.-smoothstep(.56,.89,abs(p.x)/width));
      if(glyph==2.) {
        float bore=stripe(p.x,.019)*(.3+.7*step(.08,cos(p.y*6.)));
        float badges=0.;
        for(int i=0;i<3;i++) {
          if(float(i)>=shots) break;
          float stamp=stripe(p.y-(radius*.69+float(i)*.24),.036);
          badges=max(badges,stamp*step(abs(p.x),width*.74));
        }
        mark=max(bore,badges);
      } else if(glyph==3.) {
        mark=max(arrows*.78,stripe(p.x,.019)*step(.05,cos(p.y*14.)));
      } else mark=arrows*.87;
      mark*=safeMargin;
    } else if(shape>.5) {
      float gutter=stripe(radius-r-.19,.022)*dash;
      if(glyph==5.) {
        // Three seeded dotted streams read as a spray on rough paving.
        float jets=stripe(sin(theta*3.14159/max(angle,.01))*r,.034);
        mark=max(gutter,jets*smoothstep(.18,.55,r)*step(.2,cos(r*10.))*.67);
      } else if(glyph==6.) {
        mark=max(gutter,stripe(r-(inner+.27),.025)*step(-.15,cos(theta*15.)));
      } else {
        float fork=stripe(abs(p.x)-(.05+abs(sin(r*8.))*.11),.023)*smoothstep(.35,.6,r);
        mark=max(gutter,fork*.8);
      }
      mark*=safeMargin;
    } else {
      float ticks=stripe(inset-.20,.065)*step(.8,cos(theta*(glyph==8.?16.:8.)));
      float middle=stripe(r-(glyph==9.?radius*.38:radius*.68),.021)*dash;
      if(glyph==9.) middle=max(middle,stripe(min(abs(p.x),abs(p.y)),.026)*step(r,radius*.24));
      mark=max(ticks,middle)*safeMargin;
    }
    vec3 tint=mix(lightTint,vec3(1.,.89,.70),isActive*.44);
    float urgency=smoothstep(.70,1.,progress);
    float ink=max(edge,max(clockLine,mark*(.68+.22*urgency)));
    // An inset dark keyline keeps the bright contour legible on pale concrete.
    float key=stripe(inset-.093,.025);
    vec3 color=mix(tint*.22,tint,ink);
    color=mix(color,vec3(.018,.029,.037),key*(1.-ink)*.88);
    float opacity=max(alpha,max(.40*key,ink*(.75+.17*urgency)));
    gl_FragColor=vec4(color,opacity);
    #include <colorspace_fragment>
  }`;

export function createAttackTelegraph(root,{retinue=false}={}) {
  const uniforms={
    dimensions:{value:new T.Vector4()}, shape:{value:0}, slope:{value:0}, glyph:{value:0},
    lightTint:{value:new T.Color()}, progress:{value:0}, isActive:{value:0}, shots:{value:1}, detected:{value:0},
  };
  if(retinue)uniforms.edge={value:copperRim.clone()};
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
    depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const geometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  const mesh=new T.Mesh(geometry,material);
  mesh.name='攻击范围与侦察投影';mesh.userData.excludeFromAO=true;
  // The GPU expands a unit quad to the locked range and tilts elevated shots.
  mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
  function update(state,enabled=true) {
    const signal=state.telegraph??state.scan;
    mesh.visible=!!signal && enabled && state.hp>0;
    if(!mesh.visible)return;
    const glyph=state.telegraph?(moves[signal.kind]??style.impact):style.scan;
    const support=glyph>=style.call;
    const shape=support?0:signal.shape==='line'?2:signal.shape==='cone'?1:0;
    const range=support?Math.max(.85,Math.min(1.6,(state.scale??1)*1.12)):signal.range;
    if(!(range>0)){mesh.visible=false;return;}
    const origin=signal.origin??state.position, direction=signal.direction;
    mesh.position.set(origin.x,(origin.y??0)+.05,origin.z);
    mesh.rotation.y=direction?Math.atan2(direction.x,direction.z):signal.heading??0;
    mesh.renderOrder=glyph===style.scan?2:3;
    const width=(signal.width??.7)+(signal.projectileSpeed ? .18 : 0);
    uniforms.dimensions.value.set(range,width,
      support?0:signal.innerRadius??0,Math.PI*(signal.angle??90)/360);
    uniforms.shape.value=shape;
    uniforms.slope.value=signal.projectileSlope??0;
    uniforms.glyph.value=glyph;uniforms.lightTint.value.set(colors[glyph]);
    uniforms.isActive.value=signal.phase==='active'?1:0;
    uniforms.progress.value=uniforms.isActive.value || (signal.total>0?T.MathUtils.clamp(1-signal.remaining/signal.total,0,1):0);
    if(retinue){
      const heat=T.MathUtils.smoothstep(uniforms.progress.value,.4,1);
      uniforms.lightTint.value.lerpColors(emberFill,emberContact,heat);
      uniforms.edge.value.lerpColors(copperRim,copperContact,heat);
    }
    uniforms.shots.value=signal.projectileSpeed?1:3;
    uniforms.detected.value=signal.detected?1:0;
  }
  return {update,dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}};
}
