#define_import_path shanghai::sky_koi

// Light is emitted through dyed glass scales. Position is expressed in the
// fish's own voxel grid, so reflections travel along it as its parent swims.
fn koiFinish(style:f32, phase:f32, pos:vec2<f32>, normal:vec3<f32>,
             time:f32, motion:f32)->vec3<f32>{
 let kind=round(style);
 let clock=time*motion;
 let boxLight=.79+.21*max(0.,dot(normal,vec3<f32>(.29,.811,-.497)))+.071*normal.y;
 if(kind>217.5){
  let drift=.5+.5*sin(phase*1.73-clock*2.16+pos.x*.253);
  let beat=drift*drift*(3.-2.*drift);
  let tint=select(vec3<f32>(2.35,.59,.025),vec3<f32>(2.50,1.88,.78),kind>218.5);
  return tint*(.055+beat*beat*1.32)*boxLight;
 }
 // Ink eyes stay black during a light wave. A separate ivory voxel catches
 // the same glint as the pale caudal tips, framed by an amber eye ring.
 if(kind==216.){return vec3<f32>(.014,.003,.017)*boxLight;}
 let tile=floor(pos+vec2<f32>(.5));
 let seed=fract(tile.x*.3151+tile.y*.5827+phase*.16);
 let along=pos.x*.142+pos.y*.067;
 let ripple=.5+.5*sin(along-clock*2.38+phase);
 let pearlWave=smoothstep(.81,.997,ripple);
 let fire=.5+.5*sin(pos.x*.494-pos.y*.14-clock*3.69+phase);
 let ray=step(.724,seed)*smoothstep(.59,.99,fire);
 let ridge=1.-smoothstep(.019,.090,abs(fract(pos.y+.50)-.16));
 let narrow=step(.93,fract(pos.x*.5+tile.y*.25));
 let fleck=(.36*ridge+.34*narrow)*step(.59,seed);
 let flicker=.88+.12*seed+.14*pearlWave+.19*ray;
 var shell=vec3<f32>(1.75,1.31,.816);
 if(kind==211.){shell=vec3<f32>(2.56,.235,.018);}
 if(kind==212.){shell=vec3<f32>(1.90,.036,.029);}
 if(kind==213.){shell=vec3<f32>(2.52,.48,.044);}
 if(kind==214.){shell=vec3<f32>(2.91,1.11,.095);}
 if(kind==215.){shell=vec3<f32>(2.58,2.26,1.69);}
 if(kind==217.){shell=vec3<f32>(1.16,.069,.023);}
 let edge=select(.25,.55,kind==214.||kind==215.);
 let vein=vec3<f32>(1.36,.832,.251)*(pearlWave*.18+ray*.24+fleck*.19)*edge;
 return shell*boxLight*flicker+vein;
}
