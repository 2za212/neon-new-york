#define_import_path shanghai::facades
#import shanghai::cel_fog::{cityFogAmounts, cityOpaqueFog}
#import shanghai::street_finishes::{pavingNoise, panelSeam, roofFinish, precinctFinish}
#import shanghai::spirit_contact::{spiritContact}
#import shanghai::sky_air::{cityAir, skySurfaceBounce}
#import shanghai::city_night::{cityNoise, nightDiffuse, cityLightUv, decodeCitySpill, buildingFixture, facadeFixture, componentRoomKey, roomEmission, cityGlass, legacyUse, atlasUse, citySurfaceSpill}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
#import forgeax_material::parameters::{material, quayLight, quayLight_sampler, tenantRelief, tenantRelief_sampler, cityFixtures, citySpill, citySpill_sampler, airGlow, airGlow_sampler}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let wp=input.positionWS;
#ifdef RAY_SURFACE_CONTEXT
 let uvWidth=vec2<f32>(input.uvFootprint0.x);
 let groundFootprint=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let uvWidth=fwidth(input.uv0);
 let groundFootprint=max(length(fwidth(wp.xz)),fwidth(wp.y));
#endif
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let n=normalize(input.vertexNormalWS);
 let moon=material.skyWeather.xyz;
 let diffuse=nightDiffuse(n,moon);
 let view=normalize(input.viewDirectionWS);
 let st=input.uv1.x;
 let depth=max(0.,dot(vec4<f32>(wp,1.),material.celFogPlane));
 var c=base*diffuse;
 // Interpolation can place the first bay style just below 50 on a rasterized face.
 if(st>49.5 && st<79.5){
  // The original bay attribute survives conversion: buildingUse, design seed, district.
  let rule=floor(st-50.+.01);let packed=round(input.uv1.y);let district=floor(packed/1001.);let seed=(packed-district*1001.)/1000.;
  let g=input.uv0;let cell=floor(g);let uv=fract(g);
  let choice=fract(sin(dot(cell+vec2<f32>(seed*813.,seed*37.),vec2<f32>(127.1,311.7)))*43758.5453);
  let rhythm=(cell.x+floor(seed*3.))%5.;var tile=0.;
  if(rule>=10.){tile=rule-10.;}
  else if(rule<.5){tile=select(select(1.,select(3.,2.,rhythm<2.),rhythm<3.),select(0.,1.,choice>.30),cell.x%2.<.5);}
  else if(rule<1.5){tile=select(select(0.,1.,choice>.31),4.,cell.x%2.>.5 && rhythm<1.);}
  else if(rule<2.5){tile=select(select(0.,1.,choice>.33),select(1.,select(5.,3.,rhythm<1.),rhythm<2.),cell.x%2.>.5);}
  else if(rule<3.5){tile=select(0.,select(3.,4.,rhythm<1.),rhythm<2.);}
  else{tile=select(1.,0.,choice>.56);}
  let footprint=max(uvWidth,vec2<f32>(.0001));
  let level=clamp(log2(max(footprint.x*63.,footprint.y*127.)),0.,5.);
  let texel=vec2<f32>(tile*64.,0.)+uv*vec2<f32>(63.,127.)+.5;
  let inset=exp2(level)*.5;
  let snapped=mix(floor(texel)+.5,texel,smoothstep(.45,1.4,max(footprint.x*63.,footprint.y*127.)));
  let safe=clamp(snapped,vec2<f32>(tile*64.+inset,inset),vec2<f32>((tile+1.)*64.-inset,128.-inset));
  let relief=textureSampleLevel(tenantRelief,tenantRelief_sampler,safe/vec2<f32>(512.,128.),level);
  // The authored palette cannot produce either a white or an empty texel.
  // Use a sober mullion and glass pattern if the atlas sample is unavailable.
  let glass=smoothstep(.11,.20,uv.x)*(1.-smoothstep(.79,.88,uv.x))
   *smoothstep(.18,.29,uv.y)*(1.-smoothstep(.78,.90,uv.y));
  let fallback=vec4<f32>(mix(vec3<f32>(.25,.24,.24),vec3<f32>(.32,.41,.44),glass),glass*.54);
  let sample=select(relief,fallback,all(relief.rgb>vec3<f32>(.80))||all(relief.rgb<vec3<f32>(.02)));
  let buildingUse=atlasUse(rule);
  let near=1.-smoothstep(.025,.19,max(uvWidth.x,uvWidth.y));
  let key=vec2<f32>(cell.x+seed*57.+district*.17,cell.y+seed*32.);
  let room=roomEmission(buildingUse.a,buildingUse.rgb,key,uv,near,.25,wp.y<3.5,depth);
  let tint=mix(vec3<f32>(1.02,.80,.70),vec3<f32>(.72,.87,1.),seed);
  c=pow(sample.rgb,vec3<f32>(2.2))*tint*(diffuse+vec3<f32>(.14))
   +room*sample.a*1.25;
 } else if(st>45.5 && st<47.5){
  let g=input.uv0;let edge=input.uv1.y*.5-abs(g.y);
  let grain=pavingNoise(g,groundFootprint)-1.;
  let damp=.50+.25*sin(g.x*.23+g.y*.62)+.20*sin(g.x*.71-g.y*.82);
  let wet=smoothstep(.32,.76,damp+.37*(1.-smoothstep(.24,.90,edge)));
  let near=1.-smoothstep(.06,.27,groundFootprint);
  if(st>46.5){
   let tyre=1.-smoothstep(.14,.37,abs(abs(abs(g.y)-input.uv1.y*.25)-.77));
   c=c*(.96+grain-.13*tyre-.12*wet)+vec3<f32>(.003,.005,.007)*near;
   let gutter=(1.-smoothstep(.035,.23,abs(edge)))*near;
   c*=1.-.23*gutter;
  }else{
   let pitch=vec2<f32>(.93,.48);
   var slabs=g/pitch;
   slabs.x+=.5*(floor(slabs.y)%2.);
   let seam=panelSeam(slabs,pitch,groundFootprint);
   let curb=(1.-smoothstep(.05,.29,abs(edge)))*near;
   c=c*(1.07-.39*seam+.5*grain-.05*wet)+curb*vec3<f32>(.022,.026,.027);
  }
 } else if(st<-.1){
  c=facadeFixture(base,st,buildingFixture(cityFixtures,input.uv1.y),wp.y);
 } else if(st>89.){c=base*1.3;}
 else if(st>85.9 && st<87.5){
  let grid=vec2<f32>(24.,20.);
  let p=input.uv0;
  let near=1.-smoothstep(.38,1.28,max(uvWidth.x*grid.x,uvWidth.y*grid.y));
  let uv=mix(p,(floor(p*grid)+.5)/grid,near);
  let tag=input.uv1.y;
  var family=buildingFixture(cityFixtures,tag);
  if(family.a<1.){family=vec4<f32>(1.,.47,.19,1.);}
  let key=componentRoomKey(tag,st);
  let lamp=roomEmission(family.a,family.rgb,key,uv,near,select(0.,1.,st>86.5),wp.y<2.85,depth);
  c=cityGlass(n,moon,uv,near)*mix(vec3<f32>(1.),base,.34)+lamp;
 }
 else if(st>81.5 && st<82.5){
  // Under-canopy bounce is painted into the recessed bay's backing blocks.
  let room=buildingFixture(cityFixtures,input.uv1.y);
  let light=mix(vec3<f32>(.70,.60,.47),room.rgb,select(0.,.65,room.a>0.));
  let height=smoothstep(.60,1.58,wp.y)*(1.-smoothstep(3.65,4.9,wp.y));
  c+=base*light*(.11+.13*height);
 }
 else if(st>13.5 && st<44.5){c+=base*vec3<f32>(1.45,.21,.62)*(.27+.18*max(n.z,0.));}
 else if(st>.4 && st<4.5 && abs(n.y)<.6){
  let office=st>1.5 && st<2.5; let factory=st>2.5 && st<3.5;
  let pitch=vec2<f32>(select(select(select(2.85,2.05,office),4.6,factory),3.65,st>3.5),select(3.2,4.2,factory));
  let seed=round(input.uv1.y);let g=input.uv0/pitch+vec2<f32>(fract(seed*.741)*.43,.04);let cell=floor(g);let uv=fract(g);
  let lo=vec2<f32>(select(.205,.075,office),select(.265,.49,factory));let hi=vec2<f32>(select(.79,.914,office),.811);
  let footprint=uvWidth/pitch;
  let aa=clamp(footprint*.68,vec2<f32>(.009),vec2<f32>(.23));
  let pane=smoothstep(lo-aa,lo+aa,uv)*(vec2<f32>(1.)-smoothstep(hi-aa,hi+aa,uv));
  let mask=pane.x*pane.y;
  let inside=clamp((uv-lo)/(hi-lo),vec2<f32>(0.),vec2<f32>(1.));
  let fine=1.-smoothstep(.025,.14,max(footprint.x,footprint.y));
  let trim=vec3<f32>(.073,.091,.097)+base*.15;
  // A dim room still has a sill, recessed reveal and a visible sash at street distance.
  let edge=min(min(inside.x,1.-inside.x),min(inside.y,1.-inside.y));
  let frame=(1.-smoothstep(.019,.059,edge))*fine;
  let divider=select(2.,3.,office||factory);
  let post=(1.-smoothstep(.017,.054,abs(fract(inside.x*divider+.5)-.5)))*fine;
  let transom=(1.-smoothstep(.012,.043,abs(inside.y-select(.68,.77,factory))))*fine;
  let sill=(1.-smoothstep(.01,.052,abs(inside.y-.044)))*fine;
  let buildingUse=legacyUse(st);
  let room=cityGlass(n,moon,inside,fine)*.76
   +roomEmission(buildingUse.a,buildingUse.rgb,cell+vec2<f32>(fract(seed*.019)*97.,fract(seed*.067)*99.),
     inside,fine,.45,wp.y<3.75,depth)*select(.74,1.12,office);
  let glazing=mix(room,trim,max(frame,max(post,transom)));
  c=mix(c,glazing+sill*vec3<f32>(.045,.050,.045),mask);
 } else if(st>11.5 && st<12.5){c=mix(base*.32,vec3<f32>(.063,.122,.153),.39);}
 else if(st>6.5 && st<10.5 && abs(n.y)<.6){let courses=fract(input.uv0/vec2<f32>(.46,.21));c*=.91+.09*smoothstep(.01,.12,min(courses.x,courses.y));}
 // Sample in world metres so a large single road face still receives each shop's pool of light.
 if(abs(st)<.1 && n.y>.75 && abs(wp.y)<.9){
  c=c*pavingNoise(wp.xz,groundFootprint)+vec3<f32>(.003,.0045,.0065);
 }
 // Material joints follow physical metres and fade out before they alias at distance.
 if(st>82.5 && st<85.5 && abs(n.y)<.48){
  let horizontal=wp.x*n.z-wp.z*n.x;
  let brick=st>83.5 && st<84.5;
  let pitch=select(select(vec2<f32>(1.18,.54),vec2<f32>(.52,1.86),st>84.5),vec2<f32>(.42,.20),brick);
  var course=vec2<f32>(horizontal,wp.y)/pitch;
  if(brick){course.x+=.5*(floor(course.y)-2.*floor(course.y*.5));}
  let detail=1.-smoothstep(.047,.24,groundFootprint);
  let joint=panelSeam(course,pitch,groundFootprint);
  let tile=floor(course);
  let grain=fract(sin(dot(tile,vec2<f32>(63.9,92.7)))*18015.15)-.5;
  let isMetal=st>84.5;
  let raisedEdge=smoothstep(.055,.12,fract(course.x))*(1.-smoothstep(.17,.31,fract(course.x)))*detail;
  let materialTint=select(select(vec3<f32>(1.04,1.04,1.02),vec3<f32>(1.16,1.05,.90),brick),vec3<f32>(.92,1.05,1.16),isMetal);
  c=c*materialTint*(1.+detail*.21*grain-.34*joint)+raisedEdge*select(vec3<f32>(.004,.004,.003),vec3<f32>(.009,.016,.022),isMetal);
  if(isMetal&&wp.y<4.6){
   let fixture=buildingFixture(cityFixtures,input.uv1.y);
   let frameLight=1.-smoothstep(2.52,4.6,wp.y);
   let frameTint=mix(vec3<f32>(1.),vec3<f32>(.83)+.41*fixture.rgb,select(0.,frameLight,fixture.a>0.));
   c*=frameTint;
  }
  let threshold=1.-smoothstep(.11,.52,abs(wp.y-.15));
  c*=1.-.20*threshold;
 }
 if((abs(st)<.1 || (st>=.9 && st<4.1) || (st>=6.9 && st<9.1)) && abs(n.y)<.35){
  let horizontal=wp.x*n.z-wp.z*n.x;
  let nearby=1.-smoothstep(.045,.19,max(uvWidth.x,uvWidth.y));
  let panels=vec2<f32>(horizontal/2.8,(wp.y+.12)/1.22);
  let seams=min(fract(panels),vec2<f32>(1.)-fract(panels));
  let joint=(1.-smoothstep(.003,.012,min(seams.x,seams.y)))*nearby;
  let foot=(1.-smoothstep(.09,.53,abs(wp.y-.13)))*nearby;
  c=c*(1.-joint*.27-foot*.16)+nearby*vec3<f32>(.0022,.0025,.0028);
  let course=floor(wp.y/.20);
  let block=vec2<f32>(floor(horizontal/.40+.5*(course%2.)),course);
  let mineral=fract(sin(dot(block,vec2<f32>(31.73,91.19)))*23142.39);
  let textureFade=1.-smoothstep(.025,.14,max(uvWidth.x,uvWidth.y));
  c*=1.+(mineral-.5)*.105*textureFade;
 }
 if(n.y>.89&&wp.y>3.6&&st>=0.&&st<85.9){
  c*=roofFinish(wp.xz,groundFootprint,st>84.5||st>2.55&&st<3.5);
 }
 // Give solid walls and streets a native diffuse share so directional
 // shadows reach them. Lamp and window emission stays on the authored path.
 let structural=st>=0. && st<85.9 && (st<13.5 || st>=45.5);
 let receiverAlbedo=select(vec3<f32>(0.),base*.34,structural);
 c*=select(1.,.82,structural);
 let mapUV=cityLightUv(wp.xz);
 if(st>=0. && st<90. && wp.y<23.){
  let quay=textureSampleLevel(quayLight,quayLight_sampler,mapUV,0.);
  let spill=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,mapUV,0.).rgb);
  let low=exp(-abs(wp.y-1.15)*.26);
  let road=st<.4 || (st>45.5 && st<47.5);
  let repairTone=cityNoise(floor((wp.xz+vec2<f32>(.25*sin(wp.z*1.8),0.))/vec2<f32>(1.65,.93)));
  let lowBand=.48+.23*sin(wp.x*.38+wp.z*.16)+.23*sin(wp.z*1.21-wp.x*.52);
  let wet=smoothstep(.40,.89,mix(lowBand,repairTone,.41))*select(.10,1.,road)
    *(1.-smoothstep(.21,.95,groundFootprint));
  if(road && n.y>.5){c*=mix(1.,.81+.14*quay.a,low);}
  c+=(base*.22+vec3<f32>(.036,.041,.047))*quay.rgb*low*(.30+.53*quay.a);
  c+=citySurfaceSpill(base,wp,n,view,spill,quay.a,wet);
 }
 if(st>=0. && st<85.9){
  let air=cityAir(wp.xz,airGlow,airGlow_sampler).rgb;
  c+=skySurfaceBounce(air,base,n);
 }
 // Work lamps are local to the four surveyed podiums. The nearest opening
 // lights its floor and benches, with a smooth falloff onto the sidewalk.
 if(wp.y<5.4 && wp.y>-.5 && st>=0. && st<90.){
  let sites=array<vec4<f32>,4>(
   vec4<f32>(-579.67269,1073.05244,19.13716,28.97091),
   vec4<f32>(-516.93335,1056.03613,28.97714,29.51261),
   vec4<f32>(-480.89525,1063.82251,21.12098,25.61675),
   vec4<f32>(910.76945,1088.35527,24.69584,21.21553));
  for(var i=0;i<4;i++){
   let site=sites[i];
   let delta=wp.xz-site.xy;
   if(max(abs(delta.x),abs(delta.y))>22.){continue;}
   let angle=select(-.27902869,.26175524,i==3);
   let axis=vec2<f32>(cos(angle),sin(angle));
   let across=vec2<f32>(-axis.y,axis.x);
   let local=vec2<f32>(dot(delta,axis),dot(delta,across));
   let normal=vec3<f32>(dot(n.xz,axis),n.y,dot(n.xz,across));
   let edge=site.z*.47;
   let front=site.w*-.39;
   let baySpan=site.w*.85;
   let count=max(3.,floor(baySpan/5.8));
   let pitch=baySpan/count;
   if(abs(local.x)>edge+2.3 || local.y<front-.8 || local.y>front+baySpan+.8){continue;}
   let bay=clamp(floor((local.y-front)/pitch),0.,count-1.);
   let rail=front+(bay+.5)*pitch;
   let side=select(-1.,1.,local.x>=0.);
   let ray=vec3<f32>(side*(edge-1.06),4.02,rail)-vec3<f32>(local.x,wp.y,local.y);
   let distance=length(ray);
   let directed=.44+.56*max(0.,dot(ray/max(distance,.001),normal));
   let spill=pow(max(0.,1.-distance/5.15),1.65)*directed;
   let light=select(vec3<f32>(1.,.69,.49),vec3<f32>(.68,.91,.95),bay==1. || i==1);
   c+=(base*.76+vec3<f32>(.021))*light*spill*4.1;
  }
 }
 // Bench and hoist lamps in the two workshops, measured at their working bays.
 if(st>=0. && st<90. && wp.y<5.7 && wp.x> -90. && wp.x< -54. && wp.z>52. && wp.z<114.){
  let lamps=array<vec3<f32>,4>(vec3<f32>(-73.5,3.05,99.5),vec3<f32>(-77.4,3.15,104.0),
   vec3<f32>(-70.13,4.53,64.70),vec3<f32>(-58.68,4.55,60.76));
  for(var i=0u;i<4u;i++){
   let ray=lamps[i]-wp;let range=length(ray);
   let falloff=pow(max(0.,1.-range/8.2),1.65)*(.52+.48*max(0.,dot(n,ray/max(range,.001))));
   let tint=select(vec3<f32>(.73,.91,.96),vec3<f32>(1.,.79,.54),i==1u||i==3u);
   c+=tint*(base*.93+vec3<f32>(.075))*falloff*2.3;
  }
 }
 // Footprints of the original seven shed work lamps, oriented along each loading bay.
 if(abs(wp.x)>1400. && wp.y<1.25 && n.y>.68){
  let footprints=array<vec4<f32>,7>(vec4<f32>(1550.92632,112.95596,0.90607,0.42313),
   vec4<f32>(1561.39144,117.84306,0.90607,0.42313),
   vec4<f32>(1569.99752,118.79380,0.90607,0.42313),
   vec4<f32>(-1610.58891,194.94988,0.92028,0.39125),
   vec4<f32>(-1599.72957,199.56668,0.92028,0.39125),
   vec4<f32>(-1588.22604,204.45735,0.92028,0.39125),
   vec4<f32>(-1485.51007,256.11631,0.86140,0.50792));
  let tints=array<vec4<f32>,7>(vec4<f32>(0.42869,0.71569,0.63760,-0.04400),
   vec4<f32>(0.42869,0.71569,0.63760,-0.04400),
   vec4<f32>(0.52100,0.69387,0.58408,-0.04400),
   vec4<f32>(0.79910,0.55201,0.29177,0.35600),
   vec4<f32>(0.79910,0.55201,0.29177,0.35600),
   vec4<f32>(0.79910,0.55201,0.29177,0.35600),
   vec4<f32>(0.70838,0.57112,0.36131,0.35600));
  for(var j=0u;j<7u;j++){
   let f=footprints[j];let tint=tints[j];let delta=wp.xz-f.xy;
   let local=vec2<f32>(dot(delta,f.zw)/5.,dot(delta,vec2<f32>(-f.w,f.z))/2.85);
   let falloff=max(0.,1.-dot(local,local));
   c+=(base*.38+vec3<f32>(.085))*tint.rgb*falloff*falloff*(1.-smoothstep(.35,.9,abs(wp.y-tint.a)));
  }
 }
 if(st>=0.&&st<89.){c=precinctFinish(c,base,wp,n,groundFootprint,structural);}
 let lit=c+spiritContact(wp,n,material.spiritPulse,material.spiritStrength);
 let fog=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
 let albedo=receiverAlbedo*((1.-fog.y)/(1.-fog.x));
 return SurfaceData(albedo,n,0.,1.,cityOpaqueFog(lit,material.celFog.rgb,fog),1.,1.,0.);
}
