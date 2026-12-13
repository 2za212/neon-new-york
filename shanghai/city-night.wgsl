#define_import_path shanghai::city_night

fn cityNoise(p:vec2<f32>)->f32 {
 let q=fract(p*vec2<f32>(.1031,.11369));
 return fract((q.x+q.y+19.19)*(q.x*q.y+q.x+q.y));
}

fn nightDiffuse(n:vec3<f32>,skyKey:vec3<f32>)->vec3<f32> {
 let overhead=max(n.y,0.);
 let moon=max(dot(n,skyKey),0.);
 let city=max(dot(n,vec3<f32>(.685,.294,-.666)),0.);
 return vec3<f32>(.038,.062,.117)
  +overhead*vec3<f32>(.053,.074,.112)
  +moon*vec3<f32>(.117,.245,.39)
  +city*vec3<f32>(.246,.09,.097);
}

fn cityLightUv(p:vec2<f32>)->vec2<f32> {
 return clamp((p+vec2<f32>(1920.,1140.))/vec2<f32>(3840.,2550.),vec2<f32>(.0005),vec2<f32>(.9995));
}

// Two opposing circuits brighten and settle over a continuous ten-second cycle.
// The engine clock is shared by the visible emitters and their reflections.
fn cityLightPulse(time:f32,motion:f32)->f32 {
 let crest=1.-abs(fract(time*.10+.08)*2.-1.);
 return (2.*crest*crest*(3.-2.*crest)-1.)*motion;
}

fn decodeCitySpill(packed:vec4<f32>,pulse:f32)->vec3<f32> {
 let strength=(packed.a*255.-128.)*(.45/127.);
 return packed.rgb*packed.rgb*(2.4*(1.+strength*pulse));
}

fn pearlLightGain(pulse:f32)->f32 {
 return 1.+.36*pulse;
}

fn paintedLightGain(color:vec3<f32>,p:vec3<f32>,pulse:f32)->f32 {
 let peak=max(color.r,max(color.g,color.b));
 let tint=clamp((color.r-max(color.g,color.b*.63))/max(.15,peak),-1.,1.);
 // The landmark's magenta rings use the same envelope as their river reflection.
 if(p.y>15. && abs(p.x-20.)<30. && abs(p.z-396.)<30. && tint>.22){
  return pearlLightGain(pulse);
 }
 return 1.+pulse*.35*tint*smoothstep(.10,.38,peak);
}

struct CityFixture {
 tint:vec3<f32>,
 family:f32,
 strength:f32,
}

fn buildingFixture(table:texture_2d<f32>,tag:f32)->CityFixture {
 let index=i32(round(tag))-200000;
 if(index<0 || index>=i32(textureDimensions(table).y)*128){return CityFixture(vec3<f32>(0.),0.,0.);}
 let entry=textureLoad(table,vec2<i32>(index%128,index/128),0);
 let packed=u32(round(entry.a*255.));
 let phase=select(-1.,1.,index%2==0);
 return CityFixture(entry.rgb,f32(packed&15u),f32(packed>>4u)*.034*phase);
}

fn facadeFixture(base:vec3<f32>,style:f32,fixture:CityFixture,p:vec3<f32>,
                 depth:f32,time:f32,pulse:f32,motion:f32)->vec3<f32> {
 if(fixture.family>0.){
  let shop=fixture.family>=3.&&fixture.family<=5.;
  let service=fixture.family>=6.&&fixture.family<=8.;
  let signal=fixture.family==9.;
  let intensity=select(select(.94,1.72,service),2.86,shop||signal);
  let upper=select(select(.53,.83,signal),1.,p.y<4.25);
  // Cold rooms already have their own indicator lights. Mix the lens with its original glass.
  let tint=mix(base,fixture.tint,select(.69,.91,shop||signal));
  var gain=1.+fixture.strength*pulse;
  if(signal && depth<155. && motion>0.){
   let offset=fract(dot(p,vec3<f32>(.048,.12,.036))-time*.24);
   let chase=smoothstep(.42,.65,offset)*(1.-smoothstep(.76,.99,offset));
   gain+=.29*motion*chase*(1.-smoothstep(66.,155.,depth));
  }
  return tint*intensity*upper*gain;
 }
 // Keep period lanterns and shop signs in their authored hues.
 let hue=base/max(.14,max(base.r,max(base.g,base.b)));
 let hueSpread=max(hue.r,max(hue.g,hue.b))-min(hue.r,min(hue.g,hue.b));
 let accent=1.+smoothstep(.25,.8,hueSpread)*smoothstep(.44,1.4,-style)*.66;
 return base*abs(style)*accent*paintedLightGain(base,p,pulse);
}

