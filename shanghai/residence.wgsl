#define_import_path shanghai::residence
#import shanghai::haipai::{textileCell, nightInk, paperLight, jadeLight, agedBrass, lacquerRed, enamelBlue, craneSeal}
#import shanghai::spirit_contact::{spiritContact}
#import forgeax_material::parameters::{material}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn house_hash(p:vec2<f32>)->f32{
 let q=fract(p*vec2<f32>(.1031,.11369));
 return fract((q.x+q.y+19.19)*(q.x*q.y+q.x+q.y));
}
fn footprint(p:vec2<f32>,center:vec2<f32>,extent:vec2<f32>)->f32{
 return 1.-smoothstep(0.,.34,length(max(abs(p-center)-extent,vec2<f32>(0.))));
}
// Fine finishes use local metre coordinates so wood, stone and repeated stair
// treads keep the same physical scale. Fade fine lines before raster aliasing.
fn residenceJoint(p:vec2<f32>,extent:vec2<f32>,width:f32)->f32{
 let f=fract(p/extent);
 let d=min(f,vec2<f32>(1.)-f)*extent;
 return 1.-smoothstep(.001,.006+min(width*.44,.012),min(d.x,d.y));
}

fn residenceFloor(p:vec2<f32>,width:f32)->vec3<f32>{
 let row=floor((p.y+.05)/.224);
 let offset=house_hash(vec2<f32>(row,2.))*1.62;
 let q=p+vec2<f32>(offset,.05);
 let extent=vec2<f32>(1.61,.224);
 let id=floor(q/extent);
 let joint=residenceJoint(q,extent,width);
 let cut=house_hash(id);
 let bend=.019*sin(q.x*3.6+row)+.014*sin(q.x*9.2+cut*19.);
 let grain=floor((q.y+bend)*86.);
 let shade=house_hash(vec2<f32>(grain,floor(q.x*6.)+cut*11.));
 let end=step(.895,fract(q.y/.224));
 let fine=1.-smoothstep(.019,.12,width);
 return mix(vec3<f32>(.138,.072,.052),vec3<f32>(.238,.126,.069),cut)*(.98+.19*shade-.11*end)*(1.-joint*.56*fine);
}

// A woven geometric carpet. The broken-edge octagons and brass thread
// echo the crane door seal without duplicating it across every surface.
fn residenceCarpet(p:vec2<f32>,width:f32,grain:f32)->vec3<f32>{
 let uv=p-vec2<f32>(-1.42,2.39);
 let extent=vec2<f32>(1.59,1.05);
 let d=extent-abs(uv);
 let m=min(d.x,d.y);
 let close=1.-smoothstep(.015,.07,width);
 let row=select(uv.y,uv.x,d.x>d.y);
 let band=step(.071,m)*step(m,.261);
 let gores=abs(fract(row*4.62)-.5);
 let stitch=1.-smoothstep(.044,.091,abs(gores+abs(m-.169)*4.4-.34));
 let hairline=1.-smoothstep(.007,.021,min(abs(m-.046),abs(m-.28)));
 let f=abs(fract((uv+.14)/.28)-.5);
 let knot=step(.31,m)*step(.42,max(f.x,f.y))*step(.17,min(f.x,f.y));
 let body=vec3<f32>(.043,.103,.116)+vec3<f32>(.039,.048,.054)*knot*close;
 let dye=mix(body,vec3<f32>(.212,.037,.024),band);
 let thread=vec3<f32>(.48,.283,.112)*max(hairline,stitch*band)*close;
 return (dye+thread)*(.871+.28*grain);
}

