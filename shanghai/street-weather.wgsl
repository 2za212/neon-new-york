#define_import_path shanghai::street_weather
#import shanghai::city_night::{cityNoise,cityLightUv,decodeCitySpill}
#import shanghai::haipai::{agedBrass,jadeLight}

// The sky field stores metres of projected shadow, local height, street
// enclosure and fixture cores. Offset wall receivers away from their own roof.
fn skyAccess(p:vec3<f32>,n:vec3<f32>,sun:vec3<f32>,depth:f32,shelter:texture_2d<f32>,samp:sampler)->vec3<f32>{
 let point=p.xz+n.xz*1.33;
 let field=textureSampleLevel(shelter,samp,cityLightUv(point),0.);
 let projected=field.r*255.;
 let height=field.g*255.;
 let penumbra=1.33+min(depth*.007,2.4);
 let lit=smoothstep(-penumbra,penumbra,p.y+1.-projected);
 let key=max(0.,dot(n,sun));
 let tight=field.b*(1.-smoothstep(1.,43.,p.y));
 let open=1.-tight;
 let contact=smoothstep(1.,6.5,height-p.y)*(1.-smoothstep(1.4,22.,p.y));
 let pool=vec3<f32>(.53,.63,.81)+vec3<f32>(.43,.32,.19)*open;
 let outcrop=(.25+.75*max(0.,n.y))*open;
 let blue=vec3<f32>(.73,.93,1.23)*(.19+key*.38+outcrop*.22);
 // On the decks preserve the broad shadow cast by the next tower.
 // At street level the sky opening is also occluded by nearby walls.
 let factor=pool*(.65+.16*open)+lit*blue*1.41;
 let facing=clamp(n.y,0.,1.)*smoothstep(4.,11.,p.y);
 let rim=vec3<f32>(.13,.17,.24)*lit*facing;
 return mix((factor+rim)*(1.-.39*contact),vec3<f32>(.79,.84,.98),smoothstep(305.,857.,depth));
}

// Water settles in shallow depressions shared by asphalt and pavement.
// Skewed lattice coordinates break up the paving grid and repeating bands.
fn rainBasins(p:vec2<f32>)->f32 {
 let a=vec2<f32>(.41*p.x+.17*p.y,-.21*p.x+.58*p.y);
 let i=floor(a);
 let f=fract(a);
 let w=f*f*(3.-2.*f);
 let u=mix(cityNoise(i),cityNoise(i+vec2<f32>(1.,0.)),w.x);
 let v=mix(cityNoise(i+vec2<f32>(0.,1.)),cityNoise(i+vec2<f32>(1.)),w.x);
 return mix(u,v,w.y);
}

// Traffic paint and utility cuts use the original curved road strip's
// distance along the road and signed transverse offset. Width is in metres.
fn roadway(ink:vec3<f32>,g:vec2<f32>,width:f32,aa:f32)->vec3<f32>{
 let y=abs(g.y);
 let fromEdge=.5*width-y;
 let small=1.-smoothstep(.055,.30,aa);
 let cell=cityNoise(floor(g*vec2<f32>(11.,15.)));
 let old=cityNoise(floor(g*vec2<f32>(1.41,2.47)));
 let fine=mix(.71,smoothstep(.16,.56,cell*.57+old*.68),small);
 let side=1.-smoothstep(.05,.084+aa,abs(fromEdge-.397));
 let center=1.-smoothstep(.029,.064+min(.065,aa*.46),abs(y-.186));
 let seam=1.-smoothstep(.016,.049+aa,y);
 let dashed=1.-step(.54,fract((g.x+.18)/5.76));
 let wide=step(8.3,width);
 let lane=mix(dashed*seam*1.1,center,wide);
 let white=vec3<f32>(.234,.262,.257);
 let yellow=vec3<f32>(.301,.131,.028);
 let shoulder=smoothstep(.035,.54,fromEdge);
 let tar=ink*(.66+.34*shoulder)*(1.+.12*(old-.5)*small);
 let paint=mix(white,yellow,wide)*lane+white*side*.76;
 let drainCoord=fract((g.x+.45)/8.5)*8.5;
 let drain=step(drainCoord,.84)*step(.04,fromEdge)*step(fromEdge,.295);
 let slit=step(.356,fract(drainCoord*11.))*step(.083,fromEdge)*step(fromEdge,.253);
 let metal=mix(vec3<f32>(.059,.091,.11),vec3<f32>(.005,.009,.021),slit);
 var marked=tar+paint*fine*(1.-smoothstep(.20,1.10,aa));
 // Flush, paired ceramic reflectors on the outside of the lane.
 let distance=abs(fract((g.x+.16)/5.76+.5)-.5)*5.76;
 let blur=min(.145,aa*.55);
 let stud=(1.-smoothstep(.106,.161+blur,distance))*(1.-smoothstep(.055,.085+blur,abs(fromEdge-.644)));
 let reflect=select(vec3<f32>(.11,.59,.82),vec3<f32>(.96,.38,.058),g.y<0.);
 marked+=reflect*stud*(1.-smoothstep(.071,.44,aa))*.74;
 // Flush cast-iron covers in the maintenance lane. Twelve-sided rims and
 // a transverse hatch sit between the wheel tracks, clear of the paint.
 let centre=vec2<f32>((fract((g.x-627.25)/28.8+.5)-.5)*28.8,g.y-width*.226);
 if(aa<.096&&abs(centre.x)<.57&&abs(centre.y)<.57){
  let m=abs(centre);
  let radius=max(max(m.x,m.y),max(m.x*.866+m.y*.5,m.y*.866+m.x*.5));
  let groove=1.-smoothstep(.004,.011+aa,abs(radius-.347));
  let border=1.-smoothstep(.008,.022+aa,abs(radius-.391));
  let diamond=fract(vec2<f32>(centre.x+centre.y,centre.x-centre.y)*10.);
  let pattern=step(.75,max(diamond.x,diamond.y));
  let grip=step(.182,m.x)*step(m.x,.247)*step(m.y,.037);
  let lid=vec3<f32>(.029,.043,.066)*(.62+.63*pattern)+.19*agedBrass()*border;
  let cover=lid*(1.-.87*max(groove,grip));
  marked=mix(marked,cover,(1.-smoothstep(.426,.445+aa,radius))*(1.-smoothstep(.043,.096,aa)));
 }
 return mix(marked,metal,drain*small);
}

