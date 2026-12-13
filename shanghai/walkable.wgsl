#define_import_path shanghai::walkable
#import shanghai::haipai::{textileCell, nightInk}
#import shanghai::spirit_contact::{spiritContact}
#import shanghai::city_night::{cityLightUv, cityLightPulse, decodeCitySpill, paintedLightGain, citySurfaceSpill}
#import shanghai::street_finishes::{panelSeam}
#import forgeax_material::parameters::{material, citySpill, citySpill_sampler}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
fn grainNoise(p:vec2<f32>)->f32{
 let q=fract(p*vec2<f32>(.1031,.11369)); return fract((q.x+q.y+19.19)*(q.x*q.y+q.x+q.y));
}
fn evaluate_surface(input:SurfaceInput)->SurfaceData{
 let n=normalize(input.vertexNormalWS);let uv=input.uv0;
#ifdef RAY_SURFACE_CONTEXT
 let width=input.uvFootprint0.x;
#else
 let footprint=fwidth(uv);let width=max(footprint.x,footprint.y);
#endif
 let fade=1.-smoothstep(.031,.13,width);let cell=textileCell(uv);let g=cell*.03125;
 let id=round(input.uv1.x);let packed=round(input.uv1.y);let night=step(99.5,packed);let seed=packed-night*100.;
 let speck=grainNoise(cell+vec2<f32>(seed));var v=1.;
 if(id==1.){
  let row=floor(uv.y/.17);let plank=floor((uv.x+row*.73)/1.66);
  let shift=grainNoise(vec2<f32>(row,plank)+vec2<f32>(seed));
  let bend=.023*sin(g.x*3.1+row*3.2)+.014*sin(g.x*7.8+seed);
  let groove=fract((g.y+bend)*11.+shift);
  let joint=min(fract(uv.y/.17)*.17,fract((uv.x+row*.73)/1.66)*1.66);
  v=(.87+.18*shift)*mix(.51,1.,smoothstep(.003,.016,joint))*select(1.,.81,groove<.2)*(.94+.11*speck);
 }else if(id==2.){
  v=select(.88,1.04,(cell.x+cell.y*2.)%5.>1.)*(.96+.075*speck);
 }else if(id==3.||id==6.){
  let size=select(vec2<f32>(.88,.47),vec2<f32>(1.26,.72),id==6.);
  let t=uv+vec2<f32>(select(0.,floor(uv.y/size.y)*.42,id==6.),0.);
  let panel=floor(t/size);let edge=min(fract(t/size),1.-fract(t/size))*size;
  v=(.88+.22*grainNoise(panel+vec2<f32>(seed)))*(1.-.39*panelSeam(t,size,width))*(.95+.10*speck);
  if(id==6.&&edge.x<.12&&edge.y<.10&&max(abs(edge.x-.08),abs(edge.y-.065))<.018){v*=.62;}
 }else{v=.94+.11*speck;}
 let key=max(0.,dot(n,normalize(vec3<f32>(-.53,.83,.36))));
 let rim=max(0.,dot(n,normalize(vec3<f32>(.75,.29,-.59))));
 let sun=vec3<f32>(.49,.53,.53)+key*vec3<f32>(.64,.51,.38)+rim*.12;
 let neon=vec3<f32>(.133,.167,.28)+key*vec3<f32>(.26,.5,.76)+rim*vec3<f32>(.34,.084,.22);
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let finish=mix(1.,v,fade);
 var c=base*mix(sun,neon,night)*finish;
 if(id==5.){c=base*mix(1.32,2.12,night);}
 if(night>.5){
  let pulse=cityLightPulse(input.frameTime,material.cityLightMotion);
  if(id==5.){c*=paintedLightGain(base,input.positionWS,pulse);}
  else if(abs(input.positionWS.y)<5.){
   let spill=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,cityLightUv(input.positionWS.xz),0.),pulse);
   c+=citySurfaceSpill(base,input.positionWS,n,normalize(input.viewDirectionWS),spill,.66,.67);
  }
 }
 let receiver=night*select(1.,0.,id==5.);
 let diffuse=base*receiver*.18*finish;
 let roughness=1.-receiver*fade*select(.08,.22,id==6.);
 if(night>.5&&id!=5.){c=nightInk(c);}
 return SurfaceData(diffuse,n,0.,roughness,c+spiritContact(input.positionWS,n,material.spiritPulse,material.spiritStrength),1.,1.,0.);
}
