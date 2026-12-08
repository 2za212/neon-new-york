#define_import_path shanghai::river
#import shanghai::spirit_contact::{spiritContact}
#import forgeax_material::parameters::{material}
#import forgeax_material::surface_v1::{SurfaceData, SurfaceInput}

fn lampRibbon(p:vec2<f32>,eye:vec3<f32>,lamp:vec2<f32>,warp:f32)->f32 {
 let ray=lamp-p;
 let d=max(length(ray),1.);
 let dir=ray/d;
 let az=eye.xz/max(length(eye.xz),.01);
 let crossline=dot(az,vec2<f32>(-dir.y,dir.x));
 let band=1.-smoothstep(.018, .049+4.8/max(16.,d),abs(crossline+warp));
 return band*smoothstep(.58,.96,-dot(az,dir));
}

fn evaluate_surface(input:SurfaceInput)->SurfaceData {
 let p=input.positionWS.xz;
 let bank=input.uv0.y;
 let deep=clamp(bank/27.,0.,1.);
 let u=input.uv0.x-input.frameTime*(.43+1.15*deep);
 let breadth=p.y;
 // Long crests travel along the curved fairway. Short waves break up their edges.
 let drift=sin(.41*u+.086*breadth);
 let swell=sin(.152*u-.113*breadth+.32*drift);
 let band=sin(.238*u+.78*breadth+.51*swell+.20*drift);
 let ripple=sin(.57*u-1.72*breadth+.49*drift);
 let footprint=max(fwidth(u),fwidth(breadth));
 let fine=1.-smoothstep(.23,1.8,footprint);
 let coarse=1.-smoothstep(1.0,7.0,footprint);
 let crest=smoothstep(.23,.97,band+.30*drift)*smoothstep(-.55,.6,swell);
 let broken=smoothstep(.04,.82,.61*band+.39*ripple);
 let surfaceGrain=coarse*(.50*crest+.50*broken*fine);
 let normal=normalize(vec3<f32>((.027*drift+.023*ripple*fine)*coarse,1.,(.041*band+.031*ripple*fine)*coarse));
 let v=normalize(input.viewDirectionWS);
 let grazing=1.-clamp(v.y,0.,1.);
 let fres=grazing*grazing*grazing;
 let sky=vec3<f32>(.035,.048,.074);
 let rolling=smoothstep(-.72,.65,.79*drift+.43*swell);
 let base=mix(vec3<f32>(.003,.014,.024),vec3<f32>(.024,.085,.108),.21+coarse*.42*rolling+.31*surfaceGrain);
 let crestLight=coarse*crest*(.23+.77*broken*fine)*(.32+.68*fres);
 // Thin intermittent foam follows the shoreline and stretches downstream.
 let shore=smoothstep(-.24,.25,bank)*(1.-smoothstep(.28,2.45,bank));
 let foam=shore*coarse*smoothstep(.03,.78,.46*drift+.30*band+.24*ripple*fine);
 let warp=(.013*drift+.009*band)*coarse;
 let tower=lampRibbon(p,v,vec2<f32>(20.,396.),warp);
 let ray=vec2<f32>(20.,396.)-p;
 let projectedHeight=length(ray)*v.y/max(.09,length(v.xz));
 let lightHeight=smoothstep(13.,54.,projectedHeight)*(1.-smoothstep(122.,165.,projectedHeight));
 let quay=lampRibbon(p,v,vec2<f32>(107.93,164.15),warp)*(1.-smoothstep(22.,122.,length(vec2<f32>(107.93,164.15)-p)));
 let color=mix(base,sky,.45*fres)+crestLight*vec3<f32>(.020,.054,.075)+foam*vec3<f32>(.100,.156,.155)
  +tower*lightHeight*(.13+.87*surfaceGrain)*vec3<f32>(1.05,.088,.32)
  +quay*(.06+.49*surfaceGrain)*vec3<f32>(.054,.43,.41);
 return SurfaceData(vec3<f32>(0.),normal,0.,1.,color*.68+
  spiritContact(input.positionWS,normal,material.spiritPulse,material.spiritStrength),1.,mix(.90,.64,fres),0.);
}
