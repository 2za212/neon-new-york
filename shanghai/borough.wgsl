#define_import_path shanghai::borough
#import shanghai::haipai::{jadeLight, paperLight, enamelBlue, agedBrass, lacquerRed}
#import shanghai::city_night::{cityNoise}

// Continuous transitions at the seven survey boundaries. Channel order is
// domestic joinery, working waterfront, exchange stone and signal glass.
fn streetFabric(p:vec2<f32>)->vec4<f32>{
 let x=p.x;
 let z=p.y;
 let dock=smoothstep(680.,790.,abs(x))*(1.-smoothstep(480.,545.,z));
 let workshop=1.-smoothstep(.81,1.18,max(abs(x+105.)/131.,abs(z-122.)/99.));
 let ice=smoothstep(1180.,1270.,z)*(1.-smoothstep(470.,561.,abs(x-160.)));
 let factory=max(max(workshop,dock),max(ice,smoothstep(625.,715.,abs(x))*(1.-smoothstep(-438.,-381.,z))));
 let relay=smoothstep(314.,401.,x)*smoothstep(378.,443.,z);
 let civic=(1.-smoothstep(.87,1.14,max(abs(x)/355.,abs(z-616.)/359.)))*(1.-relay);
 let home=max(0.,1.-relay-civic);
 return mix(vec4<f32>(home,0.,civic,relay),vec4<f32>(0.,1.,0.,0.),factory);
}

fn sashJoinery(colour:vec3<f32>,uv:vec2<f32>,fabric:vec4<f32>,detail:f32)->vec3<f32>{
 let p=abs(uv-.5)*2.;
 // Stepped brick shoulders, clerestory shutters, stepped Art Deco splays
 // and a floating transom. All four are registered to real window UVs.
 let corner=floor(p.x*6.)+floor(uv.y*10.);
 let shoulder=step(12.,corner)*step(.65,uv.y);
 let diagonal=step(10.,corner)*step(.71,uv.y);
 let shutter=step(.67,uv.y)*step(.41,fract(uv.y*16.));
 let stile=1.-smoothstep(.028,.065,abs(p.x-.724));
 let post=1.-smoothstep(.035,.079,abs(p.x-.862));
 let midrail=1.-smoothstep(.019,.052,abs(uv.y-.72));
 let stone=fabric.x*shoulder+fabric.z*max(diagonal*.68,stile);
 let grid=dot(fabric,vec4<f32>(max(midrail,post),max(shutter,stile),midrail,post));
 let strip=dot(fabric,vec4<f32>(diagonal-shoulder,0.,post,max(stile,midrail)));
 let ink=enamelBlue()+fabric.x*lacquerRed()*.093+vec3<f32>(.012,.015,.024);
 let reflection=mix(agedBrass()*.52,jadeLight()*.24,fabric.w);
 return mix(colour,ink,clamp(stone+grid,0.,1.)*detail*.91)+reflection*strip*detail*.64;
}

fn dado(colour:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,fabric:vec4<f32>,footprint:f32)->vec3<f32>{
 let u=wp.x*n.z-wp.z*n.x;
 let h=wp.y;
 let near=1.-smoothstep(.043,.24,footprint);
 let y=max(0.,h);
 let width=dot(fabric,vec4<f32>(.74,1.42,1.18,.88));
 let joint=fract(u/width);
 let side=min(joint,1.-joint);
 let plinth=1.-smoothstep(.58,.67,y);
 let cut=(1.-smoothstep(.015,.064,side))*plinth;
 let lip=1.-smoothstep(.025,.092,abs(y-.64));
 let shadow=1.-smoothstep(.055,.29,abs(y-.55));
 let trim=mix(agedBrass()*.106,vec3<f32>(.009,.056,.073),fabric.w+fabric.y);
 let accent=1.-smoothstep(.018,.045,abs(y-2.96));
 let rivet=(1.-smoothstep(.017,.05,abs(side-.097)))*lip;
 let glazed=vec3<f32>(.012,.033,.053)+fabric.x*vec3<f32>(.038,.004,.001);
 let fillet=1.-smoothstep(.09,.22,side);
 let flute=step(.51,fract(u*11.))*fillet*fabric.z;
 let factory=step(.45,fract(u*3.3))*fabric.y;
 let wash=vec3<f32>(1.)+fabric.x*vec3<f32>(.16,-.022,-.086)+fabric.y*vec3<f32>(-.124,.054,.07)
   +fabric.z*vec3<f32>(.07,.085,.092)+fabric.w*vec3<f32>(-.13,.086,.18);
 let body=mix(colour*wash,glazed+colour*.32,plinth*.78);
 let moulding=body*(1.-.45*cut-.28*shadow-.21*flute-.10*factory)+trim*(lip*.65+accent*.32)+rivet*agedBrass()*.167;
 return mix(colour,moulding,near);
}

