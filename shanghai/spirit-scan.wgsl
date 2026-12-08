#define_import_path shanghai::spirit_scan
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput, surfaceEmissionOnly}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let tile=floor(input.uv0.x);
 if(tile==28.){return surfaceEmissionOnly(input,vec3<f32>(0.),0.);}
 let p=vec2<f32>(fract(input.uv0.x),input.uv0.y)*2.-1.;
 if(tile==17.){
  let n=abs(input.vertexNormalWS);
  let face=.39+.36*n.y+.17*n.x;
  let inner=1.-smoothstep(.67,.93,max(abs(p.x),abs(p.y)));
  return surfaceEmissionOnly(input,vec3<f32>(.18,.63,.51)*(face+.20*inner),0.);
 }
 if(tile==29.){
  // Broken, chamfered corners frame the physical entrance.
  let q=abs(p);
  let frameDist=max(q.x+q.y*.27,q.y+q.x*.27);
  let rim=1.-smoothstep(.028,.087,abs(frameDist-.77));
  let corner=smoothstep(.21,.43,min(q.x,q.y));
  let panel=1.-smoothstep(.58,.76,frameDist);
  let flicker=.82+.18*sin(input.frameTime*3.1);
  return surfaceEmissionOnly(input,vec3<f32>(.28,.91,.69)*(rim*corner*.92+panel*.14)*flicker,0.);
 }
 if(tile==30.){
  let v=input.uv0.y;
  let taper=smoothstep(0.,.085,v)*(1.-smoothstep(.32,1.,v));
  let lane=abs(p.x+.095*sin(v*17.-input.frameTime*3.));
  let pale=1.-smoothstep(.030,.14,lane);
  let soft=1.-smoothstep(.16,.44,abs(p.x));
  let bits=mix(.58,1.,step(.35,fract(v*10.-input.frameTime*.8)));
  return surfaceEmissionOnly(input,vec3<f32>(.22,1.04,.77)*taper*(pale*bits+soft*.18),0.);
 }
 // World-space cells keep the expanding edge locked to the city's grid.
 let grid=input.positionWS.xz/.80;
 let cell=floor(grid);
 let u=fract(grid)-.5;
 let seed=fract(sin(dot(cell,vec2<f32>(.77,1.63)))*2731.8);
 let far=.86-length(p)+(seed-.5)*.024;
 let square=max(abs(u.x),abs(u.y));
 let fill=1.-smoothstep(.37,.49,square);
 let front=(1.-smoothstep(.007,.033,abs(far)))*(.49+.51*step(.32,seed));
 let wake=smoothstep(0.,.026,far)*(1.-smoothstep(.048,.16,far))*step(.43,seed);
 let tint=select(vec3<f32>(.26,.88,.68),vec3<f32>(.19,.64,.54),tile==27.);
 return surfaceEmissionOnly(input,(front+wake*.29)*fill*tint,0.);
}
