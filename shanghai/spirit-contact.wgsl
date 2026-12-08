#define_import_path shanghai::spirit_contact

fn spiritContact(pos:vec3<f32>,normal:vec3<f32>,pulse:vec4<f32>,strength:f32)->vec3<f32>{
 if(strength<=.001){return vec3<f32>(0.);}
 let offset=pos-pulse.xyz;
 let actualDistance=length(offset.xz);
 if(actualDistance>100.5||abs(offset.y)>130.){return vec3<f32>(0.);}
 // Shared world cells keep the signal on brick, paving and roof surfaces as the camera moves.
 let grid=pos/1.12;
 let cell=floor(grid);
 let sample=(cell+.5)*1.12-pulse.xyz;
 let distance=length(sample.xz);
 let verticalDelay=min(.24,max(0.,sample.y)*.008+max(0.,-sample.y)*.004);
 let arrival=2.15*pow(clamp(distance/100.,0.,1.),.5555556)+verticalDelay;
 let after=pulse.w-arrival;
 if(after<0.||after>.92){return vec3<f32>(0.);}
 let plane=select(grid.zy,grid.xy,abs(normal.x)<abs(normal.z));
 let tile=fract(select(plane,grid.xz,abs(normal.y)>.56));
 let square=max(abs(tile.x-.5),abs(tile.y-.5));
 let face=1.-smoothstep(.38,.46,square);
 let seam=smoothstep(.29,.38,square)*(1.-smoothstep(.40,.49,square));
 let grain=fract(sin(dot(cell,vec3<f32>(12.9898,37.49,78.233)))*43758.5453);
 let head=smoothstep(0.,.052,after)*(1.-smoothstep(.092,.27,after));
 let tail=1.-smoothstep(.29,.64+.27*grain,after);
 let mottled=select(.25,1.,grain>.27)*tail;
 let vertical=.45+.55*(1.-smoothstep(24.,107.,abs(offset.y)));
 let reach=1.-smoothstep(99.5,100.5,actualDistance);
 let seams=vec3<f32>(.24,.72,.58)*seam*head*.40;
 let tileFlash=vec3<f32>(.22,.67,.51)*head*(.20+.80*face);
 let tileEcho=vec3<f32>(.052,.30,.23)*face*mottled;
 let glints=vec3<f32>(.27,.92,.73)*face*step(.81,grain)*tail*.26;
 return (seams+tileFlash+tileEcho+glints)*(strength*vertical*reach);
}
