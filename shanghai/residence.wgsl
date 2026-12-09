#define_import_path shanghai::residence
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
fn evaluate_surface(input:SurfaceInput)->SurfaceData{
 let n=normalize(input.vertexNormalWS);
 let wp=input.positionWS-vec3<f32>(12000.,0.,0.);
 let st=round(input.uv1.x);let seed=round(input.uv1.y);
 let uv=input.uv0;let cell=floor(uv/.027);let grid=cell*.027;
 let noise=house_hash(cell+vec2<f32>(seed*.37));
#ifdef RAY_SURFACE_CONTEXT
 let pixelWidth=max(input.uvFootprint0.x,input.uvFootprint0.y);
#else
 let gradient=fwidth(uv);
 let pixelWidth=max(gradient.x,gradient.y);
#endif
 let visible=1.-smoothstep(.032,.11,pixelWidth);
 let base=input.vertexColor.rgb*input.vertexColor.rgb;
 var color=base;
 if(st==1.){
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
   let panels=fract(vec2<f32>(wall/.86,(wp.y-3.063)/.61));
   let distance=min(min(panels.x,1.-panels.x)*.86,min(panels.y,1.-panels.y)*.61);
   color*=mix(.70,1.,smoothstep(.004,.017,distance))*(.93+.11*noise*visible);
   if(wp.y<4.02&&wp.y>3.05&&abs(n.y)<.4){color*=vec3<f32>(.64,.77,.79);}
   if(abs(wp.y-4.018)<.021){color*=.53;}
 }else if(st==4.){color*=mix(1.,.95+.09*noise,visible);}
 let key=max(0.,dot(n,normalize(vec3<f32>(-.52,.84,-.44))));
 let sky=max(0.,dot(n,normalize(vec3<f32>(.1,.25,-1.))));
 let nearWindow=exp(-abs(wp.z+4.7)*.55);
 let lamps=exp(-length(wp-vec3<f32>(-5.68,4.02,-3.92))*.99)+.65*exp(-length(wp-vec3<f32>(-1.1,5.1,2.7))*.66)+.64*exp(-length(wp-vec3<f32>(-2.88,4.74,4.54))*2.5)+.64*exp(-length(wp-vec3<f32>(.12,4.74,4.54))*2.5);
 let baseLight=vec3<f32>(.34,.371,.42)+key*vec3<f32>(.75,.67,.58)+nearWindow*(.22+sky*.67)*vec3<f32>(.24,.62,.82)+lamps*vec3<f32>(.88,.47,.22);
 var ao=1.;
 if(wp.y>3.03&&wp.y<3.13&&n.y>.7){
   var shadow=footprint(wp.xz,vec2<f32>(-1.38,3.57),vec2<f32>(1.27,.45));
   for(var r:i32=0;r<3;r++){
     shadow=max(shadow,footprint(wp.xz,vec2<f32>(-4.66+4.*f32(r),-3.29),vec2<f32>(select(.58,.8,r==0),1.04)));
     shadow=max(shadow,footprint(wp.xz,vec2<f32>(-2.56+4.*f32(r),-3.82),vec2<f32>(.36,.56)));
   }
   ao=1.-.58*shadow;
 }
 if(abs(n.y)<.5){ao*=mix(.7,1.,smoothstep(0.,.43,abs(wp.y-3.06)));}
 var radiance=color*baseLight*ao;
 if(st==5.){radiance=base*(1.5+.18*noise);}
 return SurfaceData(vec3<f32>(0.),n,0.,1.,radiance+spiritContact(input.positionWS,n,material.spiritPulse,material.spiritStrength),1.,1.,0.);
}
