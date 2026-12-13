import sites from './lane-gardens.json';
import type {KoiBuffers} from './sky-koi.ts';

export const gardens:Record<string,number[][]>=sites;
const buckets=new Map<number,number[][]>();
const cell=(n:number)=>Math.floor(n/8);
const key=(i:number,j:number)=>i+j*1024;
const top=(seed:number)=>5.2+.24*(seed%6);

for(const rows of Object.values(gardens))for(const site of rows){
 const x=site[0]!,z=site[2]!;
 for(let i=cell(x-3);i<=cell(x+3);i++)for(let j=cell(z-3);j<=cell(z+3);j++){
  const k=key(i,j);
  const items=buckets.get(k);
  if(items)items.push(site);else buckets.set(k,[site]);
 }
}

// A high canopy is a soft obstacle, not a walkable roof. Only the granite
// box and trunk are solid at foot height. Reserve the full spread for flight.
export function gardenObstacle(x:number,z:number,walking=false){
 const items=buckets.get(key(cell(x),cell(z)));
 let result=0;
 if(items)for(const site of items){
  const dx=x-site[0]!,dz=z-site[2]!;
  if(walking){
   const c=Math.cos(site[3]!),s=Math.sin(site[3]!);
   if(Math.abs(dx*c+dz*s)<1.11&&Math.abs(dz*c-dx*s)<.94)return 1;
  }else if(dx*dx+dz*dz<2.83*2.83)result=Math.max(result,site[1]!+top(site[4]!));
 }
 return result;
}

export function plantGardens(out:KoiBuffers,key:string,skyline:boolean){
 for(const row of gardens[key]??[]){
  const [x,y,z,a,seed]=row as [number,number,number,number,number];
  const c=Math.cos(a),s=Math.sin(a),h=top(seed),side=(seed&8)?1:-1;
  function box(u:number,b:number,v:number,w:number,t:number,d:number,style:number,bottom=false){
   const ox=x+c*u-s*v,oz=z+s*u+c*v;
   function panel(X:number,Y:number,Z:number,dx:number,dz:number,vx:number,vy:number,vz:number,nx:number,ny:number,nz:number){
    const first=out.position.length/3;
    for(let j=0;j<4;j++){
     const l=j&1,r=j>>1,px=X+dx*l+vx*r,pz=Z+dz*l+vz*r;
     out.position.push(ox+c*px-s*pz,y+Y+vy*r,oz+s*px+c*pz);
     out.normal.push(c*nx-s*nz,ny,s*nx+c*nz);
     out.uv.push(l,r);out.uv1.push(style,seed);
    }
    out.indices.push(first,first+1,first+2,first+2,first+1,first+3);
   }
   const U=w*.5,V=d*.5,H=t-b;
   panel(-U,b,V,w,0,0,H,0,0,0,1);
   panel(U,b,-V,-w,0,0,H,0,0,0,-1);
   panel(-U,b,-V,0,d,0,H,0,-1,0,0);
   panel(U,b,V,0,-d,0,H,0,1,0,0);
   if(style!==197)panel(-U,t,V,w,0,0,0,-d,0,1,0);
   if(bottom)panel(-U,b,-V,w,0,0,0,d,0,-1,0);
  }
  box(0,-.17,0,1.56,.46,1.27,196);
  box(0,.44,0,.36,h-1.38,.36,197);
  // Overlapping clusters share a connected trunk. Keep the silhouette
  // and the palette on the far mesh, omit the small tips and planter rim.
  box(-.36*side,h-2.24,.03,2.76,h-.98,2.61,198,true);
  box(.94*side,h-1.95,-.46,1.86,h-.82,2.04,199,true);
  box(.04,h-1.29,.22,2.36,h,2.22,200,true);
  if(skyline)continue;
  box(0,.45,0,1.63,.54,1.31,201);
  box(0,.53,0,1.38,.71,1.06,198);
  box(-.36*side,h-2.56,.03,.96,h-2.13,.3,197,true);
  box(-1.24*side,h-1.34,-.58,1.31,h-.61,1.46,199,true);
  box(.74*side,h-2.04,1.01,1.07,h-.75,1.23,199,true);
  box(-.52*side,h-2.42,.91,1.34,h-1.48,1.25,198,true);
  if(seed%3===0){
   box(.82*side,h-2.47,-.62,.047,h-1.86,.047,197);
   box(.82*side,h-2.76,-.62,.33,h-2.31,.33,202,true);
  }
 }
}
