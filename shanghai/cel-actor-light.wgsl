#define_import_path shanghai::cel_actor_light

fn actorLightBands(color:vec3<f32>,albedo:vec3<f32>,normal:vec3<f32>,
                   view:vec3<f32>,highlightGain:f32)->vec3<f32> {
 let luminance=dot(color,vec3<f32>(.213,.715,.072));
 // Keep the cel steps, with short shoulders so walking past lamps does
 // not switch an entire patch of the robe between bands in one frame.
 let shade=mix(.78,.92,smoothstep(.157,.195,luminance));
 let band=mix(shade,highlightGain,smoothstep(.389,.449,luminance));
 let shadow=1.-smoothstep(.06,.38,luminance);
 let key=.46+.54*max(0.,dot(normal,vec3<f32>(-.364,.733,-.575)));
 let rim=1.-clamp(dot(normal,view),0.,1.);
 let fill=(vec3<f32>(.018,.024,.037)+albedo*vec3<f32>(.144,.167,.211))*key;
 // Cool sky on the crown, warm reflected light on the opposite side.
 // A grazing mask only lifts the dark silhouette, leaving lit faces alone.
 let reflected=smoothstep(-.43,.62,normal.x-.31*normal.z);
 let rimColor=mix(vec3<f32>(.046,.31,.48),vec3<f32>(.321,.119,.054),reflected);
 let edge=smoothstep(.21,.89,rim)*smoothstep(-.93,.04,normal.y);
 let moon=vec3<f32>(.044,.078,.16)*max(0.,normal.y);
 return color*band+shadow*(fill+edge*rimColor+moon*(.34+albedo.g))+.13*edge*rimColor;
}
