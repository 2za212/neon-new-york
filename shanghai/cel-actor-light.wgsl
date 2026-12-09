#define_import_path shanghai::cel_actor_light

fn actorLightBands(color:vec3<f32>,highlightGain:f32)->vec3<f32> {
 let luminance=dot(color,vec3<f32>(.213,.715,.072));
 let band=select(select(.55,.85,luminance>=.18),highlightGain,luminance>=.42);
 return color*band;
}
