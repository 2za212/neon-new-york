#define_import_path shanghai::river
#import shanghai::cel_fog::{cityFogAmounts}
#import shanghai::spirit_contact::{spiritContact}
#import shanghai::sky_air::{cloudUnderside, skyMoonlight}
#import shanghai::city_night::{cityLightUv, cityLightPulse, decodeCitySpill, pearlLightGain}
#import forgeax_material::parameters::{material, citySpill, citySpill_sampler, airGlow, airGlow_sampler, cloudPattern, cloudPattern_sampler}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn lampRibbon(p:vec2<f32>,eye:vec3<f32>,lamp:vec2<f32>,warp:f32)->f32 {
 let ray=lamp-p;
 let d=max(length(ray),1.);
 let dir=ray/d;
 let az=eye.xz/max(length(eye.xz),.01);
 let crossline=dot(az,vec2<f32>(-dir.y,dir.x));
 let band=1.-smoothstep(.018, .049+4.8/max(16.,d),abs(crossline+warp));
 return band*smoothstep(.58,.96,-dot(az,dir));
}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let p=input.positionWS.xz;
 let bank=input.uv0.y;
 let flowPhase=input.uv0.x*.24+p.y*.61-input.frameTime*.68;
#ifdef RAY_SURFACE_CONTEXT
 let phaseWidth=.85*max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let phaseWidth=fwidth(flowPhase);
#endif
 if(material.reducedWater>.5){
  let v=normalize(input.viewDirectionWS);
  let grazing=1.-clamp(v.y,0.,1.);
  let fresnel=grazing*grazing;
  // Average the whole wave once the projected crest approaches a pixel.
  // The lower edge is signed outside the river, so foam stays at the banks.
  let depth=max(0.,dot(vec4<f32>(input.positionWS,1.),material.celFogPlane));
  let detail=(1.-smoothstep(.75,2.35,phaseWidth))*(1.-smoothstep(180.,760.,depth));
  let ripples=.5+.5*sin(flowPhase)*detail;
  let shore=smoothstep(-.35,.17,bank)*(1.-smoothstep(.18,2.2,bank));
  let reach=min(32.,max(0.,bank)+5.5);
  let reflected=p-v.xz*reach+vec2<f32>(1.5*ripples,0.);
  let pulse=cityLightPulse(input.frameTime,material.cityLightMotion);
  let lamps=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,cityLightUv(reflected),0.),pulse);
  let color=vec3<f32>(.009,.025,.048)+fresnel*vec3<f32>(.016,.032,.056)
   +ripples*vec3<f32>(.007,.016,.024)+shore*ripples*vec3<f32>(.026,.046,.056)
   +lamps*(.038+.090*fresnel)*(.26+.74*ripples)*(1.-smoothstep(180.,980.,depth));
  let normal=vec3<f32>(0.,1.,0.);
  let edge=1.-smoothstep(.61,.83,length(p/vec2<f32>(3700.,3600.)));
  let fog=cityFogAmounts(input.positionWS,material.celFogPlane,material.celFog.w,material.celFogMax).x;
  let lit=color+spiritContact(input.positionWS,normal,material.spiritPulse,material.spiritStrength);
  return SurfaceData(vec3<f32>(0.),normal,0.,1.,mix(lit,material.celFog.rgb,fog),1.,mix(.90,.72,fresnel)*edge,0.);
 }
 let deep=clamp(bank/27.,0.,1.);
 let pulse=cityLightPulse(input.frameTime,material.cityLightMotion);
 let u=input.uv0.x-input.frameTime*(.43+1.15*deep);
 let breadth=p.y;
 // Long crests travel along the curved fairway. Short waves break up their edges.
 let drift=sin(.41*u+.086*breadth);
 let swell=sin(.152*u-.113*breadth+.32*drift);
 let band=sin(.238*u+.78*breadth+.51*swell+.20*drift);
 let ripple=sin(.57*u-1.72*breadth+.49*drift);
#ifdef RAY_SURFACE_CONTEXT
 let footprint=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let footprint=max(fwidth(u),fwidth(breadth));
