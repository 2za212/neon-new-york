import windows from './occupied-fronts.json';
import routes from './routes.json';
import type {SkyRGB} from './sky-weather.ts';

// Project the light from the actual fitted window, not the centre of its lot.
// Positions and normals are shared with the casing mesh in roof-lights.ts.
const displays:readonly SkyRGB[]=[
 [1,.38,.105],[1,.55,.21],[.51,.20,.72],[1,.29,.12],[.46,.70,.88],
 [.13,.71,.87],[.34,.91,.74],[.16,.54,1],[1,.26,.11],[.82,.32,.75],
];
type Stamp=(x:number,z:number,nx:number,nz:number,wide:number,reach:number,
 color:SkyRGB,power:number,motion:number,clouds:boolean)=>void;

export function avenueLighting(stamp:Stamp){
 let cases=0,pairs=0;
 for(const group of Object.values(windows)){
  for(let i=0;i<group.length;i+=9){
   const x=group[i]!,z=group[i+1]!,nx=group[i+2]!,nz=group[i+3]!;
   const w=group[i+5]!,h=group[i+6]!,kind=group[i+7]!;
   const offset=1.08+w*.13;
   const power=Math.min(.97,w*h*.144);
   stamp(x+nx*offset,z+nz*offset,nx,nz,2.75+w*.62,3.4+h*1.29,displays[kind]!,power,0,false);
   cases++;
  }
 }
 // Align pools to the spline of each serviced road. The two sides are
 // staggered, with steady amber freight lights and cooler passenger stops.
 // All energy is baked into the existing spill atlas. No new runtime lights.
 for(const road of routes){
  const industrial=road.use==='cargo',trunk=road.use==='market'||road.use==='radio';
  const spacing=industrial?15:trunk?10:13;
  const side=industrial?3.6:trunk?3.15:2.6;
  for(let i=3;i+2<road.points.length;i+=spacing){
   const a=road.points[i-2]!,b=road.points[i+2]!,p=road.points[i]!;
   const x=b[0]!-a[0]!,z=b[1]!-a[1]!,length=Math.hypot(x,z);
   if(length<.1)continue;
   const nx=-z/length,nz=x/length;
   for(const d of [-1,1]){
    const warm=industrial||d===1&&road.use!=='radio';
    const tint:SkyRGB=warm?[1,.37,.081]:[.054,.465,1];
    const tangent=d*3.6;
    stamp(p[0]!+side*d*nx+tangent*nz,p[1]!+side*d*nz-tangent*nx,
     nx,nz,trunk?10.7:9.4,5.9,tint,trunk?.96:.66,0,false);
   }
   pairs++;
  }
 }
 return {cases,pairs};
}