fn componentRoomKey(tag:f32,style:f32)->vec2<f32> {
 // Each baked pane carries a room variant and an occupancy hint. Quantize
 // both attributes before hashing so perspective interpolation cannot change the room.
 let building=round(tag);
 let variant=f32(i32(round(style*10.))%10);
 let circuit=step(86.5,style);
 return vec2<f32>(fract(building*.019)*93.+variant*11.6,
  fract(building*.067)*87.+circuit*9.14+variant*2.9);
}

fn roomEmission(buildingUse:f32,tint:vec3<f32>,key:vec2<f32>,uv:vec2<f32>,
                near:f32,litHint:f32,lowShop:bool,depth:f32,time:f32,motion:f32)->vec3<f32> {
 let roll=cityNoise(key);
 let wing=cityNoise(vec2<f32>(floor(key.x*.35),floor(key.y))+vec2<f32>(12.3,5.7));
 let level=cityNoise(vec2<f32>(floor(key.y),floor(key.x*.13)+3.));
 let variation=cityNoise(key.yx+vec2<f32>(34.1,9.7));
 var occupancy=mix(roll,wing,.30)+.13*litHint;
 var cutoff=.60;
 var lamp=vec3<f32>(1.,.48,.19);
 var power=.72;
 var roomKind=0.;
 switch i32(buildingUse) {
  case 1: {
   lamp=mix(vec3<f32>(1.,.52,.23),vec3<f32>(.35,.59,1.),step(.83,variation));
   cutoff=.63;power=.64;
  }
  case 2: {
   lamp=mix(vec3<f32>(1.,.34,.105),vec3<f32>(.93,.72,.41),step(.71,variation));
   cutoff=.69;power=.62;
  }
  case 3,4,5: {
   if(lowShop){
    lamp=mix(tint,vec3<f32>(1.,.69,.36),select(.13,.32,buildingUse==5.));
    cutoff=.30;power=1.09;roomKind=1.;
   }else{
    lamp=mix(vec3<f32>(1.,.47,.22),tint,select(.08,.61,variation>.56&&buildingUse!=5.));
    cutoff=select(.65,.53,buildingUse==4.);power=.75;roomKind=select(0.,1.,variation>.58);
   }
  }
  case 6,7,8: {
   occupancy=mix(roll,wing,.69)+.10*litHint;
   lamp=select(mix(vec3<f32>(.30,.84,.73),tint,.39),vec3<f32>(1.,.42,.096),buildingUse==7.&&variation>.38);
   cutoff=select(.59,.72,buildingUse==7.);
   power=select(.81,.59,buildingUse==8.);roomKind=2.;
  }
  case 9: {
   occupancy=mix(roll,level,.64)+.10*litHint;
   lamp=mix(tint,vec3<f32>(.58,.74,1.),select(.24,.75,variation>.58));
   cutoff=.60;power=1.04;roomKind=3.;
  }
  case 10: {
   lamp=mix(vec3<f32>(.63,.79,1.),vec3<f32>(1.,.72,.39),step(.76,variation));
   cutoff=.68;power=.62;roomKind=2.;
  }
  default: {}
 }
 // A few occupied rooms turn their lamps on and off independently. Fade
 // their motion before the windows turn into small skyline highlights.
 if(!lowShop && depth<235. && variation>.72 && motion>0.){
  let cycle=fract(time*(.049+.041*wing)+roll);
  let litCycle=smoothstep(.055,.15,cycle)*(1.-smoothstep(.64,.75,cycle));
  let proximity=(1.-smoothstep(105.,235.,depth))*motion;
  occupancy+=.076*litCycle*proximity;
  power*=mix(1.,.22+.90*litCycle,proximity);
 }
 // A cluster of inhabited bays shares a circuit, with different brightness for each room.
 let lit=smoothstep(cutoff-.023,cutoff+.065,occupancy);
 if(lit<.005){return vec3<f32>(0.);}
 let distanceBand=smoothstep(115.,535.,depth);
 let survivingCircuit=smoothstep(.43,.73,mix(wing,level,.6));
 let farLight=mix(mix(.25,.76,survivingCircuit),.86,select(0.,.34,lowShop));
 let energy=power*lit*(.60+.67*roll)*mix(1.,farLight,distanceBand);
 let average=.33+.27*variation;
 // No individual room details survive in a subpixel window or its reflection.
 if(near<=0.){return lamp*(energy*average);}
 let border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 let recess=mix(1.,.35+.65*smoothstep(.018,.19,border),near);
 let antialias=.028+(1.-near)*.11;
 let highStrip=1.-smoothstep(.047,.047+antialias,abs(uv.y-.83));
 let floorShadow=smoothstep(.10,.66,uv.y);
 var inside=.31+.38*floorShadow;
 var fixture=0.;
 if(roomKind==0.){
  let shadeEdge=.14+.19*roll+.06*step(.66,uv.y);
  let curtain=select(1.-smoothstep(shadeEdge-antialias,shadeEdge+antialias,uv.x),
   smoothstep(1.-shadeEdge-antialias,1.-shadeEdge+antialias,uv.x),variation>.49);
  let blind=.23*step(.45,uv.y)*step(.55,fract(uv.y*7.))*step(.62,wing);
  let windowSeat=(1.-smoothstep(.18,.22+antialias,uv.y))*(.34+.25*step(.58,uv.x));
  inside*=1.-near*(.53*curtain+blind+windowSeat*.36);
  let shade=1.-smoothstep(.075,.11+antialias,abs(uv.x-select(.27,.73,roll>.54)));
  fixture=shade*step(.74,uv.y)*step(uv.y,.88)*.58;
 }else if(roomKind==1.){
  let stock=step(.59,cityNoise(vec2<f32>(floor(uv.x*9.),floor(uv.y*4.)+variation)));
  let shelf=1.-smoothstep(.038,.038+antialias,abs(fract(uv.y*4.+.25)-.5));
  inside=(.39+.33*floorShadow)*(1.-near*(.27*stock+.40*shelf)*(1.-smoothstep(.61,.78,uv.y)));
  fixture=highStrip*(.41+.22*smoothstep(.22,.60,uv.x));
 }else if(roomKind==2.){
  let mullions=1.-smoothstep(.04,.04+antialias,abs(fract(uv.x*3.)-.5));
  inside=(.17+.38*smoothstep(.38,.81,uv.y))*(1.-.45*mullions*near);
  fixture=highStrip*.78;
 }else{
  let consoles=step(.57,cityNoise(vec2<f32>(floor(uv.x*8.),variation)))*(1.-smoothstep(.29,.40,uv.y));
  inside=.19+.20*floorShadow+.77*consoles*near;
  fixture=highStrip*.70;
 }
 let lightThroughGlass=mix(average,inside+fixture,near);
 return lamp*(energy*recess*lightThroughGlass)*select(1.22,1.58,lowShop);
}