#endif
 let fine=1.-smoothstep(.23,1.8,footprint);
 let coarse=1.-smoothstep(1.0,7.0,footprint);
 let crest=smoothstep(.23,.97,band+.30*drift)*smoothstep(-.55,.6,swell);
 let broken=smoothstep(.04,.82,.61*band+.39*ripple);
 let surfaceGrain=coarse*(.50*crest+.50*broken*fine);
 let normal=normalize(vec3<f32>((.027*drift+.023*ripple*fine)*coarse,1.,(.041*band+.031*ripple*fine)*coarse));
 let v=normalize(input.viewDirectionWS);
 let grazing=1.-clamp(v.y,0.,1.);
 let fres=grazing*grazing*grazing;
 // The broad cloud forms follow a gentler wave normal than the small lamp glints.
 let inChannel=smoothstep(-.10,2.2,bank);
 let skyNormal=normalize(mix(vec3<f32>(0.,1.,0.),normal,.26));
 let skyRay=reflect(-v,skyNormal);
 let moon=material.skyWeather.xyz;
 let horizon=exp(-max(0.,skyRay.y)*6.7);
 let distant=vec3<f32>(.006,.011,.026)+horizon*vec3<f32>(.017,.023,.034)
  +skyMoonlight(skyRay,moon);
 let ceiling=material.skyWeather.w-input.positionWS.y;
 let airborne=p+skyRay.xz*ceiling/max(.034,skyRay.y);
 let clouds=cloudUnderside(airborne,skyRay,input.frameTime,moon,pulse,cloudPattern,cloudPattern_sampler,airGlow,airGlow_sampler);
 let sky=mix(vec3<f32>(.019,.044,.086),mix(distant,clouds.rgb,clouds.a*.70),inChannel);
 let lightRay=reflect(-v,normal);
 let moonTrack=exp(-max(0.,1.-dot(lightRay,moon))*2950.)*inChannel*(.19+.81*surfaceGrain);

 let rolling=smoothstep(-.72,.65,.79*drift+.43*swell);
 let base=mix(vec3<f32>(.003,.011,.024),vec3<f32>(.021,.062,.088),.17+coarse*.38*rolling+.31*surfaceGrain);
 let crestLight=coarse*crest*(.23+.77*broken*fine)*(.32+.68*fres);
 // Thin intermittent foam follows the shoreline and stretches downstream.
 let shore=smoothstep(-.24,.25,bank)*(1.-smoothstep(.28,2.45,bank));
 let foam=shore*coarse*smoothstep(.03,.78,.46*drift+.30*band+.24*ripple*fine);
 let warp=(.013*drift+.009*band)*coarse;
 let tower=lampRibbon(p,v,vec2<f32>(20.,396.),warp);
 let ray=vec2<f32>(20.,396.)-p;
 let projectedHeight=length(ray)*v.y/max(.09,length(v.xz));
 let lightHeight=smoothstep(13.,54.,projectedHeight)*(1.-smoothstep(122.,165.,projectedHeight));
 let quay=lampRibbon(p,v,vec2<f32>(107.93,164.15),warp)*(1.-smoothstep(22.,122.,length(vec2<f32>(107.93,164.15)-p)));
 // Follow the lights on the opposite bank as the viewpoint changes.
 let along=clamp(v.x/max(.15,abs(v.z)),-1.4,1.4);
 let reach=min(52.,max(0.,bank)+5.5);
 let bankUv=cityLightUv(p+vec2<f32>(-along,-sign(v.z))*reach+vec2<f32>(2.7*band,1.2*drift));
 let bankColor=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,bankUv,0.),pulse);
 let reflectedBank=bankColor*(.05+.39*fres)*(.08+.92*surfaceGrain)*exp(-max(0.,bank)*.027);
 let color=mix(base,sky,.48*fres+.12*inChannel)+moonTrack*vec3<f32>(.17,.29,.51)+crestLight*vec3<f32>(.018,.052,.083)+foam*vec3<f32>(.090,.150,.164)
  +tower*lightHeight*(.14+.86*surfaceGrain)*vec3<f32>(2.32,.089,.53)*pearlLightGain(pulse)
  +quay*(.06+.46*surfaceGrain)*vec3<f32>(.036,.82,1.08)*(1.-.24*pulse)
  +reflectedBank*1.39
  +vec3<f32>(.17,.044,.21)*fres*(.43+.57*surfaceGrain)
  +vec3<f32>(.12,.68,.93)*foam*(.22+.77*surfaceGrain);
 // Fade at the edge of the harbour so distant water disappears into the sky.
 let mapEdge=length(p/vec2<f32>(3700.,3600.));
 let horizonFade=1.-smoothstep(.61,.83,mapEdge);
 let fog=cityFogAmounts(input.positionWS,material.celFogPlane,material.celFog.w,material.celFogMax).y;
 let lit=color*.78+spiritContact(input.positionWS,normal,material.spiritPulse,material.spiritStrength);
 return SurfaceData(vec3<f32>(0.),normal,0.,1.,mix(lit,material.celFog.rgb,fog),1.,mix(.88,.63,fres)*horizonFade,0.);
}
