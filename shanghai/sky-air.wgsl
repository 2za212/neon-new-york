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

fn cloudUnderside(p:vec2<f32>,ray:vec3<f32>,time:f32,moon:vec3<f32>,
                   clouds:texture_2d<f32>,deckSampler:sampler,
                   haze:texture_2d<f32>,hazeSampler:sampler)->vec4<f32> {
 // A horizontal layer drifts downstream. This same lookup lights the water.
 let world=p-vec2<f32>(.68,-.21)*time;
 let aligned=vec2<f32>(world.x+.32*world.y,world.y-.17*world.x);
 let uv=aligned/vec2<f32>(3110.,2090.)+vec2<f32>(.785,.857);
 let elevation=max(0.,ray.y);
 let mip=mix(2.45,.39,smoothstep(.07,.48,elevation));
 let field=textureSampleLevel(clouds,deckSampler,fract(uv),mip).rgb;
 let litSide=textureSampleLevel(clouds,deckSampler,fract(uv+moon.xz*.019),mip).r;
 let air=cityAir(p,haze,hazeSampler);
 let windGap=air.a*(.038+.049*field.b);
 let density=mix(field.r,field.g,.27)+.13*(field.b-.5);
 let cloud=smoothstep(.404+windGap,.567+windGap,density);
 let folds=smoothstep(.24,.73,.63*field.g+.37*field.b);
 let edges=4.*cloud*(1.-cloud);
 let ridge=max(0.,field.r-litSide)*3.4;
 let thickness=mix(.46,1.,cloud);
 let cityBounce=air.rgb*(.103+.133*folds+.069*edges)*thickness;
 let silver=vec3<f32>(.027,.046,.073)*(folds*.61+ridge+edges*.19);
 let shade=vec3<f32>(.013,.021,.038)*(.74+.84*field.b);
 let halo=skyMoonlight(ray,moon)*(.26+.41*ridge);

 // Thin, distant cloud edges merge into the background close to the horizon.
 let outer=max(abs(p.x)/3850.,abs(p.y-245.)/3050.);
 let visible=smoothstep(.034,.108,elevation)*(1.-smoothstep(.70,1.,outer));
 let suspendedMist=.16*max(air.r,max(air.g,air.b))*smoothstep(.24,.53,density);
 return vec4<f32>(shade+silver+cityBounce+halo,max(cloud*.94,suspendedMist)*visible);
}

fn skySurfaceBounce(sky:vec3<f32>,base:vec3<f32>,n:vec3<f32>)->vec3<f32> {
 let upward=max(n.y,0.);
 return sky*base*(.033+.075*upward);
}
