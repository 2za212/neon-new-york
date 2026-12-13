#define_import_path shanghai::district_trim
#import shanghai::arcade_glow::{arcadeFinish, nightAddress}
#import shanghai::street_weather::{skyAccess}
#import shanghai::borough::{urbanFinish, streetFabric, shopCase, roofKey}
#import shanghai::haipai::{jadeLight, paperLight, enamelBlue, agedBrass, lacquerRed, lightboxInk, craneSeal}
#import shanghai::cel_fog::{cityFogAmounts, cityOpaqueFog}
#import shanghai::city_night::{cityNoise, nightDiffuse, cityLightUv, cityLightPulse, decodeCitySpill}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
#import forgeax_material::parameters::{material, arcadeAtlas, arcadeAtlas_sampler, cityShelter, cityShelter_sampler, roofLetters, roofLetters_sampler, quayLight, quayLight_sampler, tenantRelief, tenantRelief_sampler, citySpill, citySpill_sampler}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let wp=input.positionWS;
#ifdef RAY_SURFACE_CONTEXT
 let uvWidth=vec2<f32>(input.uvFootprint0.x);
 let groundFootprint=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let uvWidth=fwidth(input.uv0);
 let groundFootprint=max(length(fwidth(wp.xz)),fwidth(wp.y));
