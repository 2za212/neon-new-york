#define_import_path shanghai::reflection
#import shanghai::cel_fog::{cityFogAmounts, cityOpaqueFog}
#import shanghai::city_night::{nightDiffuse, cityLightPulse, buildingFixture, facadeFixture, paintedLightGain, componentRoomKey, roomEmission, cityGlass, legacyUse, atlasUse}
#import forgeax_material::parameters::{material, cityFixtures}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let depth=max(0.,dot(vec4<f32>(input.positionWS,1.),material.celFogPlane));
 let n=normalize(input.vertexNormalWS)*vec3<f32>(1.,-1.,1.);
 let pos=input.positionWS*vec3<f32>(1.,-1.,1.)-vec3<f32>(0.,2.04,0.);
 let uv=input.uv0;
 let tag=input.uv1.y;
 let st=input.uv1.x;
 let moon=material.skyWeather.xyz;
 let motion=material.cityLightMotion;
 let time=input.frameTime;
 let pulse=cityLightPulse(time,motion);
 var reflected=base*nightDiffuse(n,moon);
 if(st<-.1){
  reflected=facadeFixture(base,st,buildingFixture(cityFixtures,tag),pos,depth,time,pulse,motion);
 }else if(st>85.9 && st<87.5){
  let fixture=buildingFixture(cityFixtures,tag);
  let family=max(1.,fixture.family);
  let tint=select(vec3<f32>(1.,.47,.19),fixture.tint,fixture.family>0.);
  let key=componentRoomKey(tag,st);
  reflected=cityGlass(n,moon,uv,0.)*.69+roomEmission(family,tint,key,uv,0.,select(0.,1.,st>86.5),pos.y<2.85,depth,time,motion);
 }else if(st>49.5 && st<79.5){
  let buildingUse=atlasUse(floor(st-50.+.01));
  let district=floor(round(tag)/1001.);
  let seed=(round(tag)-district*1001.)/1000.;
  let cell=floor(uv);
  let key=vec2<f32>(cell.x+seed*57.+district*.17,cell.y+seed*32.);
  let g=fract(uv);
  let glass=smoothstep(.11,.20,g.x)*(1.-smoothstep(.79,.88,g.x))
   *smoothstep(.18,.29,g.y)*(1.-smoothstep(.78,.90,g.y));
  reflected+=roomEmission(buildingUse.a,buildingUse.rgb,key,g,0.,.25,pos.y<3.5,depth,time,motion)*glass*.64;
 }else if(st>89.){reflected=base*1.3*paintedLightGain(base,pos,pulse);}
 else if(st>13.5 && st<44.5){
  let accent=vec3<f32>(.56,.05,.20);
  reflected+=base*accent*paintedLightGain(accent,pos,pulse);
 }
 else if(st>.4 && st<4.5 && abs(n.y)<.6){
  let office=st>1.5 && st<2.5;let factory=st>2.5 && st<3.5;
  let pitch=vec2<f32>(select(select(select(2.85,2.05,office),4.6,factory),3.65,st>3.5),select(3.2,4.2,factory));
  let seed=round(tag);let g=uv/pitch+vec2<f32>(fract(seed*.741)*.43,.04);
  let cell=floor(g);let local=fract(g);
  let lo=vec2<f32>(select(.205,.075,office),select(.265,.49,factory));let hi=vec2<f32>(select(.79,.914,office),.811);
  let aa=vec2<f32>(.049);let pane=smoothstep(lo-aa,lo+aa,local)*(vec2<f32>(1.)-smoothstep(hi-aa,hi+aa,local));
  let inside=clamp((local-lo)/(hi-lo),vec2<f32>(0.),vec2<f32>(1.));
  let buildingUse=legacyUse(st);
  let room=cityGlass(n,moon,inside,0.)*.76
   +roomEmission(buildingUse.a,buildingUse.rgb,cell+vec2<f32>(fract(seed*.019)*97.,fract(seed*.067)*99.),
     inside,0.,.45,pos.y<3.75,depth,time,motion)*select(.74,1.12,office);
  reflected=mix(reflected,room,pane.x*pane.y);
 }
 let lit=reflected*vec3<f32>(.34,.45,.54);
 let fog=cityFogAmounts(input.positionWS,material.celFogPlane,material.celFog.w,material.celFogMax);
 return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(lit,material.celFog.rgb,fog),1.,1.,0.);
}
