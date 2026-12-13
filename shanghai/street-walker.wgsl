#define_import_path shanghai::street_walker
#import shanghai::haipai::{nightInk}

// Street lights are in world metres. Use the same samples for a passer's coat
// and canopy so a moving figure picks up colour from each shop in turn.
fn walkerFinish(style:f32,base:vec3<f32>,n:vec3<f32>,diffuse:vec3<f32>,wp:vec3<f32>,pool:vec4<f32>)->vec3<f32>{
 let height=smoothstep(.16,1.18,wp.y);
 let warm=vec3<f32>(.22,.177,.152)+pool.rgb*(.37+pool.a*.46);
 let cool=vec3<f32>(.077,.121,.236)*max(0.,-n.z);
 let lighting=(warm+cool+diffuse*1.34)*(.76+.24*height);
 let shoulder=max(0.,n.y);
 let bounce=vec3<f32>(.019,.042,.073)*shoulder+vec3<f32>(.013,.006,.022)*max(0.,n.x);
 let body=nightInk(base*lighting)+bounce*sqrt(base)+vec3<f32>(.003,.004,.009);
 // A backlit, translucent silk edge, cooler highlights on the wet top
 // and darker folds underneath. No transparency pass or additional samples.
 if(style>170.1&&style<170.4){
  let silk=base*(vec3<f32>(.28+.18*shoulder)+pool.rgb*.19);
  return (body+silk)*(.78+.22*n.y)+shoulder*vec3<f32>(.027,.037,.057);
 }
 // The cheek, ear and hair are tagged in the existing vertex channel.
 // A warm reflected fill on skin and a cool rim on wet hair help retain
 // the small facial planes under the changing colours of the storefront.
 if(style>170.4&&style<170.5){
  let skin=base*vec3<f32>(.162,.109,.074)*(.79+.21*n.y);
  let hair=(vec3<f32>(.019,.029,.059)+pool.rgb*.023)*(.22+.78*shoulder);
  return body+select(skin,hair,style>170.46);
 }
 let power=select(0.,.37,style>170.5);
 let display=select(power,1.09,style>171.5);
 return body+base*display;
}
