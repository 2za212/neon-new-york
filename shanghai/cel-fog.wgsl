#define_import_path shanghai::cel_fog

fn cityFogAmounts(position:vec3<f32>,plane:vec4<f32>,density:f32,maxOpacity:f32)->vec2<f32> {
 // The camera plane evaluates positive view depth for the perspective camera.
 let t=density*max(0.,dot(vec4<f32>(position,1.),plane));
 let haze=1.-exp(-t*t);
 // Lighter haze above the building line. Keep a faint voxel shoulder
 // without the old 20% jumps across long roads when the camera turns.
 let q=haze*9.;
 let band=floor(q);
 let terraced=(band+smoothstep(.39,.96,q-band))/9.;
 let basin=1.-smoothstep(9.,136.,position.y);
 let drift=mix(haze,terraced,.135);
 let lowLayer=.21*basin*smoothstep(.065,.56,t);
 let amount=clamp(drift*(.865+.135*basin)+lowLayer*(1.-drift),0.,1.);
 return maxOpacity*vec2<f32>(haze,amount);
}

fn cityOpaqueFog(color:vec3<f32>,tint:vec3<f32>,fog:vec2<f32>)->vec3<f32> {
 // The existing HDR compositor applies fog.x, yielding fog.y on screen.
 return color+(color-tint)*((fog.x-fog.y)/(1.-fog.x));
}
