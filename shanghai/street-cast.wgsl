#define_import_path shanghai::street_cast
#import shanghai::fleet_night::{fleetFinish}
#import shanghai::sky_koi::{koiFinish}
#import shanghai::arcade_glow::{arcadeFinish,nightAddress}
#import shanghai::street_walker::{walkerFinish}
#import shanghai::cel_fog::{cityFogAmounts, cityOpaqueFog}
#import shanghai::city_night::{nightDiffuse,cityLightUv}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
#import forgeax_material::parameters::{material, arcadeAtlas, arcadeAtlas_sampler, quayLight, quayLight_sampler}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let wp=input.positionWS;
#ifdef RAY_SURFACE_CONTEXT
 let uvWidth=vec2<f32>(input.uvFootprint0.x);
#else
 let uvWidth=fwidth(input.uv0);
#endif
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let n=normalize(input.vertexNormalWS);
 let moon=material.skyWeather.xyz;
 let diffuse=nightDiffuse(n,moon);
 let st=input.uv1.x;
 let depth=max(0.,dot(vec4<f32>(wp,1.),material.celFogPlane));
 let motion=material.cityLightMotion;
 let time=input.frameTime;


 if(st>179.5&&st<231.5){
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  var light=vec3<f32>(0.);
  if(st>230.5){light=vec3<f32>(.003,.006,.016)*(1.+smoothstep(.64,1.,length(input.uv0)));}
  else if(st>220.5){
   light=fleetFinish(st,input.uv1.y,input.uv0,n,diffuse,input.viewDirectionWS,uvWidth);
   if((st<222.5||st>229.5)&&depth<65.){
    let store=nightAddress(wp.xz,arcadeAtlas,arcadeAtlas_sampler).rgb;
    let incidence=1.-min(1.,abs(dot(n,input.viewDirectionWS)));
    let carriage=select(.24,.66,st>221.5);
    light+=store*store*(.13+incidence*incidence)*carriage*(1.-smoothstep(32.,65.,depth));
   }
  }
  else if(st>209.5){light=koiFinish(st,input.uv1.y,input.uv0,n,time,motion);}
  else{light=arcadeFinish(st,input.uv1.y,input.uv0,n,uvWidth,depth,time,motion,arcadeAtlas,arcadeAtlas_sampler);}
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(light,material.celFog.rgb,cover),1.,1.,0.);
 }
 {
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  var finish=walkerFinish(st,base,n,diffuse,wp,textureSampleLevel(quayLight,quayLight_sampler,cityLightUv(wp.xz),0.));
  let shop=nightAddress(wp.xz,arcadeAtlas,arcadeAtlas_sampler).rgb;
  finish+=shop*shop*(finish*.77+.036)*(.47+.53*(1.-abs(dot(input.viewDirectionWS,n))));
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
}
