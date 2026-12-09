#define_import_path shanghai::cel_actor_light

fn actorLightBands(color:vec3<f32>,albedo:vec3<f32>,normal:vec3<f32>,
                   view:vec3<f32>,highlightGain:f32)->vec3<f32> {
 let luminance=dot(color,vec3<f32>(.213,.715,.072));
 let band=select(select(.73,.90,luminance>=.18),highlightGain,luminance>=.42);
 let shadow=1.-smoothstep(.06,.38,luminance);
 let key=.45+.55*max(0.,dot(normal,vec3<f32>(-.364,.733,-.575)));
 let rim=1.-clamp(dot(normal,view),0.,1.);
 let fill=(vec3<f32>(.016,.020,.031)+albedo*vec3<f32>(.085,.102,.125))*key;
 return color*band+shadow*(fill+vec3<f32>(.011,.024,.043)*rim*rim);
}