// Add a second, slow-moving skyline behind the fixed voxel silhouettes.
// The projection is clamped to the actual casement and has no time drift.
fn residenceWindow(p:vec3<f32>,view:vec3<f32>,width:f32,side:bool)->vec3<f32>{
 let x=select(p.x,p.z,side)-view.x*.084-view.z*.054;
 let y=select(p.y-4.042,p.y-select(1.14,4.194,p.y>3.),side)-view.y*.051;
 let u=x*3.82;
 let tower=floor(u);
 let r=house_hash(vec2<f32>(tower,19.));
 let crown=.32+r*.587;
 let height=crown-.046*step(.38,abs(fract(u)-.5));
 let air=mix(vec3<f32>(.206,.081,.158),vec3<f32>(.012,.018,.079),smoothstep(.35,1.344,y));
 let sky=air+vec3<f32>(.053,.025,.046)*(1.-smoothstep(.048,.162,abs(y-.925-.028*sin(x*4.))));
 let bay=vec2<f32>(u*3.,y*16.);
 let pane=fract(bay);
 let lamp=house_hash(floor(bay));
 let opening=step(.212,pane.x)*step(pane.x,.73)*step(.31,pane.y)*step(pane.y,.684);
 let lit=select(vec3<f32>(.123,.293,.482),vec3<f32>(.574,.227,.081),lamp>.814);
 let transit=1.-smoothstep(.007,.017,abs(y-.329-.035*x));
 let fine=1.-smoothstep(.012,.052,width);
 let silhouette=vec3<f32>(.013,.021,.071)+vec3<f32>(.012,.021,.062)*r;
 let lights=lit*opening*step(.625,lamp)*fine+vec3<f32>(.035,.328,.32)*transit;
 let city=mix(sky,silhouette+lights,step(y,height));
 let streak=1.-smoothstep(.029,.103,abs(fract(x*.51+y*.133)-.46));
 return city+vec3<f32>(.012,.032,.052)*streak;
}

// A wall wash from a downward shielded fitting. Isolate the wall return
// by distance so it cannot spill through a partition into the next room.
fn residencePool(wp:vec3<f32>,n:vec3<f32>,origin:vec3<f32>,attenuation:vec3<f32>)->f32{
 let delta=origin-wp;
 let d=delta*attenuation;
 let incidence=max(.0,dot(n,delta/max(.01,length(delta))));
 let direct=(.18+.82*incidence)*(.44+.56*smoothstep(-.16,.43,delta.y));
 return direct*max(0.,1.-dot(d,d))*max(0.,1.-dot(d,d));
}

fn landingDetail(p:vec3<f32>,n:vec3<f32>,width:f32,grain:f32)->vec3<f32>{
 let horizontal=abs(n.y)>.66;
 let u=select(p.z,p.x,abs(n.z)>.6||horizontal);
 let v=select(p.y,p.z,horizontal);
 let q=vec2<f32>(u,v);
 let tile=vec2<f32>(.577,.577);
 let joint=residenceJoint(q,tile,width);
 let chips=house_hash(floor(q*121.));
 let fleck=step(.953,chips);
 let fine=1.-smoothstep(.014,.063,width);
 let border=step(.47,abs(fract((u-6.075)/1.195)-.5));
 let base=vec3<f32>(.223,.228,.214)*(.89+.148*grain);
 let grains=base*(1.-.24*step(chips,.128))+vec3<f32>(.163,.151,.117)*fleck;
 return mix(base,grains*(1.-.28*joint-.29*border),fine);
}

