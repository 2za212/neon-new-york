#define_import_path shanghai::spirit_contact

fn spiritContact(pos:vec3<f32>,normal:vec3<f32>,pulse:vec4<f32>,strength:f32)->vec3<f32>{
 if(strength<=.001){return vec3<f32>(0.);}
 let offset=pos-pulse.xyz;
 let distance=length(offset.xz);
 let climb=max(0.,offset.y)*.48+max(0.,-offset.y)*.28;
 let after=pulse.w-distance-climb;
 let vertical=1.-smoothstep(3.,24.,abs(offset.y));
 let limit=(1.-smoothstep(99.5,100.6,distance))*vertical;
 let front=(1.-smoothstep(.22,1.75,abs(after)))*.78;
 let shoulder=smoothstep(-.8,.7,after)*(1.-smoothstep(1.6,6.,after));
 let residue=smoothstep(.3,4.,after)*(1.-smoothstep(5.,17.,after));
 // Follow the actual surface. On walls the bright edge climbs before the mottled wake fades.
 let plane=select(pos.zy,pos.xy,abs(normal.x)<abs(normal.z));
 let grain=floor(mix(plane,pos.xz,smoothstep(.3,.8,abs(normal.y)))*5.);
 let noise=fract(sin(dot(grain,vec2<f32>(12.9898,78.233)))*43758.5453);
 let specks=step(.84,noise)*(shoulder*.20+residue*.22);
 let cool=vec3<f32>(.10,.56,.40)*(shoulder*.87+residue*.40);
 let crest=vec3<f32>(.38,1.16,.84)*(front+specks);
 return (cool+crest)*(strength*limit);
}