// Low glazed tile, standing granite kerb and access panels. The wide walks
// carry a ribbed guide strip continuous through each bend, even at tile seams.
fn promenade(ink:vec3<f32>,g:vec2<f32>,width:f32,aa:f32)->vec3<f32>{
 let near=1.-smoothstep(.065,.34,aa);
 let along=fract(g.x*1.66667);
 let margin=width*.5-abs(g.y);
 let kerb=1.-smoothstep(.108,.156,margin);
 let kerbCut=step(.973,along);
 let ribbon=g.y+.5*width-.624;
 let yellow=vec3<f32>(.214,.118,.036);
 let line=1.-smoothstep(.142,.165+aa,abs(ribbon));
 let raised=step(.48,fract((ribbon+.15)*12.5))*step(.067,along)*step(along,.933);
 let bump=step(.58,fract(along*6.))*raised;
 let ribs=select(raised,bump,fract(g.x/12.)<.05);
 let guide=mix(ink*.63+yellow*.71,ink*.77+yellow*1.22,ribs*near);
 let stone=mix(ink,ink*.93+vec3<f32>(.03,.043,.057),kerb)*(1.-.41*kerbCut*kerb);
 return mix(stone,guide,near*line*step(1.36,width));
}

// A light reflected by a horizontal plane at height h is at horizontal
// distance h*cot(theta). Project a short strip of emitter heights instead
// of dragging a uniform coloured smear along one world axis.
fn reflectedMount(p:vec3<f32>,view:vec3<f32>,rough:f32,aa:f32,pulse:f32,
 lamps:texture_2d<f32>,ls:sampler,shelter:texture_2d<f32>,ss:sampler)->vec3<f32>{
 let rise=clamp(view.y,.117,.99);
 let gaze=-view.xz/rise;
 let sidestep=vec2<f32>(-view.z,view.x);
 let ripple=floor(p.xz*vec2<f32>(19.,19.));
 let row=cityNoise(ripple);
 let cut=cityNoise(floor(vec2<f32>(p.x*2.+p.z*.58,p.z*9.-p.x*.4)));
 let small=1.-smoothstep(.032,.137,aa);
 let bias=((row-.5)*.46+(cut-.5)*.64)*small;
 let q=p.xz+gaze*clamp(2.62-p.y,1.5,3.6)+sidestep*bias;
 let uv=cityLightUv(q);
 let spill=decodeCitySpill(textureSampleLevel(lamps,ls,uv,0.),pulse);
 let core=textureSampleLevel(shelter,ss,uv,0.).a;
 let second=textureSampleLevel(shelter,ss,cityLightUv(q+gaze*.85),0.).a;
 let third=textureSampleLevel(shelter,ss,cityLightUv(q-gaze*.76),0.).a;
 let lamp=max(core,.71*max(second,third));
 let lampInk=spill/(.22+max(spill.r,max(spill.g,spill.b)));
 let cold=vec3<f32>(.062,.16,.29);
 let streak=mix(.61,.23+cut*.54+row*.47,small);
 let faded=1.-smoothstep(.29,.92,aa);
 let spec=(.093+.74*(1.-rise)*(1.-rise))*(.77+.46*rough);
 let tint=mix(cold,vec3<f32>(.221,.117,.187),.18+.28*cut);
 return (lampInk*(.142+1.61*lamp)+tint*.16)*spec*faded*streak;
}

fn wornCladding(ink:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,style:f32,aa:f32)->vec3<f32>{
 let u=wp.x*n.z-wp.z*n.x;
 let unit=vec2<f32>(u,wp.y);
 let close=1.-smoothstep(.031,.154,aa);
 let brick=abs(style-84.)<.5||abs(style-7.)<.5;
 let metal=abs(style-85.)<.5;
 let pitch=select(vec2<f32>(.78,.38),vec2<f32>(.42,.20),brick);
 var g=unit/pitch;
 if(brick){g.x+=.5*(floor(g.y)%2.);}
 let tile=fract(g);
 let chip=cityNoise(floor(unit*24.));
 let grain=cityNoise(floor(g));
 let top=1.-smoothstep(.018,.093+aa,1.-tile.y);
 let bottom=1.-smoothstep(.018,.073+aa,tile.y);
 let pit=step(.956,chip)*step(.4,grain);
 let face=ink*(.925+.15*grain+.117*(chip-.5)-.26*pit-.27*bottom);
 let ridge=top*vec3<f32>(.014,.018,.021);
 let joint=abs(fract(u/.52)-.5);
 let lip=1.-smoothstep(.021,.109,joint);
 let corrugated=ink*(.83+.27*smoothstep(.09,.31,joint))+vec3<f32>(.009,.021,.03)*lip;
 return mix(ink,select(face+ridge,corrugated,metal),close);
}