// Celestial dial on the actual west-facing wall. Motion is confined to the
// orbiting pin and the brass hand, so the case and the cast shadow stay put.
fn brassDial(p:vec2<f32>,pixel:f32,t:f32)->vec3<f32>{
 let q=round(p*124.)/124.;
 let r=length(q);
 let h=clamp(pixel,.004,.018);
 let theta=atan2(q.x,q.y+.0001);
 let tick=abs(fract(theta*(12./6.2831853)+.5)-.5);
 let rim=1.-smoothstep(.005,.011+h,abs(r-.354));
 let track=1.-smoothstep(.002,.006+h,abs(r-.224));
 let ring=1.-smoothstep(.003,.009+h,abs(r-.113));
 let slot=(1.-smoothstep(.035,.083,tick))*step(.266,r)*step(r,.321);
 let star=vec2<f32>(sin(t*.21),cos(t*.21))*.224;
 let dotStar=1.-smoothstep(.014,.021+h,length(star-q));
 let axis=vec2<f32>(sin(t*.036+2.1),cos(t*.036+2.1));
 let pointer=(1.-smoothstep(.003,.009+h,abs(dot(q,vec2<f32>(-axis.y,axis.x)))))*step(-.066,dot(axis,q))*step(r,.30);
 let crescent=(1.-smoothstep(.06,.071,r))*smoothstep(.043,.056,length(q-vec2<f32>(.024,.025)));
 let corner=step(.366,r)*step(.61,abs(q.x)+abs(q.y));
 let knots=1.-smoothstep(.017,.025,length(abs(q)-vec2<f32>(.342)));
 return enamelBlue()*.47+agedBrass()*(1.4*rim+.54*track+.41*corner)+paperLight()*(.89*slot+pointer*.93+knots*.55)
  +jadeLight()*(.36*ring+.65*track+2.11*dotStar)+vec3<f32>(2.41,.84,.18)*crescent;
}

