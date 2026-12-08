#define_import_path shanghai::realm_spell
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput, surfaceEmissionOnly}

// Each quad carries one tile of procedural artwork in its UV coordinates.
// Uncovered pixels add no light. Soft shoulders around the ink give the lines their radiance.
fn ink(d:f32, w:f32)->f32 {
 let x=abs(d)/max(w,.0001);
 return .83*exp(-x*x)+.23*exp(-x*.29);
}
fn spin(p:vec2<f32>,a:f32)->vec2<f32>{
 return vec2<f32>(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));
}
fn poly(p:vec2<f32>,n:f32)->f32{
 let sector=6.283185/n;
 let angle=atan2(p.y,p.x+.00001);
 return length(p)*cos((fract(angle/sector+.5)-.5)*sector);
}
fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let tile=floor(input.uv0.x);let tier=floor(tile/4.);
 let motif=tile-4.*tier;let p=vec2<f32>(fract(input.uv0.x),input.uv0.y)*2.-1.;
 let tm=input.frameTime;let r=length(p);let a=atan2(p.y,p.x+.00001);
 let edge=1.-smoothstep(.91,1.,max(abs(p.x),abs(p.y)));
 if(tile==13.){
  // The bright front is followed by a softer wake and drifting threads of light.
  let wake=.86-r;
  let threads=.5+.5*sin(23.*a+9.*wake-tm*3.+1.9*sin(11.*a+tm));
  let front=ink(wake,.010);
  let trail=exp(-max(wake,0.)*19.)*smoothstep(-.02,.024,wake);
  let ripple=ink(wake-.085,.015)*(.35+.65*threads);
  let light=vec3<f32>(.43,1.75,1.42)*front+vec3<f32>(.08,.72,.53)*(trail*.7+ripple*.42);
  return surfaceEmissionOnly(input,edge*light,0.);
 }
 if(tile==14.){
  let y=input.uv0.y;
  let taper=smoothstep(0.,.12,y)*(1.-smoothstep(.23,.87,y));
  let crest=.12+.064*sin(a*13.+tm*7.)+.048*sin(p.x*120.-tm*5.);
  let hem=ink(y-crest,.025);
  let fibres=pow(.5+.5*sin(p.x*137.+3.*y+tm*4.),6.);
  let surf=taper*(.22+.31*fibres)+hem*(.23+.32*fibres);
  return surfaceEmissionOnly(input,surf*vec3<f32>(.17,1.00,.73),0.);
 }
 if(tile==15.){
  let angle=floor((a+3.14159)*15.);
  let seed=fract(sin(angle*22.64+floor(tm*27.)*3.54)*4371.6);
  let corona=ink(r-.59-.072*sin(a*13.+tm*22.),.022)*smoothstep(.08,.68,seed);
  let inner=exp(-r*r*28.);
  let strands=ink(r-.75-.039*cos(a*9.-tm*17.),.014)*smoothstep(-.05,.85,sin(a*5.+tm*9.));
  let rim=vec3<f32>(.55,.78,1.33)*corona*.64;
  let gold=vec3<f32>(2.39,1.78,.77)*(inner*.95+strands*.54);
  return surfaceEmissionOnly(input,edge*(rim+gold),0.);
 }
 if(tile==16.){
  let v=input.uv0.y;
  let k=v*19.;
  let frame=floor(tm*26.);
  let h0=fract(sin(floor(k)*62.86+frame*7.31)*4112.2)-.5;
  let h1=fract(sin((floor(k)+1.)*62.86+frame*7.31)*4112.2)-.5;
  let root=.48*mix(h0,h1,fract(k));
  let progress=fract(v*5.2+tm*.88);
  let fork=root+smoothstep(.19,.85,progress)*.59*sin(floor(v*5.2+tm*.88)*7.1);
  let twig=ink(p.x-fork,.021)*sin(progress*3.14159)*.69;
  let main=ink(p.x-root,.033)*1.35;
  let ends=smoothstep(0.,.13,v)*(1.-smoothstep(.86,1.,v));
  let corona=vec3<f32>(.34,.48,1.1)*ink(p.x-root,.13)*.38;
  let bolt=vec3<f32>(2.22,1.66,.76)*(main+twig);
  return surfaceEmissionOnly(input,edge*ends*(corona+bolt),0.);
 }
 if(tile==17.){
  let spark=exp(-r*r*20.)+ink(p.x,.039)*exp(-abs(p.y)*8.)*.5;
  return surfaceEmissionOnly(input,edge*vec3<f32>(1.48,2.1,1.32)*spark,0.);
 }
 if(tile==18.){
  let v=input.uv0.y;
  let fibre=ink(p.x-(sin(v*22.-tm*4.)*.12),.079)+ink(p.x,.25)*.39;
  let fade=smoothstep(0.,.085,v)*(1.-smoothstep(.35,1.,v));
  return surfaceEmissionOnly(input,fade*fibre*vec3<f32>(.22,1.52,1.18),0.);
 }
 if(tile==19.){
  // Soft wind filaments follow the wingtip. Their pale hue reads apart from lightning.
  let v=input.uv0.y;
  let bend=.10*sin(v*5.+tm*3.)*(.25+v*.75);
  let spine=ink(p.x-bend,.065);
  let thread=ink(p.x-bend-.32-v*.13,.042)*.40;
  let veil=exp(-abs(p.x-bend)*3.9)*.17;
  let taper=smoothstep(0.,.19,v)*(1.-smoothstep(.59,1.,v));
  return surfaceEmissionOnly(input,edge*taper*(spine*.66+thread+veil)*vec3<f32>(.32,.50,.76),0.);
 }
 if(tile==20.){
  let v=input.uv0.y;
  let path=p.x+.14*sin(v*4.+p.x*3.);
  let spacing=fract(path*4.1+.14*sin(v*7.9));
  let filament=ink(spacing-.50,.062);
  let gust=.28+.72*pow(.5+.5*sin(v*28.+path*26.+tm*17.),2.);
  let taper=smoothstep(.04,.29,v)*(1.-smoothstep(.78,1.,v));
  return surfaceEmissionOnly(input,edge*taper*filament*gust*vec3<f32>(.16,.31,.42),0.);
 }
 if(tile==21.){
  let v=input.uv0.y;
  let drift=.26*sin(v*5.1+tm*6.9);
  let runner=ink(p.x-drift,.044)*(.55+.45*sin(v*23.+tm*21.));
  let flutter=ink(p.x-drift-.29,.034)*.42;
  let taper=smoothstep(0.,.30,v)*(1.-smoothstep(.87,1.,v));
  return surfaceEmissionOnly(input,edge*taper*(runner+flutter)*vec3<f32>(1.28,1.02,.51),0.);
 }
 if(tile==22.){
  let swell=ink(r-.63-.029*sin(a*17.),.033);
  let echo=ink(r-.76,.018)*.42;
  let gaps=smoothstep(-.57,.34,cos(a*7.+tm*3.));
  return surfaceEmissionOnly(input,edge*(swell+echo)*gaps*vec3<f32>(.43,.68,1.),0.);
 }
 if(tile>=12.){
  let sweep=.25*sin(3.7*p.x+tm*.50)+.10*sin(7.*p.x-tm*.36);
  let drift=p.y-sweep;
  let ribs=.58+.42*sin(p.x*47.+sin(p.x*13.-tm*.6)*2.+tm*.8);
  let veil=exp(-abs(drift)*3.)*(.28+.72*ribs)*smoothstep(-.4,.1,drift);
  let hem=ink(drift,.035)+.45*ink(drift-.12,.030);
  let gold=smoothstep(.1,.86,p.x+.18*sin(tm*.32));
  let tint=mix(vec3<f32>(.12,.96,.78),vec3<f32>(1.45,.74,.20),gold);
  return surfaceEmissionOnly(input,edge*(tint*(veil*.84+hem*.73)+vec3<f32>(.24,.28,.41)*veil),0.);
 }
 var main=0.;var hot=0.;var mist=0.;
 if(motif<.5){
  // Concentric seals. Facets and broken graduations rotate at different angular velocities.
  let gate=.36+.64*smoothstep(-.18,.22,cos(6.*a-tm*2.6));
  main=ink(r-.80,.010)*gate;
  if(tier>.5){
   let q=spin(p,tm*.63);
   main+=ink(poly(q,6.)-.57,.012)+.64*ink(poly(spin(q,.524),6.)-.57,.009);
   hot=ink(r-.72,.012)*smoothstep(.85,.97,cos(a*36.+tm*3.));
   mist=.18*exp(-abs(r-.66)*9.);
   if(tier>1.5){
    main+=ink(poly(spin(p,-tm*.42),4.)-.39,.014)+.62*ink(poly(spin(p,.785-tm*.42),4.)-.39,.009);
    hot+=ink(r-.89,.011)*smoothstep(-.6,.4,cos(a*8.+tm*1.6));
    let wheel=spin(p,a-floor((a+3.141593)/.785398)*.785398);
    main+=.6*ink(r-.30,.016)*smoothstep(-.3,.75,cos(8.*atan2(wheel.y,wheel.x+.001)));
   }
  }
 }else if(motif<1.5){
  // Longitudinal flux. Coloured strands split around a white-hot spine.
  let v=p.y;let taper=pow(max(0.,1.-v*v),.40);
  let centre=.09*sin(10.*v+tm*9.)+.05*sin(23.*v-tm*7.);
  hot=ink(p.x-select(0.,centre,tier>.5),.040)*taper;
  main=ink(p.x,.12)*taper*.68;
  if(tier>.5){
   let bend=(.20+.19*cos(5.*v+tm*7.))*taper;
   main+=(ink(p.x-bend,.025)+ink(p.x+bend,.025))*taper;
   hot+=ink(p.x+.32*sin(v*9.-tm*7.)*taper,.020)*taper*.52;
   mist=.30*exp(-abs(p.x)*6.)*taper;
  }
 }else if(motif<2.5){
  let rays=pow(max(cos(a*select(4.,8.,tier>1.5)),0.),22.);
  hot=exp(-r*17.)*1.65+rays*exp(-r*6.)*.95;
  main=rays*exp(-r*3.9)+exp(-r*r*15.)*.64;
  mist=exp(-r*4.8)*.46;
 }else{
  // Inked sword echo with stepped shoulders, a split guard and a tapering wake.
  let v=-p.y;let blade=select(.14,.14*(.85-v)/.32,v>.53);
  hot=ink(p.x,.035)*smoothstep(-.38,-.23,v)*(1.-smoothstep(.68,.85,v));
  main=(1.-smoothstep(blade,blade+.06,abs(p.x)))*smoothstep(-.40,-.27,v)*(1.-smoothstep(.81,.87,v));
  main+=ink(v+.35-abs(p.x)*.25,.05)*(1.-smoothstep(.26,.58,abs(p.x)));
  mist=.45*exp(-abs(p.x)*4.)*(1.-smoothstep(.58,.94,abs(v)));
 }
 var outer=vec3<f32>(1.35,.34,.035);var core=vec3<f32>(2.,1.15,.45);
 if(tier>.5){outer=vec3<f32>(.42,.095,2.5);core=vec3<f32>(.44,2.3,2.9);}
 if(tier>1.5){outer=vec3<f32>(2.25,.43,.05);core=vec3<f32>(2.9,1.94,.65);}
 let light=edge*(outer*(main+mist)+core*hot);
 return surfaceEmissionOnly(input,light,0.);
}
