#define_import_path shanghai_transferred::surface
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput, surfaceEmissionOnly}
#import forgeax_material::parameters::{material, mainTexture, mainTexture_sampler, detailTexture, detailTexture_sampler}

fn hash2(p:vec2<f32>)->f32{return fract(sin(dot(p,vec2<f32>(127.1,311.7)))*43758.5453);}
fn noise2(p:vec2<f32>)->f32{let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2<f32>(1.,0.)),u.x),mix(hash2(i+vec2<f32>(0.,1.)),hash2(i+vec2<f32>(1.)),u.x),u.y);}
// Instance kinds can diverge within a fragment quad. Use an authored feather
// width here so no derivative is evaluated inside per-instance control flow.
fn band(d:f32,w:f32)->f32{return 1.-smoothstep(w,w+max(.002,abs(w)*.12),abs(d));}
fn fogNoise(p:vec2<f32>)->f32{return .54*noise2(p)+.28*noise2(p*2.09+8.)+.13*noise2(p*4.13+17.)+.05*noise2(p*8.23);}
// Original jade projection noise, shared by the robe, its filaments and the
// individually seeded cloud banks. The rotation keeps the layers from tiling.
fn jadeHash(p:vec2<f32>)->f32{
 var a=fract(p.xyx*vec3<f32>(.1031,.11369,.13787));
 a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);
}
fn jadeNoise(p:vec2<f32>)->f32{
 let i=floor(p);let a=fract(p);let u=a*a*(3.-2.*a);
 return mix(mix(jadeHash(i),jadeHash(i+vec2<f32>(1.,0.)),u.x),
  mix(jadeHash(i+vec2<f32>(0.,1.)),jadeHash(i+1.),u.x),u.y);
}
fn jadeMist(p:vec2<f32>)->f32{
 let h=vec2<f32>(.8*p.x+.6*p.y,-.6*p.x+.8*p.y)*2.08+1.7;
 return .56*jadeNoise(p)+.29*jadeNoise(h)+.15*jadeNoise(h*2.05+3.4);
}
// Layered thunderheads, with the break in the cloud deck offset from the face.
fn islandHeavens(ray:vec3<f32>, t:f32, pressure:f32, flash:f32)->vec3<f32>{
 let d=normalize(ray);
 let az=atan2(d.x,-d.z+.00001);
 let screen=vec2<f32>(az,d.y);
 let drift=vec2<f32>(t*.011,0.);
 let uv=screen*vec2<f32>(3.5,6.3);
 let wind=jadeMist(uv+drift);
 let folds=jadeMist(uv*2.6+wind*1.81+drift*1.3);
 let fine=jadeMist(uv*7.9+folds*1.75+drift*2.04);
 let w=.53*wind+.32*folds+.15*fine;
 let horizon=d.y+(w-.5)*.28;
 let glow=exp(-abs(horizon-.094)*3.1);
 let haze=vec3<f32>(.31,.435,.55);
 let ink=vec3<f32>(.004,.013,.034);
 let sun=length((screen-vec2<f32>(-.444,.312))*vec2<f32>(.81,1.5));
 let tear=exp(-sun*3.22);
 let seam=horizon-.26+.094*sin(az*4.5)+.09*(fine-.5)+.08*pressure;
 let gap=exp(-abs(seam)*12.);
 let light=vec3<f32>(1.43,.629,.205)*tear;
 var sky=mix(ink,haze,glow*.80);
 let cover=smoothstep(-.055,.092,seam)*smoothstep(.27,.69,w);
 let clouds=(.56*folds+.44*fine)*(.83-.29*pressure);
 sky=mix(sky,ink+vec3<f32>(.084,.143,.201)*clouds*clouds,cover);
 sky+=light*(.11+.42*gap+1.35*gap*gap)*(.7+.56*fine);
 sky+=vec3<f32>(.058,.108,.16)*gap*smoothstep(.24,.65,fine);
 let well=length((screen-vec2<f32>(.23,.61))*vec2<f32>(.84,1.3));
 sky+=vec3<f32>(.31,.61,1.56)*flash*exp(-well*4.)*(.45+2.*fine);
 // Far ridges recede into two distinct depths of atmospheric haze.
 for(var i=0;i<3;i++){
  let j=f32(i);
  let x=az*17.+j*9.32;
  let rough=jadeNoise(vec2<f32>(floor(x*22.)/22.,j*6.));
  let y=.058+.29*jadeNoise(vec2<f32>(x*.33,j*1.3))+.065*rough+.022*jadeNoise(vec2<f32>(floor(x*62.)*.19,j))-.058*j;
  let fog=1.-smoothstep(.0,.15,y-d.y);
  let mountain=mix(vec3<f32>(.028,.058,.10),haze,.22+.49*f32(2-i)*.5);
  sky=mix(sky,mountain*(.65+.25*fog+.12*rough)+light*.09,smoothstep(-.002,.002,y-d.y)*(.7+.1*j));
 }
 return sky+haze*exp(-abs(horizon-.038)*12.)*(.34+.59*folds);
}

