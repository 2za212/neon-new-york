#define_import_path shanghai::reflection
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let n=normalize(input.vertexNormalWS)*vec3<f32>(1.,-1.,1.);
 let key=max(dot(n,normalize(vec3<f32>(-.79,.255,.48))),0.);
 let diffuse=vec3<f32>(.183,.167,.281)+max(n.y,0.)*vec3<f32>(.055,.073,.095)+key*vec3<f32>(.23,.39,.57);
 let st=input.uv1.x; var c=base*diffuse;
 if(st>45.5 && st<47.5){
  let g=input.uv0;let edge=input.uv1.y*.5-abs(g.y);
  let grain=fract(sin(dot(floor(g/.07),vec2<f32>(127.1,311.7)))*43758.5453)-.5;
  let damp=.50+.25*sin(g.x*.23+g.y*.62)+.20*sin(g.x*.71-g.y*.82);
  let wet=smoothstep(.32,.76,damp+.37*(1.-smoothstep(.24,.90,edge)));
  let near=1.-smoothstep(.033,.21,max(input.uvFootprint0.x,input.uvFootprint0.y));
  if(st>46.5){let tyre=1.-smoothstep(.14,.37,abs(abs(abs(g.y)-input.uv1.y*.25)-.77));c*=.87+.30*near*grain-.18*tyre-.16*wet;}
  else{var slabs=g/vec2<f32>(1.02,.52);slabs.x+=.5*(floor(slabs.y)-2.*floor(slabs.y*.5));let seam=min(fract(slabs),vec2<f32>(1.)-fract(slabs));c*=.96-.30*near*(1.-smoothstep(.014,.044,min(seam.x,seam.y)))+.19*near*grain-.08*wet;}
  c+=vec3<f32>(.006,.014,.021)*wet*(1.-clamp(normalize(input.viewDirectionWS).y,0.,1.));
 } else if(st<-.1){c=base*abs(st);}
 else if(st>89.){c=base*1.3;}
 else if(st>13.5 && st<44.5){c+=base*vec3<f32>(1.45,.21,.62)*(.27+.18*max(n.z,0.));}
 else if(st>.4 && st<4.5 && abs(n.y)<.6){
  let office=st>1.5 && st<2.5; let factory=st>2.5 && st<3.5;
  let pitch=vec2<f32>(select(select(select(2.85,2.05,office),4.6,factory),3.65,st>3.5),select(3.2,4.2,factory));
  let seed=input.uv1.y;let g=input.uv0/pitch+vec2<f32>(fract(seed*.741)*.43,.04);let cell=floor(g);let uv=fract(g);
  let band=fract(sin(dot(vec2<f32>(floor((cell.x+(seed-floor(seed/3.)*3.))/select(3.,5.,office))+seed,cell.y+seed),vec2<f32>(127.1,311.7)))*43758.5453);
  let floorUse=fract(sin(dot(vec2<f32>(cell.y+seed*.77,floor(seed*.29)),vec2<f32>(127.1,311.7)))*43758.5453);
  let r=fract(sin(dot(cell+vec2<f32>(seed),vec2<f32>(127.1,311.7)))*43758.5453);let on=step(select(select(.62,.57,office),.71,factory),mix(r,band,select(.53,.77,office))+.13*(floorUse-.5));
  let warm=step(select(.35,.65,office),fract(sin(dot(vec2<f32>(floor(cell.x/select(2.,7.,office))+seed+12.2,cell.y+2.3),vec2<f32>(127.1,311.7)))*43758.5453));
  let ink=mix(mix(vec3<f32>(.069,.19,.22),vec3<f32>(.16,.46,.52),r),mix(vec3<f32>(.43,.12,.064),vec3<f32>(1.1,.60,.27),r),warm);
  let lo=vec2<f32>(select(.205,.075,office),select(.265,.49,factory));let hi=vec2<f32>(select(.79,.914,office),.811);
  let aa=vec2<f32>(.045);let pane=smoothstep(lo-aa,lo+aa,uv)*(vec2<f32>(1.)-smoothstep(hi-aa,hi+aa,uv));
  c=mix(c,c*.24+vec3<f32>(.012,.018,.030)+ink*on*vec3<f32>(.92,.78,.97),pane.x*pane.y);
 } else if(st>11.5 && st<12.5){c=mix(base*.32,vec3<f32>(.063,.122,.153),.39);}
 else if(st>6.5 && st<10.5 && abs(n.y)<.6){let courses=fract(input.uv0/vec2<f32>(.46,.21));c*=.91+.09*smoothstep(.01,.12,min(courses.x,courses.y));}
 return SurfaceData(vec3<f32>(0.),n,0.,1.,c*vec3<f32>(.30,.48,.58),1.,1.,0.);
}