// All colours are linear. A roof inherits the same neighbourhood as its
// piers and window trim, even if a single aerial tile crosses the boundary.
fn roofKey(zone:f32)->vec3<f32>{
 if(zone==4.){return vec3<f32>(.145,.685,.95);} // cold storage
 if(zone==5.){return jadeLight();}              // relay
 if(zone==3.){return vec3<f32>(1.2,.255,.062);} // foundry
 if(zone==1.){return vec3<f32>(.91,.515,.127);} // wharf
 if(zone==6.){return vec3<f32>(1.12,.185,.155);} // market
 return select(vec3<f32>(.785,.327,.162),vec3<f32>(.986,.621,.244),zone==2.);
}

// Inlaid ducts, glazed smoke vents and inset terracotta gutters. Normalized
// across the ledge and repeating in two-metre bays along the building.
fn roofChannel(zone:f32,tex:vec2<f32>,fw:vec2<f32>,light:vec3<f32>,tag:f32)->vec3<f32>{
 let key=roofKey(zone);
 let industrial=zone==1.||zone==3.||zone==4.;
 let iron=enamelBlue()+light*.056;
 let glaze=select(agedBrass()*.18,vec3<f32>(.029,.092,.132),industrial||zone==5.);
 let close=1.-smoothstep(.05,.36,max(fw.y,fw.x*1.8));
 let uv=fract(tex);
 let margin=min(uv,1.-uv);
 let frame=1.-smoothstep(.016,.038,min(margin.x,margin.y*.68));
 let rail=1.-smoothstep(.037,.084,abs(uv.y-.21));
 let slit=step(.18,uv.x)*step(uv.x,.81)*step(.48,uv.y)*step(uv.y,.79);
 let intake=.5+.5*step(.48,fract(uv.x*7.));
 let activeBay=step(1.5,(floor(tex.x)+round(tag))%3.);
 let fill=select(.09+.42*activeBay,.121*intake,industrial);
 let panel=glaze*(.39+.61*rail)+key*slit*fill;
 let bed=mix(iron,panel,1.-frame)+light*.21*frame;
 // A continuous maintenance route with a short lit terminal at each joint.
 let lamp=mix(vec3<f32>(.035,.51,.93),key,.31);
 let ends=step(.809,uv.x)*step(.42,uv.y)*step(uv.y,.83);
 let pipe=(rail*(.16+.54*activeBay)+ends*.64)*close;
 return (mix(iron+glaze*.28,bed,close)+lamp*pipe)*(.45+.55*smoothstep(.0,.44,1.-tex.y));
}

