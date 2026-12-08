#define_import_path shanghai::flight_flow
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput, surfaceEmissionOnly}

// Independent flight material keeps the larger spell and ritual effects out of its pipeline.
fn ink(d:f32, w:f32)->f32 {
 let x=abs(d)/max(w,.0001);
 return .83*exp(-x*x)+.23*exp(-x*.29);
}
fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let tile=floor(input.uv0.x);
 let p=vec2<f32>(fract(input.uv0.x),input.uv0.y)*2.-1.;
 let tm=input.frameTime;let r=length(p);let a=atan2(p.y,p.x+.00001);
 let edge=1.-smoothstep(.91,1.,max(abs(p.x),abs(p.y)));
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
 return surfaceEmissionOnly(input,vec3<f32>(0.),0.);
}
