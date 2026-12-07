#define_import_path shanghai::river
#import shanghai::spirit_contact::{spiritContact}
#import forgeax_material::parameters::{material}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let p=input.positionWS.xz;let t=input.frameTime;let a=sin(p.x*.36+p.y*.49+t*.89);let b=sin(p.x*.155-p.y*.42-t*.69);let d=sin(p.y*1.4+p.x*.28+t*1.73);
 let n=normalize(vec3<f32>(.047*a+.024*d,1.,.061*b+.029*d));let v=normalize(input.viewDirectionWS);
 let fres=pow(1.-clamp(v.y,0.,1.),3.);
 let ray=normalize(vec3<f32>(-v.x,v.y,-v.z));
 let toward=vec2<f32>(20.,396.)-p;let distance=max(length(toward),1.);
 let align=dot(normalize(toward),normalize(ray.xz+vec2<f32>(.0001)));
 let swell=.52*sin(dot(p,vec2<f32>(.084,.133))+t*.42)+.32*sin(dot(p,vec2<f32>(-.163,.061))-t*.39)+.16*sin(p.y*.34+p.x*.12+t*.7);
 let dir=toward/distance;
 let across=dot(normalize(ray.xz+vec2<f32>(.0001)),vec2<f32>(-dir.y,dir.x));
 let spread=.033+7.8/max(48.,distance);
 let bend=(across+.047*swell+.012*a)/spread;
 let glint=exp(-bend*bend)*smoothstep(.72,.95,align);
 let reflectedHeight=distance*ray.y/max(.04,length(ray.xz));
 let pearl=glint*(exp(-abs(reflectedHeight-54.+a*5.)/21.)+.9*exp(-abs(reflectedHeight-125.+b*7.)/25.)+.22*exp(-abs(reflectedHeight-177.)/12.));
 var docks=vec3<f32>(0.);
 let positions=array<vec3<f32>,2>(vec3<f32>(107.9344,0.,164.1462),vec3<f32>(-53.3992,.34,344.46));
 let lamps=array<vec3<f32>,2>(vec3<f32>(.030,.55,.50),vec3<f32>(.047,.33,.52));
 for(var i:u32=0u;i<2u;i=i+1u){let to=positions[i]-input.positionWS;let d0=max(length(to.xz),.01);let dr=to.xz/d0;let look=v.xz/max(.001,length(v.xz));
  let crossline=dot(look,vec2<f32>(-dr.y,dr.x));let spread=.027+3.9/max(12.,d0);let err=(crossline+.043*a)/spread;
  let highlight=exp(-err*err)*smoothstep(.5,.90,-dot(look,dr))*exp(-2.8*abs(to.y/d0-v.y/max(.08,length(v.xz))-.07*b))*(1.-smoothstep(85.,170.,d0));
  docks+=highlight*lamps[i];}

 let spark=pow(clamp(.48+.25*a+.22*b+.23*d+.14*fract(sin(dot(floor(p*.48),vec2<f32>(17.71,73.43)))*4819.212),0.,1.),4.);
 let crest=smoothstep(-.30,.82,.49*a+.23*b+.25*d+.35*swell);
 let streak=crest*(.20+spark)*(.47+.76*smoothstep(-.5,.65,swell));
 let water=mix(vec3<f32>(.004,.017,.028),vec3<f32>(.018,.066,.082),.5+.34*swell+.16*b);
 let c=mix(water,vec3<f32>(.039,.048,.076),fres*.76)+(.035+1.80*streak)*pearl*vec3<f32>(2.35,.17,.78)+(.18+1.85*streak)*docks;
 return SurfaceData(vec3<f32>(0.),n,0.,1.,c*.59+spiritContact(input.positionWS,n,material.spiritPulse,material.spiritStrength),1.,mix(.84,.62,fres),0.);
}
