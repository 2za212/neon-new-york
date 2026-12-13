#define_import_path shanghai::street_finishes
#import shanghai::city_night::{cityNoise}

fn pavingNoise(p:vec2<f32>,footprint:f32)->f32 {
 if(footprint>=.78){return 1.0075;}
 let close=1.-smoothstep(.06,.28,footprint);
 let midrange=1.-smoothstep(.19,.78,footprint);
 let repairTone=mix(.5,cityNoise(floor(p/vec2<f32>(1.65,.93))),midrange);
 if(close<=0.){return .95+.115*repairTone;}
 let aggregate=cityNoise(floor(p/vec2<f32>(.14,.17)));
 return .95+.115*repairTone+close*.23*(aggregate-.5);
}

fn panelSeam(uv:vec2<f32>,width:vec2<f32>,footprint:f32)->f32 {
 if(footprint>=.225){return 0.;}
 let within=fract(uv);
 let edge=min(within,1.-within)*width;
 let visible=1.-smoothstep(.052,.225,footprint);
 return (1.-smoothstep(.010,.041,min(edge.x,edge.y)))*visible;
}

fn roofFinish(p:vec2<f32>,footprint:f32,metal:bool)->f32 {
 if(footprint>=.43){return 1.;}
 let extent=select(vec2<f32>(1.42,.98),vec2<f32>(.62,2.20),metal);
 var cells=p/extent;
 cells.x+=select(.5*(floor(cells.y)%2.),0.,metal);
 let panelTone=cityNoise(floor(cells));
 let visible=1.-smoothstep(.06,.43,footprint);
 return 1.+(.16*(panelTone-.5)-.23*panelSeam(cells,extent,footprint))*visible;
}

fn checkpointPaving(color:vec3<f32>,metres:vec2<f32>,pitch:vec2<f32>,footprint:f32,tint:vec3<f32>)->vec3<f32>{
 var tiles=metres/pitch;
 tiles.x+=.5*(floor(tiles.y)-2.*floor(tiles.y*.5));
 let joint=panelSeam(tiles,pitch,footprint);
 let aggregate=pavingNoise(metres,footprint)-1.;
 let patchTone=cityNoise(floor(tiles))-.5;
 return (color+tint*(1.+.33*patchTone))*(1.+.38*aggregate-.30*joint);
}

fn precinctLamp(base:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,source:vec3<f32>,tint:vec3<f32>,radius:f32,power:f32)->vec3<f32>{
 let ray=source-wp;
 let lengthToLamp=length(ray);
 let coverage=max(0.,1.-lengthToLamp/radius);
 let direction=.20+.80*max(0.,dot(n,ray/max(.001,lengthToLamp)));
 return (base*.78+vec3<f32>(.091))*tint*coverage*coverage*direction*power;
}

fn yardPaving(color:vec3<f32>,metres:vec2<f32>,footprint:f32,halfSpan:vec2<f32>,tint:vec3<f32>)->vec3<f32>{
 let extent=abs(metres)/halfSpan;
 let fade=1.-smoothstep(.76,1.,max(extent.x,extent.y));
 let apron=checkpointPaving(color,metres,vec2<f32>(1.42,.86),footprint,tint);
 return mix(color,apron,fade);
}

// Select local coefficients first. Only the selected lamps need falloff math,
// and all unmarked service yards use the same paving evaluation.
struct SiteLamp {pos:vec3<f32>,tint:vec3<f32>,radius:f32,power:f32}
struct ServicePaving {center:vec2<f32>,span:vec2<f32>,tint:vec3<f32>}

