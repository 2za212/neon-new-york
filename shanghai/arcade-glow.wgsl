#define_import_path shanghai::arcade_glow

fn inkTone(t:f32)->vec3<f32>{
 if(t<.5){return vec3<f32>(1.,.021,.076);}
 if(t<1.5){return vec3<f32>(.012,.52,1.);}
 if(t<2.5){return vec3<f32>(1.,.025,.54);}
 if(t<3.5){return vec3<f32>(.014,.94,.59);}
 if(t<4.5){return vec3<f32>(1.,.326,.036);}
 return vec3<f32>(.32,.095,1.);
}
fn arcadeFinish(style:f32,label:f32,uv:vec2<f32>,n:vec3<f32>,foot:vec2<f32>,depth:f32,time:f32,motion:f32,atlas:texture_2d<f32>,ss:sampler)->vec3<f32>{
 let mat=round(style);
 let tag=round(label);
 let plate=tag%64.;
 let idx=select(tag,floor(tag/64.),mat<=183.||mat==193.);
 let dye=inkTone(idx);
 let edge=min(uv,1.-uv);
 let s=.65+n.y*.27+n.x*.12;
 let steel=vec3<f32>(.015,.033,.092)*s;
 let phase=.95+.05*motion*cos(time*1.71+plate);
 if(mat==180.){
  let upright=plate<32.;
  let square=plate>=32.&&plate<40.;
  let ratio=select(select(4.16,1.,square),.272,upright);
  let measure=vec2<f32>(ratio,1.)/min(1.,ratio);
  let border=min(edge.x*measure.x,edge.y*measure.y);
  let inset=vec2<f32>(.066)/measure;
  let box=clamp((uv-inset)/(1.-2.*inset),vec2<f32>(0.),vec2<f32>(1.));
  let coord=select(box,box.yx,upright);
  let origin=vec2<f32>(plate%8.,floor(plate/8.))*vec2<f32>(256.,80.)+vec2<f32>(8.5,6.5);
  let width=select(foot,foot.yx,upright)*vec2<f32>(240.,68.);
  // Square pixel-art panels use a wide source cell. Keep vertical features
  // sharp at street level instead of averaging them with the long axis.
  let px=coord*vec2<f32>(239.,67.);
  let density=max(width.x,width.y);
  let snap=select(0.,1.-smoothstep(.47,1.48,density),square);
  let at=(origin+mix(px,round(px),snap))/2048.;
  let lod=clamp(log2(max(density,1.))-select(.4,1.02,square),0.,3.4);
  let mark=textureSampleLevel(atlas,ss,at,lod).rgb*step(.063,border);
  let halo=textureSampleLevel(atlas,ss,at,min(3.57,lod+2.43)).rgb;
  let warm=idx==0.||idx==4.;
  let porcelain=select(vec3<f32>(.32,1.26,1.98),vec3<f32>(2.85,1.59,.665),warm);
  let bright=select(porcelain,vec3<f32>(1.08,1.41,1.68),plate==32.);
  let letters=select(bright,dye*2.55,plate==7.||plate==6.||plate==34.||plate==9.);
  let core=letters*mark.r+dye*mark.g*2.77+vec3<f32>(2.45,.086,.55)*mark.b;
  let bleed=(dye*(halo.r*.26+halo.g*.22)+bright*.093*halo.r)*select(1.,.32,square);
  let rim=1.-smoothstep(.009,.023,abs(border-.038));
  let screen=mix(vec3<f32>(.008,.013,.058),vec3<f32>(.11,.001,.012),select(.0,.92,warm));
  let stripe=1.-.081*step(.77,fract(coord.y*69.))*(1.-smoothstep(.04,.33,lod));
  let voltage=step(.007,border)*phase;
  return (screen+dye*(.051+.14*exp(-11.*border))+((core+bleed)*stripe+rim*dye*2.08)*voltage)*(1.-.58*smoothstep(90.,390.,depth));
 }
 if(mat==181.){return steel+dye*(.07+1.2*step(edge.x,.081));}
 if(mat==182.){return steel;}
 if(mat==183.){return steel+dye*1.5*step(.41,fract(uv.y*6.));}
 if(mat==194.){
  let folds=1.-.34*step(.83,fract(uv.x*6.));
  let cord=1.-.76*step(.91,fract(uv.y*3.));
  let inside=1.-smoothstep(.11,.5,abs(uv.x-.5));
  return (vec3<f32>(2.28,.085,.017)+vec3<f32>(1.86,.64,.054)*inside)*s*folds*cord;
 }
 if(mat==193.){return steel+dye*step(.086,fract(uv.x*8.))*step(.32,uv.y)*.94;}
 if(mat==185.){return vec3<f32>(.029,.082,.155)*s;}
 if(mat==186.){
  let bars=step(.86,fract(uv.x*14.));
  return steel+.05*bars+vec3<f32>(.021,.43,1.15)*step(.925,uv.y);
 }
 if(mat==187.){return dye*1.94*phase;}
 if(mat==188.){return vec3<f32>(.033,.056,.14)+vec3<f32>(.06,.26,.69)*step(.955,fract(uv.x*29.));}
 if(mat==189.){return steel+dye*(.19+.12*step(.56,fract(uv.x*26.)));}
 if(mat==190.){return dye*(.32+step(.53,uv.y)*.33);}
 if(mat==191.){
  let line=step(.712,uv.y)*step(uv.y,.786);
  let band=step(.075,uv.y)*step(uv.y,.612);
  let pane=step(.084,fract(uv.x*7.))*step(.014,edge.x)*step(.15,uv.y)*step(uv.y,.537);
  let split=step(.975,fract(uv.x*3.));
  let body=mix(vec3<f32>(.137,.244,.42),vec3<f32>(.007,.016,.054),band);
  let inside=vec3<f32>(.057,.87,1.44)*(1.-.47*uv.y)*(1.-.72*step(.365,uv.y)*step(.43,fract(uv.x*15.)));
  return mix(body*(1.-split*.75)+vec3<f32>(1.66,.021,.062)*line,inside,pane);
 }
 return mix(vec3<f32>(.045,.13,.26),vec3<f32>(.012,.026,.098),step(.15,uv.y)*step(uv.y,.61));
}

