#define_import_path shanghai::facades
#import shanghai::spirit_contact::{spiritContact}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
#import forgeax_material::parameters::{material, quayLight, quayLight_sampler, tenantRelief, tenantRelief_sampler}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
#ifdef RAY_SURFACE_CONTEXT
 let uvWidth=vec2<f32>(input.uvFootprint0.x);
 let groundFootprint=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let uvWidth=fwidth(input.uv0);
 let groundFootprint=length(fwidth(input.positionWS.xz));
#endif
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 let n=normalize(input.vertexNormalWS);
 let key=max(dot(n,normalize(vec3<f32>(-.79,.255,.48))),0.);
 let diffuse=vec3<f32>(.183,.167,.281)+max(n.y,0.)*vec3<f32>(.055,.073,.095)+key*vec3<f32>(.23,.39,.57);
 let st=input.uv1.x; var c=base*diffuse;
 // Interpolation can place the first bay style just below 50 on a rasterized face.
 if(st>49.5 && st<79.5){
  // The original bay attribute survives conversion: use, design seed, district.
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
  let tint=mix(vec3<f32>(1.04,.78,.68),vec3<f32>(.68,.84,.91),seed);
  let occupied=step(select(.44,.65,rule>2.5 && rule<3.5),choice);
  let lamp=mix(vec3<f32>(.90,.49,.22),vec3<f32>(.15,.48,.53),step(.81,fract(seed*19.+cell.y*.37)));
  c=pow(sample.rgb,vec3<f32>(2.2))*tint*(diffuse+vec3<f32>(.18)) +lamp*sample.a*mix(.008,.52,occupied);
 } else if(st>45.5 && st<47.5){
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
 else if(st>85.9 && st<87.5){
  let grid=vec2<f32>(24.,20.);
  let p=input.uv0;
  let smoothing=smoothstep(.32,1.24,max(uvWidth.x*grid.x,uvWidth.y*grid.y));
  let uv=mix((floor(p*grid)+.5)/grid,p,smoothing);
  let pattern=floor(fract(st)*10.+.06);
  let room=st>86.5;
  let border=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
  let reveal=smoothstep(.0,.16,border);
  let rearWall=.43+.44*smoothstep(.12,.93,uv.y);
  let curtain=step(uv.x,.16+.04*step(.55,uv.y))+step(.88-.06*step(.64,uv.y),uv.x);
  let louvres=step(.60,fract(uv.y*6.))*step(.42,uv.y);
  let shelf=step(uv.y,.24+.11*step(.50,uv.x))+.25*step(.47,uv.y)*step(uv.y,.54);
  let furnishing=select(select(curtain*.38,louvres*.23,pattern==1.),shelf*.38,pattern>=2.);
  let reflection=(1.-smoothstep(.045,.16,abs(uv.x+uv.y*.53-.61)))*.10;
  let scene=mix(.32,rearWall,.55+.45*reveal)-(1.-smoothing)*furnishing;
  let lamp=step(.76,uv.y)*step(uv.y,.85)*smoothstep(.07,.28,uv.x)*(1.-smoothstep(.65,.90,uv.x));
  let indoor=base*max(.19,scene)+vec3<f32>(.15,.09,.035)*lamp;
  let dark=base*(diffuse*.75+vec3<f32>(.025,.033,.049)+vec3<f32>(reflection))*(.71+.28*reveal);
  c=select(dark,indoor,room);
 }
 else if(st>81.5 && st<82.5){
  // Under-canopy bounce is painted into the recessed bay's backing blocks.
  c+=base*vec3<f32>(.15,.12,.095);
 }
 else if(st>13.5 && st<44.5){c+=base*vec3<f32>(1.45,.21,.62)*(.27+.18*max(n.z,0.));}
 else if(st>.4 && st<4.5 && abs(n.y)<.6){
  let office=st>1.5 && st<2.5; let factory=st>2.5 && st<3.5;
  let pitch=vec2<f32>(select(select(select(2.85,2.05,office),4.6,factory),3.65,st>3.5),select(3.2,4.2,factory));
  let seed=round(input.uv1.y);let g=input.uv0/pitch+vec2<f32>(fract(seed*.741)*.43,.04);let cell=floor(g);let uv=fract(g);
  let band=fract(sin(dot(vec2<f32>(floor((cell.x+(seed-floor(seed/3.)*3.))/select(3.,5.,office))+seed,cell.y+seed),vec2<f32>(127.1,311.7)))*43758.5453);
  let floorUse=fract(sin(dot(vec2<f32>(cell.y+seed*.77,floor(seed*.29)),vec2<f32>(127.1,311.7)))*43758.5453);
  let r=fract(sin(dot(cell+vec2<f32>(seed),vec2<f32>(127.1,311.7)))*43758.5453);let on=step(select(select(.62,.57,office),.71,factory),mix(r,band,select(.53,.77,office))+.13*(floorUse-.5));
  let warm=step(select(.35,.65,office),fract(sin(dot(vec2<f32>(floor(cell.x/select(2.,7.,office))+seed+12.2,cell.y+2.3),vec2<f32>(127.1,311.7)))*43758.5453));
  let ink=mix(mix(vec3<f32>(.069,.19,.22),vec3<f32>(.16,.46,.52),r),mix(vec3<f32>(.43,.12,.064),vec3<f32>(1.1,.60,.27),r),warm);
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
  let shade=.72+.24*smoothstep(.05,.37,inside.y)+.04*cos(inside.x*3.14);
  let ceiling=select(.025,.05,office)*smoothstep(.62,.90,inside.y);
  let room=c*.16+vec3<f32>(.014,.023,.032)+ink*on*vec3<f32>(.78,.70,.82)*(shade+ceiling);
  let slats=(1.-smoothstep(.045,.135,abs(fract(inside.y*7.+.5)-.5)))*fine;
  let shadeMask=select(0.,slats*.32,!factory && r>.62 && inside.y>.31);
  let glazing=mix(room*(1.-shadeMask),trim,max(frame,max(post,transom)));
  c=mix(c,glazing+sill*vec3<f32>(.045,.050,.045),mask);
 } else if(st>11.5 && st<12.5){c=mix(base*.32,vec3<f32>(.063,.122,.153),.39);}
 else if(st>6.5 && st<10.5 && abs(n.y)<.6){let courses=fract(input.uv0/vec2<f32>(.46,.21));c*=.91+.09*smoothstep(.01,.12,min(courses.x,courses.y));}
 // Sample in world metres so a large single road face still receives each shop's pool of light.
 let wp=input.positionWS;
 if(abs(st)<.1 && n.y>.75 && abs(wp.y)<.9){
  let grainCell=floor(wp.xz/.20);
  let grain=fract(sin(dot(grainCell,vec2<f32>(83.2,141.7)))*19441.71);
  let grainVisible=1.-smoothstep(.07,.24,groundFootprint);
  let wear=.5+.5*sin(wp.x*.73+wp.z*.54+.80*sin(wp.z*.91));
  c=c*(.96+.12*wear+.18*(grain-.5)*grainVisible)+vec3<f32>(.0014,.0020,.0025)*wear;
 }
 // Material joints follow physical metres and fade out before they alias at distance.
 if(st>82.5 && st<85.5 && abs(n.y)<.48){
  let horizontal=wp.x*n.z-wp.z*n.x;
  let brick=st>83.5 && st<84.5;
  let pitch=select(select(vec2<f32>(1.18,.54),vec2<f32>(.52,1.86),st>84.5),vec2<f32>(.42,.20),brick);
  var course=vec2<f32>(horizontal,wp.y)/pitch;
  if(brick){course.x+=.5*(floor(course.y)-2.*floor(course.y*.5));}
  let band=min(fract(course),vec2<f32>(1.)-fract(course));
  let detail=1.-smoothstep(.047,.20,groundFootprint);
  let joint=1.-smoothstep(.013,.045,min(band.x,band.y));
  let tile=floor(course);
  let grain=fract(sin(dot(tile,vec2<f32>(63.9,92.7)))*18015.15)-.5;
  c*=1.+detail*(.12*grain-.24*joint);
 }
 if((abs(st)<.1 || (st>=.9 && st<4.1) || (st>=6.9 && st<9.1)) && abs(n.y)<.35){
  let horizontal=wp.x*n.z-wp.z*n.x;
  let nearby=1.-smoothstep(.045,.19,max(uvWidth.x,uvWidth.y));
  let panels=vec2<f32>(horizontal/2.8,(wp.y+.12)/1.22);
  let seams=min(fract(panels),vec2<f32>(1.)-fract(panels));
  let joint=(1.-smoothstep(.003,.012,min(seams.x,seams.y)))*nearby;
  let foot=(1.-smoothstep(.08,.42,abs(wp.y-.18)))*nearby;
  c=c*(1.-joint*.23-foot*.08)+nearby*vec3<f32>(.0022,.0025,.0028);
  let course=floor(wp.y/.20);
  let block=vec2<f32>(floor(horizontal/.40+.5*(course%2.)),course);
  let mineral=fract(sin(dot(block,vec2<f32>(31.73,91.19)))*23142.39);
  let textureFade=1.-smoothstep(.025,.14,max(uvWidth.x,uvWidth.y));
  c*=1.+(mineral-.5)*.105*textureFade;
 }
 let mapUV=clamp((wp.xz+vec2<f32>(1920.,1140.))/vec2<f32>(3840.,2550.),vec2<f32>(.0005),vec2<f32>(.9995));
 let sampleLight=textureSampleLevel(quayLight,quayLight_sampler,mapUV,0.);
 let streetLight=sampleLight.rgb;let activity=sampleLight.a;
 if(st>=0. && st<90.){
  let low=exp(-abs(wp.y-1.25)*.29);
  let up=smoothstep(.62,.9,n.y);
  let floorWeight=up*(1.-smoothstep(.7,3.5,abs(wp.y)));
  let wet=.5+.25*sin(wp.x*.37+wp.z*.15)+.22*sin(wp.z*1.43-wp.x*.55);
  let grazing=1.-clamp(normalize(input.viewDirectionWS).y,0.,1.);
  let lift=exp(-abs(wp.y-.55)*.16);
  if(st<.4 || (st>4.5 && st<50.)){c*=mix(1.,.36+.25*activity,lift);}
  c+=(base*.30+vec3<f32>(.065,.068,.088))*streetLight*low*(.36+.75*activity);
  c+=streetLight*streetLight*floorWeight*(.10+.48*grazing)*(.38+.61*activity)*(.32+.68*smoothstep(.19,.83,wet));
  c+=base*vec3<f32>(.023,.031,.047)*low;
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
 return SurfaceData(vec3<f32>(0.),n,0.,1.,c+spiritContact(input.positionWS,n,material.spiritPulse,material.spiritStrength),1.,1.,0.);
}