// The existing stepped solid supplies the silhouette and walking surface.
// Keep large areas of colour down to a few pixels, then integrate the small
// features into a single tone instead of aliasing individual fins or louvres.
fn roofDeck(style:f32,tag:f32,uv:vec2<f32>,light:vec3<f32>,fw:vec2<f32>)->vec3<f32>{
 let zone=floor(tag/256.);
 let key=roofKey(zone);
 let count=vec2<f32>(floor((tag%256.)/16.),tag%16.);
 let cells=uv*count;
 let span=max(fw.x*count.x,fw.y*count.y);
 let industrial=zone==1.||zone==3.||zone==4.;
 let base=vec3<f32>(.013,.022,.051)+light*.177;
 let inset=enamelBlue()+light*.064;
 let domestic=zone==0.||zone==6.;
 let fired=style==130.||style==137.;
 let warm=fired||(style==129.&&domestic);
 let bevel=select(agedBrass()*.32,vec3<f32>(.134,.202,.254),industrial||zone==5.);
 let shell=select(base,vec3<f32>(.125,.039,.033)+light*.149,warm);
 // Large fields carry district colour between the visible tiers, while
 // a much smaller share of the roof area is allowed to bloom.
 let service=style==132.||style==136.;
 let lamp=mix(vec3<f32>(.034,.603,1.035),key,select(.24,.66,zone==5.||zone==4.));
 let lantern=style==140.||style==143.||style==144.;
 let mean=select(shell,inset,service)+lamp*select(.018,.213,lantern);
 if(span>.82){return mean;}
 let inner=min(uv,vec2<f32>(1.)-uv)*count;
 let border=min(inner.x,inner.y);
 let rim=1.-smoothstep(.042,.094,border);
 let foot=.55+.45*smoothstep(.01,.29,border);
 let visible=1.-smoothstep(.15,.82,span);
 let fine=1.-smoothstep(.035,.195,span);
 let panel=fract(cells);
 let edge=min(panel,1.-panel);
 let seam=1.-smoothstep(.018,.056,min(edge.x,edge.y));
 let swapAxes=count.x<count.y;
 let p=select(uv,uv.yx,swapAxes);
 let dims=select(count,count.yx,swapAxes);
 var finish=shell*(1.-.34*seam*fine);
 if(style==132.||style==136.){
  // Octagonal intake wells, grille cross-members and a central motor.
  let fans=clamp(round(dims.x/dims.y),1.,5.);
  let a=vec2<f32>(fract(p.x*fans),p.y)*2.-1.;
  let d=abs(a);
  let r=max(max(d.x,d.y),(d.x+d.y)*.7071);
  let shroud=1.-smoothstep(.041,.105,abs(r-.762));
  let plate=step(.071,border)*step(r,.715);
  let motor=1.-smoothstep(.15,.24,r);
  let vane=min(abs(a.x+.38*a.y),abs(a.y-.38*a.x));
  let spoke=(1.-smoothstep(.052,.116,vane))*fine;
  let intake=inset*(.47+.39*spoke)+light*(.089*spoke+.42*motor);
  let exhaust=select(key,lamp,style==136.);
  finish=mix(base*.76,intake,plate)+(bevel*.68+exhaust*.34)*shroud+exhaust*plate*motor*.66;
 }else if(style==135.||style==134.||style==131.){
  // Pearl blue sawtooth glass and amber winter gardens. The elevated
  // panes are broad, with a quiet return on their shaded side.
  let lightWell=step(.143,abs(p.y-.5))*step(.156,border);
  let bar=1.-smoothstep(.01,.047,abs(p.y-.5));
  let amber=style==134.||(style==131.&&zone==0.&&count.x%3.==1.);
  let lampTint=select(lamp,paperLight(),amber);
  let pane=vec3<f32>(.017,.044,.109)+light*.19+lampTint*select(.214,.312,industrial);
  let shade=.47+.53*p.y;
  let lattice=step(.237,fract(p.x*dims.x*.5))*fine;
  finish=mix(finish,pane*shade*(1.-.23*lattice),lightWell*(1.-.83*fine*seam))+bevel*.68*bar;
 }else if(style==130.){
  let ridge=fract(p.x*dims.x*3.);
  let tile=fract(p.y*dims.y*4.+.21*floor(p.x*dims.x*3.));
  let seamTile=.18*step(.83,tile)+.34*step(.78,ridge);
  finish=shell*(1.-fine*seamTile)*(.59+.41*p.y)+bevel*.37*step(.82,p.y);
 }else if(style==137.){
  let bore=smoothstep(.096,.135,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));
  finish=mix(shell+agedBrass()*.17,inset*.26,bore);
 }else if(style==141.||style==142.){
  // The rows follow the real long axis. Planted terraces have paired
  // beds and copper paths, the relay roofs have dark photovoltaic banks.
  let planted=style==141.&&domestic;
  let path=1.-smoothstep(.047,.087,abs(p.y-.5));
  let row=fract(p.y*dims.y);
  let leaf=select(vec3<f32>(.021,.056,.172),vec3<f32>(.022,.141,.129),planted);
  let rack=leaf*(.60+.76*row)+light*.041+lamp*step(.8,row)*.14*fine;
  let paving=select(vec3<f32>(.075,.143,.197),agedBrass()*.49,planted);
  finish=mix(rack*(1.-.62*seam*fine),paving,path);
 }else if(style>=138.){
  let stone=style==138.||style==139.;
  let trim=1.-smoothstep(.018,.065,abs(border-.165));
  let recess=mix(finish,inset,.29);
  let crest=select(key*.19,agedBrass()*.74,stone);
  let glazing=select(key,vec3<f32>(1.42,.49,.133),style==139.);
  let well=step(.25,border)*step(abs(p.y-.5),.283);
  finish=recess+crest*trim+glazing*(select(.014,.39,lantern)+well*.176*(1.-seam*fine));
 }else if(style==133.){
  let walk=step(.17,border)*step(border,.303);
  let hazard=step(.46,fract(p.x*dims.x*1.7+p.y*1.2));
  finish=mix(finish,agedBrass()*.54,walk*hazard*fine);
 }
 // A single long edge identifies the service side from the air. Scale
 // width and radiance together so a receding roof does not sparkle.
 let aa=clamp(.48*span,.02,.24);
 let rail=1.-smoothstep(.021,.071+aa,abs(p.y*dims.y-.107));
 let run=step(.091,p.x)*step(p.x,.914);
 let power=select(.48,1.2,lantern||style==139.)*select(1.,.13,fired);
 let source=select(lamp,key,warm||style==139.);
 let strip=source*rail*run*power*(.107/(.075+aa));
 let top=mix(finish*foot,bevel,rim*.85)+strip;
 return mix(mean,top,visible);
}