fn evaluate_surface(input:SurfaceInput)->SurfaceData{
 let n=normalize(input.vertexNormalWS);
 let wp=input.positionWS-vec3<f32>(12000.,0.,0.);
 let st=round(input.uv1.x);let seed=round(input.uv1.y);
 let uv=input.uv0;let cell=textileCell(uv);let grid=cell/32.;
 let noise=house_hash(cell+vec2<f32>(seed*.37));
#ifdef RAY_SURFACE_CONTEXT
 let pixelWidth=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let gradient=fwidth(uv);
 let pixelWidth=max(gradient.x,gradient.y);
#endif
 let visible=1.-smoothstep(.026,.088,pixelWidth);
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 var color=base;
 if(st==14.){
   color=landingDetail(wp,n,pixelWidth,noise);
 }else if(st==15.){
   color=residenceFloor(wp.xz,pixelWidth);
 }else if(st==16.){
   let q=vec2<f32>(wp.x,wp.y);
   let tile=vec2<f32>(.267,.17);
   let joint=residenceJoint(q,tile,pixelWidth);
   color*=.87+.158*noise-.383*joint*visible;
 }else if(st==17.){
   if(wp.x<6.){color=residenceCarpet(wp.xz,pixelWidth,noise);}
   else{
    let p=(wp.xz-vec2<f32>(7.744,5.432))/vec2<f32>(.264,.332);
    let cell=abs(fract(p+.5)-.5);
    let motif=1.-smoothstep(.019,.061,abs(cell.x+cell.y-.415));
    color+=agedBrass()*motif*.627;
   }
 }else if(st==18.){
   color*=.82+.098*noise;
 }else if(st==1.){
   let warp=.048*sin(grid.x*3.2+seed*.82)+.019*sin(grid.x*8.8+grid.y*2.1);
   let stripe=fract((grid.y+warp)*9.+seed*.08);
   let fibre=house_hash(vec2<f32>(floor(grid.x*3.6+stripe*3.),floor((grid.y+warp)*40.))+vec2<f32>(seed));
   let cut=select(1.,.72,stripe<.14);
   let planks=vec2<f32>((uv.x+.48*floor(uv.y/.18))/1.44,uv.y/.18);
   let seam=min(fract(planks),1.-fract(planks));
   let joint=1.-smoothstep(.007,.020,min(seam.x*1.44,seam.y*.18));
   color*=mix(1.,cut*(.86+.28*fibre)*(1.-.29*joint),visible);
 }else if(st==2.){
   let twill=(cell.x+cell.y*2.)-floor((cell.x+cell.y*2.)/5.)*5.;
   color*=mix(1.,select(.925,1.045,twill>1.)*(.95+.09*noise),visible);
 }else if(st==3.){
   let wall=select(wp.z,wp.x,abs(n.z)>.5);
   // Plaster above lacquered wainscoting. Keep the large wall areas quiet.
   let plaster=vec3<f32>(.59,.56,.53)*(.976+.047*noise*visible);
   let fibre=abs(fract(wall*4.25)-.5);
   let timber=vec3<f32>(.067,.15,.195)*(.62+.55*smoothstep(.008,.081,fibre));
   let brass=1.-smoothstep(.008,.022,abs(wp.y-4.034));
   if(abs(n.y)<.55&&wp.y>3.043){
    color*=mix(timber,plaster,smoothstep(3.97,4.10,wp.y));
    color+=brass*vec3<f32>(.21,.113,.033);
   }else{color*=vec3<f32>(.37,.45,.57);}
 }else if(st==4.){color*=mix(1.,.95+.09*noise,visible);}
 let key=max(0.,dot(n,normalize(vec3<f32>(-.52,.84,-.44))));
 let sky=max(0.,dot(n,normalize(vec3<f32>(.1,.25,-1.))));
 let nearWindow=exp(-abs(wp.z+4.7)*.55);
 let lamps=exp(-length(wp-vec3<f32>(-5.68,4.02,-3.92))*.99)+.65*exp(-length(wp-vec3<f32>(-1.1,5.1,2.7))*.66)+.64*exp(-length(wp-vec3<f32>(-2.88,4.74,4.54))*2.5)+.64*exp(-length(wp-vec3<f32>(.12,4.74,4.54))*2.5);
 let baseLight=vec3<f32>(.104,.141,.241)+key*vec3<f32>(.289,.222,.245)+nearWindow*(.13+sky*.61)*vec3<f32>(.054,.39,.62)+lamps*vec3<f32>(.62,.25,.087);
 var ao=1.;
 if(wp.y>3.03&&wp.y<3.13&&n.y>.7){
   var shadow=footprint(wp.xz,vec2<f32>(-1.38,3.57),vec2<f32>(1.27,.45));
   for(var r:i32=0;r<3;r++){
     shadow=max(shadow,footprint(wp.xz,vec2<f32>(-4.66+4.*f32(r),-3.29),vec2<f32>(select(.58,.8,r==0),1.04)));
     shadow=max(shadow,footprint(wp.xz,vec2<f32>(-2.56+4.*f32(r),-3.82),vec2<f32>(.36,.56)));
   }
   shadow=max(shadow,footprint(wp.xz,vec2<f32>(-1.38,2.13),vec2<f32>(.605,.209)));
   ao=1.-.65*shadow;
 }
 if(abs(n.y)<.5){ao*=mix(.7,1.,smoothstep(0.,.43,abs(wp.y-3.06)));}

 // Windows face north. Venetian shadows stop at the room partition.
 let sill=wp.x+.27*wp.z+.36*wp.y;
 let aperture=abs(fract((sill+1.34)*.25)-.5)*4.;
 let band=1.-smoothstep(.78,1.31,aperture);
 let slats=smoothstep(.10,.22,abs(fract((wp.z-wp.y*.67)*2.42+.17*wp.x)-.5));
 let northRoom=(1.-smoothstep(-1.15,-.91,wp.z))*(1.-smoothstep(5.71,5.954,wp.x));
 let fall=band*exp(-abs(wp.z+4.68)*.44)*smoothstep(2.78,3.12,wp.y)*northRoom;
 let beam=vec3<f32>(.104,.86,1.52)*fall*(.22+.78*slats);
 let doorway=exp(-length((wp-vec3<f32>(-3.0,4.56,-1.23))*vec3<f32>(.54,.81,.69)));
 let floorGlaze=smoothstep(.7,1.,n.y)*pow(1.-clamp(input.viewDirectionWS.y,0.,1.),2.);
 let lantern=exp(-length((wp-vec3<f32>(-5.55,4.86,-3.93))*vec3<f32>(1.68,1.25,1.33)));
 let tea=exp(-length((wp-vec3<f32>(-3.06,4.76,4.13))*vec3<f32>(.86,1.05,1.36)));
 let stair=exp(-abs(wp.x-8.)*.96);
 let baffle=.4+.6*max(0.,dot(n,normalize(vec3<f32>(-5.55,4.86,-3.93)-wp)));
 let pool=vec3<f32>(.86,.276,.062)*doorway+vec3<f32>(.34,.052,.095)*nearWindow*max(0.,-n.x)
  +vec3<f32>(3.35,.831,.157)*(lantern*baffle+tea*.57)+vec3<f32>(.079,.38,.36)*stair;
 let corner=smoothstep(.0,.25,abs(wp.y-3.07));
 var radiance=color*(baseLight*vec3<f32>(.75,.8,.96)+beam+pool+lamps*vec3<f32>(1.,.33,.09))*ao;
 radiance+=floorGlaze*ao*(beam*.064+pool*.084)+.019*(beam+pool)*mix(.51,1.,corner);

 // Darken overhangs and contact shadows before adding the light sources.
 let floorDist=abs(wp.y-3.07);
 let recess=1.-.42*exp(-floorDist*6.)-.29*exp(-abs(wp.y-5.81)*7.);
 radiance*=mix(1.,recess,1.-abs(n.y));
 let bed=wp.x>-5.55&&wp.x< -3.78&&wp.z< -2.21&&wp.z> -4.35;
 if(st==2.&&bed){
  let edge=abs(fract((wp.x+wp.z)*8.)-.5);
  radiance*=.72+.23*smoothstep(0.,.13,edge);
 }
 if(st==1.){radiance*=vec3<f32>(.85,.73,.72);}
 // Light is confined to its room. In particular, the bedroom blinds must
 // stop at the north partition and cannot stripe the mail hall behind it.
 if(wp.x<6.){
  let warm=vec3<f32>(1.43,.611,.217);
  let ice=vec3<f32>(.138,.51,.786);
  if(wp.z>-.82){
   let reading=residencePool(wp,n,vec3<f32>(-1.43,5.47,2.32),vec3<f32>(.365,.349,.433));
   let display=residencePool(wp,n,vec3<f32>(1.1,5.505,4.426),vec3<f32>(.726,.53,1.28));
   let hall=residencePool(wp,n,vec3<f32>(3.4,5.548,.342),vec3<f32>(.375,.33,.611));
   let kitchen=residencePool(wp,n,vec3<f32>(2.78,4.653,4.349),vec3<f32>(.84,1.08,1.31));
   let bath=residencePool(wp,n,vec3<f32>(4.251,4.949,2.824),vec3<f32>(1.416,.615,1.173));
   let bay=smoothstep(.28,.74,wp.z)*exp(-abs(wp.x+5.91)*.595);
   let trace=fract((wp.z+wp.x*.344+wp.y*.432)*.694);
   let bars=.39+.61*smoothstep(.038,.108,min(trace,1.-trace));
   let corridor=step(wp.z,1.56)*smoothstep(.47,.92,wp.x);
   let bounce=warm*(1.18*reading+1.88*display+1.93*kitchen+.37*hall*corridor)
     +ice*(1.24*bay*bars+1.83*bath+.22*hall*corridor);
   radiance+=(color+.026)*bounce*ao;
   if(wp.z>1.32&&wp.z<2.596&&n.y>.64&&wp.y>3.6&&wp.y<3.626){
    let footprintTea=footprint(wp.xz,vec2<f32>(-.862,2.269),vec2<f32>(.14,.096));
    let footprintBooks=footprint(wp.xz,vec2<f32>(-1.89,2.05),vec2<f32>(.18,.108));
    radiance*=1.-max(footprintTea,footprintBooks)*.434;
   }
   let behind=1.-smoothstep(.015,.216,abs(wp.z-4.715));
   let screen=1.-smoothstep(.03,.345,abs(wp.y-4.336));
   radiance*=1.-behind*screen*.321;
  }else{
   let shelf=residencePool(wp,n,vec3<f32>(-5.52,4.391,-2.38),vec3<f32>(1.357,1.194,.788));
   let bedLight=residencePool(wp,n,vec3<f32>(-5.542,4.577,-3.905),vec3<f32>(.495,.717,.738));
   let closet=footprint(wp.xz,vec2<f32>(-2.511,-3.672),vec2<f32>(.37,.547));
   radiance+=(color+.017)*(ice*shelf*.965+warm*bedLight*.643);
   radiance*=1.-.226*closet*(1.-smoothstep(3.08,3.45,wp.y));
  }
 }else{
  let stepIndex=clamp(floor((wp.z+.9)/.29),0.,17.);
  let tread=2.89-.17*stepIndex;
  let ramp=clamp(2.89-(wp.z+.755)*.5862,0.,3.06);
  let above=wp.y-ramp;
  let wall=abs(n.y)<.54;
  if(wall&&st==3.&&wp.y<3.11){
   let u=select(wp.x,wp.z,abs(n.x)>.6);
   let layer=step(wp.y,1.031);
   let joint=residenceJoint(vec2<f32>(u,wp.y),vec2<f32>(.284,.168),pixelWidth);
   let pin=1.-smoothstep(.014,.036,abs(wp.y-1.047));
   let baseboard=1.-smoothstep(.104,.121,wp.y);
   let finish=mix(vec3<f32>(.21,.218,.218),vec3<f32>(.026,.082,.106),layer);
   radiance=finish*(.305+.234*noise)*(1.-joint*.36*visible-.61*baseboard)+agedBrass()*.207*pin;
  }
  let stairwell=residencePool(wp,n,vec3<f32>(8.291,4.665,-1.606),vec3<f32>(.435,.488,.622));
  let post=residencePool(wp,n,vec3<f32>(7.625,4.66,-2.262),vec3<f32>(.677,.62,1.025));
  let exitWash=residencePool(wp,n,vec3<f32>(7.754,2.245,5.278),vec3<f32>(.635,.395,.716));
  let notice=select(vec3<f32>(6.337,2.147,3.108),vec3<f32>(6.337,4.937,-1.68),wp.y>2.97);
  let board=residencePool(wp,n,notice,vec3<f32>(1.17,.764,.871));
  let stairWindow=1.-smoothstep(.02,1.244,abs(wp.z+.22*wp.x-2.82));
  let blind=abs(fract((wp.z+wp.x*.54-.23*wp.y)*2.152)-.5);
  let baffle=smoothstep(.025,.114,blind)*stairWindow*smoothstep(5.926,8.52,wp.x);
  let stripeW=abs(wp.z+.755-round((wp.z+.755)/.87)*.87);
  let marker=exp(-abs(8.398-wp.x)*1.705-abs(.39-above)*1.717-stripeW*4.76)*step(-.99,wp.z)*step(wp.z,3.965);
  let daylight=vec3<f32>(.081,.39,.591)*(.029+.514*baffle);
  let warm=vec3<f32>(1.451,.684,.249);
  let wash=warm*(.876*stairwell+1.122*post+.931*board+1.635*exitWash+marker*.836);
  let baseboard=1.-smoothstep(.012,.198,min(abs(wp.x-8.482),abs(wp.z+2.582)));
  let groove=1.-smoothstep(.017,.092,abs(wp.z+.891-.29*stepIndex));
  let stairEdge=step(7.145,wp.x)*step(-.898,wp.z)*step(wp.z,4.282)*step(abs(wp.y-tread),.115);
  let shade=1.-.362*baseboard-.374*stairEdge*groove;
  radiance=(radiance*.79+(color*.89+vec3<f32>(.026))*(daylight+wash))*shade;
  if(wall){radiance*=1.-.483*(1.-smoothstep(.023,.328,abs(above)));}
  if(n.y>.61){radiance+=floorGlaze*.117*(wash+daylight);}
 }

 if(st==18.||st==16.||st==14.){
  let view=normalize(input.viewDirectionWS);
  let fresnel=pow(1.-clamp(dot(n,view),0.,1.),3.);
  let strip=step(.813,fract(uv.x*5.72));
  radiance+=vec3<f32>(.038,.058,.091)*(.53+.47*strip)*fresnel;
 }
 if(st<=4.||st>=14.){
  // One dark lacquer base and a brass inlay at the apartment dado.
  if(st==3.&&wp.y>3.10&&abs(n.y)<.45){
   let pin=1.-smoothstep(.004,.016,abs(wp.y-4.03));
   let lower=1.-smoothstep(3.91,4.04,wp.y);
   let x=select(wp.x,wp.z,abs(n.x)>.5);
   let bead=step(.865,fract(x*3.2))*lower;
   radiance=mix(radiance,enamelBlue()*.71,bead*.44)+pin*agedBrass()*.57;
  }
  radiance=nightInk(radiance);
 }
 if(st==5.){radiance=base*(1.69+.12*noise);}
 if(wp.x>-.48&&wp.x<1.932&&wp.z>2.312&&wp.z<4.72){
  let delta=wp-vec3<f32>(1.804,4.801,3.421);
  let falloff=exp(-dot(delta,delta)*1.144);
  let bounce=vec3<f32>(.04,.63,.74)*falloff+vec3<f32>(1.44,.54,.108)*exp(-abs(delta.y)*1.99-abs(abs(delta.z)-.547)*6.34-abs(delta.x)*3.);
  radiance+=bounce*(.048+color*.47);
  if(st==20.&&n.x<-.83){
   radiance=brassDial(delta.zy,pixelWidth,input.frameTime);
  }
 }
 if(st==21.&&n.z>.85){
  let k=round((wp.x-6.302)/.402);
  let v=round((wp.y-3.63)/.38);
  let q=wp.xy-vec2<f32>(6.302+k*.402,3.63+v*.38);
  let a=abs(q*vec2<f32>(17.,43.));
  let gold=select(agedBrass(),jadeLight(),k==1.&&v==0.||k==3.&&v==1.);
  let glyph=step(abs(q.y),.014)*step(q.x,-.021);
  let bars=step(abs(q.y),.011)*step(.011,q.x)*step(.5,fract(q.x*96.+k*.44));
  radiance=enamelBlue()*.46+gold*(.52*glyph+.37*bars+.47*step(.89,max(a.x,a.y)));
 }
 if(st==6.){
  radiance=select(select(base*2.07,paperLight(),base.r>.63&&base.g>.22),jadeLight()*1.17,base.g>.59&&base.r<.27);
 }
 if(st==7.||st==19.){
  radiance=residenceWindow(wp,normalize(input.viewDirectionWS),pixelWidth,st==19.);
 }
 if(st==8.){radiance+=base*.46;}
 if(st==10.){
  let mark=craneSeal(uv,pixelWidth);
  radiance=select(lacquerRed()*.27+agedBrass()*mark.x*1.69+paperLight()*mark.y*1.41,enamelBlue(),abs(n.y)>.5);
 }else if(st==11.){
  let screen=.8+.16*key+.04*noise;
  radiance=paperLight()*screen*1.31;
 }else if(st==12.){
  let rug=wp.xz-vec2<f32>(-4.66,-2.546);
  let stitch=craneSeal(vec2<f32>(rug.x,-rug.y)/.155,pixelWidth*5.);
  let shuttle=abs(abs(rug.x)-.432);
  let feather=step(.223,abs(rug.x))*step(abs(rug.x),.68)*step(abs(rug.y),.119);
  let wave=abs(abs(fract(shuttle*12.5)-.5)-abs(rug.y)*3.89);
  let thread=step(wave,.083)*feather;
  radiance=enamelBlue()*(.86+.28*noise)+agedBrass()*(stitch.x+thread*.8)+jadeLight()*stitch.y*.57;
 }else if(st==13.){
  radiance=base*(.17+key*.55+lamps*.62)+agedBrass()*.12;
 }
 return SurfaceData(vec3<f32>(0.),n,0.,1.,radiance+spiritContact(input.positionWS,n,material.spiritPulse,material.spiritStrength),1.,1.,0.);
}
