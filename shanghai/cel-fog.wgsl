#define_import_path shanghai::cel_fog

fn cityFogAmounts(position:vec3<f32>,plane:vec4<f32>,density:f32,maxOpacity:f32)->vec2<f32> {
 // The camera plane evaluates positive view depth for the perspective camera.
 let t=density*max(0.,dot(vec4<f32>(position,1.),plane));
 let haze=1.-exp(-t*t);
 let q=haze*5.;
 let band=floor(q);
 return maxOpacity*vec2<f32>(haze,(band+smoothstep(.80,1.,q-band))/5.);
}

fn cityOpaqueFog(color:vec3<f32>,tint:vec3<f32>,fog:vec2<f32>)->vec3<f32> {
 // The existing HDR compositor applies fog.x, yielding fog.y on screen.
 return color+(color-tint)*((fog.x-fog.y)/(1.-fog.x));
}
