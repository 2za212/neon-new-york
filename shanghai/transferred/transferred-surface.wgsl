#define_import_path shanghai_transferred::surface
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput, surfaceEmissionOnly}
#import forgeax_material::parameters::{material, mainTexture, mainTexture_sampler, detailTexture, detailTexture_sampler}

fn hash2(p:vec2<f32>)->f32{return fract(sin(dot(p,vec2<f32>(127.1,311.7)))*43758.5453);}
fn noise2(p:vec2<f32>)->f32{let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2<f32>(1.,0.)),u.x),mix(hash2(i+vec2<f32>(0.,1.)),hash2(i+vec2<f32>(1.)),u.x),u.y);}
// Instance kinds can diverge within a fragment quad. Use an authored feather
// width here so no derivative is evaluated inside per-instance control flow.
fn band(d:f32,w:f32)->f32{return 1.-smoothstep(w,w+max(.002,abs(w)*.12),abs(d));}
fn fogNoise(p:vec2<f32>)->f32{return .54*noise2(p)+.28*noise2(p*2.09+8.)+.13*noise2(p*4.13+17.)+.05*noise2(p*8.23);}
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
 else if(mode<6.5){let mask=textureSampleLevel(mainTexture,mainTexture_sampler,uv,0.).r;let mist=fogNoise(uv*vec2<f32>(5.2,3.4)+vec2<f32>(tm*.025,-tm*.035));alpha*=mask*(.45+.55*mist);color=mix(color,other,mist*.45);}
 else if(mode<7.5){let p=uv*vec2<f32>(6.8,3.7)+vec2<f32>(material.p3.w,tm*-.18);let n=fogNoise(p+vec2<f32>(.65*noise2(p*.64+tm*.11),.38*noise2(p.yx+material.p3.w)));let side=abs(q.x);let bank=(1.-smoothstep(.32,1.,side))*(1.-smoothstep(.23,.98,uv.y+.36*(.5-n)));let body=(1.-smoothstep(.7,1.,side))*(1.-smoothstep(.60,1.,uv.y));let veil=material.p3.z;let silver=clamp(n*.94+pow(max(0.,1.-side),3.)*.29,0.,1.);color=mix(mix(vec3<f32>(.0018,.0022,.0045),vec3<f32>(.036,.043,.062),n*n*n),mix(vec3<f32>(.25,.33,.37),vec3<f32>(.71,.76,.79),silver),material.p3.y);alpha*=mix(bank*smoothstep(.19,.76,n),body*(.89+.1*n),veil)*smoothstep(.015,.18,uv.y);}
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
  let s=p.xy+vec2<f32>(.31*p.z,.12*p.z);let vapor=noise2(s*.64+vec2<f32>(.16*tm,-.22*tm));let cut=p.y+2.5*vapor+1.25*sin(p.x*.49+tm*.64);
  if(cut<-.25){discard;}let waist=smoothstep(-.25,8.5,cut);let front=max(length((p-vec3<f32>(0.,13.,2.))*vec3<f32>(.036,.025,.036)),smoothstep(12.,47.,p.y)*.98);
  let edge=smoothstep(.10,1.,phase)-clamp(front,.06,.95)+(vapor-.5)*.15;let reveal=mix(smoothstep(-.06,.07,edge),1.,smoothstep(.91,1.,phase));
  let src=textureSampleLevel(mainTexture,mainTexture_sampler,uv,0.).rgb;let value=pow(clamp(dot(src,vec3<f32>(.23,.68,.09)),.0001,1.),.52);
  let rim=pow(1.-clamp(dot(n,view),0.,1.),2.1);let sideLight=clamp(.46+.52*dot(n,normalize(vec3<f32>(-.48,.78,.65))),0.,1.);let shade=clamp(.66*value+.23*sideLight+.09*vapor,0.,1.);
  let t=tm*.34;var flow=s*vec2<f32>(.145,.102);flow.x+=.76*sin(flow.y*.92-t)+.27*sin(flow.y*2.+t*.7);flow.y-=t;
  let curl=fogNoise(flow);let mass=smoothstep(.31,.76,curl);let sheath=exp(-abs(curl-.60)*26.);let strand=exp(-abs(sin(flow.x*3.8+flow.y*1.7+curl*12.-t))*12.);
  let eyeScale=vec3<f32>(.58,2.6,.91);let eye=min(length((wp-material.waveA.xyz)*eyeScale),length((wp-material.waveB.xyz)*eyeScale));let eyeLight=exp(-eye*eye*1.3)*smoothstep(.15,.8,n.z);
  let h=abs(wp-material.anchorB.xyz);let heart=exp(-dot(h,h)*.31);let f=(wp-(material.waveA.xyz+material.waveB.xyz)*.5)*vec3<f32>(.082,.10,.145);let face=exp(-dot(f,f));
  color=mix(vec3<f32>(.019,.32,.205),vec3<f32>(.23,.87,.50),shade)+vec3<f32>(.28,.53,.40)*(sheath*.85+strand*.65+rim*.86);
  color=mix(color,mix(vec3<f32>(.008,.13,.102),vec3<f32>(.17,.64,.34),shade),face*.58)+vec3<f32>(.68,1.35,.84)*(eyeLight+heart*(.49+.34*material.p1.x));
  color+=vec3<f32>(.12,.32,.18)*(subtype*(.4+rim)+material.p1.x*rim*.45);
  alpha=reveal*waist*opacity*clamp(.07+.27*mass+.39*sheath+.18*strand+.31*rim+.27*face+.72*eyeLight+.47*heart,.045,.91);
  if(alpha<.015){discard;}
 }
 else if(mode<23.5){
  let p=q*vec2<f32>(1.4,1.);let r=length(p-vec2<f32>(0.,.16));let a=atan2(p.y,p.x+.00001);let n=fogNoise(p*3.3+vec2<f32>(tm*.13,-tm*.13));
  let ring=.60+.024*sin(a*5.+tm*.13)+.015*sin(a*11.-tm*.13)+.07*(n-.5);
  let wake=exp(-abs(r-ring)*16.)*(.23+.77*n);let rail=exp(-abs(r-ring+.012*sin(a*19.+tm*.18))*185.);
  let bank=(1.-smoothstep(.08,.94,dot(q,q)+(n-.52)*.76))*(.08+.47*smoothstep(.3,.69,n));
  let strength=select(wake*.29+rail*.17+exp(-r*4.)*.15,bank,material.p1.z>.5);
  color=mix(vec3<f32>(.008,.23,.12),vec3<f32>(.25,.72,.45),n);alpha*=strength*smoothstep(.025,.65,phase)*(1.+.27*material.p1.x+.22*subtype);
 }
 else if(mode<24.5){
  let n=normalize(input.vertexNormalWS);let v=normalize(input.viewDirectionWS);let d=normalize(input.positionWS-material.anchorA.xyz);let side=pow(1.-abs(dot(n,v)),1.65);
  let lat=asin(clamp(d.y,0.,1.));let longitude=atan2(d.z,d.x+.00001);let inlay=exp(-abs(sin(longitude*4.))*max(.15,cos(lat))*48.)+exp(-abs(sin(lat*9.))*34.);
  let fade=1.-smoothstep(.47,.96,phase);let pulse=exp(-abs(lat-(1.7-phase*4.))*9.);color=mix(vec3<f32>(.97,.46,.035),vec3<f32>(1.,.92,.49),min(1.,side+inlay+pulse));alpha=fade*min(.96,.09+.54*side+.44*inlay+.42*pulse);
 }
 else if(mode<25.5){let filament=.5+.5*cos(uv.x*37.);color=mix(vec3<f32>(.07,.59,.48),vec3<f32>(.71,1.,.75),filament);alpha=(.60-.37*uv.y)*(.55+.4*filament);}
 else if(mode<26.5){let rim=smoothstep(.33,.70,abs(input.uv1.x));color=mix(vec3<f32>(.03,.001,.009),vec3<f32>(.90,.026,.069),rim);alpha=input.uv1.y*(1.-.25*abs(input.uv1.x));}
 else if(mode<27.5){let h=input.uv1.x;let theta=input.uv1.y;let heat=clamp(1.-h+.2*cos(theta*3.-h*12.+tm*4.),0.,1.);color=mix(vec3<f32>(.035,.70,.42),vec3<f32>(1.,.97,.55),smoothstep(.18,.86,heat));alpha=.58+.34*heat;}
 else if(mode<28.5){let travelling=fract(uv.x*1.7-tm+input.uv1.x*.23);let trail=pow(1.-travelling,2.2);let edge=1.-smoothstep(.25,1.,abs(q.y));let ends=smoothstep(0.,.11,uv.x)*(1.-smoothstep(.93,1.,uv.x));color=mix(vec3<f32>(.055,.52,.37),vec3<f32>(.81,1.,.78),trail*.88+uv.x*.10);alpha=(.23+trail*.77)*edge*ends*(.56+.44*material.p3.x);}
 else if(mode<29.5){let r=uv.y;let edge=pow(max(0.,1.-r),2.);color=mix(vec3<f32>(.02,.56,.35),vec3<f32>(.75,1.,.73),edge);alpha=opacity*edge;}
 else if(mode<30.5){let p=uv-.5;let age=material.p1.x;let z=p.y-(p.x*.71+.007*sin(p.x*37.)+.005*sin(p.x*83.));let line=exp(-abs(z)*(141.-min(age,1.)*42.));let broad=exp(-abs(z)*39.)*.31;let branch=exp(-139.*abs(z-.082*sin(p.x*8.1)))*exp(-7.*abs(p.x-.14))*.34;color=mix(vec3<f32>(.48,.063,.075),vec3<f32>(1.82,.67,.24),exp(-age*5.)*line);alpha=(line+broad+branch)*(1.-smoothstep(.380,.493,abs(p.x)))*(1.-smoothstep(.48,1.45,age));}
 else if(mode<31.5){let p=input.positionWS.xz-material.anchorA.xz;let r=length(p);let a=atan2(p.y,p.x+.00001);let wet=smoothstep(.30,.76,noise2(input.positionWS.xz*vec2<f32>(8.,17.)));let m=.43+.57*pow(.5+.5*cos(a*9.+material.p1.x*3.+r*2.),2.);let body=exp(-r*r*.88)*(.15+wet*.51);let ring=exp(-14.*abs(r-material.p1.z))*m*(.30+.7*wet)*smoothstep(.04,.46,material.p1.z);alpha=material.p1.y*(body+ring*.90)*(1.-smoothstep(.37,.5,max(abs(uv.x-.5),abs(uv.y-.5))));}
 else if(mode<32.5){let d=input.positionWS-material.anchorA.xyz;let axis=material.waveA.xyz;let along=dot(d,axis);let width=dot(d,vec3<f32>(-axis.z,0.,axis.x));let slice=width-(.014*sin(along*31.)+.019*sin(along*13.));let core=exp(-abs(slice)*173.);let rough=exp(-abs(slice)*36.)*.68*(.76+.24*sin(along*117.));let spill=exp(-abs(slice)*14.)*.14;color=mix(vec3<f32>(.021,.014,.030),vec3<f32>(.98,.22,.29),(core*.69+rough*.31+spill)*exp(-material.p1.w*6.));alpha=(core+rough+spill)*(1.-smoothstep(.38,1.03,abs(along)))*material.p2.x;}
 else if(mode<33.5){let d=input.positionWS-material.anchorA.xyz;let aim=material.waveA.xyz;let a=dot(d,aim);let side=dot(d,vec3<f32>(-aim.z,0.,aim.x));let pulse=material.p2.y;let dry=noise2(input.positionWS.xz*vec2<f32>(6.,7.));let pulled=exp(-13.*abs(a-(length(material.anchorB.xz-material.anchorA.xz)*.75+max(0.,pulse)*1.8)+.65*side*side));let fluid=(.25+.75*dry)*exp(-side*side*3.8)*pulled*exp(-5.*max(0.,pulse))*smoothstep(-.22,-.11,pulse);let ring=exp(-13.*abs(length(input.positionWS.xz-material.anchorB.xz)-max(0.,pulse)*2.2))*smoothstep(.03,.20,pulse)*exp(-1.9*max(0.,pulse));let glint=smoothstep(.53,.78,noise2(input.positionWS.xz*vec2<f32>(7.,29.)))*exp(-.45*side*side)*smoothstep(-.1,.4,a)*(1.-smoothstep(2.1,3.7,a));color=mix(vec3<f32>(.062,.112,.13),vec3<f32>(.24,.47,.52),fluid)+vec3<f32>(.38,.20,.09)*min(1.,ring);alpha=.23*glint+.72*fluid+.23*ring;}
 else if(mode<34.5){let d=input.positionWS-material.anchorA.xyz;let hit=input.positionWS-material.anchorB.xyz;let x=dot(d,material.waveB.xyz);let z=dot(d,material.waveA.xyz);let body=exp(-x*x*4.6-z*z*1.9);let tight=exp(-x*x*54.-z*z*2.1);let pool=exp(-dot(hit.xz,hit.xz)*1.52);let stone=hash2(floor(input.positionWS.xz*vec2<f32>(7.,14.)));let ripple=.35+.65*pow(.5+.5*sin(input.positionWS.z*117.+input.positionWS.x*22.+stone*2.1),3.);let wet=smoothstep(.19,.78,stone)*ripple*smoothstep(.022,.07,abs(fract(input.positionWS.z)-.5));color=color*(.61+1.46*tight*wet)+vec3<f32>(2.28,.92,.21)*pool*material.p2.w*.64;alpha=((body*.09+tight*wet*.43)*material.p2.z+pool*material.p2.w*(.14+.44*wet))*(1.-smoothstep(.36,.50,max(abs(uv.x-.5),abs(uv.y-.5))));}
 else{let facing=abs(dot(normalize(input.viewDirectionWS),normalize(input.vertexNormalWS)));color=mix(vec3<f32>(3.4,.65,.07),vec3<f32>(4.,2.85,1.35),facing);alpha=material.p3.x*(.25+.75*facing);}
 return surfaceEmissionOnly(input,color,clamp(alpha,0.,1.));
}
