#define_import_path shanghai::sky
#import shanghai::sky_air::{cloudUnderside}
#import shanghai::city_night::{cityLightPulse}
#import forgeax_material::parameters::{material, airGlow, airGlow_sampler, cloudPattern, cloudPattern_sampler}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn starSignal(ray:vec3<f32>,density:f32)->f32 {
 let v=ray.xz*density/(ray.y+.86);
 let zone=floor(v);
 let q=fract(vec3<f32>(zone.xyx)*vec3<f32>(.1031,.1030,.0973));
 let k=q+dot(q,q.yzx+33.33);
 let pick=fract((k.xxy+k.yzz)*k.zyx);
 let point=abs(fract(v)-(.16+.68*pick.xy));
 let d=length(point);
 let heart=1.-smoothstep(.009,.031,d);
 let raylet=max(0.,1.-min(point.x,point.y)*103.)*max(0.,1.-d*11.);
 return (heart+.55*raylet*step(.967,pick.z))*smoothstep(.61,.99,pick.z);
}
fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let ray=normalize(-input.viewDirectionWS);
 let cloud=cloudUnderside(input.positionWS.xz,ray,input.frameTime,material.skyWeather.xyz,
  cityLightPulse(input.frameTime,material.cityLightMotion),cloudPattern,cloudPattern_sampler,airGlow,airGlow_sampler);
 let moon=material.skyWeather.xyz;
 let axis=normalize(vec3<f32>(moon.z,0.,-moon.x));
 let point=vec2<f32>(dot(ray,axis),dot(ray,cross(moon,axis)));
 let radius=length(point);
 let theta=atan2(point.y,point.x);
 let arc=abs(fract(theta*9.5492966+.5)-.5);
 let stations=abs(fract(theta*1.9098593+.5)-.5);
 let disc=(1.-smoothstep(.039,.0405,radius));
 let outer=1.-smoothstep(.00028,.0011,abs(radius-.106));
 let inner=1.-smoothstep(.00036,.00128,abs(radius-.079));
 let tide=(1.-smoothstep(.00023,.00097,abs(radius-.112)))*step(.13,stations);
 let notches=(1.-smoothstep(.03,.082,arc))*(1.-smoothstep(.002,.0032,abs(radius-.098)));
 let jade=1.-smoothstep(.002,.0037,abs(radius-.106)+stations*.072);
 let gate=step(.95,dot(ray,moon));
 let lines=(outer*.58+inner*.72+tide*.52+notches*.58+jade)*gate;
 let stars=(starSignal(ray,44.)*.81+starSignal(ray,92.)*.48)*smoothstep(.11,.44,ray.y)*(1.-cloud.a);
 let alpha=clamp(stars+lines+disc*gate,0.,1.);
 let source=vec3<f32>(1.,.54,.18)*lines+vec3<f32>(.58,.91,1.21)*stars+vec3<f32>(2.1,1.51,.9)*disc*gate;
 let opacity=alpha+cloud.a*(1.-alpha);
 // Night horizon above the two banks, brightest over the commercial corridor.
 let blue=smoothstep(.034,.367,ray.y);
 let west=pow(max(0.,dot(ray.xz,vec2<f32>(-.987688,-.156434))),6.);
 let east=pow(max(0.,ray.x),5.);
 let ribbon=exp(-pow(abs(ray.y-.139)*6.25,2.));
 // The river horizon is warmer than the zenith. Keep the bands offset
 // from the moon, with a deep indigo opening for the upper silhouettes.
 let pearl=exp(-pow(abs(ray.y-.071)*14.8,2.));
 let base=mix(vec3<f32>(.033,.057,.324),vec3<f32>(.003,.012,.079),blue);
 let backdrop=base+vec3<f32>(.83,.036,.204)*ribbon*(.106+west*.91+east*.54)
  +vec3<f32>(.31,.058,.028)*pearl*(.32+.46*west+.48*east);
 let glow=(.37+.51*ribbon)*smoothstep(.002,.094,ray.y);
 let outputAlpha=opacity+(1.-opacity)*glow;
 let light=(source+cloud.rgb*cloud.a*(1.-alpha)+backdrop*glow*(1.-opacity))/max(.001,outputAlpha);
 return SurfaceData(vec3<f32>(0.),input.vertexNormalWS,0.,1.,light,1.,outputAlpha,0.);
}
