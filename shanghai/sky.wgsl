#define_import_path shanghai::sky
#import shanghai::sky_air::{cloudUnderside}
#import forgeax_material::parameters::{material, airGlow, airGlow_sampler, cloudPattern, cloudPattern_sampler}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let ray=normalize(-input.viewDirectionWS);
 let cloud=cloudUnderside(input.positionWS.xz,ray,input.frameTime,material.skyWeather.xyz,
  cloudPattern,cloudPattern_sampler,airGlow,airGlow_sampler);
 return SurfaceData(vec3<f32>(0.),input.vertexNormalWS,0.,1.,cloud.rgb,1.,cloud.a,0.);
}