// The existing stone mesh supplies world metres and the worn gilt inlay.
// Evaluate the bevel, damp patches and reflected strike in the same space.
fn islandStone(wp:vec3<f32>,view:vec3<f32>,uv:vec2<f32>,t:f32,age:f32)->vec3<f32>{
 let p=wp.xz;
 let feet=material.anchorA.xz;
 let strikeXZ=material.anchorB.xz;
 let pattern=textureSampleLevel(mainTexture,mainTexture_sampler,uv,0.).rgb;
 let gold=smoothstep(.028,.32,pattern.r-pattern.b);
 let noise=jadeMist(p*1.7);
 let grain=jadeNoise(p*vec2<f32>(14.,38.));
 let grit=jadeHash(floor(p*118.));
 let water=jadeMist(p*.59+noise*.65);
 let row=floor(p.y/1.62);
 let box=vec2<f32>(3.24,1.62);
 let grid=(p+vec2<f32>(1.62*row,0.))/box;
 let seed=jadeHash(floor(grid));
 let local=(fract(grid)-.5)*box;
 let bevel=box*.5-abs(local);
 let dist=min(bevel.x,bevel.y)+.027*(grain-.5)+.033*(noise-.5)-.007*grit;
 let joint=smoothstep(.004,.029,dist);
 let edge=1.-smoothstep(.021,.056,dist);
 let cut=select(sign(local.y),sign(local.x),bevel.x<bevel.y);
 let light=clamp(.28+.35*seed+.22*noise+.13*grain+.09*grit+.38*pattern.g,0.,1.);
 let slab=vec3<f32>(.066,.103,.142)*light*light;
 let inscription=vec3<f32>(.332,.181,.049)*(.32+.54*noise+.14*grit);
 var stone=mix(slab,inscription,gold*.89);
 let wet=smoothstep(.34,.62,water+.07*grain);
 let v=normalize(view);
 let grazing=pow(1.-clamp(v.y,0.,1.),3.);
 let flicker=.025*(grain-.5)+.044*(noise-.5)+.014*(grit-.5);
 let reflection=exp(-abs(v.x-.43+flicker*6.)*6.)*grazing;
 stone+=vec3<f32>(.48,.267,.112)*reflection*(.11+.77*wet);
 stone+=vec3<f32>(.124,.222,.274)*wet*grazing*(.39+noise*.57+.28*material.p2.w);
 stone+=vec3<f32>(.14,.32,.26)*material.p2.x*exp(-abs(v.x)*5.)*(.08+wet);
 let dp=p-feet;
 let radius=length(dp);
 let who=material.p2.z;
 let blade=material.p2.y;
 let tint=select(vec3<f32>(.06,.65,1.),vec3<f32>(1.52,.26,.032),blade<0.);
 stone+=tint*abs(blade)*exp(-radius*.81)*(.42+wet*.69);
 if(who>.5&&age<1.){
  let r=distance(p,strikeXZ);
  let decay=exp(-age*5.6);
  let spec=normalize(vec3<f32>(strikeXZ.x-p.x,1.98,strikeXZ.y-p.y)+vec3<f32>(.001,0.,.001));
  let reflected=length(v.xz+spec.xz+flicker*2.);
  if(who>1.5){
   let bolt=vec3<f32>(.115,.43,1.36);
   let ripple=exp(-abs(r-9.*sqrt(age)+.38*noise)*5.);
   let gleam=exp(-reflected*9.)*wet;
   let spark=exp(-r*.61)*(.34+grain+wet)+gleam*1.23;
   stone+=bolt*decay*(3.91*spark+.59*ripple);
   stone+=vec3<f32>(.71,.86,1.)*decay*(8.*exp(-r*2.4)+gleam*3.);
   stone+=bolt*(1.-joint)*exp(-r*.44)*exp(-age*3.4)*3.;
  }else{
   let axis=strikeXZ-feet;
   let k=clamp(dot(dp,axis)/max(.1,dot(axis,axis)),0.,1.);
   let side=distance(p,mix(feet,strikeXZ,k));
   let frost=1.-smoothstep(.33,1.41,side+.39*noise);
   let life=(1.-smoothstep(.20,.67,age+.21*(1.-k)))*smoothstep(.0,.12,k);
   stone+=vec3<f32>(.22,.68,.93)*life*frost*(.32+.61*grain+.36*grit);
  }
 }
 stone*=mix(.12,1.+edge*(.22+.64*cut),joint);
 let shadow=length(vec2<f32>(dp.x+.27*dp.y,dp.y*.48));
 stone*=1.-exp(-shadow*shadow*5.)*.70*(1.-smoothstep(.01,1.,material.anchorA.y));
 return mix(vec3<f32>(.012,.024,.042)*(.65+.65*noise),stone,smoothstep(-.24,0.,wp.y));
}
fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let uv=input.uv0;let q=uv*2.-1.;let rad=length(q);let ang=atan2(q.y,q.x+.00001);
 let tm=material.p0.x;let phase=material.p0.y;let opacity=material.p0.z;let subtype=material.p0.w;
 let mode=material.mode;var color=material.tint.rgb;var alpha=opacity;
 let other=material.other.rgb;let hot=material.highlight.rgb;
 if(mode<.5){alpha*=input.vertexColor.a;}
 else if(mode<1.5){
  let kind=input.uv1.x;let age=input.uv1.y;let progress=input.vertexColor.r;let radius=max(.01,input.vertexColor.g);
  let p=uv;let r=length(p);let a=atan2(p.y,p.x+.00001);let inset=(1.-r)*radius;let rim=band(inset-.045,.035);
  var ink=0.;var base=vec3<f32>(.082,.17,.009);var light=vec3<f32>(.53,.82,.095);
  if(kind<.5){let metres=p*radius;let swirls=sin(metres.x*6.+.9*sin(metres.y*7.+age))+.7*sin(metres.y*5.-age*.8)+.5*sin((metres.x+metres.y)*10.+age*.55);let film=smoothstep(.55,1.1,swirls);let lace=band(swirls-.70,.085)*smoothstep(.06,.2,inset);ink=max(rim*.94,max(film*.31,lace*.56)*(1.-.45*progress));alpha=.25+.12*film+.48*ink;}
  else if(kind<1.5){let pulse=band(fract(r-age*.18)-.58,.022)*smoothstep(.16,.36,r);let notches=step(.52,cos(a*24.))*band(inset-.19,.075);base=vec3<f32>(.015,.13,.12);light=vec3<f32>(.17,.77,.68);ink=max(rim,max(pulse*.44,notches*.72));alpha=.10+.60*ink;}
  else if(kind<2.5){let spoke=abs(fract(a*1.27324+.07*sin(r*11.))-.5)*radius*r;let circuit=band(spoke,.025)*smoothstep(.18,.46,r);base=vec3<f32>(.035,.072,.14);light=vec3<f32>(.38,.79,1.);ink=max(rim,circuit*(.36+.53*smoothstep(.45,1.,progress)));alpha=.14+.62*ink;}
  else{let closing=band((r-(1.-progress))*radius,.045);let ticks=step(.76,cos(a*32.))*band(inset-.17,.085);base=mix(vec3<f32>(.22,.048,.012),vec3<f32>(.40,.035,.008),progress);light=mix(vec3<f32>(1.,.47,.065),vec3<f32>(1.,.75,.37),progress);ink=max(rim,max(closing*.75,ticks*.72));alpha=.15+.13*progress+.52*ink;}
  color=mix(base,light,ink);if(r>1.){discard;}
 }
 else if(mode<2.5){
  let p=uv;let radius=material.p1.x;let width=material.p1.y;let inner=material.p1.z;let angle=material.p1.w;let shape=material.p2.w;
  let r=length(p);let theta=atan2(p.x,p.y+.00001);var inset=radius-r;
  if(shape>1.5){inset=min(width-abs(p.x),min(p.y,radius-p.y));}else if(shape>.5&&angle<3.1415){inset=min(inset,p.y*sin(angle)-abs(p.x)*cos(angle));}
  if(inner>0.){inset=min(inset,r-inner);}if(inset<0.){discard;}
  let edge=band(inset-.035,.035);let progress=material.p2.x;let activated=material.p2.y;
  let filling=step(r,radius*progress);let advance=band(r-radius*progress,.035);let chevron=band(abs(p.x)-abs(fract(p.y*.75-tm*.35)-.5)*.35,.035);
  let ticks=step(.72,cos(theta*(20.+material.p2.z*2.)))*band(inset-.15,.07);
  color=mix(color,hot,max(edge,activated*.5));alpha=(.055+.06*filling+.55*edge+.24*advance+.25*ticks+select(0.,.15*chevron,shape>1.5))*opacity;
 }
 else if(mode<3.5){
  if(subtype>.5){let front=abs(dot(normalize(input.viewDirectionWS),normalize(input.vertexNormalWS)));color=mix(input.vertexColor.rgb,vec3<f32>(.66,1.10,2.28),.064*(1.-material.p3.x));alpha=input.vertexColor.a*mix(.40+.60*front,pow(front,2.6)*.255,material.p3.x);}
  else{let edge=pow(max(0.,1.-abs(q.y)),1.5);alpha*=edge*input.vertexColor.a;color*=input.vertexColor.rgb;}
 }
 else if(mode<4.5){
  let fire=subtype>.5;let back=uv.y;let u=uv.x;let stroke=select(u,u*material.waveA.y,material.waveA.x>.5);
  let flow=back*select(7.5,8.,fire)-tm*select(12.,15.,fire)+stroke*select(5.,7.5,fire);
  let crest=pow(.5+.5*cos(stroke*select(22.,38.,fire)+1.7*sin(stroke*9.)+.56*sin(flow)),2.);
  let leading=1.-smoothstep(.11,.28,back);let hem=1.-smoothstep(.72,1.,back);
  var light=leading;var a=.9-back*.6;
  if(fire){let heat=smoothstep(.42,.90,crest+.25*(.5+.5*sin(flow))-.35*back);let filament=smoothstep(.58,.99,sin(59.*u+1.6*sin(flow+8.*u)));light=max(light,.52*heat+.41*filament*crest);a=.95-back*(.61-.28*heat);}
  else{let ripple=flow*2.+1.4*sin(19.*u+back*1.5)+.52*sin(38.*u);let foam=smoothstep(.88,.99,cos(ripple));let glint=smoothstep(.74,.99,sin(47.*u+1.25*sin(17.*u)+1.1*sin(flow+5.*u)));light=max(light,min(.92,.79*foam+.60*glint));a=mix(.90,.18+.22*crest+.22*glint+.19*foam,smoothstep(.22,.85,back));}
  color=mix(mix(color,other,smoothstep(.2,.91,back)),hot,light);
  let remaining=input.vertexColor.b;let ahead=input.vertexColor.r;let side=abs(input.vertexColor.g);
  let clearBody=max(smoothstep(0.,.18,ahead),smoothstep(material.waveB.w,material.waveB.w+.26,side));
  alpha=hem*a*opacity*smoothstep(0.,.62,remaining)*select(1.,clearBody,material.waveA.x>.5&&material.waveB.w>0.);
 }
 else if(mode<5.5){let st=material.uvTransform.xy+uv*material.uvTransform.zw;let mask=textureSampleLevel(mainTexture,mainTexture_sampler,st,0.).r;let flow=textureSampleLevel(detailTexture,detailTexture_sampler,st-vec2<f32>(phase*.5,0.),0.).r;alpha*=mask*select(.42*mix(.45,1.,flow),.75*input.vertexColor.a,subtype>.5);}
 else if(mode<6.5){
  let p=uv*vec2<f32>(9.,5.)+vec2<f32>(tm*.22,tm*.06);
  let bank=.65*noise2(p)+.25*noise2(p*2.23+tm*.3)+.1*noise2(p*4.32);
  let edge=clamp(length((uv-vec2<f32>(.5,.49))*vec2<f32>(1.5,1.)),0.,1.);
  alpha=clamp(opacity+(1.-opacity)*opacity*(edge+.3*bank),0.,1.);
  color=mix(vec3<f32>(.69,.75,.76),vec3<f32>(.92,.94,.925),bank);
 }
 else if(mode<7.5){let p=uv*vec2<f32>(6.8,3.7)+vec2<f32>(material.p3.w,tm*-.18);let n=fogNoise(p+vec2<f32>(.65*noise2(p*.64+tm*.11),.38*noise2(p.yx+material.p3.w)));let side=abs(q.x);let bank=(1.-smoothstep(.32,1.,side))*(1.-smoothstep(.23,.98,uv.y+.36*(.5-n)));let body=(1.-smoothstep(.7,1.,side))*(1.-smoothstep(.60,1.,uv.y));let veil=material.p3.z;let silver=clamp(n*.94+pow(max(0.,1.-side),3.)*.29,0.,1.);color=mix(mix(vec3<f32>(.0018,.0022,.0045),vec3<f32>(.036,.043,.062),n*n*n),mix(vec3<f32>(.25,.33,.37),vec3<f32>(.71,.76,.79),silver),material.p3.y);let distance=input.uv1.x;let haze=smoothstep(18.,46.,distance);let eye=smoothstep(1.2,5.8,distance)*smoothstep(.55,2.7,input.uv1.y);alpha=min(.985,alpha*mix(bank*smoothstep(.19,.76,n),body*(.89+.1*n),veil))*eye*smoothstep(.015,.18,uv.y)*smoothstep(-.09,.57,input.positionWS.y+(n-.5)*.27)*(1.-.79*haze);color=mix(color,material.tint.rgb,.72*haze);}
 else if(mode<8.5){let s=q.x;alpha*=exp(-s*s*7.)*(1.-smoothstep(.64,1.,abs(s)))*smoothstep(0.,.22,uv.y)*(1.-smoothstep(.88,1.,uv.y));}
 else if(mode<9.5){let v=normalize(input.viewDirectionWS);let haze=pow(max(0.,1.-abs(v.y)),2.);let clouds=fogNoise(v.xz*4.+vec2<f32>(tm*.004,0.));color=mix(other,color,clamp(v.y*.6+.45,0.,1.))+hot*haze*(.10+.13*clouds);alpha=1.;}
 else if(mode<10.5){let p=input.positionWS.xz;let n=noise2(p*.8+vec2<f32>(tm*.16,-tm*.11));let fissure=exp(-abs(sin(p.x*.62+p.y*.74+n*4.))*7.);color=mix(vec3<f32>(.19,.009,.004),vec3<f32>(2.4,.56,.015),fissure*.8+n*.25);alpha=1.;}
 else if(mode<11.5){let r=rad;let fill=material.p3.x;let locked=material.p3.y;let rim=band(r-.978,.012);let inward=band(r-mix(.91,.15,fill),.02)*(.4+.4*fill);let divs=step(.74,cos(ang*mix(6.,10.,material.p3.z)+tm*.8))*smoothstep(.76,.85,r)*(1.-smoothstep(.88,.92,r));color=mix(vec3<f32>(.94,.39,.115),vec3<f32>(1.,.86,.48),max(rim,locked*.66));alpha=clamp(.1+.1*fill+.9*rim+.55*divs+inward+locked*.12,0.,1.)*opacity;if(r>1.){discard;}}
 else if(mode<12.5){let grain=hash2(floor(q*96.));let engraving=pow(max(0.,cos(q.y*26.+q.x*12.+2.8*sin(q.x*6.))),13.);color=mix(vec3<f32>(.009,.015,.017),vec3<f32>(.07,.094,.083),grain*.5+engraving*.45);alpha=opacity*smoothstep(0.,.1,phase)*(1.-smoothstep(material.p1.x*.42,material.p1.x,phase))*(.82+.13*grain);}
 else if(mode<13.5){let d=length(q);alpha*=(1.-smoothstep(.2,1.,d))*input.vertexColor.r;color=mix(hot,color,smoothstep(0.,.65,d));}
 else if(mode<14.5){let fibre=sin(uv.x*31.+uv.y*4.-tm*2.);let scan=exp(-abs(uv.y-fract(tm*.12))*45.);alpha*=smoothstep(.05,.45,abs(fibre))*(.18+.50*scan)*sin(uv.y*3.14159265);color=mix(color,hot,scan);}
 else if(mode<15.5){let drift=q.y-.25*sin(q.x*3.7+tm*.5);let ribs=.58+.42*sin(q.x*47.+sin(q.x*13.-tm*.6)*2.);let ink=exp(-abs(drift)*4.)*(.28+.72*ribs);color=mix(color,hot,.3*ink);alpha*=ink*(1.-smoothstep(.8,1.,abs(q.x)));}
 else if(mode<16.5){let u=1.-uv.y;let a=uv.x*6.2831853;let view=abs(dot(normalize(input.viewDirectionWS),normalize(input.vertexNormalWS)));let rim=pow(1.-view,2.25);let grain=noise2(input.positionWS.xz*9.+vec2<f32>(0.,tm*3.));let ray=pow(.5+.5*cos(a*2.+u*19.-tm*20.),7.);let thin=pow(.5+.5*sin(a*3.-u*31.+tm*18.),13.);let veins=ray*(.32+.68*grain)+thin*.43;color=mix(color,hot,clamp(.24*rim+veins*.84,0.,1.));alpha*=smoothstep(0.,.09,u)*(1.-smoothstep(.79,1.,u))*(.12+.32*view+.36*veins);}
 else if(mode<17.5){let pos=input.positionWS;let n=fogNoise(pos.xz*.10+vec2<f32>(tm*.05,0.));let stripes=pow(max(0.,cos(pos.y*.9+pos.x*.28+6.*n-tm*1.65)),13.);let rim=pow(1.-abs(dot(normalize(input.viewDirectionWS),normalize(input.vertexNormalWS))),2.);color=mix(other,color,n)+hot*(stripes*.6+rim*.5);alpha*=clamp(.13+.36*n+.35*stripes+.22*rim,0.,.94);}
 else if(mode<18.5){let core=exp(-23.*rad);let wide=exp(-9.2*rad);let prong=exp(-27.*abs(q.x+q.y)*.707-6.6*abs(q.y-q.x)*.707)+exp(-27.*abs(q.y-q.x)*.707-6.6*abs(q.x+q.y)*.707);color*=1.08+2.35*core;alpha*=(core*.97+wide*.46+prong*.32)*(1.-smoothstep(.75,.99,rad));}
 else if(mode<19.5){let n=fogNoise(q*4.+vec2<f32>(tm*.18,-tm*.3));let lines=pow(max(0.,cos(22.*q.y+8.*q.x+6.*n-tm*1.65)),13.);let centre=length(q-vec2<f32>(.01,-.15));let vortex=exp(-abs(sin(centre*27.+ang*2.-tm*2.))*8.)*(1.-smoothstep(.1,.42,centre));color=mix(other,color,smoothstep(.3,.76,n))+hot*(lines*.6+vortex*.87);alpha*=clamp(.13+n*.28+lines*.35+vortex*.53,0.,.94);}
 else if(mode<20.5){let n=fogNoise(input.positionWS.xz*.6+vec2<f32>(tm*.18,-tm*.24));let ripple=.5+.5*sin(length(input.positionWS.xz-material.anchorA.xz)*2.1-tm*2.4+n*4.);color=mix(vec3<f32>(.12,.001,.012),vec3<f32>(.62,.012,.095),n)+vec3<f32>(.20,.015,.028)*ripple;alpha*=.65+.25*n;}
 else if(mode<21.5){let ring=band(rad-.9,.015)+band(rad-.77,.016)*smoothstep(.24,.72,cos(ang*8.-tm*.72));let ray=smoothstep(.78,.94,cos(ang*8.-tm*.72))*(1.-smoothstep(.63,.74,rad))*smoothstep(.49,.65,rad);color*=1.1+.3*ring;alpha*=min(1.,ring+ray+.09*(1.-smoothstep(.2,.9,rad)));}
 else if(mode<22.5){
  let wp=input.positionWS;let p=wp-material.anchorA.xyz;let n=normalize(input.vertexNormalWS);let view=normalize(input.viewDirectionWS);
  let s=p.xy+vec2<f32>(.31*p.z,.12*p.z);let vapor=jadeNoise(s*.64+vec2<f32>(.16*tm,-.22*tm));let cut=p.y+2.5*vapor+1.25*sin(p.x*.49+tm*.64);
  if(cut<-.25){discard;}let waist=smoothstep(-.25,8.5,cut);let front=max(length((p-vec3<f32>(0.,13.,2.))*vec3<f32>(.036,.025,.036)),smoothstep(12.,47.,p.y)*.98);
  let edge=smoothstep(.10,1.,phase)-clamp(front,.06,.95)+(vapor-.5)*.15;let reveal=mix(smoothstep(-.06,.07,edge),1.,smoothstep(.91,1.,phase));
  let src=textureSampleLevel(mainTexture,mainTexture_sampler,uv,0.).rgb;let value=pow(clamp(dot(src,vec3<f32>(.23,.68,.09)),.0001,1.),.52);
  let rim=pow(1.-clamp(dot(n,view),0.,1.),2.1);let sideLight=clamp(.46+.52*dot(n,normalize(vec3<f32>(-.48,.78,.65))),0.,1.);let shade=clamp(.66*value+.23*sideLight+.09*vapor,0.,1.);
  let t=tm*.34;var flow=s*vec2<f32>(.145,.102);flow.x+=.76*sin(flow.y*.92-t)+.27*sin(flow.y*2.+t*.7);flow.y-=t;
  let curl=jadeMist(flow);let mass=smoothstep(.31,.76,curl);let sheath=exp(-abs(curl-.60)*26.);let strand=exp(-abs(sin(flow.x*3.8+flow.y*1.7+curl*12.-t))*12.);
  let eyeScale=vec3<f32>(.58,2.6,.91);let eye=min(length((wp-material.waveA.xyz)*eyeScale),length((wp-material.waveB.xyz)*eyeScale));let eyeLight=exp(-eye*eye*1.3)*smoothstep(.15,.8,n.z);
  let h=abs(wp-material.anchorB.xyz);let heart=exp(-dot(h,h)*.31);let f=(wp-(material.waveA.xyz+material.waveB.xyz)*.5)*vec3<f32>(.082,.10,.145);let face=exp(-dot(f,f));
  // Retain the voxel facets. Keep the face in shadow under a moving layer
  // of mist, so the eyes and the heart read before the individual features.
  let veil=smoothstep(.19,.79,face)*(.80+.19*mass);
  let chi=material.p1.x;
  let mantle=vec3<f32>(.002,.014,.021)+vec3<f32>(.022,.124,.109)*shade*shade*(.55+.72*mass);
  let trace=vec3<f32>(.11,.72,.51)*(.099*sheath+.055*strand+.53*rim)*(.39+.52*mass);
  color=mix(mantle+trace,vec3<f32>(.002,.019,.042)+vec3<f32>(.02,.065,.086)*curl,veil);
  let crown=clamp(.7*n.y+.6*abs(n.x)-.13*n.z,0.,1.)*smoothstep(9.,28.,p.y);
  color+=vec3<f32>(.78,.49,.22)*crown*(rim*.46+.062)*(1.-veil);
  color+=vec3<f32>(2.65,1.76,.72)*(eyeLight*(.9+.65*chi)+heart*(.41+.81*chi));
  let grain=jadeHash(floor((s+.43*p.z)*5.6));let glint=smoothstep(.989,1.,grain)*(.22+.78*pow(.5+.5*sin(t*4.7+grain*810.+p.x*.75),4.));
  color+=vec3<f32>(.28,.53,.40)*glint+vec3<f32>(.31,.79,.46)*(1.-smoothstep(.03,.22,abs(edge)))*(1.-smoothstep(.82,1.,phase));
  let wave=exp(-abs(length(h)-23.*(1.-subtype))*1.12)*subtype;
  color+=vec3<f32>(1.46,.584,.131)*(subtype*(sheath*.53+rim*.47+heart*3.)+wave*.68);
  color+=vec3<f32>(.09,.35,.21)*chi*(rim*.33+sheath*.05);
  alpha=reveal*waist*opacity*clamp(.97+.055*mass-.12*rim+.22*face+.22*eyeLight+.14*heart,.78,1.);
  if(alpha<.015){discard;}
 }
 else if(mode<23.5){
  let p=q*vec2<f32>(1.4,1.)-vec2<f32>(0.,.16);let r=length(p);let a=atan2(p.y,p.x+.00001);let t=tm*.13;
  let n=.62*jadeNoise(p*3.3+vec2<f32>(t,-t))+.38*jadeNoise(p*8.9+vec2<f32>(-t,.5*t));
  let ring=.60+.024*sin(a*5.+t)+.015*sin(a*11.-t)+.07*(n-.5);
  let wake=exp(-abs(r-ring)*16.)*(.23+.77*n);
  let rail=exp(-abs(r-ring+.012*sin(19.*a+1.4*t))*185.)*smoothstep(.24,.75,.5+.5*sin(3.*a-1.8*t)+.7*(n-.5));
  let dust=exp(-abs(r-ring-.09)*43.)*n*n*n;let runnel=.22*exp(-abs(r-ring-.08*sin(2.*a+n*5.+t))*32.);
  alpha*=smoothstep(.08,.9,phase)*(wake*.29+rail*.17+dust*.65+.66*runnel+exp(-r*4.)*.15)*(1.-smoothstep(.80,1.,abs(q.y)))*(1.+.27*material.p1.x+.22*subtype);
  color=mix(vec3<f32>(.008,.23,.12),vec3<f32>(.18,.72,.41),rail);
 }
 else if(mode<24.5){
  let n=normalize(input.vertexNormalWS);let v=normalize(input.viewDirectionWS);let d=normalize(input.positionOS);let side=pow(1.-abs(dot(n,v)),1.65);
  let lat=asin(clamp(d.y,0.,1.));let longitude=atan2(d.z,d.x+.00001);let inlay=exp(-abs(sin(longitude*4.))*max(.15,cos(lat))*48.)+exp(-abs(sin(lat*9.))*34.);
  let fade=1.-smoothstep(.47,.96,phase);let pulse=exp(-abs(lat-(1.7-phase*4.))*9.);color=mix(vec3<f32>(.97,.46,.035),vec3<f32>(1.,.92,.49),min(1.,side+inlay+pulse));let crack=abs(sin(longitude*10.+lat*12.+noise2(d.xz*8.)*5.));let damage=exp(-crack*26.)*smoothstep(.21,.49,phase);color=mix(vec3<f32>(.97,.46,.035),vec3<f32>(1.,.92,.49),min(1.,side+inlay+damage+pulse));alpha=fade*min(.96,.09+.54*side+.44*inlay+.5*damage+.42*pulse)*(.86+.14*material.p1.x);
 }
 else if(mode<25.5){let filament=.5+.5*cos(uv.x*37.);color=mix(vec3<f32>(.07,.59,.48),vec3<f32>(.71,1.,.75),filament);alpha=(.60-.37*uv.y)*(.55+.4*filament);}
 else if(mode<26.5){let rim=smoothstep(.33,.70,abs(input.uv1.x));color=mix(vec3<f32>(.03,.001,.009),vec3<f32>(.90,.026,.069),rim);alpha=input.uv1.y*(1.-.25*abs(input.uv1.x));}
 else if(mode<27.5){let h=input.uv1.x;let theta=input.uv1.y;let heat=clamp(1.-h+.2*cos(theta*3.-h*12.+tm*4.),0.,1.);color=mix(vec3<f32>(.035,.70,.42),vec3<f32>(1.,.97,.55),smoothstep(.18,.86,heat));alpha=.58+.34*heat;}
 else if(mode<28.5){let travelling=fract(uv.x*1.7-tm+input.uv1.x*.23);let trail=pow(1.-travelling,2.2);let edge=1.-smoothstep(.25,1.,abs(q.y));let ends=smoothstep(0.,.11,uv.x)*(1.-smoothstep(.93,1.,uv.x));color=mix(vec3<f32>(.055,.52,.37),vec3<f32>(.81,1.,.78),trail*.88+uv.x*.10);alpha=(.23+trail*.77)*edge*ends*(.56+.44*material.p3.x);}
 else if(mode<29.5){
  let ridge=exp(-pow((uv.y-.16)*7.2,2.));let crest=.5+.5*sin(uv.x*100.+tm*3.);
  color=mix(vec3<f32>(.05,.49,.41),vec3<f32>(.80,1.,.81),ridge);
  alpha=material.p1.z*(.09+.36*(1.-uv.y)+ridge*.5)*(.80+.2*crest);
 }
 else if(mode<30.5){let p=uv-.5;let age=material.p1.x;let z=p.y-(p.x*.71+.007*sin(p.x*37.)+.005*sin(p.x*83.));let line=exp(-abs(z)*(141.-min(age,1.)*42.));let broad=exp(-abs(z)*39.)*.31;let branch=exp(-139.*abs(z-.082*sin(p.x*8.1)))*exp(-7.*abs(p.x-.14))*.34;color=mix(vec3<f32>(.48,.063,.075),vec3<f32>(1.82,.67,.24),exp(-age*5.)*line);alpha=(line+broad+branch)*(1.-smoothstep(.380,.493,abs(p.x)))*(1.-smoothstep(.48,1.45,age));}
 else if(mode<31.5){let p=input.positionWS.xz-material.anchorA.xz;let r=length(p);let a=atan2(p.y,p.x+.00001);let wet=smoothstep(.30,.76,noise2(input.positionWS.xz*vec2<f32>(8.,17.)));let m=.43+.57*pow(.5+.5*cos(a*9.+material.p1.x*3.+r*2.),2.);let body=exp(-r*r*.88)*(.15+wet*.51);let ring=exp(-14.*abs(r-material.p1.z))*m*(.30+.7*wet)*smoothstep(.04,.46,material.p1.z);alpha=material.p1.y*(body+ring*.90)*(1.-smoothstep(.37,.5,max(abs(uv.x-.5),abs(uv.y-.5))));}
 else if(mode<32.5){let d=input.positionWS-material.anchorA.xyz;let axis=material.waveA.xyz;let along=dot(d,axis);let width=dot(d,vec3<f32>(-axis.z,0.,axis.x));let slice=width-(.014*sin(along*31.)+.019*sin(along*13.));let core=exp(-abs(slice)*173.);let rough=exp(-abs(slice)*36.)*.68*(.76+.24*sin(along*117.));let spill=exp(-abs(slice)*14.)*.14;color=mix(vec3<f32>(.021,.014,.030),vec3<f32>(.98,.22,.29),(core*.69+rough*.31+spill)*exp(-material.p1.w*6.));alpha=(core+rough+spill)*(1.-smoothstep(.38,1.03,abs(along)))*material.p2.x;}
 else if(mode<33.5){let d=input.positionWS-material.anchorA.xyz;let aim=material.waveA.xyz;let a=dot(d,aim);let side=dot(d,vec3<f32>(-aim.z,0.,aim.x));let pulse=material.p2.y;let dry=noise2(input.positionWS.xz*vec2<f32>(6.,7.));let pulled=exp(-13.*abs(a-(length(material.anchorB.xz-material.anchorA.xz)*.75+max(0.,pulse)*1.8)+.65*side*side));let fluid=(.25+.75*dry)*exp(-side*side*3.8)*pulled*exp(-5.*max(0.,pulse))*smoothstep(-.22,-.11,pulse);let ring=exp(-13.*abs(length(input.positionWS.xz-material.anchorB.xz)-max(0.,pulse)*2.2))*smoothstep(.03,.20,pulse)*exp(-1.9*max(0.,pulse));let glint=smoothstep(.53,.78,noise2(input.positionWS.xz*vec2<f32>(7.,29.)))*exp(-.45*side*side)*smoothstep(-.1,.4,a)*(1.-smoothstep(2.1,3.7,a));color=mix(vec3<f32>(.062,.112,.13),vec3<f32>(.24,.47,.52),fluid)+vec3<f32>(.38,.20,.09)*min(1.,ring);alpha=.23*glint+.72*fluid+.23*ring;}
 else if(mode<34.5){let d=input.positionWS-material.anchorA.xyz;let hit=input.positionWS-material.anchorB.xyz;let x=dot(d,material.waveB.xyz);let z=dot(d,material.waveA.xyz);let body=exp(-x*x*4.6-z*z*1.9);let tight=exp(-x*x*54.-z*z*2.1);let pool=exp(-dot(hit.xz,hit.xz)*1.52);let stone=hash2(floor(input.positionWS.xz*vec2<f32>(7.,14.)));let ripple=.35+.65*pow(.5+.5*sin(input.positionWS.z*117.+input.positionWS.x*22.+stone*2.1),3.);let wet=smoothstep(.19,.78,stone)*ripple*smoothstep(.022,.07,abs(fract(input.positionWS.z)-.5));color=color*(.61+1.46*tight*wet)+vec3<f32>(2.28,.92,.21)*pool*material.p2.w*.64;alpha=((body*.09+tight*wet*.43)*material.p2.z+pool*material.p2.w*(.14+.44*wet))*(1.-smoothstep(.36,.50,max(abs(uv.x-.5),abs(uv.y-.5))));}
 else if(mode<35.5){let facing=abs(dot(normalize(input.viewDirectionWS),normalize(input.vertexNormalWS)));color=mix(vec3<f32>(3.4,.65,.07),vec3<f32>(4.,2.85,1.35),facing);alpha=material.p3.x*(.25+.75*facing);}
 else if(mode<36.5){
  let st=material.uvTransform.xy+uv*material.uvTransform.zw;
  let source=textureSampleLevel(mainTexture,mainTexture_sampler,st,0.).rgb*color;
  let mask=.73*material.p1.x;
  return SurfaceData(source*(1.-mask),input.vertexNormalWS,material.p1.z,material.p1.y,vec3<f32>(.19,.22,.235)*mask,1.-mask,1.,0.);
 }
 else if(mode<37.5){
  let seed=input.uv1.x;let t=tm*.21;let d=dot(q,q);if(d>1.13){discard;}
  let drift=vec2<f32>(t*.7-seed,t*.57+seed*.7);
  let curl=vec2<f32>(jadeNoise(q*2.1+drift),jadeNoise(q*2.4-drift.yx));
  let rolling=jadeMist(q*2.8+curl*1.5+vec2<f32>(seed,-t));
  let bank=1.-smoothstep(.08,.94,d+(rolling-.52)*.76);let plume=smoothstep(.30,.69,rolling);
  let lace=exp(-abs(rolling-.62)*21.)*plume;
  alpha*=bank*(.08+.47*plume+.23*lace)*mix(.93,.69,material.p1.z)*smoothstep(.025,.61,phase)*(1.+.16*material.p1.x);
  color=mix(vec3<f32>(.035,.28,.205),vec3<f32>(.25,.70,.45),plume+.12*lace);
 }
 else if(mode<38.5){
  let t=uv.y;let x=q.x;let n=jadeNoise(vec2<f32>(uv.x*3.+3.*t,t*6.-tm*.22));
  let edge=abs(x+.23*sin(t*9.-tm*.4)+.24*(n-.5));let body=exp(-edge*edge*6.)*mix(.35,1.,n);
  let contour=exp(-abs(edge-.28-.09*sin(t*8.-tm*.24))*30.);let strands=pow(.5+.5*sin(25.*x+7.*t+4.*n-tm*.8),6.);
  alpha*=(.31*body+.38*contour+.17*strands*body)*(1.+.55*material.p1.x)*smoothstep(0.,.19,t)*(1.-smoothstep(.74,1.,t))*smoothstep(.07,.65,phase);
  color=mix(vec3<f32>(.015,.43,.13),vec3<f32>(.25,.93,.47),contour+material.p1.w*.3);
 }
 else if(mode<39.5){
  let p=input.positionOS;let veins=pow(max(0.,sin(p.y*12.+p.x*5.-tm*12.+1.8*sin(7.*p.x+tm*2.))),9.);
  let edge=1.-smoothstep(.08,.24,abs(p.z-.011));color=mix(vec3<f32>(.03,.48,.34),vec3<f32>(.74,1.,.74),veins*.94+step(.11,p.z)*.18);
  alpha*=.36+.22*edge+.33*veins;
 }
 else if(mode<40.5){
  let p=input.positionOS.xy;let smoke=noise2(p*4.+vec2<f32>(tm*.18,-tm*.30))*.65+noise2(p*10.-tm*.22)*.35;
  let filaments=pow(max(0.,cos(22.*p.y+8.*p.x+6.*smoke-tm*1.65)),13.);
  let edge=1.-smoothstep(0.,.045,min(abs(input.positionOS.z+.028),abs(input.positionOS.z-.132)));
  let c1=exp(-abs(length((p-vec2<f32>(-.34,-.21))/vec2<f32>(.30,.39))-1.)*48.)*smoothstep(-.46,-.17,p.x);
  let c2=exp(-abs(length((p-vec2<f32>(.04,.25))/vec2<f32>(.56,.49))-1.)*48.)*(1.-smoothstep(0.,.32,p.y));
  let centre=length((p-vec2<f32>(.01,-.15))*vec2<f32>(1.,1.12));let vortex=exp(-abs(sin(centre*27.+atan2(p.y+.15,p.x+.001)*2.-tm*2.))*8.)*(1.-smoothstep(.10,.42,centre));
  let imprint=max(max(c1,c2),vortex);let dense=smoothstep(.30,.76,smoke);
  color=mix(vec3<f32>(.014,.17,.22),vec3<f32>(.105,.65,.48),dense)+vec3<f32>(.47,.82,.57)*(filaments*.63+imprint*.87+edge*.47)+vec3<f32>(.54,.30,.10)*material.p1.x*vortex;
  alpha*=min(.94,.13+dense*.28+filaments*.35+imprint*.53+edge*.22);
 }
 else if(mode<41.5){
  let rim=pow(1.-abs(dot(normalize(input.vertexNormalWS),normalize(input.viewDirectionWS))),2.3);
  let longitude=pow(max(0.,cos(uv.x*50.265+2.2*sin(uv.y*9.))),30.);let rings=pow(max(0.,cos(uv.y*38.-tm*(2.+4.*material.p3.x))),13.);
  color=mix(vec3<f32>(.055,.42,.60),vec3<f32>(.55,.99,.9),rim+.18*rings);
  alpha=.035+.57*rim+.16*longitude+.11*rings;
 }
 else if(mode<42.5){
  let rim=pow(1.-abs(dot(normalize(input.vertexNormalWS),normalize(input.viewDirectionWS))),2.);
  let rings=pow(max(0.,sin(uv.y*28.+2.4*sin(uv.x*12.-tm*3.)-tm*7.)),4.);
  color=mix(vec3<f32>(.06,.55,.46),vec3<f32>(.89,1.,.78),.25+.48*rings+.27*rim);alpha=.90+.1*rim;
 }
 else if(mode<43.5){
  let n=normalize(vec3<f32>(input.positionOS.x,0.,input.positionOS.z)+vec3<f32>(0.,.00001,0.));
  let facet=.5+.5*dot(n,normalize(vec3<f32>(-.6,.25,.7)));
  let current=pow(max(0.,cos(uv.x*56.55+4.*uv.y+2.*sin(8.*uv.y-tm*7.))),8.);
  let upward=pow(max(0.,cos(uv.y*27.+uv.x*7.-tm*15.)),10.);
  color=mix(mix(vec3<f32>(.015,.29,.25),vec3<f32>(.22,.83,.57),facet),vec3<f32>(.82,1.,.73),.5*current+.22*upward+.20*(1.-uv.y));alpha=.50+.20*facet+.26*current;
 }
 else if(mode<44.5){
  let strand=smoothstep(.34,.91,cos(uv.x*18.8496));let glow=pow(max(0.,cos(uv.y*9.-tm*5.)),4.);
  color=mix(color,hot,glow*.76);alpha=strand*sin(uv.y*3.14159)*(.56+.42*glow);
 }
 else if(mode<45.5){let beam=.12+.56*pow(max(0.,cos(uv.x*18.8496+uv.y*2.-tm*1.1)),9.);alpha=beam*pow(1.-uv.y,1.3)*smoothstep(0.,.06,uv.y);}
 else if(mode<46.5){
  let burst=smoothstep(0.,.03,tm)*(1.-smoothstep(.25,1.,tm));let rim=exp(-abs(rad-tm*.98)*33.);
  let sparks=pow(max(0.,cos(ang*39.+sin(ang*18.)*3.)),12.)*exp(-abs(rad-tm*.87)*9.);
  color=mix(vec3<f32>(.21,.77,.59),vec3<f32>(.98,.98,.75),rim);alpha=min(1.,burst*(rim+sparks+exp(-rad*rad*3.)*(1.-tm)*.55));
 }
 else if(mode<47.5){
  let p=input.positionOS;let fan=pow(max(0.,sin(p.y*12.+atan2(p.z,p.x+.000001)*18.)),7.);
  color=mix(vec3<f32>(.38,.93,.76),vec3<f32>(1.,.98,.75),fan);alpha=(1.-smoothstep(.03,.78,tm))*(.30+.7*fan)*(.25+.67*(1.-abs(p.y)));
 }
 else if(mode<48.5){
  let a=uv.x*6.283185;let h=uv.y;let drift=tm*.41;
  let fold=noise2(vec2<f32>(cos(a)*7.+sin(a)*9.+h*.7,h*6.-drift))+.26*noise2(vec2<f32>(cos(a)*23.-sin(a)*19.,h*17.-drift*2.));
  let flow=vec2<f32>(cos(a)*19.+sin(a)*14.+h*2.2,h*7.-drift);
  let eddy=noise2(flow*1.7+vec2<f32>(3.*fold,-1.4*fold));let broken=noise2(flow*4.5+2.9*eddy);
  let filament=pow(.5+.5*sin(h*37.-drift*4.+fold*8.+3.2*eddy+cos(a*13.+h*5.)),8.);let lip=smoothstep(.80,.99,h);
  let foam=pow(max(0.,cos(h*52.+sin(a*36.+fold*2.)*2.5-drift*5.+4.*eddy)),4.)*lip;
  let spray=exp(-abs(broken-.58)*19.)*smoothstep(.60,.94,h)*(1.-smoothstep(.92,1.,h)*.45);
  let bright=smoothstep(.16,.97,fold);let glancing=pow(1.-abs(dot(input.geometricNormalWS,normalize(input.viewDirectionWS))),2.);
  color=mix(vec3<f32>(.004,.001,.007),vec3<f32>(.18,.002,.017),bright*bright)+vec3<f32>(.36,.006,.017)*(filament*(.14+.78*eddy)+.32*lip)+vec3<f32>(.86,.084,.065)*(foam*(.18+.71*broken)+spray*.49+glancing*.16);
  alpha*=smoothstep(0.,.075,h)*(.73+.23*bright)*(.90+.10*lip);
 }
 else if(mode<49.5){
  let d=normalize(input.positionOS);let p=vec2<f32>(d.x*3.8+d.z*1.45,d.y*4.+d.z*.91);
  let cloud=noise2(p+vec2<f32>(.04*tm,0.))*.64+.36*noise2(p*2.7+vec2<f32>(0.,tm*.052));
  let glow=exp(-abs(d.y-.055-.11*cloud)*5.);
  color=mix(vec3<f32>(.021,.001,.010),vec3<f32>(.14,.003,.022),cloud)+vec3<f32>(.27,.014,.023)*glow*(.48+.52*cloud);alpha*=.94;
 }
 else if(mode<50.5){
  let perimeter=.94+.029*sin(3.*ang)+.034*sin(5.*ang)+.016*cos(9.*ang);let r=rad/perimeter;if(r>1.){discard;}
  let noise=noise2(q*8.+vec2<f32>(.16*tm,-.11*tm));let edge=1.-material.p3.x+.022*(noise-.5);
  let mask=smoothstep(edge-.045,edge+.045,r);let foam=exp(-abs(r-edge)*37.);let ridge=pow(.5+.5*sin(r*65.-tm*5.+9.*noise),12.);
  color=mix(vec3<f32>(.055,.001,.009),vec3<f32>(.31,.010,.026),noise+ridge*.2)+vec3<f32>(.66,.049,.047)*(foam+.15*ridge);alpha*=min(.87,.64*mask+.32*foam);
 }
 else if(mode<51.5){
  color=islandHeavens(input.positionOS,tm,phase,material.p2.x);alpha=1.;
 }else if(mode<52.5){
  color=islandStone(input.positionWS,input.viewDirectionWS,uv,tm,phase);alpha=1.;
 }
 else{
  let p=input.positionWS.xz;
  let r=length(p);let a=atan2(p.y,p.x+.00001);
  let vein=noise2(p*vec2<f32>(2.,6.));
  let grout=abs(fract(p/vec2<f32>(1.73,2.28)+.5)-.5);
  let edge=smoothstep(.475,.496,max(grout.x,grout.y));
  let rough=.72+.22*noise2(p*.68)+.13*vein;
  let face=vec3<f32>(.041,.069,.126)*rough*(1.-edge*.43);
  let ring=exp(-abs(r-10.17)*32.)+.51*exp(-abs(r-10.54)*34.)+.27*exp(-abs(r-6.73)*33.);
  let bar=smoothstep(.965,.99,cos(a*48.))*smoothstep(9.,9.44,r)*(1.-smoothstep(9.85,10.,r));
  let circuit=.57+.43*cos(6.*a-tm*.93);
  let glyph=vec3<f32>(.96,.421,.104)*(ring+bar)*(.21+.19*circuit);
  let grazing=1.-clamp(input.viewDirectionWS.y,0.,1.);
  let rim=max(abs(p.x)*1.12,abs(p.y-1.5));
  let ink=vec3<f32>(.046,.55,.73)*exp(-abs(rim-22.42)*33.);
  let bank=exp(-abs(rim-24.)*.42)*(.55+.4*sin(p.x*.6+p.y));
  let dusk=vec3<f32>(.75,.112,.123)*bank*.4;
  let glint=vec3<f32>(.48,.176,.052)*exp(-abs(p.x+vein-.5)*.41)*grazing*grazing*vein*vein;
  let delta=max(abs(vec2<f32>(abs(p.x)-7.,p.y+1.5))-vec2<f32>(1.31,1.82),vec2<f32>(0.));
  let dock=exp(-length(delta)*2.26);
  color=(face+glyph+ink+dusk+glint)*(1.-.79*dock)+vec3<f32>(.009,.094,.15)*dock;
  alpha=1.;
 }
 return surfaceEmissionOnly(input,color,clamp(alpha,0.,1.));
}