fn urbanFinish(id:f32,tag:f32,tex:vec2<f32>,n:vec3<f32>,light:vec3<f32>,fw:vec2<f32>,wp:vec3<f32>)->vec3<f32>{
 let style=round(id);
 let uv=clamp(tex,vec2<f32>(0.),vec2<f32>(1.));
 let margin=min(uv,vec2<f32>(1.)-uv);
 let fine=1.-smoothstep(.018,.18,max(fw.x,fw.y));
 let tone=vec3<f32>(.019,.029,.059)+light*.218;
 if(n.y>.5){
  if(style<145.){return roofDeck(style,round(tag),uv,light,fw);}
  return roofChannel(style-145.,tex,fw,light,tag);
 }
 if(style>=145.){
  // Fluted stone, riveted steel, fired clay and the glazed exchange lintels.
  let lintel=style>151.5;
  let zone=style-select(145.,152.,lintel);
  let lanes=zone==0.||zone==6.;
  let industrial=zone==1.||zone==3.||zone==4.;
  let warm=lanes||zone==3.||zone==2.;
  let brass=agedBrass();
  let emitter=mix(roofKey(zone),select(jadeLight(),paperLight(),warm),.23);
  let stone=select(select(tone,vec3<f32>(.102,.044,.052)+light*.19,lanes),enamelBlue()+light*.18,industrial);
  let lit=select(.102,.57,round(tag)%4.==1.||zone==5.);
  if(lintel){
   let key=fract(uv.x*select(16.,24.,industrial));
   let cut=step(.81,key);
   let tile=step(.42,key)*step(uv.y,.46);
   let mould=step(.58,uv.y)-step(.84,uv.y);
   let seam=1.-smoothstep(.05,.15,abs(uv.y-.62));
   let joint=step(.14,key);
   let glaze=select(vec3<f32>(.036,.076,.118),lacquerRed()*.47,lanes);
   let sill=select(0.,.14,round(tag)%5.==2.||zone==6.);
   let edgeLight=mix(.19,joint*seam,fine);
   return mix(stone,glaze,mould*.75)+fine*(brass*tile*.157-stone*cut*.28)+emitter*(lit*edgeLight+sill*.58);
  }
  let grooves=step(.47,fract(uv.x*select(5.,3.,lanes)));
  let edge=1.-smoothstep(.06,.18,margin.x);
  let rivets=step(.94,fract(uv.y*14.))*edge;
  let end=step(.88,uv.y)+step(uv.y,.078);
  let steps=step(.83+.03*floor(margin.x*9.),uv.y);
  let rail=1.-smoothstep(.042,.104,abs(uv.x-.5));
  let copper=select(.24,.5,zone==2.||lanes);
  let ribs=mix(stone,brass*copper,edge*.68+end*.21);
  let collar=mix(ribs,brass*.5,steps*.61);
  let line=rail*step(.063,uv.y)*step(uv.y,.895);
  return mix(stone,collar*(.72+.28*grooves)+emitter*(lit*line+.129*rivets),fine);
 }
 let code=round(tag);
 let count=vec2<f32>(floor(code/16.),code%16.);
 let cells=uv*count;
 let local=fract(cells);
 let edge=min(local,vec2<f32>(1.)-local);
 let detail=1.-smoothstep(.09,.57,max(fw.x*count.x,fw.y*count.y));
 let seam=1.-smoothstep(.022,.079,min(edge.x,edge.y));
 let clay=style==130.;
 let red=style==129.||style==130.||style==137.;
 let ice=style==135.||style==136.;
 let office=style==138.||style==139.||style==140.;
 let signal=style==142.||style==143.||style==144.;
 let cold=vec3<f32>(.127,.554,.849);
 let luminous=select(select(cold,paperLight(),red||office||style==134.),jadeLight(),signal||style==131.);
 let shell=select(tone,enamelBlue()+light*.09,signal||ice);
 let body=select(select(shell,vec3<f32>(.063,.019,.027)+light*.133,red),vec3<f32>(.042,.048,.072)+light*.25,office);

 let ledge=1.-smoothstep(.028,.107,abs(uv.y-.873));
 let toe=smoothstep(0.,.28,uv.y);
 let shadow=(.38+.62*toe)*(1.-.53*step(.843,uv.y));
 let band=step(.237,local.y)*step(local.y,.738);
 let rib=1.-smoothstep(.046,.097,edge.x);
 let orientation=round(dot(wp.xz,n.xz)*.5);
 let address=cityNoise(vec2<f32>(orientation,code));
 let room=cityNoise(floor(cells)+vec2<f32>(orientation,floor(code*.25)));
 let lit=room>.644;
 let glass=mix(vec3<f32>(.005,.012,.031),vec3<f32>(.034,.068,.109),local.y);
 let clerestory=style==133.||style==134.||style==135.;
 let split=1.-smoothstep(.018,.056,abs(local.x-.5));
 let sash=1.-smoothstep(.018,.077,abs(local.y-.638));
 let vista=step(select(.09,.171,red),edge.x)*select(band,step(.47,local.y)*step(local.y,.817),clerestory);
 let frame=max(sash,split)*select(.82,.54,office||signal);
 let lightLevel=select(.004,.222,lit)*select(1.,1.56,style==143.||style==139.);
 let shade=(1.-.47*step(.47,room)*step(.54,local.y)*step(.42,fract(local.y*18.)));
 let tinted=mix(luminous,vec3<f32>(.84,.646,.427),step(.81,room)*.67);
 let rooms=(glass+tinted*lightLevel*shade*(.38+local.y*.85))*(1.-.91*frame);
 var panel=mix(body,rooms,vista);
 if(style==136.||style==132.||style==137.){
  let grill=step(.59,fract(local.y*9.));
  panel=body*(.47+.53*grill)+luminous*step(.811,uv.y)*.085;
 }else if(style==130.){
  panel=body*(.59+.36*step(.32,fract(cells.x*5.)))+agedBrass()*.051*step(.7,uv.y);
 }else if(style==144.||style==140.){
  panel=body+step(.38,fract(uv.x*3.))*luminous*.41+step(.928,uv.y)*vec3<f32>(1.43,.064,.038);
 }else if(office||signal){
  let stepped=step(.59+floor(edge.x*8.)*.078,local.y);
  let pin=1.-smoothstep(.032,.087,abs(local.x-.5));
  let glow=select(.075,.48,style==143.||style==139.);
  panel=mix(panel,body+agedBrass()*.224,rib)+luminous*glow*pin*stepped;
 }
 let beacon=style==140.||style==143.||style==144.;
 let average=body*.78+luminous*select(.018,.134,beacon);
 let reveal=select(.036,.27,beacon||style==139.);
 let joint=1.-smoothstep(.013,.047,abs(local.y-.204));
 let returnEdge=1.-smoothstep(.016,.078,margin.x);
 let jamb=mix(vec3<f32>(.072,.092,.126),agedBrass()*.43,select(.12,.85,office));
 let surround=mix(panel,jamb,.70*returnEdge);
 let sill=mix(surround,jamb,joint*.72);
 let wall=mix(panel,sill,select(.94,.0,clay||style==137.||beacon));
 let finish=mix(average,wall,detail)*shadow;
 let circuit=step(.14,local.x)*step(local.x,.91);
 let key=select(.39,1.,address>.68||beacon);
 let seamLight=select(ledge*reveal*key*(.51+.49*circuit),0.,clay);
 let shoulder=step(.86,local.y)*step(local.y,.963)*step(.11,local.x)*step(local.x,.89);
 let dentil=select(.0,.074,office||red)*shoulder;
 return finish+(luminous*seamLight+agedBrass()*dentil)*fine;
}