fn serviceAreas(inputColor:vec3<f32>,base:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,footprint:f32,ground:bool)->vec3<f32>{
 var color=inputColor;
 var lampA:SiteLamp;
 var lampB:SiteLamp;
 var apron:ServicePaving;
 let aa=clamp(footprint*.7,.022,.20);
 if(wp.x> -190.&&wp.x<226.&&wp.z> -370.&&wp.z< -185.){
  // Service recesses below the surveyed residential and workshop podiums.
  let lights=array<vec4<f32>,9>(
   vec4<f32>(-120.1,2.72,-292.0,0.),
   vec4<f32>(-132.05,2.71,-212.9,1.),
   vec4<f32>(-97.59,2.93,-205.6,1.),
   vec4<f32>(-126.52,2.78,-257.1,0.),
   vec4<f32>(-111.83,2.77,-345.90,1.),
   vec4<f32>(23.28,2.80,-318.02,1.),
   vec4<f32>(77.36,2.59,-316.94,0.),
   vec4<f32>(135.08,2.74,-306.12,1.),
   vec4<f32>(173.60,2.86,-283.91,0.));
  for(var i=0;i<9;i++){
   let lamp=lights[i];
   let distance=abs(wp.xz-lamp.xz);
   if(max(distance.x,distance.y)>8.2){continue;}
   let tint=mix(vec3<f32>(1.,.73,.47),vec3<f32>(.68,.88,1.),lamp.w);
   color+=precinctLamp(base,wp,n,lamp.xyz,tint,8.25,2.45);
   if(ground&&wp.y<.92){
    let apronTint=mix(vec3<f32>(.037,.030,.023),vec3<f32>(.028,.039,.042),lamp.w);
    color=yardPaving(color,wp.xz-lamp.xz,footprint,vec2<f32>(5.4,4.15),apronTint);
   }
  }
  lampA=SiteLamp(vec3<f32>(211.65,2.74,-212.8),vec3<f32>(.84,.89,1.),6.8,2.35);
 }else if(wp.x> -1800.&&wp.x< -1570.&&wp.z>178.&&wp.z<227.){
  // The grain-port transfer shed, tanker loading bay and unloading shed keep different aprons.
  if(wp.x< -1742.){
   apron=ServicePaving(vec2<f32>(-1763.9,191.8),vec2<f32>(7.6,8.0),vec3<f32>(.079,.060,.038));
   lampA=SiteLamp(vec3<f32>(-1763.5,3.1,194.0),vec3<f32>(1.,.83,.57),6.65,1.60);
  }else if(wp.x< -1615.){
   if(ground){
    let pad=wp.xz-vec2<f32>(-1625.7,213.2);
    color=yardPaving(color,pad,footprint,vec2<f32>(8.3,7.4),vec3<f32>(.040,.057,.065));
    let edge=1.-smoothstep(.076-aa,.076+aa,abs(pad.y+1.62));
    let wear=smoothstep(.10,.26,fract(pad.x/1.08));
    color+=vec3<f32>(.147,.101,.038)*edge*wear*(1.-smoothstep(4.65,7.95,abs(pad.x)));
   }
  }else{
   if(ground){
    let pad=wp.xz-vec2<f32>(-1594.9,190.0);
    color=yardPaving(color,pad,footprint,vec2<f32>(12.6,6.7),vec3<f32>(.071,.055,.038));
    let lane=1.-smoothstep(.085-aa,.085+aa,abs(pad.y+1.4));
    color+=vec3<f32>(.180,.112,.033)*lane*(1.-smoothstep(8.1,12.4,abs(pad.x)));
   }
   lampA=SiteLamp(vec3<f32>(-1599.9,3.7,193.0),vec3<f32>(1.,.77,.47),7.65,2.25);
   lampB=SiteLamp(vec3<f32>(-1591.8,3.8,193.8),vec3<f32>(1.,.80,.54),7.35,2.10);
  }
 }else if(wp.x> -1787.&&wp.x< -1761.&&wp.z> -368.&&wp.z< -346.){
  apron=ServicePaving(vec2<f32>(-1774.25,-354.5),vec2<f32>(6.2,5.9),vec3<f32>(.038,.058,.059));
  lampA=SiteLamp(vec3<f32>(-1773.4,2.9,-355.5),vec3<f32>(1.,.75,.48),6.95,2.25);
 }else if(wp.x> -1567.&&wp.x< -1545.&&wp.z> -119.&&wp.z< -101.){
  apron=ServicePaving(vec2<f32>(-1554.8,-111.6),vec2<f32>(6.5,6.3),vec3<f32>(.049,.058,.061));
  lampA=SiteLamp(vec3<f32>(-1554.65,2.38,-109.9),vec3<f32>(1.,.78,.51),6.7,2.80);
 }else if(wp.x> -1650.&&wp.x< -1626.&&wp.z>671.&&wp.z<692.){
  apron=ServicePaving(vec2<f32>(-1637.2,682.8),vec2<f32>(5.,5.7),vec3<f32>(.041,.063,.073));
  lampA=SiteLamp(vec3<f32>(-1638.0,2.83,681.25),vec3<f32>(.63,.85,1.),7.4,2.6);
 }else if(wp.x> -653.&&wp.x< -631.&&wp.z> -139.&&wp.z< -116.){
  apron=ServicePaving(vec2<f32>(-640.20,-130.3),vec2<f32>(6.6,6.4),vec3<f32>(.058,.052,.031));
  lampA=SiteLamp(vec3<f32>(-639.45,2.44,-129.9),vec3<f32>(1.,.79,.53),7.0,1.70);
 }else if(wp.x> -1173.&&wp.x< -1148.&&wp.z>882.&&wp.z<905.){
  apron=ServicePaving(vec2<f32>(-1159.85,890.6),vec2<f32>(6.9,5.4),vec3<f32>(.046,.064,.069));
  lampA=SiteLamp(vec3<f32>(-1158.8,3.0,892.08),vec3<f32>(.65,.90,1.),7.1,1.90);
 }else if(wp.x> -142.&&wp.x< -121.&&wp.z> -41.&&wp.z< -21.){
  lampA=SiteLamp(vec3<f32>(-131.2,2.55,-32.5),vec3<f32>(1.,.79,.53),6.35,2.36);
 }else if(wp.x> -47.&&wp.x< -26.&&wp.z> -84.&&wp.z< -59.){
  lampA=SiteLamp(vec3<f32>(-37.82,2.64,-70.51),vec3<f32>(.73,.91,1.),6.9,2.5);
 }else if(wp.x> -175.&&wp.x< -68.&&wp.z>551.&&wp.z<593.){
  if(abs(wp.x+161.5)<10.5){
   apron=ServicePaving(vec2<f32>(-161.7,565.6),vec2<f32>(7.55,8.6),vec3<f32>(.040,.066,.072));
   lampA=SiteLamp(vec3<f32>(-161.85,2.93,568.4),vec3<f32>(.70,.91,1.),8.55,2.48);
  }else if(abs(wp.x+77.2)<8.9){
   lampA=SiteLamp(vec3<f32>(-77.31,2.64,584.4),vec3<f32>(.79,.87,1.),7.0,2.72);
  }
 }else if(wp.x>1694.&&wp.x<1720.&&wp.z>146.&&wp.z<172.){
  apron=ServicePaving(vec2<f32>(1705.2,157.3),vec2<f32>(9.0,7.1),vec3<f32>(.040,.060,.068));
  lampA=SiteLamp(vec3<f32>(1707.8,3.43,157.5),vec3<f32>(.75,.90,1.),7.8,1.9);
 }else if(wp.x>1740.&&wp.x<1769.&&wp.z>677.&&wp.z<710.){
  let berth=wp.z<694.;
  let workPoint=select(vec2<f32>(1748.0,700.9),vec2<f32>(1758.2,686.4),berth);
  let tint=select(vec3<f32>(1.,.76,.49),vec3<f32>(.60,.93,.92),berth);
  apron=ServicePaving(workPoint,vec2<f32>(8.1,6.55),tint*.064);
  lampA=SiteLamp(vec3<f32>(workPoint.x,2.78,workPoint.y),tint,7.85,2.45);
 }else if(wp.x>1650.&&wp.x<1678.&&wp.z>878.&&wp.z<911.){
  apron=ServicePaving(vec2<f32>(1663.3,897.1),vec2<f32>(6.15,6.8),vec3<f32>(.042,.055,.061));
  lampA=SiteLamp(vec3<f32>(1662.94,2.74,895.8),vec3<f32>(.87,.96,1.),7.15,2.25);
 }else if(wp.x> -478.&&wp.x< -440.&&wp.z>125.&&wp.z<149.){
  apron=ServicePaving(vec2<f32>(-461.3,137.1),vec2<f32>(9.25,6.6),vec3<f32>(.055,.063,.062));
  lampA=SiteLamp(vec3<f32>(-460.15,3.72,136.5),vec3<f32>(.80,.91,1.),8.15,2.2);
 }
 if(ground&&apron.span.x>0.){color=yardPaving(color,wp.xz-apron.center,footprint,apron.span,apron.tint);}
 if(lampA.radius>0.){color+=precinctLamp(base,wp,n,lampA.pos,lampA.tint,lampA.radius,lampA.power);}
 if(lampB.radius>0.){color+=precinctLamp(base,wp,n,lampB.pos,lampB.tint,lampB.radius,lampB.power);}
 return color;
}

