#define_import_path shanghai::fleet_night

fn fleetFinish(st:f32,tag:f32,uv:vec2<f32>,n:vec3<f32>,diffuse:vec3<f32>,view:vec3<f32>,uvWidth:vec2<f32>)->vec3<f32>{
 // Raised seams, door handles and wheel hubs share the original vehicle
 // atlas. The side coordinates are in metres, so details stay locked to
 // the body as it changes heading. Filter subpixel fittings at a distance.
 let taxi=tag<1.5;
 let bus=tag>1.5 && tag<2.5;
 let fine=1.-smoothstep(.024,.115,max(uvWidth.x,uvWidth.y));
 let edge=1.-clamp(abs(dot(n,view)),0.,1.);
 let glint=vec3<f32>(.088,.175,.234)*edge*edge;
 let lamp=vec3<f32>(.84,1.39,1.73);
 let amber=vec3<f32>(1.56,.72,.146);
 let tiles=abs(fract(vec2<f32>(uv.x*5.,uv.y*12.5))-.5);
 if (st>222.5 && st<223.5){
  return lamp*(1.48-.51*fine*step(.39,tiles.x));
 }
 if (st>223.5 && st<224.5){
  return vec3<f32>(2.05,.056,.022)*(1.-.51*fine*step(.41,tiles.y));
 }
 if (st>224.5 && st<225.5){
  // Two rows of black glass chequers on the backlit cab beacon.
  let check=step(.5,fract(uv.x*6.))!=step(.5,fract((uv.y-1.645)*5.));
  let ink=select(0.,1.,check && abs(uv.x)<.20 && abs(uv.y-1.75)<.085);
  let led=step(.37,tiles.x)*.67+step(.41,tiles.y)*.24;
  return amber*select(1.-fine*led,1.24-ink*fine*1.19,taxi);
 }
 if ((st>221.5 && st<222.5)||st>229.5){
  let t=clamp((uv.y-select(1.04,1.19,bus||tag>3.5))/select(.36,.6,bus||tag>3.5),0.,1.);
  let passenger=st<229.5 && bus;
  let shade=select(vec3<f32>(.021,.076,.12),vec3<f32>(.42,.24,.105),passenger);
  let bay=fract((uv.x+.247)/.802);
  let seat=(1.-smoothstep(.14,.21,abs(bay-.5)))*(1.-smoothstep(.42,.58,t));
  let rim=step(.89,t)+1.-step(.085,t);
  let frame=min(bay,1.-bay);
  let post=select(1.-smoothstep(.042,.071,frame),1.-smoothstep(.026,.054,abs(abs(uv.x)-.586)),st>229.5);
  let curtain=step(.66,fract(uv.x*.73+t*.31));
  let stripe=step(.87,fract(uv.x*.73+t*.31));
  let reflection=vec3<f32>(.051,.185,.29)*curtain+vec3<f32>(.24,.062,.077)*stripe;
  let pane=shade*(.42+t*.8)*(1.-select(.13,.78,passenger)*seat*fine)+glint+
    select(lamp,amber,passenger)*(.028+.195*rim*fine)+reflection*(.23+.36*t)*fine;
  return mix(pane,vec3<f32>(.011,.019,.043)+glint*.25,post*.87*fine);
 }
 if(st>225.5 && st<226.5){return vec3<f32>(.009,.013,.021)+glint*.074;}
 if(st>226.5 && st<227.5){
  let lip=step(.096,abs(uv.y-.32));
  let spoke=step(.39,abs(fract(uv.x*12.5)-.5));
  return vec3<f32>(.086,.137,.182)*(1.+(.83*lip-.57*spoke)*fine)+glint;
 }
 if(st>227.5 && st<228.5){
  let ivory=step(.5,fract(uv.x*5.7))!=step(.5,fract((uv.y-.79)*12.5));
  let band=mix(.25,select(.018,.53,ivory),fine);
  return select(lamp*.32,vec3<f32>(band)*vec3<f32>(1.,.94,.74),taxi);
 }
 if(st>228.5){return vec3<f32>(.016,.024,.035)+glint*.21;}
 var paint=select(vec3<f32>(.105,.241,.288),vec3<f32>(.49,.051,.092),tag<3.5);
 if(taxi){paint=vec3<f32>(1.,.46,.034);}
 if(bus){paint=select(vec3<f32>(.018,.32,.33),vec3<f32>(.61,.68,.62),uv.y>.87);}
 let endFace=tag-round(tag);
 if(abs(endFace)>.08){
  let u=abs(uv.x);
  // Dark inset grille, reflective plate and rear windscreen on the cabin.
  if(u<.39 && abs(uv.y-.708)<.094){
   let grille=vec3<f32>(.021,.039,.055)+glint;
   let plate=vec3<f32>(.056,.219,.334)+vec3<f32>(.52)*fine*step(.42,fract(uv.x*16.));
   return select(grille,plate,u<.22 && abs(uv.y-.71)<.061);
  }
  if(endFace<0. && tag<3.5 && u<.693 && uv.y>1.112 && uv.y<select(1.446,1.89,bus)){
   let brake=select(0.,1.,u<.215 && abs(uv.y-1.381)<.032 && !bus);
   return vec3<f32>(.024,.066,.104)+glint+brake*vec3<f32>(1.1,.038,.019);
  }
 }
 if(bus && n.y>.9 && abs(uv.x+.8)<.82 && abs(uv.y)<.55){
  return vec3<f32>(.067,.115,.153)*(1.-.51*fine*step(.44,fract(uv.x*9.)))+glint;
 }
 if(abs(endFace)<.08&&abs(n.y)<.35){
  let panel=fract((uv.x+.383)/select(1.21,1.08,taxi));
  let joint=1.-smoothstep(.007,.025,min(panel,1.-panel));
  let sill=1.-smoothstep(.013,.031,abs(uv.y-.629));
  let handle=step(.73,panel)*(1.-step(.896,panel))*(1.-smoothstep(.018,.029,abs(uv.y-.955)));
  let trim=step(.012,uv.y)*step(uv.y,1.09)*fine;
  paint*=1.-(.65*joint+.45*sill)*trim;
  paint=mix(paint,vec3<f32>(.091,.16,.216),handle*fine);
  paint+=vec3<f32>(.58,.88,1.)*handle*fine*step(.96,uv.y);
  paint*=1.-.36*step(uv.y,.56);
 }
 let clearcoat=smoothstep(.25,.92,n.y)*.14;
 let skirt=select(.74,1.,uv.y>.79||n.y>.5);
 return paint*(diffuse+vec3<f32>(.245,.21,.17))*skirt+glint+lamp*clearcoat*.41;
}