// All close interiors share a single mipmapped texture with facade relief.
// A half-texel guard at the coarser mip stops neighbouring signs bleeding in.
fn tenantInterior(atlas:texture_2d<f32>,s:sampler,id:f32,uv:vec2<f32>,width:vec2<f32>)->vec3<f32>{
 let size=vec2<f32>(64.,32.);
 let origin=vec2<f32>(id%8.,floor(id*.125)+4.)*size;
 let pixel=max(width.x*64.,width.y*32.);
 let lod=clamp(log2(max(1.,pixel)),0.,4.);
 let edge=vec2<f32>(exp2(ceil(lod))*.5);
 let q=vec2<f32>(uv.x,1.-uv.y)*size;
 let p=mix(floor(q)+.5,q,smoothstep(.44,1.12,pixel));
 let texel=origin+clamp(p,edge,size-edge);
 let room=textureSampleLevel(atlas,s,texel/vec2<f32>(512.,256.),lod);
 return room.rgb*room.rgb*(.88+1.48*room.a);
}

fn shopCase(atlas:texture_2d<f32>,s:sampler,style:f32,code:f32,uv:vec2<f32>,fw:vec2<f32>,
            n:vec3<f32>,eye:vec3<f32>,light:vec3<f32>)->vec3<f32>{
 let key=round(code);
 let panes=floor(key/128.);
 let variant=key%128.;
 let frame=vec3<f32>(.057,.065,.086)*(.38+light);
 if(style>168.5){return frame*(1.+.34*n.y);}
 let kind=round(style)-159.;
 let food=kind<.5;
 let domestic=kind>7.5;
 let business=kind<2.5;
 let occupancy=fract(variant*.381966);
 let detail=1.-smoothstep(.049,.21,max(fw.x,fw.y));
 let sight=vec2<f32>(eye.x*n.z-eye.z*n.x,eye.y);
 let p=(uv-.5)*vec2<f32>(.84,.78)+.5-sight*vec2<f32>(.067,.09)*detail;
 let image=vec2<f32>(select(p.x,1.-p.x,variant%4.>1.5),p.y);
 let interior=tenantInterior(atlas,s,kind*3.+variant%3.,image,fw);
 let gain=select(select(.44,.87,business),.21,domestic)*(.81+.38*occupancy);
 let hue=mix(vec3<f32>(1.,.82,.75),vec3<f32>(.78,.95,1.1),occupancy);
 let border=min(uv,vec2<f32>(1.)-uv);
 let reveal=min(border.x*panes,border.y);
 let recess=.47+.53*smoothstep(.034,.19,reveal);
 let glass=interior*hue*gain*mix(1.,recess,detail);
 let glint=1.-smoothstep(.027,.115,abs(uv.x-.21*uv.y+.08*sight.x-.41));
 let sheen=vec3<f32>(.037,.087,.175)*(.18+.55*glint+.32*(1.-abs(dot(eye,n))));
 let trim=select(frame,vec3<f32>(.109,.048,.038),food||domestic);
 let post=abs(fract(uv.x*panes+.5)-.5);
 let rail=abs(uv.y-select(.79,.72,food));
 let aa=clamp(max(fw.x*panes,fw.y)*.58,.004,.049);
 let jamb=1.-smoothstep(.021-aa,.021+aa,min(post,rail));
 let outer=1.-smoothstep(.062-aa,.062+aa,reveal);
 let sill=1.-smoothstep(.012,.026+aa,abs(uv.y-.056));
 let brass=select(vec3<f32>(.105,.161,.209),vec3<f32>(.44,.218,.077),food||kind==4.||domestic);
 let seam=1.-smoothstep(.004,.013+aa,abs(rail-.025));
 let window=mix(glass+sheen,trim,max(outer,jamb)*detail);
 return window+brass*detail*(sill+.46*seam);
}