fn nightAddress(p:vec2<f32>,atlas:texture_2d<f32>,ss:sampler)->vec4<f32>{
 let q=(p+vec2<f32>(1920.,1140.))/1.875+vec2<f32>(0.,672.);
 return textureSampleLevel(atlas,ss,clamp(q,vec2<f32>(1.,656.),vec2<f32>(2047.))/2048.,0.);
}
fn avenueLight(surface:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,eye:vec3<f32>,depth:f32,rough:f32,grain:f32,atlas:texture_2d<f32>,ss:sampler)->vec3<f32>{
 let energy=nightAddress(wp.xz,atlas,ss);
 let fade=1.-smoothstep(171.,305.,depth);
 let panel=1.-smoothstep(1.8,11.4,abs(wp.y-13.*energy.a));
 let wall=.28+.72*panel;
 let light=energy.rgb*energy.rgb*.68+.17*energy.rgb;
 let cool=surface*vec3<f32>(.82,.89,1.12);
 var outColor=cool+light*(.166+cool*1.13)*wall;
 if(n.y>.74&&wp.y<1.25&&wp.y>-.85&&depth<109.){
  let rain=(grain-.5)*.95;
  let gaze=-eye.xz/max(.17,eye.y);
  let trace=nightAddress(wp.xz+gaze*3.41+vec2<f32>(eye.z,-eye.x)*rain,atlas,ss).rgb;
  let shine=max(0.,1.-eye.y);
  let polished=(.057+.165*(1.-rough)+.147*shine)*(.66+.65*grain);
  let pavement=cool*vec3<f32>(.62,.74,.91)+light*.174+(trace*trace*vec3<f32>(.99,.88,1.22)+light*.28)*polished;
  outColor=mix(pavement,outColor,smoothstep(71.,109.,depth));
 }
 return mix(surface,outColor,fade);
}
fn crossing(p:vec2<f32>,source:vec3<f32>,aa:f32)->vec3<f32>{
 let a=p-vec2<f32>(123.937,-193.078);
 let u=dot(a,vec2<f32>(.98768834,.15643447));
 let v=dot(a,vec2<f32>(-.15643447,.98768834));
 let x=min(abs(u+27.),abs(u-36.));
 let zebra=(1.-smoothstep(.199,.244+min(aa,.08),abs(fract(v/1.015+.5)-.5)))*step(x,1.71);
 let stop=1.-smoothstep(.062,.114,abs(x-2.49));
 let mask=max(zebra,stop)*(1.-smoothstep(4.51,4.91,abs(v)))*(1.-smoothstep(.23,.65,aa));
 return mix(source,source*.53+vec3<f32>(.214,.284,.368),mask*.95);
}
