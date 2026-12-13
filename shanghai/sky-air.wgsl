#define_import_path shanghai::sky_air

fn cityAir(p:vec2<f32>,air:texture_2d<f32>,airSampler:sampler)->vec4<f32> {
 // Extents of the 20-metre lamp field in sky-weather.ts.
 let raw=(p+vec2<f32>(2560.,1664.))/vec2<f32>(5120.,3840.);
 let edge=min(min(raw.x,1.-raw.x),min(raw.y,1.-raw.y));
 let fade=smoothstep(0.,.08,edge);
 let packed=textureSampleLevel(air,airSampler,clamp(raw,vec2<f32>(.0025),vec2<f32>(.9975)),0.);
 return vec4<f32>(packed.rgb*packed.rgb,packed.a)*fade;
}

fn skyMoonlight(ray:vec3<f32>,moon:vec3<f32>)->vec3<f32> {
 let away=max(0.,1.-dot(ray,moon));
 return vec3<f32>(.62,.78,1.)*(.069*exp(-away*63.)+.042*exp(-away*520.));
}

fn cloudUnderside(p:vec2<f32>,ray:vec3<f32>,time:f32,moon:vec3<f32>,pulse:f32,
                   clouds:texture_2d<f32>,deckSampler:sampler,
                   haze:texture_2d<f32>,hazeSampler:sampler)->vec4<f32> {
 // A horizontal layer drifts downstream. This same lookup lights the water.
 let world=p-vec2<f32>(.68,-.21)*time;
 let aligned=vec2<f32>(world.x+.32*world.y,world.y-.17*world.x);
 let uv=aligned/vec2<f32>(3110.,2090.)+vec2<f32>(.785,.857);
 let elevation=max(0.,ray.y);
 // Painted cloud ledges. A second, sharper octave breaks up the silhouettes.
 let coord=uv*vec2<f32>(1.30,1.74);
 let field=textureSampleLevel(clouds,deckSampler,fract(coord),0.).rgb;
 let grain=textureSampleLevel(clouds,deckSampler,fract(coord*3.12+vec2<f32>(.78,.43)),0.).gb;
 let lit=textureSampleLevel(clouds,deckSampler,fract(coord+moon.xz*.007),0.).rg;
 let air=cityAir(p,haze,hazeSampler);
 let density=dot(field,vec3<f32>(.67,.22,.11))+.14*(grain.x-.5)+.084*(grain.y-.5)-.036*air.a;
 let edge=.589+.045*smoothstep(.37,.8,elevation);
 let shape=smoothstep(edge-.007,edge+.003,density);
 let contour=smoothstep(edge+.005,edge+.012,density)-smoothstep(edge+.017,edge+.026,density);
 let rim=1.-smoothstep(edge+.001,edge+.009,density);
 let split=smoothstep(.0,.066,dot(field.rg-lit,vec2<f32>(.67,.33)));
 let deep=smoothstep(edge+.045,edge+.055,density);
 let tint=mix(vec3<f32>(.23,.073,.19),vec3<f32>(.034,.19,.41),smoothstep(.20,.69,ray.y));
 let under=mix(vec3<f32>(.028,.031,.097),vec3<f32>(.010,.013,.048),deep);
 let ridge=(rim*.91+contour*.16+.14*split)*(.22+split*.83+grain.x*.21);
 let colour=under+tint*ridge+air.rgb*(.084+.052*field.g)+skyMoonlight(ray,moon)*.21;
 let outer=max(abs(p.x)/3850.,abs(p.y-245.)/3050.);
 let gap=smoothstep(.006,.024,1.-dot(ray,moon));
 let visible=smoothstep(.072,.19,elevation)*(1.-smoothstep(.72,.98,outer));
 return vec4<f32>(colour,shape*.86*visible*gap);
}

fn skySurfaceBounce(sky:vec3<f32>,base:vec3<f32>,n:vec3<f32>)->vec3<f32> {
 let upward=max(n.y,0.);
 return sky*base*(.033+.075*upward);
}