fn cityGlass(n:vec3<f32>,skyKey:vec3<f32>,uv:vec2<f32>,near:f32)->vec3<f32> {
 let border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 let recess=.40+.60*smoothstep(.02,.15,border);
 let glint=(1.-smoothstep(.05,.21,abs(uv.x+uv.y*.54-.61)))*near;
 return (vec3<f32>(.006,.013,.023)+nightDiffuse(n,skyKey)*(.092+.109*glint))*recess;
}

fn legacyUse(style:f32)->vec4<f32> {
 if(style>1.5&&style<2.5){return vec4<f32>(.24,.71,1.,9.);}
 if(style>2.5&&style<3.5){return vec4<f32>(.81,.55,.27,7.);}
 if(style>3.5){return vec4<f32>(1.,.12,.23,4.);}
 return vec4<f32>(1.,.54,.21,1.);
}

fn atlasUse(rule:f32)->vec4<f32> {
 if(rule<.5){return vec4<f32>(1.,.47,.16,1.);}
 if(rule<1.5){return vec4<f32>(1.,.25,.12,3.);}
 if(rule<2.5){return vec4<f32>(.76,.09,.49,4.);}
 if(rule<3.5){return vec4<f32>(.28,.74,.83,6.);}
 if(rule<10.){return vec4<f32>(1.,.49,.20,2.);}
 return vec4<f32>(.50,.72,.94,10.);
}

fn citySurfaceSpill(base:vec3<f32>,p:vec3<f32>,n:vec3<f32>,view:vec3<f32>,
                    light:vec3<f32>,street:f32,wet:f32)->vec3<f32> {
 let peak=max(light.r,max(light.g,light.b));
 if(peak<=0.){return vec3<f32>(0.);}
 let bounced=light/(1.+.49*peak);
 let falloff=exp(-abs(p.y-.65)*.35);
 let bounce=bounced*(.047+base*.52)*falloff*(.68+.26*street);
 if(wet<=.42 || n.y<=.54 || abs(p.y)>=2.8){return bounce;}
 let ground=smoothstep(.54,.95,n.y)*(1.-smoothstep(.7,2.8,abs(p.y)));
 let grazing=1.-clamp(view.y,0.,1.);
 let pool=smoothstep(.42,.83,wet);
 let streak=.62+.38*smoothstep(-.36,.62,sin(p.z*6.4+p.x*.67+.44*sin(p.x*2.2)));
 let reflection=bounced*pool*(.20+.43*grazing*grazing)*ground*streak;
 return bounce+reflection;
}