// The last 128x32 texels encode the gallery registry from terrace_apartments.py.
fn terraceRecord(atlas:texture_2d<f32>,index:i32)->vec4<f32>{
 let p=vec2<i32>(384+index%128,224+index/128);
 return round(textureLoad(atlas,p,0)*255.);
}

fn galleryRoom(atlas:texture_2d<f32>,s:sampler,tag:f32,wp:vec3<f32>,n:vec3<f32>,eye:vec3<f32>,
               lit:bool,original:vec3<f32>,footprint:f32)->vec3<f32>{
 let seed=i32(round(tag))-100000;
 let id=terraceRecord(atlas,seed%339);
 if(seed!=i32(id.r+id.g*256.)){return original;}
 let row=339+i32(id.b)*10;
 let heights=terraceRecord(atlas,row).xyz*.4;
 if(wp.y<heights.x){return original;}
 let tier=select(select(0,1,wp.y>heights.y),2,wp.y>heights.z);
 let i=row+1+tier*3;
 let center=terraceRecord(atlas,i);
 let grid=terraceRecord(atlas,i+1);
 let levels=terraceRecord(atlas,i+2);
 let offset=wp.xz-((center.xz+center.yw*256.)/16.-2048.);
 let angle=id.w*(6.2831853/255.);
 let side=abs(dot(n.xz,vec2<f32>(cos(angle),sin(angle))))>.7;
 let pitch=select(grid.r,grid.g,side)*.02;
 let across=dot(offset,vec2<f32>(n.z,-n.x))/max(pitch,.01)+.5*select(grid.b,grid.a,side);
 let floorId=(wp.y-(levels.r+levels.g*256.)/128.)*4096./max(1.,levels.b+levels.a*256.);
 let key=cityNoise(floor(vec2<f32>(across,floorId))+vec2<f32>(id.b,17.));
 let uv=vec2<f32>(fract(across),clamp((fract(floorId)-.19)*1.5,.04,.97));
 let sight=vec2<f32>(eye.x*n.z-eye.z*n.x,eye.y);
 let room=tenantInterior(atlas,s,24.+min(5.,floor(key*6.)),uv-sight*.078,vec2<f32>(footprint)*vec2<f32>(.29,.52));
 let interior=select(vec3<f32>(.081,.124,.195),vec3<f32>(.63,.57,.48),lit);
 let reflection=1.-smoothstep(.02,.12,abs(uv.x-.28*uv.y-.31));
 let sky=vec3<f32>(.028,.057,.119)*(.42+reflection*.68+.43*uv.y);
 return original*select(.56,.32,lit)+room*interior*(.83+.33*key)+sky;
}