#endif
 let n=normalize(input.vertexNormalWS);
 let moon=material.skyWeather.xyz;
 let diffuse=nightDiffuse(n,moon);
 let st=input.uv1.x;
 let depth=max(0.,dot(vec4<f32>(wp,1.),material.celFogPlane));
 let motion=material.cityLightMotion;
 let time=input.frameTime;
 let pulse=cityLightPulse(time,motion);

 // The address stays coherent as high-detail ledges give way to the
 // silhouette layer. Filter bars once a bay is narrower than a pixel.
 if(st>202.5&&st<209.5){
  let part=round(st);
  let key=round(input.uv1.y);
  let zone=floor(key/128.);
  let seed=key%128.;
  let coord=input.uv0;
  let zt=roofKey(zone);
  let ice=vec3<f32>(.032,.736,1.24);
  let paper=vec3<f32>(1.22,.52,.142);
  let dark=vec3<f32>(.007,.013,.045);
  let wall=vec3<f32>(.027,.046,.094)*(.81+n.x*.19+n.y*.34);
  let edge=min(coord,1.-coord);
  let close=1.-smoothstep(.026,.152,max(uvWidth.x,uvWidth.y));
  let wet=select(zt,ice,seed%7.==0.);
  var c=wall;
  if(part==203.){
   // Domestic bay. Lit and unlit flats share a vermilion balustrade.
   let g=coord.x*(4.+seed%4.);
   let div=abs(fract(g+.5)-.5);
   let glass=step(.094,div)*step(.23,coord.y)*step(coord.y,.84);
   let room=cityNoise(vec2<f32>(floor(g),seed));
   let veil=step(coord.x,.77)*step(.54,coord.y)*step(.27,div);
   let lit=select(mix(ice,paper,.24),paper,room>.33);
   let wash=lit*select(.036,.57,room>.57)*(.22+.78*coord.y);
   let plant=step(.718,fract(g*.5))*step(.31,room)*step(coord.y,.274);
   let bars=step(.13,fract(12.*coord.x))*step(coord.y,.213);
   c=mix(wall,dark+wash*(1.-veil*.61),glass);
   c=mix(c,vec3<f32>(.132,.035,.026)+zt*.07,bars*.9);
   c=mix(c,vec3<f32>(.004,.128,.076),plant);
   c+=wet*.53*step(.899,coord.y)+paper*.44*(1.-smoothstep(.016,.05,abs(coord.y-.206)));
   c=mix(dark+lit*.107,c,close);
  }else if(part==204.||part==205.){
   // Copper Art Deco splays on the Bund. A relay shaft on the east bank
   // uses the same geometry with offset vertical circuits and a pulse.
   let tech=part==205.;
   let tint=select(zt,mix(ice,zt,.69),tech);
   let p=abs(coord.x-.5);
   let ridge=abs(p-.286);
   let run=step(.04,coord.y)*step(coord.y,.96-.044*floor(6.*p));
   let groove=1.-smoothstep(.02,.057,ridge);
   let track=step(.085,p)*step(p,.188);
   let tick=step(.17,fract(coord.y*11.+floor(coord.x*5.)*.13));
   let stone=vec3<f32>(.094,.075,.087);
   let strip=select(1.,tick,tech);
   let phase=fract(coord.y-time*.093*motion+seed*.165);
   let pulseLight=select(.21,.14+1.04*smoothstep(.84,1.,phase),tech);
   let column=track*strip*pulseLight+groove*.9+.25*step(.457,p)*tick;
   c=mix(stone,dark,step(.013,edge.x)*run)+tint*run*column;
   c+=tint*step(.95,coord.y)*(.84-.59*step(.18,p));
   c=mix(wall+tint*.188,c,.24+.76*close);
  }else if(part==206.){
   let x=fract(coord.x*(3.+seed%3.));
   let louvre=step(.19,fract(coord.y*6.));
   let brace=1.-smoothstep(.044,.089,abs(abs(x-.5)-abs(coord.y-.5)));
   let aperture=step(.081,edge.y)*step(.052,x)*step(x,.948);
   let core=zt*(.41*louvre*(1.-brace)+.031);
   c=mix(wall,core,aperture*close)+zt*(.087+.38*step(.903,coord.y));
  }else if(part==207.){
   c=wall+wet*.07*max(n.y,0.);
  }else if(part==208.){
   c=wall+wet*step(.43,coord.y)*step(.08,fract(coord.x*4.))*.84;
  }else{
   // Fabric awnings have a glazed lip. The light runs inside the hem.
   let fold=step(.56,fract(coord.x*7.));
   let thread=select(zt,ice,seed%4.==1.);
   let roof=mix(wall,thread*.25,.22+fold*.64);
   c=roof+thread*(.41+.62*step(.79,coord.y))*step(.064,coord.y);
   c*=.86+.14*pulse;
  }
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(c,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>195.5&&st<202.5){
  let kind=round(st);
  let seed=round(input.uv1.y);
  let uv=input.uv0;
  let form=.72+.18*n.x-.14*n.z+.53*n.y;
  let barkUV=select(vec2<f32>(wp.x*n.z-wp.z*n.x,wp.y),wp.xz,abs(n.y)>.5);
  let grain=cityNoise(floor(barkUV*4.17));
  let fine=1.-smoothstep(.17,.67,groundFootprint);
  let ember=vec3<f32>(1.6,.31,.047);
  let dye=select(vec3<f32>(.013,.504,.88),ember,seed%3.==0.);
  var finish=vec3<f32>(.024,.035,.066)*form;
  if(kind==196.){
   let edge=step(.74,uv.y)*step(uv.y,.85);
   finish+=dye*edge*.65+vec3<f32>(.027,.031,.032)*step(.11,uv.y);
  }else if(kind==197.){
   finish=vec3<f32>(.067,.039,.052)*form*(.71+.58*grain);
  }else if(kind<200.5){
   let blush=seed%11.==1.||seed%11.==3.;
   let leaf=select(vec3<f32>(.006,.079,.082),vec3<f32>(.011,.053,.082),seed%4.>1.);
   let jade=mix(leaf,vec3<f32>(.011,.178,.135),(kind-198.)*.37);
   let blossom=vec3<f32>(.255,.026,.073)+(kind-198.)*vec3<f32>(.103,.028,.044);
   let fleck=step(.86,grain)*fine;
   finish=select(jade,blossom,blush)*form*(1.+(grain-.5)*.76*fine)+dye*fleck*.053;
  }else if(kind==201.){
   finish=vec3<f32>(.108,.102,.112)*form+dye*.115;
  }else{
   finish=ember*(1.41+.61*pulse)*(1.-.74*step(.86,fract(uv.x*4.)));
  }
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(abs(st-195.)<.1){
  let id=round(input.uv1.y);
  let pixels=vec2<f32>(112.,192.);
  let cell=vec2<f32>(id%2.,floor(id*.5))*vec2<f32>(128.,208.);
  let p=vec2<f32>(input.uv0.x,1.-input.uv0.y);
  let tc=(vec2<f32>(3848.5,296.5)+cell+(pixels-1.)*p)/vec2<f32>(4096.,1536.);
  let width=max(uvWidth.x*pixels.x,uvWidth.y*pixels.y);
  let lod=clamp(log2(max(.66,width))-.32,0.,4.);
  let enamel=textureSampleLevel(roofLetters,roofLetters_sampler,tc,lod).rgb;
  let glow=textureSampleLevel(roofLetters,roofLetters_sampler,tc,min(4.,lod+2.)).rgb;
  let lamps=select(1.57,.93,id>5.5);
  let mask=1.-.19*step(.81,fract(p.y*96.))*(1.-smoothstep(.22,.87,width));
  let light=(enamel*mask+glow*.36)*lamps*(.94+.06*pulse)*(1.-.56*smoothstep(180.,690.,depth));
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(light,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>179.5&&st<194.5){
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  let light=arcadeFinish(st,input.uv1.y,input.uv0,n,uvWidth,depth,time,motion,arcadeAtlas,arcadeAtlas_sampler);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(light,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>158.5&&st<169.5){
  let display=shopCase(tenantRelief,tenantRelief_sampler,st,input.uv1.y,input.uv0,uvWidth,n,input.viewDirectionWS,diffuse);
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(display,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>128.5&&st<158.5){
  let layer=urbanFinish(st,input.uv1.y,input.uv0,n,diffuse,uvWidth,wp);
  let daylight=skyAccess(wp,n,moon,depth,cityShelter,cityShelter_sampler);
  let finish=layer*mix(daylight,vec3<f32>(1.),smoothstep(.055,.46,max(layer.r,max(layer.g,layer.b))));
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>126.5&&st<128.5){
  let uv=input.uv0;
  let cell=max(uvWidth.x,uvWidth.y);
  var finish=enamelBlue();
  if(st<127.5){
   // Flush octagonal induction plate. Power is carried on jade traces
   // and grouped copper electrodes form a second, broken perimeter.
   let p=uv*2.-1.;
   let q=abs(p);
   let r=max(max(q.x,q.y),(q.x+q.y)*.7071);
   let aa=clamp(cell*1.55,.008,.12);
   let mask=1.-smoothstep(.91-aa,.91+aa,r);
   let electrode=1.-smoothstep(.025,.025+aa,abs(r-.776));
   let rim=1.-smoothstep(.009,.009+aa,abs(r-.854));
   let gaps=smoothstep(.035,.086,min(min(q.x,q.y),abs(q.x-q.y)));
   let seal=craneSeal(p*1.73,cell*3.);
   let rail=1.-smoothstep(.009,.009+aa,min(q.x,q.y));
   let trace=rail*step(.46,r)*step(r,.76);
   let energy=jadeLight()*(.83+.14*pulse);
   let brass=agedBrass()*(electrode*gaps+seal.x*.94);
   let plate=enamelBlue()+brass+energy*(rim*.84+seal.y+trace*.52)+vec3<f32>(.013,.052,.058);
   finish=mix(vec3<f32>(.045,.071,.116),plate,mask);
   finish=mix(finish,vec3<f32>(.046,.102,.144),smoothstep(.039,.19,cell));
  }else{
   // A ribbed fluted finial picked out against the skyline.
   let x=abs(uv.x-.5)*2.;
   let band=max(.0,.73-.12*floor(x*4.));
   let tip=smoothstep(band-.014,band+.004,uv.y);
   let rib=step(.53,fract(x*4.))*tip;
   let line=step(.19,uv.y)*step(.90,x);
   let gem=craneSeal(vec2<f32>(uv.x-.5,(uv.y-.843)*5.)*2.55,cell*3.);
   let trace=jadeLight()*(.85+.085*pulse);
   finish+=agedBrass()*(rib*.59+gem.x)+trace*(line*.53+gem.y);
   finish+=trace*step(x,.052)*step(.095,uv.y)*step(uv.y,.754);
   finish=mix(finish,vec3<f32>(.061,.129,.165),smoothstep(.062,.41,cell));
  }
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>124.5&&st<126.5){
  // A shop plate previously occupied only 47 x 6 texels. Keep lettering
  // upright even for the tall hanging signs whose legacy UVs were rotated.
  let plateIndex=round(input.uv1.y);
  let vertical=st>125.5;
  let size=select(vec2<f32>(256.,64.),vec2<f32>(64.,256.),vertical);
  let origin=select(vec2<f32>(2048.+(plateIndex%4.)*256.,floor(plateIndex*.25)*64.),vec2<f32>(3072.+plateIndex*64.,0.),vertical);
  let uv=input.uv0;
  let tc=(origin+size*clamp(uv,vec2<f32>(.012),vec2<f32>(.988)))/vec2<f32>(4096.,1536.);
  let level=clamp(log2(max(.75,max(uvWidth.x*size.x,uvWidth.y*size.y)))-.33,0.,4.);
  let glyph=textureSampleLevel(roofLetters,roofLetters_sampler,tc,level).r;
  let glow=textureSampleLevel(roofLetters,roofLetters_sampler,tc,min(4.,level+2.1)).r;
  let d=min(uv,vec2<f32>(1.)-uv)*size;
  let bevel=min(d.x,d.y);
  let tint=lightboxInk(plateIndex,false);
  let cut=step(5.5,d.x+d.y);
  let copper=1.-smoothstep(.38,1.63,abs(bevel-2.));
  let corner=step(max(d.x,d.y),8.);
  let plate=enamelBlue()+agedBrass()*copper*(.70+corner)+tint*(.023+.27*glow);
  let lit=mix(lacquerRed()*.25,plate+glyph*(tint*.87+vec3<f32>(.58,.47,.34)),cut);
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(lit,material.celFog.rgb,cover),1.,1.,0.);
 }
 if(st>122.5&&st<124.5){
  let entry=st>123.5;
  let k=round(input.uv1.y);
  let uv=input.uv0;
  let dim=select(512.,320.,k==6.);
  let line=select(select(0.,80.,k==4.),160.,k==6.);
  let size=select(vec2<f32>(3840.,1216.),vec2<f32>(dim,80.),entry);
  let coord=select(vec2<f32>(0.,288.),vec2<f32>(1024.,line),entry)+size*uv;
  let level=clamp(log2(max(.51,max(uvWidth.x*size.x,uvWidth.y*size.y)))-.47,0.,3.);
  let sample=textureSampleLevel(roofLetters,roofLetters_sampler,coord/vec2<f32>(4096.,1536.),level).rgb;
  let ink=sample*sample;
  var finish=ink*(.88+smoothstep(.08,.58,max(ink.r,ink.g))*.68)+vec3<f32>(.005,.012,.023);
  if(entry){
   finish=vec3<f32>(.012,.021,.043);
   if(k==1.){finish=agedBrass()*.81;}
   if(k==2.){finish=paperLight();}
   if(k==5.){finish=jadeLight();}
   if(k==3.||k==4.||k==6.){
    finish+=sample.r*select(jadeLight()*1.45,paperLight()*1.35,k==3.);
   }
   if(k==7.){
    let trim=step(.047,min(uv.x,1.-uv.x))*step(.026,min(uv.y,1.-uv.y));
    let blind=step(.42,fract(uv.y*21.))*.15;
    let shade=mix(vec3<f32>(.013,.051,.094),vec3<f32>(.52,.294,.127),uv.y);
    let slat=step(.883,fract(uv.x*3.))*step(.56,uv.y);
    let beam=step(.695,uv.y)*step(uv.y,.72);
    finish+=trim*shade*(1.-blind)*(.81+.48*step(.23,fract(uv.y*2.2)))*(1.-.91*max(slat,beam));
   }
   if(k==8.){
    let cell=fract(uv*vec2<f32>(3.,4.));
    let face=step(.034,min(cell.x,1.-cell.x))*step(.048,min(cell.y,1.-cell.y));
    finish+=face*vec3<f32>(.09,.14,.20);
    finish+=step(.73,cell.y)*step(.79,cell.x)*face*vec3<f32>(.9,.44,.16);
    finish*=1.-.89*step(.29,cell.y)*step(cell.y,.41)*step(.2,cell.x)*step(cell.x,.8);
   }
   if(k==10.){
    let tile=fract(uv*vec2<f32>(round(select(4.,13.,wp.y<2.77)),1.));
    let v=abs(tile-.5);
    let diamond=1.-smoothstep(.034,.087,abs(v.x+v.y-.335));
    let joint=step(.466,v.x);
    finish=enamelBlue()+agedBrass()*(diamond*.72+joint*.48);
    finish+=jadeLight()*.27*step(v.x+v.y,.113);
   }
   if(k==11.){
    let band=fract(uv.x*18.);
    finish=lacquerRed()*(.41+.18*step(.64,band));
   }
   if(k==12.){
    let mark=craneSeal(vec2<f32>(uv.x-.5,.5-uv.y)*2.,max(uvWidth.x,uvWidth.y));
    finish=lacquerRed()*.43+agedBrass()*mark.x*1.6+paperLight()*mark.y*1.83;
   }
   if(k==13.){finish=paperLight()*(1.39-.36*abs(uv.x-.5));}
   if(k==14.){finish=lacquerRed()*.99;}
   if(k==9.){
    let pad=fract(uv*vec2<f32>(3.,4.));
    finish+=vec3<f32>(.28,.71,.87)*(1.-smoothstep(.2,.3,length(pad-.5)));
   }
  }
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
 // Facing colours on an intersection are authored in world space. Do not
 // let a whole stop-bar triangle inherit a glossy building receiver BRDF.
 if(abs(st-47.3)<.04){
  let lightUV=cityLightUv(wp.xz);
  let pool=textureSampleLevel(quayLight,quayLight_sampler,lightUV,0.);
  let lamps=decodeCitySpill(textureSampleLevel(citySpill,citySpill_sampler,lightUV,0.),pulse);
  let address=nightAddress(wp.xz,arcadeAtlas,arcadeAtlas_sampler).rgb;
  let fleck=cityNoise(floor(wp.xz*13.));
  let grit=(fleck-.5)*(1.-smoothstep(.015,.19,groundFootprint));
  let damp=cityNoise(floor(wp.xz*1.4))*.36;
  // Use the street's cool wet aggregate right up to the chamfer.
  let aggregate=cityNoise(floor(wp.xz*4.));
  let cell=cityNoise(floor(wp.xz*vec2<f32>(.52,1.64)));
  let mottled=vec3<f32>(.0043,.0094,.0245)*(1.+grit*.41+.61*damp+.12*aggregate);
  let enamel=select(vec3<f32>(0.),vec3<f32>(.103,.143,.176)*(.76+grit*.45),input.uv1.y>15.);
  let bounce=lamps/(vec3<f32>(1.)+2.68*lamps)*.068+pool.rgb*.031+address*address*.18;
  let film=smoothstep(.34,.84,.54*aggregate+.46*cell);
  let finish=mottled+enamel+bounce*(.61+film*.27+grit*.16);
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(finish,material.celFog.rgb,cover),1.,1.,0.);
 }
 // At aircraft distances both versions of the tile share one road pass.
 // The surface number and station survive a swap, including bends. Keep
 // the short fade so walking-level paving and painted details remain intact.
 let skylinePaving=st>121.5&&st<122.5;
 var streetFromAir=vec3<f32>(0.);
 if(skylinePaving){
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
  {
   let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
   return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(streetFromAir,material.celFog.rgb,cover),1.,1.,0.);
  }
 }
 if(st>120.5&&st<121.5){
  let fabric=streetFabric(wp.xz);
  let pitch=dot(fabric,vec4<f32>(2.66,4.54,2.05,1.83));
  let g=input.uv0/vec2<f32>(pitch,3.2+.83*fabric.y);
  let rnd=cityNoise(floor(g)+vec2<f32>(round(input.uv1.y)));
  let u=fract(g);
  let inset=min(min(u.x,1.-u.x),min(u.y,1.-u.y));
  let lamp=step(.667,rnd)*smoothstep(.14,.26,inset)*(1.-abs(n.y));
  let hue=select(vec3<f32>(.18,.327,.52),vec3<f32>(.64,.224,.106),rnd>.842);
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  // Integrate window light when a pane is smaller than a screen pixel.
  // The upper roof is unlit and keeps a rain-dark parapet.
  let footprint=max(uvWidth.x,uvWidth.y);
  let fine=(1.-smoothstep(.56,2.45,footprint))*(1.-smoothstep(260.,1120.,depth));
  let wall=1.-abs(n.y);
  let key=fract(round(input.uv1.y)*.618);
  let concrete=mix(vec3<f32>(.005,.009,.033),vec3<f32>(.027,.033,.072),key);
  let frame=smoothstep(.06,.095,inset);
  let districtLamp=fabric.x*vec3<f32>(.061,.036,.025)+fabric.y*vec3<f32>(.054,.033,.023)+fabric.z*vec3<f32>(.064,.046,.028)+fabric.w*vec3<f32>(.021,.056,.085);
  let mean=districtLamp*wall*(.55+.8*key);
  let led=mix(vec3<f32>(.055,.57,.84),vec3<f32>(.76,.074,.37),step(.46,key));
  let rib=(1.-smoothstep(.19,.34,abs(input.uv0.x-.6)))*step(.72,key)*wall;
  let lights=mix(mean,hue*lamp*(.91+key*.31)+led*rib*.58,fine);
  let ribbed=step(.84,u.x)*fine*wall*(fabric.z+fabric.w);
  let lit=concrete*(1.-frame*fine*wall*.44)+diffuse*.094+lights+ribbed*vec3<f32>(.052,.082,.097);
  let openSky=skyAccess(wp,n,moon,depth,cityShelter,cityShelter_sampler);
  let dust=smoothstep(185.,915.,depth)*(1.-smoothstep(50.,142.,wp.y)*.64);
  let farColour=mix(lit*mix(openSky,vec3<f32>(1.),lamp*.76),vec3<f32>(.034,.086,.235),dust*.52);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(farColour,material.celFog.rgb,cover),1.,1.,0.);
 }
 // Style tags 111–117 are the raised, surveyed cap meshes, not city wall codes.
 if(st>110.5&&st<117.5){
  let uv=input.uv0;
  let kind=round(st);
  let seed=round(input.uv1.y);
  let tint=lightboxInk(seed%16.,true);
  let farFade=1.-smoothstep(220.,720.,depth);
  var cap=vec3<f32>(.016,.027,.057);
  if(kind==115.){
   let pixels=vec2<f32>(64.,256.);
   let px=max(.51,max(uvWidth.x*64.,uvWidth.y*256.));
   let level=clamp(log2(px),0.,5.);
   let inset=vec2<f32>(.009,.004)+exp2(level)*.48/pixels;
   let p=clamp(vec2<f32>(uv.x,1.-uv.y),inset,vec2<f32>(1.)-inset);
   let s=vec2<f32>(((seed%16.)+p.x)/64.,p.y/6.);
   let glyph=textureSampleLevel(roofLetters,roofLetters_sampler,s,level).r;
   let halo=textureSampleLevel(roofLetters,roofLetters_sampler,s,min(5.,level+2.5)).r;
   let edge=min(min(1.-uv.x,uv.x),min(uv.y,1.-uv.y)*4.);
   let frame=1.-smoothstep(.012,.027,abs(edge-.044));
   let led=1.-.13*step(.62,fract(uv.y*108.))*(1.-smoothstep(.005,.014,uvWidth.y));
   cap=mix(vec3<f32>(.004,.009,.022),tint,.044)+tint*(halo*.52+frame*.46);
   cap+=led*glyph*(tint*1.54+vec3<f32>(.52,.64,.75))*(1.16+.052*pulse);
  }else if(kind==116.){
   let bar=smoothstep(.06,.27,uv.x)*(1.-smoothstep(.73,.94,uv.x));
   cap+=tint*bar*(.79+.35*step(.18,fract(uv.y*7.)))*farFade;
  }else if(kind==117.){
   let cell=fract(uv/vec2<f32>(1.54,1.1));
   let frame=step(.044,min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y)));
   let vent=step(.27,fract(cell.y*8.));
   cap=mix(vec3<f32>(.17,.23,.29),vec3<f32>(.012,.022,.042)+vec3<f32>(.046,.11,.18)*vent,frame);
   cap+=tint*step(.88,cell.y)*step(.78,cell.x)*frame*.88;
   cap=mix(vec3<f32>(.059,.096,.14),cap,1.-smoothstep(.052,.23,groundFootprint));
  }else if(kind==113.){
   let bolt=1.-smoothstep(.01,.07,abs(fract(uv.x*.5)-.5));
   cap=vec3<f32>(.105,.155,.21)*(1.-bolt*.37)+tint*.039;
  }else if(kind<112.5){
   let led=1.-smoothstep(.036,.094+min(.07,groundFootprint*.29),abs(uv.y-select(.181,.324,kind>111.5)));
   let gap=step(.13,fract(uv.x*.31));
   cap+=tint*led*mix(.33,1.,gap)*select(.086,.82,kind>111.5||seed%6.==1.)*farFade;
  }
  let cover=cityFogAmounts(wp,material.celFogPlane,material.celFog.w,material.celFogMax);
  return SurfaceData(vec3<f32>(0.),n,0.,1.,cityOpaqueFog(cap,material.celFog.rgb,cover),1.,1.,0.);
 }
 return SurfaceData(vec3<f32>(0.),n,0.,1.,vec3<f32>(.009,.014,.031),1.,1.,0.);
}
