#define_import_path shanghai::haipai

// Shanghai colour keys, linear RGB. Keep the four luminous materials distinct
// even in the absence of bloom. 1/32 m for a close voxel, 1/16 m for masonry.
fn jadeLight()->vec3<f32>{return vec3<f32>(.054,1.04,.806);}
fn paperLight()->vec3<f32>{return vec3<f32>(1.82,.669,.146);}
fn enamelBlue()->vec3<f32>{return vec3<f32>(.009,.025,.055);}
fn agedBrass()->vec3<f32>{return vec3<f32>(.51,.246,.075);}
fn lacquerRed()->vec3<f32>{return vec3<f32>(.34,.039,.028);}

fn textileCell(uv:vec2<f32>)->vec2<f32>{return floor(uv*32.);}
fn stoneCell(uv:vec2<f32>)->vec2<f32>{return floor(uv*16.);}
fn lightboxInk(index:f32,tower:bool)->vec3<f32>{
 // Powered infrastructure and cultivation businesses use jade. Trade
 // marquees use vermilion. Warm paper covers the domestic and food trades.
 let powered=select(index==1.||index==3.||index==4.||index==9.||index==14.,
                    index==0.||index==2.||index==3.||index==5.||index==9.||index==14.,tower);
 let trade=select(index==2.||index==8.||index==10.||index==11.,
                  index==4.||index==6.||index==7.||index==10.||index==15.,tower);
 let palette=select(paperLight(),vec3<f32>(1.63,.083,.094),trade);
 return select(palette,jadeLight(),powered);
}

// A stepped octagonal surround and a flying crane. The same pattern is
// woven in cloth, cut into bronze and lit from behind in the street.
fn craneSeal(p:vec2<f32>,pixel:f32)->vec2<f32>{
 let point=round(p*20.);
 let x=abs(point.x);
 let y=point.y;
 let r=max(max(x,abs(y)),(x+abs(y))*.71);
 let rim=step(17.,r)*(1.-step(19.,r));
 let inner=step(14.,r)*(1.-step(15.,r))*step(4.,min(x,abs(y)));
 let nail=step(15.,r)*step(r,20.)*step(min(x,abs(y)),1.);
 let cut=step(x,12.)*step(2.,x);
 let wing=step(abs(y+3.-floor(x*.75)),1.)*cut;
 let feather=step(abs(y+7.-floor(x*.75)),.5)*step(x,9.)*step(2.,x);
 let neck=step(x,1.)*step(-6.,y)*step(y,8.);
 let beak=step(-1.,point.x)*step(point.x,4.)*step(abs(y-7.),1.);
 let tail=step(x+abs(y+8.),3.);
 let fade=1.-smoothstep(.051,.18,pixel);
 return vec2<f32>(max(rim+inner,nail),min(1.,wing+feather+neck+beak+tail))*fade;
}

// Tint shadowed surfaces towards indigo without crushing the light colours.
fn nightInk(c:vec3<f32>)->vec3<f32>{
 let l=dot(c,vec3<f32>(.26,.62,.12));
 let shadow=1.-smoothstep(.04,.31,l);
 return max(vec3<f32>(.002,.004,.01),mix(c,vec3<f32>(.57,.86,1.48)*l,.26*shadow));
}