fn precinctFinish(inputColor:vec3<f32>,base:vec3<f32>,wp:vec3<f32>,n:vec3<f32>,footprint:f32,structural:bool)->vec3<f32>{
 var color=inputColor;
 var lampA:SiteLamp;
 var lampB:SiteLamp;
 if(wp.y<-.32||wp.y>5.15){return color;}
 let ground=structural&&n.y>.78;
 let aa=clamp(footprint*.68,.025,.30);
 if(wp.x>-.8&&wp.x<29. && wp.z>409. && wp.z<424.){
  if(ground&&wp.y>.18&&wp.y<.8){
   // Broad granite units and a continuous pale band at the foot of the tower podium.
   let fade=(1.-smoothstep(10.,14.,abs(wp.x-14.)))*(1.-smoothstep(5.7,7.3,abs(wp.z-416.5)));
   let slab=checkpointPaving(color,wp.xz,vec2<f32>(1.50,.93),footprint,vec3<f32>(.054,.047,.050));
   let band=1.-smoothstep(.16-aa,.16+aa,abs(wp.z-411.8));
   color=mix(color,slab+band*vec3<f32>(.118,.093,.065),fade);
  }
 }else if(wp.x>-.8&&wp.x<31. && wp.z>360. && wp.z<377.){
  // Warm maintenance lights from the original canopy and a cool stone landing at the water edge.
  if(ground&&wp.y>.40&&wp.y<1.45){
   let fade=(1.-smoothstep(10.7,15.,abs(wp.x-15.)))*(1.-smoothstep(3.7,5.0,abs(wp.z-367.)));
   let slab=checkpointPaving(color,wp.xz,vec2<f32>(1.26,.70),footprint,vec3<f32>(.040,.061,.063));
   let edge=1.-smoothstep(.085-aa,.085+aa,abs(wp.z-365.62));
   color=mix(color,slab+edge*vec3<f32>(.094,.106,.079),fade);
  }
  lampA=SiteLamp(vec3<f32>(11.1,2.65,368.2),vec3<f32>(1.,.77,.50),7.0,2.5);
  lampB=SiteLamp(vec3<f32>(22.5,2.95,367.3),vec3<f32>(.77,.85,1.),7.0,2.2);
 }else if(wp.x>1540. && wp.x<1581. && wp.z>102. && wp.z<137.){
  let axis=vec2<f32>(.90607,.42313);
  let delta=wp.xz-vec2<f32>(1555.1,113.4);
  let p=vec2<f32>(dot(delta,axis),dot(delta,vec2<f32>(-axis.y,axis.x)));
  if(ground&&wp.y<.68){
   let fade=(1.-smoothstep(10.6,16.9,abs(p.x)))*(1.-smoothstep(4.8,7.5,abs(p.y)));
   let apron=checkpointPaving(color,p,vec2<f32>(1.76,1.14),footprint,vec3<f32>(.036,.043,.045));
   let line=1.-smoothstep(.105-aa,.105+aa,abs(abs(p.y)-2.93));
   let dash=smoothstep(.34,.58,fract((p.x+.28)/1.34));
   color=mix(color,apron+line*dash*vec3<f32>(.225,.137,.049),fade);
  }
  // The release kiosk has a dark splash guard and an ochre datum below the service window.
  let kiosk=wp.xz-vec2<f32>(1567.882,119.252);
  if(structural&&abs(n.y)<.4&&abs(kiosk.x)<4.25&&abs(kiosk.y)<3.65&&wp.y<3.03){
   let guard=(1.-smoothstep(.99,1.08,wp.y))*smoothstep(.25,.45,wp.y);
   let datum=(1.-smoothstep(.06-aa,.06+aa,abs(wp.y-1.10)))*smoothstep(.8,1.1,wp.y);
   let stripe=panelSeam(vec2<f32>((wp.x*n.z-wp.z*n.x)/.72,wp.y/.50),vec2<f32>(.72,.50),footprint);
   color=color*(1.-.52*guard-.26*stripe)+datum*vec3<f32>(.245,.133,.047);
  }
  lampA=SiteLamp(vec3<f32>(1564.4,3.15,119.8),vec3<f32>(.71,.86,1.),6.35,2.0);
 }else if(wp.x>49.&&wp.x<64.&&wp.z> -169.&&wp.z< -151.||
          wp.x>62.&&wp.x<78.&&wp.z> -254.&&wp.z< -236.){
  // The two lift approaches use the same loading slabs and separate attachment lights.
  let east=wp.z< -205.;
  let arrival=select(vec2<f32>(52.013,-160.934),vec2<f32>(65.467,-245.875),east);
  let delta=wp.xz-arrival;
  let paint=select(vec3<f32>(.146,.094,.042),vec3<f32>(.055,.142,.151),east);
  if(ground&&wp.y<.45){
   let fade=(1.-smoothstep(4.2,7.3,length(delta)))*smoothstep(-2.9,-1.0,delta.x);
   let slab=checkpointPaving(color,delta,vec2<f32>(1.35,.84),footprint,paint*.51);
   let stripe=1.-smoothstep(.09-aa,.09+aa,abs(abs(delta.y)-1.15));
   let dashed=smoothstep(.16,.26,fract((delta.x+.6)/1.15));
   color=mix(color,slab+paint*stripe*dashed,fade);
  }
  let lamp=vec3<f32>(arrival.x+.85,2.85,arrival.y+.14);
  let tint=select(vec3<f32>(1.,.72,.43),vec3<f32>(.57,.90,1.),east);
  lampA=SiteLamp(lamp,tint,7.4,3.55);
 }else if(wp.x>990. && wp.x<1028. && wp.z> -911. && wp.z< -886.){
  // The dye works puts a warm furnace/work lamp at the dispatch bay and uses broad concrete plates.
  if(ground&&wp.y<.48){
   let fade=(1.-smoothstep(10.,17.,abs(wp.x-1009.)))*(1.-smoothstep(5.0,8.6,abs(wp.z+898.4)));
   let apron=checkpointPaving(color,wp.xz,vec2<f32>(1.82,1.15),footprint,vec3<f32>(.047,.039,.031));
   let edge=1.-smoothstep(.07-aa,.07+aa,abs(wp.z+901.4));
   color=mix(color,apron+edge*vec3<f32>(.195,.095,.028),fade);
  }
  lampA=SiteLamp(vec3<f32>(1005.6,2.68,-901.8),vec3<f32>(1.0,.58,.31),8.4,3.1);
  lampB=SiteLamp(vec3<f32>(1016.6,3.18,-903.7),vec3<f32>(1.,.78,.45),7.2,2.5);
 }else if(wp.x>625. && wp.x<658. && wp.z>111. && wp.z<139.){
  lampA=SiteLamp(vec3<f32>(637.2,2.22,125.4),vec3<f32>(1.,.76,.48),8.3,2.5);
  lampB=SiteLamp(vec3<f32>(648.8,2.53,122.9),vec3<f32>(.76,.91,1.),7.3,2.3);
 }else if(wp.x>117. && wp.x<148. && wp.z>891. && wp.z<921.){
  lampA=SiteLamp(vec3<f32>(128.3,2.85,901.5),vec3<f32>(.86,1.,.77),9.0,2.3);
  lampB=SiteLamp(vec3<f32>(137.7,2.79,908.5),vec3<f32>(1.,.67,.40),8.0,2.1);
 }else if(wp.x>45. && wp.x<64. && wp.z> -64. && wp.z< -46.){
  lampA=SiteLamp(vec3<f32>(53.2,2.85,-55.7),vec3<f32>(1.,.77,.48),7.0,2.55);
 }else if(wp.x>94. && wp.x<110. && wp.z>60. && wp.z<76.){
  lampA=SiteLamp(vec3<f32>(101.7,2.7,67.0),vec3<f32>(.66,.90,1.),7.2,2.65);
 }
 if(lampA.radius>0.){color+=precinctLamp(base,wp,n,lampA.pos,lampA.tint,lampA.radius,lampA.power);}
 if(lampB.radius>0.){color+=precinctLamp(base,wp,n,lampB.pos,lampB.tint,lampB.radius,lampB.power);}
 return serviceAreas(color,base,wp,n,footprint,ground);
}
