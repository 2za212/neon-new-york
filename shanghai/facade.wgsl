#define_import_path shanghai::facades
#import shanghai::arcade_glow::{avenueLight, crossing, nightAddress}
#import shanghai::street_weather::{rainBasins, skyAccess, roadway, promenade, reflectedMount, wornCladding}
#import shanghai::borough::{streetFabric, sashJoinery, dado, tenantInterior, galleryRoom}
#import shanghai::haipai::{jadeLight, paperLight, enamelBlue, agedBrass, stoneCell, nightInk, craneSeal}
#import shanghai::cel_fog::{cityFogAmounts, cityOpaqueFog}
#import shanghai::street_finishes::{pavingNoise, panelSeam, roofFinish, precinctFinish}
#import shanghai::spirit_contact::{spiritContact}
#import shanghai::sky_air::{cityAir, skySurfaceBounce}
#import shanghai::city_night::{cityNoise, nightDiffuse, cityLightUv, cityLightPulse, decodeCitySpill, buildingFixture, facadeFixture, paintedLightGain, componentRoomKey, roomEmission, cityGlass, legacyUse, atlasUse, citySurfaceSpill}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
#import forgeax_material::parameters::{material, arcadeAtlas, arcadeAtlas_sampler, cityShelter, cityShelter_sampler, quayLight, quayLight_sampler, tenantRelief, tenantRelief_sampler, cityFixtures, citySpill, citySpill_sampler, airGlow, airGlow_sampler}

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
 let st=input.uv1.x;
 let depth=max(0.,dot(vec4<f32>(wp,1.),material.celFogPlane));
 let motion=material.cityLightMotion;
 let time=input.frameTime;
 let pulse=cityLightPulse(time,motion);

 // At aircraft distances both versions of the tile share one road pass.
 // The surface number and station survive a swap, including bends. Keep
 // the short fade so walking-level paving and painted details remain intact.
 let skylinePaving=false;
 let levelPaving=n.y>.87&&wp.y>-.4&&wp.y<.36&&(abs(st)<.08||st>4.5&&st<6.5||st>45.5&&st<47.5);
 let airbornePaving=select(0.,smoothstep(52.,90.,depth),levelPaving);
 var streetFromAir=vec3<f32>(0.);
 if(skylinePaving||airbornePaving>0.){
  let tag=select(round(st),round(input.uv1.y),skylinePaving);
  let tar=tag==47.;
  let width=select(input.uv1.y,round((input.uv1.y-47.)*100.),skylinePaving);
  let painted=select(abs(st-47.)<.08,tar&&width>=4.,skylinePaving);
  let lightUV=cityLightUv(wp.xz);
  let pool=textureSampleLevel(quayLight,quayLight_sampler,lightUV,0.);
  let roadSky=skyAccess(wp,n,moon,depth,cityShelter,cityShelter_sampler);
  let address=nightAddress(wp.xz,arcadeAtlas,arcadeAtlas_sampler).rgb;
  let lamps=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,lightUV,0.),pulse);
  let field=streetFabric(wp.xz);
  let stone=vec3<f32>(.017,.026,.054)+field.y*vec3<f32>(.011,.004,.001)+field.w*vec3<f32>(.001,.008,.016);
  let tone=select(stone,vec3<f32>(.006,.011,.025),tar);
  // Measure the street in world space. No colour change at a 256 m border,
  // including when an omitted sidewalk exposes the underlying substrate.
  // Setts and slab joints follow the river grid continuously beneath
  // the near and far streets. Filter the grooves at oblique pitch.
  let dx=dot(wp.xz,vec2<f32>(.987688,.156434));
  let dz=dot(wp.xz,vec2<f32>(-.156434,.987688));
  let slabs=vec2<f32>(dx,dz)/vec2<f32>(6.4,3.2);
  let plaza=cityNoise(floor(slabs));
  let joint=abs(fract(slabs+.5)-.5)*vec2<f32>(6.4,3.2);
  let groove=1.-smoothstep(.04,.16+min(.26,groundFootprint*.31),min(joint.x,joint.y));
  let courses=(.81+.32*plaza-.27*groove)*(1.-.17*step(.88,plaza));
  let masonry=mix(courses,1.,smoothstep(.41,1.57,groundFootprint));
  let washLight=select(masonry,.81,tar)*roadSky+vec3<f32>(.16,.20,.26);
  streetFromAir=tone*washLight+pool.rgb*(.033+pool.a*.064)+address*address*.47;
  streetFromAir+=lamps*select(.183,.233,tar)/(vec3<f32>(1.)+.42*lamps);
  if(painted&&depth<490.){
   let u=input.uv0.x;
   let v=abs(input.uv0.y);
   let aa=clamp(uvWidth.y*.72,.072,.62);
   let margin=1.-smoothstep(.024,.112+aa,abs(v-width*.5+.397));
   let wide=step(8.3,width);
   let duty=abs(fract((u+.18)/5.76+.23)-.5);
   let broken=mix(1.-smoothstep(.22,.32,duty),.54,smoothstep(.49,2.38,uvWidth.x));
   let middle=mix(v,abs(v-.186),wide);
   let median=(1.-smoothstep(.026,.078+aa,middle))*mix(broken,1.,wide);
   let curbLight=vec3<f32>(.078,.127,.193)*margin;
   let paint=mix(vec3<f32>(.142,.187,.232),vec3<f32>(.262,.125,.023),wide);
   let exposure=1.-smoothstep(181.,489.,depth);
   streetFromAir+=(curbLight+paint*median)*exposure*(.138/(aa+.112));
   let stud=abs(fract((u+.16)/5.76+.5)-.5)*5.76;
   let diffusion=min(.89,aa*1.36);
   let led=(1.-smoothstep(.09,.21+diffusion,stud))*(1.-smoothstep(.05,.126+aa,abs(v-width*.5+.644)));
   let cool=input.uv0.y>0.;
   let laneTint=select(vec3<f32>(1.,.324,.047),vec3<f32>(.02,.58,.97),cool);
   // Broader reflections from alternate verges remain readable between
   // buildings even once each individual ceramic stud is below a pixel.
   let phase=fract((u+.16)/23.04+select(.5,0.,cool))-.5;
   let lateral=(v-width*.5+.9)*.39;
   let halo=max(0.,1.-phase*phase*21.-lateral*lateral);
   let shoulders=1.-smoothstep(.13,.45+aa,abs(v-width*.5+.165));
   let drain=step(.33,fract((u+.16)/2.88))*shoulders;
   streetFromAir+=laneTint*(led*.78+margin*.031+halo*halo*.157+drain*.042)*exposure/(1.+aa*1.67);
  }
  let distanceWash=smoothstep(62.,312.,depth);
  streetFromAir=mix(streetFromAir,vec3<f32>(.009,.032,.104),distanceWash*.29);
  if(skylinePaving||depth>=90.){
   let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
   return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(streetFromAir,material.celFog.rgb,cover),1.,1.,0.);
  }
 }
 // Quay violet, foundry amber and financial-district blue. Attribute-space
 // interiors remain aligned even when large facade cells change detail level.
 let east=smoothstep(-210.,390.,wp.x);
 let port=smoothstep(470.,940.,wp.z);
 let wash=mix(mix(vec3<f32>(1.16,.226,.13),vec3<f32>(.09,.86,.81),east),vec3<f32>(1.22,.45,.12),port);
 let structural=st>=0. && st<85.9 && (st<13.5 || st>=45.5);
 let distanceAlbedo=select(vec3<f32>(0.),base*vec3<f32>(.118,.156,.207),structural);
 var receiverAlbedo=select(vec3<f32>(0.),base*.316,structural);
 var roughness=1.;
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
  let relief=textureSampleLevel(tenantRelief,tenantRelief_sampler,safe/vec2<f32>(512.,256.),level);
  // The authored palette cannot produce either a white or an empty texel.
  // Use a sober mullion and glass pattern if the atlas sample is unavailable.
  let glass=smoothstep(.11,.20,uv.x)*(1.-smoothstep(.79,.88,uv.x))
   *smoothstep(.18,.29,uv.y)*(1.-smoothstep(.78,.90,uv.y));
  let fallback=vec4<f32>(mix(vec3<f32>(.25,.24,.24),vec3<f32>(.32,.41,.44),glass),glass*.54);
  let sample=select(relief,fallback,all(relief.rgb>vec3<f32>(.80))||all(relief.rgb<vec3<f32>(.02)));
  let buildingUse=atlasUse(rule);
  let near=1.-smoothstep(.025,.19,max(uvWidth.x,uvWidth.y));
  let key=vec2<f32>(cell.x+seed*57.+district*.17,cell.y+seed*32.);
  let room=roomEmission(buildingUse.a,buildingUse.rgb,key,uv,near,.25,wp.y<3.5,depth,time,motion);
  let tint=mix(vec3<f32>(1.02,.80,.70),vec3<f32>(.72,.87,1.),seed);
  let facadeColor=pow(sample.rgb,vec3<f32>(2.2))*tint;
  c=facadeColor*(diffuse+vec3<f32>(.14))+room*sample.a*1.63;
  c=sashJoinery(c,uv,streetFabric(wp.xz),near*glass);
  receiverAlbedo=facadeColor*mix(.34,.14,sample.a);
  roughness=mix(.94,.47,sample.a);
 } else if(st>45.5 && st<47.5){
  let g=input.uv0;let edge=input.uv1.y*.5-abs(g.y);
  let grain=pavingNoise(g,groundFootprint)-1.;
  let damp=clamp(.50+.42*grain,.36,.63);
  let wet=smoothstep(.32,.76,damp+.37*(1.-smoothstep(.24,.90,edge)));
  let near=1.-smoothstep(.06,.27,groundFootprint);
  if(st>46.5){
   let tyre=1.-smoothstep(.14,.37,abs(abs(abs(g.y)-input.uv1.y*.25)-.77));
   c=c*(.96+grain-.13*tyre-.12*wet)+vec3<f32>(.003,.005,.007)*near;
   let gutter=(1.-smoothstep(.035,.23,abs(edge)))*near;
   c*=1.-.23*gutter;
   receiverAlbedo*=1.-.18*wet;
   roughness=mix(.96,.66,wet);
  }else{
   let pitch=vec2<f32>(.93,.48);
   var slabs=g/pitch;
   slabs.x+=.5*(floor(slabs.y)%2.);
   let seam=panelSeam(slabs,pitch,groundFootprint);
   let curb=(1.-smoothstep(.05,.29,abs(edge)))*near;
   c=c*(1.07-.39*seam+.5*grain-.05*wet)+curb*vec3<f32>(.022,.026,.027);
   receiverAlbedo*=1.-.25*seam;
   roughness=mix(.94,.77,wet);
  }
 } else if(st<-.1){
  c=facadeFixture(base,st,buildingFixture(cityFixtures,input.uv1.y),wp,depth,time,pulse,motion);
 } else if(st>89.){c=base*1.3*paintedLightGain(base,wp,pulse);}
 else if(st>85.9 && st<87.5){
  let grid=vec2<f32>(24.,20.);
  let p=input.uv0;
  let near=1.-smoothstep(.38,1.28,max(uvWidth.x*grid.x,uvWidth.y*grid.y));
  let uv=mix(p,(floor(p*grid)+.5)/grid,near);
  let tag=input.uv1.y;
  let fixture=buildingFixture(cityFixtures,tag);
  let family=max(1.,fixture.family);
  let tint=select(vec3<f32>(1.,.47,.19),fixture.tint,fixture.family>0.);
  let key=componentRoomKey(tag,st);
  let lamp=roomEmission(family,tint,key,uv,near,select(0.,1.,st>86.5),wp.y<2.85,depth,time,motion);
  // Recessed rooms sit behind a dark gasket. Blinds, desk silhouettes
  // and cool vertical reflections stay locked to each local window.
  let gaze=normalize(input.viewDirectionWS);
  let shift=clamp(vec2<f32>(gaze.x*n.z-gaze.z*n.x,gaze.y)*.124,vec2<f32>(-.12),vec2<f32>(.12));
  let pane=uv-shift;
  let dice=cityNoise(key+vec2<f32>(74.,24.));
  let blind=smoothstep(.36+dice*.53,.41+dice*.53,pane.y);
  let slat=1.-smoothstep(.16,.41,abs(fract(pane.y*13.)-.5));
  let jamb=1.-smoothstep(.014,.05,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
  let furnishing=step(pane.y,.19+.21*step(.5,fract(pane.x*2.+dice)))*step(.38,dice);
  let reflection=1.-smoothstep(.035,.12,abs(uv.x-.25*uv.y-.48));
  let decor=(1.-.53*jamb)*(1.-.36*slat*blind)*(1.-.75*furnishing);
  let power=mix(1.07,1.54,dice)*mix(1.,decor,near);
  c=cityGlass(n,moon,uv,near)*mix(vec3<f32>(1.),base,.34)+lamp*power;
  c+=mix(vec3<f32>(.012,.049,.12),wash*.14,reflection)*near*(1.-jamb)*(.35+.65*uv.y);
  receiverAlbedo=mix(vec3<f32>(.024,.032,.039),base*.15,.34);
  let glancing=1.-clamp(dot(input.viewDirectionWS,n),0.,1.);
  let refl=reflect(-input.viewDirectionWS,n);
  let crown=smoothstep(.025,.060,refl.y+.11*sin(refl.x*23.+refl.z*8.));
  c+=mix(wash*.031,vec3<f32>(.077,.146,.258),crown)*(.33+glancing*glancing);
  if(depth<95.&&near>.0){
   // The pose of the glass stays fixed. The cabinets behind it shift as
   // the player walks past. Unoccupied homes only catch a little blue light.
   let service=family>=6.&&family<=8.;
   let shop=family>=3.&&family<=5.;
   let typeId=select(select(select(8.,7.,family==9.),5.-family,shop&&wp.y<3.3),family-3.,service);
   let subject=select(typeId,6.,family==10.);
   let id=subject*3.+min(2.,floor(dice*3.));
   let scene=tenantInterior(tenantRelief,tenantRelief_sampler,id,(p-.5)*.84+.5-shift*.72,uvWidth);
   let visible=near*(1.-jamb)*(1.-smoothstep(54.,95.,depth));
   let ambientRoom=select(.076,.41,wp.y<3.3&&(shop||service));
   let weight=vec3<f32>(ambientRoom)+lamp*.68;
   c=mix(c,c*.76+scene*weight,visible);
  }
  c=sashJoinery(c,p,streetFabric(wp.xz),near);
  roughness=.32;
 }
 else if(st>81.5 && st<82.5){
  // Under-canopy bounce is painted into the recessed bay's backing blocks.
  let room=buildingFixture(cityFixtures,input.uv1.y);
  let light=mix(vec3<f32>(.70,.60,.47),room.tint,select(0.,.65,room.family>0.));
  let height=smoothstep(.60,1.58,wp.y)*(1.-smoothstep(3.65,4.9,wp.y));
  c+=base*light*(.11+.13*height)*(1.+room.strength*pulse);
 }
 else if(st>13.5 && st<44.5){
  let accent=vec3<f32>(1.45,.21,.62);
  c+=base*accent*(.27+.18*max(n.z,0.))*paintedLightGain(accent,wp,pulse);
 }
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
  var room=cityGlass(n,moon,inside,fine)*.76
   +roomEmission(buildingUse.a,buildingUse.rgb,cell+vec2<f32>(fract(seed*.019)*97.,fract(seed*.067)*99.),
     inside,fine,.45,wp.y<3.75,depth,time,motion)*select(.74,1.12,office);
  if(depth<68.&&mask>.01&&fine>.0){
   let id=select(select(24.,18.,office),9.,factory)+min(2.,floor(cityNoise(cell+vec2<f32>(fract(seed*.037)*37.,7.))*3.));
   let stage=tenantInterior(tenantRelief,tenantRelief_sampler,id,inside,footprint/(hi-lo));
   let strength=fine*(1.-smoothstep(38.,68.,depth));
   room=mix(room,room*.79+stage*(room*.62+vec3<f32>(.076,.103,.133)),strength);
  }
  let frameCoverage=max(frame,max(post,transom));
  let glazing=sashJoinery(mix(room,trim,frameCoverage),inside,streetFabric(wp.xz),fine);
  c=mix(c,glazing+sill*vec3<f32>(.045,.050,.045),mask);
  let paneCoverage=mask*(1.-frameCoverage);
  receiverAlbedo=mix(receiverAlbedo,vec3<f32>(.024,.032,.039),paneCoverage);
  roughness=mix(roughness,.48,paneCoverage);
 } else if(st>11.5 && st<12.5){c=mix(base*.32,vec3<f32>(.063,.122,.153),.39);}
 else if(st>6.5 && st<10.5 && abs(n.y)<.6){let courses=fract(input.uv0/vec2<f32>(.46,.21));c*=.91+.09*smoothstep(.01,.12,min(courses.x,courses.y));}
 // Only the unlit #506b77 glass and occupied -.59 glass exported by
 // terrace_apartments.py receive interiors. Piers and balcony rails share
 // style 81 with the dark windows, but have different baked swatches.
 if(depth<109.&&wp.y>3.8&&input.uv1.y>=114000.&&input.uv1.y<120000.&&abs(n.y)<.04){
  let dark=abs(st-81.)<.05&&all(abs(input.vertexColor.rgb-vec3<f32>(80.,107.,119.)/255.)<vec3<f32>(.007));
  let occupied=abs(st+.59)<.003;
  if(dark||occupied){
   let room=galleryRoom(tenantRelief,tenantRelief_sampler,input.uv1.y,wp,n,input.viewDirectionWS,occupied,c,groundFootprint);
   c=mix(room,c,smoothstep(63.,109.,depth));
   roughness=.36;
  }
 }
 // Sample in world metres so a large single road face still receives each shop's pool of light.
 if(abs(st)<.1 && n.y>.75 && abs(wp.y)<.9 && depth<132.){
  c=c*pavingNoise(wp.xz,groundFootprint)+vec3<f32>(.003,.0045,.0065);
 }
 // Material joints follow physical metres and fade out before they alias at distance.
 if(st>82.5 && st<85.5 && abs(n.y)<.48 && depth<148.){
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
  roughness=select(.94,.69,isMetal);
  receiverAlbedo*=1.-.24*joint;
  let raisedEdge=smoothstep(.055,.12,fract(course.x))*(1.-smoothstep(.17,.31,fract(course.x)))*detail;
  let materialTint=select(select(vec3<f32>(1.04,1.04,1.02),vec3<f32>(1.16,1.05,.90),brick),vec3<f32>(.92,1.05,1.16),isMetal);
  c=c*materialTint*(1.+detail*.21*grain-.34*joint)+raisedEdge*select(vec3<f32>(.004,.004,.003),vec3<f32>(.009,.016,.022),isMetal);
  if(isMetal&&wp.y<4.6){
   let fixture=buildingFixture(cityFixtures,input.uv1.y);
   let frameLight=1.-smoothstep(2.52,4.6,wp.y);
   let frameTint=mix(vec3<f32>(1.),vec3<f32>(.83)+.41*fixture.tint,select(0.,frameLight,fixture.family>0.));
   c*=frameTint;
  }
  let threshold=1.-smoothstep(.11,.52,abs(wp.y-.15));
  c*=1.-.20*threshold;
 }
 if(depth<148.&&(abs(st)<.1 || (st>=.9 && st<4.1) || (st>=6.9 && st<9.1)) && abs(n.y)<.35){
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
  let roofMetal=st>84.5||st>2.55&&st<3.5;
  let finish=roofFinish(wp.xz,groundFootprint,roofMetal);
  c*=finish;
  receiverAlbedo*=finish;
  roughness=select(.93,.72,roofMetal);
 }
 c*=select(1.,.82,structural);
 // Shadow the underlying stone before night fixtures are added. A cafe
 // window in the shade of a taller building should still emit at full power.
 if(st>=0.&&st<85.9){
  let light=skyAccess(wp,n,moon,depth,cityShelter,cityShelter_sampler);
  let exempt=smoothstep(.117,.35,max(c.r,max(c.g,c.b)));
  c*=mix(light,vec3<f32>(1.),exempt);
  receiverAlbedo*=mix(vec3<f32>(1.),light,.61);
  if(abs(n.y)<.39&&depth<76.&&(abs(st)<.1||st>6.5&&st<10.5||st>82.5&&st<85.5)){
   c=wornCladding(c,wp,n,st,groundFootprint);
  }
 }
 let mapUV=cityLightUv(wp.xz);
 if(st>=0. && st<90. && wp.y<23.){
  let quay=textureSampleLevel(quayLight,quayLight_sampler,mapUV,0.);
  let spill=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,mapUV,0.),pulse);
  let low=exp(-abs(wp.y-1.15)*.26);
  let road=st<.4 || (st>4.5&&st<6.5) || (st>45.5 && st<47.5);
  var wet=0.;
  var basin=.5;
  // Only the facing road surface can show this wet highlight.
  if(road && n.y>.54 && abs(wp.y)<2.8 && groundFootprint<.95){
   basin=rainBasins(wp.xz);
   let runoff=cityNoise(floor(wp.xz*vec2<f32>(1.67,2.38)));
   wet=smoothstep(.38,.83,mix(basin,runoff,.23))*(1.-smoothstep(.21,.95,groundFootprint));
  }
  if(road && n.y>.5){c*=mix(1.,.81+.14*quay.a,low);}
  c+=(base*.22+vec3<f32>(.036,.041,.047))*quay.rgb*low*(.30+.53*quay.a);

  c+=citySurfaceSpill(base,wp,n,input.viewDirectionWS,spill,quay.a,wet);
  // Maintain a readable sky view of the streets after the rain glint fades.
  // The same irradiance data drives local glass, the coarse road and this pass.
  if(road&&n.y>.75&&abs(wp.y)<1.95){
   let streetRead=smoothstep(14.,115.,depth);
   c+=spill*(.036+.102*streetRead)/(vec3<f32>(1.)+.27*spill);
  }
  if(road && n.y>.83 && abs(wp.y)<1.89 && depth<109.){
   // Project a second sample down the reflected view direction. Fade fine detail
   // with the world-space footprint so fast flight cannot alias the rain cells.
   let grazing=1.-clamp(input.viewDirectionWS.y,0.,1.);
   let sheen=grazing*grazing;
   let close=1.-smoothstep(18.,109.,depth);
   let tiles=(stoneCell(wp.xz)+.5)*.108;
   let seed=cityNoise(floor(tiles));
   let age=fract(time*1.56+seed*17.);
   let point=abs(fract(tiles)-vec2<f32>(.28+seed*.46,.72-.48*seed));
   let drop=max(max(point.x,point.y),dot(point,vec2<f32>(.71)));
   let ripple=(1.-smoothstep(.009,.046,abs(drop-age*.253)))*(1.-age)*step(.62,seed)*motion*(1.-smoothstep(.014,.084,groundFootprint));
   let q=(stoneCell(wp.xz)+.5)/16.;
   let pool=smoothstep(.31,.78,basin+.12*(seed-.5));
   let streetGlint=reflectedMount(vec3<f32>(q.x,wp.y,q.y),input.viewDirectionWS,wet,groundFootprint,pulse,
     citySpill,citySpill_sampler,cityShelter,cityShelter_sampler);
   let rainFilm=(.19+.24*pool+.18*wet)*close;
   let tint=mix(vec3<f32>(.074,.156,.275),wash*.18,.37);
   let roadGain=select(.72,1.14,abs(st-47.)<.2);
   c=c*(1.-.24*rainFilm)+rainFilm*(streetGlint*roadGain+tint*(.043+sheen*.145)+ripple*(streetGlint+.086)*.15);
   roughness=mix(roughness,.32,rainFilm);
  }
 }
 if(st>=0. && st<85.9){
  let air=cityAir(wp.xz,airGlow,airGlow_sampler).rgb;
  c+=skySurfaceBounce(air,base,n);
 }
 // Work lamps are local to the four surveyed podiums. The nearest opening
 // lights its floor and benches, with a smooth falloff onto the sidewalk.
 if(wp.y<5.4 && wp.y>-.5 && st>=0. && st<90. && wp.z>1034. && wp.z<1111.
   && ((wp.x> -602. && wp.x< -458.) || (wp.x>888. && wp.x<933.))){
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
   c+=(base*.76+vec3<f32>(.021))*light*spill*(4.1+.47*pulse*select(-1.,1.,side>0.));
  }
 }
 // Bench and hoist lamps in the two workshops, measured at their working bays.
 if(st>=0. && st<90. && wp.y<5.7 && wp.x> -90. && wp.x< -54. && wp.z>52. && wp.z<114.){
  let lamps=array<vec3<f32>,4>(vec3<f32>(-73.5,3.05,99.5),vec3<f32>(-77.4,3.15,104.0),
   vec3<f32>(-70.13,4.53,64.70),vec3<f32>(-58.68,4.55,60.76));
  for(var i=0u;i<4u;i++){
   let ray=lamps[i]-wp;let range=length(ray);
   let falloff=pow(max(0.,1.-range/8.2),1.65)*(.52+.48*max(0.,dot(n,ray/max(range,.001))));
   let warm=i==1u||i==3u;
   let tint=select(vec3<f32>(.73,.91,.96),vec3<f32>(1.,.79,.54),warm);
   c+=tint*(base*.93+vec3<f32>(.075))*falloff*(2.3+.29*pulse*select(-1.,1.,warm));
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
 if(wp.y<5.2&&wp.y>-.48&&abs(n.y)<.32&&depth<75.&&
    (abs(st)<.1||st>6.5&&st<10.5||st>81.5&&st<85.5)){
  c=dado(c,wp,n,streetFabric(wp.xz),groundFootprint);
 }
 if(st>=0.&&st<89.&&depth<240.){c=precinctFinish(c,base,wp,n,groundFootprint,structural);}

 if(structural && depth<450.){
  let lens=1.-abs(dot(input.viewDirectionWS,n));
  let apron=1.-smoothstep(.6,11.,abs(wp.y-3.));
  let edge=pow(max(0.,lens),3.);
  let local=(.5+.5*sin(wp.x*.16+wp.z*.11));
  let kick=mix(wash,vec3<f32>(.047,.8,.79),local*local);
  c+=kick*(base+.017)*(apron*.15+edge*.31)*(.12+.88*abs(n.z))*(1.-smoothstep(190.,450.,depth));
 }
 // Each elevation has a distinct light source. Preserve dark masonry
 // between the coloured windows so the skyline reads in layers.
 if(structural&&wp.y>2.4&&abs(n.y)<.32&&depth<340.){
  let pillar=wp.x*n.z-wp.z*n.x;
  let panel=fract((pillar+.14)/3.24);
  let along=1.-smoothstep(.013,.036,min(panel,1.-panel));
  let h=fract((wp.y+.08)/3.2);
  let rail=1.-smoothstep(.018,.069,min(h,1.-h));
  let close=1.-smoothstep(.07,.32,groundFootprint);
  let shade=1.-close*(.16*along+.33*rail);
  let crown=smoothstep(5.,53.,wp.y);
  let keyGlow=.5+.5*sin(wp.x*.067+wp.z*.034);
  c*=shade*mix(.79,1.24,crown);
  c+=close*rail*wash*.021*(.38+keyGlow);
  c+=crown*vec3<f32>(.021,.048,.099)*max(0.,n.z)*(.2+keyGlow);
 }
 if(n.y>.93&&wp.y>5.&&structural){
  let trace=fract(wp.xz*.41);
  let seal=1.-smoothstep(.006,.028,min(min(trace.x,1.-trace.x),min(trace.y,1.-trace.y)));
  let shade=cityNoise(floor(wp.xz*.41));
  let scratch=1.-smoothstep(.041,.24,groundFootprint);
  c*=.85+scratch*(.30*shade-.36*seal);
  c+=mix(vec3<f32>(.015,.047,.082),vec3<f32>(.062,.019,.074),east)*(.45+.4*shade);
 }
 // Preserve the shape and lane markings of the streets. Replace continuous
 // airbrushed highlights on walks with pitched stone and individual wet chips.
 if(n.y>.86&&st>=0.&&st<47.5&&abs(wp.y)<1.53&&depth<88.){
  let walk=abs(st)<.1||abs(st-5.)<.1||abs(st-6.)<.1||abs(st-46.)<.1;
  let near=1.-smoothstep(.038,.148,groundFootprint);
  if(walk&&near>.0){
   let p=wp.xz;
   let curb=abs(st-46.)<.1;
   let slab=select(vec2<f32>(.75,.375),vec2<f32>(.93,.48),curb);
   let uv=select(p,input.uv0,curb);
   var courses=uv/slab;
   courses.x+=.5*(floor(courses.y)%2.);
   let cell=floor(courses);
   let shade=cityNoise(cell);
   let dots=cityNoise(stoneCell(uv));
   let lo=fract(courses)*slab;
   let hi=slab-lo;
   let joint=1.-smoothstep(.004,.016+groundFootprint*.42,min(min(lo.x,hi.x),min(lo.y,hi.y)));
   let rim=1.-smoothstep(.004,.016,abs(min(lo.x,lo.y)-.026));
   let chip=step(.93,dots)*step(.56,shade);
   let stone=c*(.68+.36*shade+.23*(dots-.5)-.18*chip)+vec3<f32>(.006,.014,.022)*rim;
   c=mix(c,stone*(1.-joint*.56),near);
   receiverAlbedo*=1.-near*(joint*.48+.18);
  }
  if(abs(st-46.)<.1){
   c=promenade(c,input.uv0,input.uv1.y,groundFootprint);
  }
  if(abs(st-47.)<.1){
   let paint=roadway(c,input.uv0,input.uv1.y,groundFootprint);
   c=paint*(1.+(cityNoise(stoneCell(wp.xz))-.5)*near*.16);
  }
 }
 // The path and the foyer share their painted border, ceramic inset and brass
 // datum. The brass rosette is in the original paving, never a hovering decal.
 let gateOffset=wp.xz-vec2<f32>(175.16,-684.64);
 if(abs(gateOffset.x)<7.8&&abs(gateOffset.y)<8.1&&wp.y<4.8&&wp.y>-.35){
  let x=abs(gateOffset.x);
  let z=gateOffset.y;
  let lamp=vec3<f32>(x-3.55,wp.y-1.95,z-1.30);
  let warmth=max(.0,1.-dot(lamp,lamp)*.077);
  let wall=1.-smoothstep(.0,.28,abs(z-3.63));
  let eave=1.-smoothstep(.0,.72,abs(wp.y-2.68));
  let shade=wall*(.28*eave+.5*(1.-smoothstep(.0,.44,wp.y)));
  c*=1.-shade;
  if(st>=0.){
   c+=paperLight()*(.034+base*.36)*warmth*warmth;
  }
  if(abs(st-5.)<.1&&n.y>.89&&wp.y<.05){
   let joint=1.-smoothstep(.006,.026,abs(x-.874));
   let skirt=1.-smoothstep(.119,.146,abs(x-.929));
   let slab=fract((z-.25)*2.);
   let edge=step(.91,slab)*skirt;
   let threshold=step(x,1.06)*step(-4.882,z)*step(z,3.14);
   let accent=(.29+step(.86,fract(z*.61))*1.1)*jadeLight()*joint;
   c=mix(c,c*(.74-.43*skirt)+agedBrass()*.39*edge+accent,threshold);
   let spot=vec2<f32>(gateOffset.x,z+.01)/.679;
   if(max(abs(spot.x),abs(spot.y))<1.){
    let stamp=craneSeal(spot,groundFootprint*1.44);
    let d=max(max(abs(spot.x),abs(spot.y)),dot(abs(spot),vec2<f32>(.71)));
    c=mix(c,enamelBlue()+agedBrass()*stamp.x+jadeLight()*.87*stamp.y,1.-smoothstep(.91,.997,d));
   }
   receiverAlbedo*=.24;
  }
 }
 if(wp.y<21.&&wp.y> -2.&&st>=0.&&st<90.&&depth<305.){

  let grain=cityNoise(floor(wp.xz*vec2<f32>(14.,21.)));
  let street=avenueLight(c,wp,n,input.viewDirectionWS,depth,roughness,grain,arcadeAtlas,arcadeAtlas_sampler);
  c=mix(street,c,smoothstep(11.,20.8,wp.y));
  if(n.y>.87&&abs(wp.y)<.12&&abs(wp.x-123.94)<48.&&abs(wp.z+193.08)<13.){
   let road=wp.xz-vec2<f32>(123.937,-193.078);
   let across=abs(dot(road,vec2<f32>(-.15643447,.98768834)));
   if(across<5.04){
    let verge=1.-smoothstep(.03,.076+min(.06,groundFootprint*.25),abs(across-4.8));
    let old=cityNoise(floor(wp.xz*vec2<f32>(10.3,12.4)));
    c=crossing(wp.xz,c*vec3<f32>(.57,.64,.83),groundFootprint);
    c+=verge*vec3<f32>(.11,.15,.21)*(.66+.34*old);
    receiverAlbedo*=.32;
   }
  }
 }
 // A cooler valley below the roofs, rose light at the horizon. Preserve
 // the warm windows and pools of light in the nearest two streets.
 let lower=1.-smoothstep(3.,67.,wp.y);
 let mist=smoothstep(118.,621.,depth)*(.21+.79*lower);
 let depthHue=mix(vec3<f32>(.028,.046,.167),vec3<f32>(.012,.093,.224),east);
 let lowFog=mix(depthHue,vec3<f32>(.194,.059,.218),smoothstep(340.,850.,depth));
 let vapour=smoothstep(59.,236.,depth)*lower*(1.-smoothstep(248.,628.,depth));
 let ink=nightInk(c);
 let energy=max(ink.r,max(ink.g,ink.b));
 let luminous=smoothstep(.108,.47,energy);
 let materialShade=mix(vec3<f32>(.68,.735,.866),vec3<f32>(1.38,1.24,1.28),luminous);
 c=mix(ink*materialShade,lowFog,mist*.49);
 c=mix(c,vec3<f32>(.011,.053,.191),vapour*.24);
 let lit=mix(c,streetFromAir,airbornePaving)+spiritContact(wp,n,material.spiritPulse,material.spiritStrength);
 let fog=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
 // Keep the skyline's low-frequency palette as nearby material highlights fade.
 let materialDetail=1.-smoothstep(38.,132.,depth);
 let albedo=(1.-airbornePaving)*mix(distanceAlbedo,receiverAlbedo,materialDetail)*((1.-fog.y)/(1.-fog.x));
 return SurfaceData(albedo,n,0.,mix(1.,roughness,materialDetail),cityOpaqueFog(lit,material.celFog.rgb,fog),1.,1.,0.);
}
