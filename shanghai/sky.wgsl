#define_import_path shanghai::sky
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}
fn h(p:vec2<f32>)->f32{return fract(sin(dot(p,vec2<f32>(127.1,311.7)))*43758.5453);}
fn noise(p:vec2<f32>)->f32{let f=fract(p);let u=f*f*(vec2<f32>(3.)-2.*f);let a=floor(p);return mix(mix(h(a),h(a+vec2<f32>(1.,0.)),u.x),mix(h(a+vec2<f32>(0.,1.)),h(a+vec2<f32>(1.)),u.x),u.y);}
fn evaluate_surface(input:SurfaceInput)->SurfaceData{
 let n=normalize(-input.viewDirectionWS);let y=max(n.y,0.);let uv=n.xz/(y+.135)*vec2<f32>(.69,1.86)+vec2<f32>(6.3,2.1);
 let mass=.53*noise(uv)+.27*noise(uv*2.03+vec2<f32>(4.7))+.14*noise(uv*4.1+vec2<f32>(11.3))+.06*noise(uv*8.2);
 let cover=smoothstep(.48,.72,mass)*smoothstep(.014,.14,y)*(1.-smoothstep(.62,.98,y));let mist=vec3<f32>(.049,.036,.084);
 var c=mix(vec3<f32>(.010,.019,.046),mist,exp(-3.85*y));c=mix(c,mix(vec3<f32>(.019,.030,.048),mist*.78,exp(-3.4*y)),cover*.78);
 let m=distance(n,normalize(vec3<f32>(-.79,.255,.48)));c+=vec3<f32>(.55,.71,1.)*(.13*exp(-21.*m)+(1.-smoothstep(.004,.008,m))*2.);
 return SurfaceData(vec3<f32>(0.),input.vertexNormalWS,0.,1.,c,1.,1.,0.);
}
