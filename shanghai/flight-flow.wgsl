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
  // A short broken sheet curls outward as the downstroke sheds it.
  let v=input.uv0.y;
  let curl=.52*sin(v*4.8-.61)-.18+v*.16;
  let peak=ink(p.x-curl,.072);
  let peel=.24+.28*smoothstep(.43,1.,v);
  let fork=ink(p.x-curl+peel,.048)*smoothstep(.29,.57,v);
  let haze=exp(-abs(p.x-curl+.12)*4.9)*.16;
  let breakup=.50+.50*smoothstep(-.25,.54,sin(v*19.+p.x*5.-tm*8.));
  let taper=smoothstep(.04,.29,v)*(1.-smoothstep(.70,.99,v));
  return surfaceEmissionOnly(input,edge*taper*(peak*.60+fork*.26+haze)*breakup*vec3<f32>(.31,.46,.60),0.);
 }
 if(tile==20.){
  // Low spanwise ripples move over the feathers before shedding at the trailing edge.
  let v=input.uv0.y;
  let flow=v+.14*sin(p.x*4.7+v*3.)+.12*p.x;
  let crest=ink(fract(flow*3.3+tm*1.45)-.52,.11);
  let broken=smoothstep(-.42,.72,sin(p.x*13.+v*9.-tm*6.));
  let taper=smoothstep(.07,.41,v)*(1.-smoothstep(.76,.99,v));
  return surfaceEmissionOnly(input,edge*taper*crest*broken*vec3<f32>(.13,.23,.29),0.);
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
