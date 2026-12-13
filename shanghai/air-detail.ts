import caps from './roof-caps.json';
import {urbanProfiles,profileStart,profileStride} from './urban-profiles.ts';

type Bounds={x:number;z:number;top:number;radius:number};
const envelopes:Record<string,Bounds[]>={};
for(const [key,rows] of Object.entries(caps)){
 const profiles=urbanProfiles[key]!;
 envelopes[key]=rows.map((row,j)=>{
  const profile=profiles[j]!;
  let crown=0;
  for(let i=profileStart;i<profile.length;i+=profileStride)crown=Math.max(crown,profile[i+5]!);
  return {x:row[0]!,z:row[2]!,top:row[1]!+crown,radius:Math.hypot(row[3]!,row[4]!)*.5};
 });
}

// Air geometry is for new scenery. A tile that is already detailed never
// pays a second upload on ascent. Reserve room for movement between queries.
export function highCruise(eligible:boolean,height:number,wasHigh:boolean){
 return eligible&&height>(wasHigh?63:78);
}
// With a steep climb the next threshold can be less than a second away.
// A large ground mesh admitted here stays resident for the whole flight.
// Only hold a covered, distant read, and only during a sustained climb.
export function deferClimbingRead(rise:number,height:number,gap:number,bytes:number,airBytes:number,covered:boolean){
 return covered&&height>55&&height<=78&&rise>9&&gap>86&&
  bytes>4*1024*1024&&airBytes>0&&airBytes<bytes*.62;
}
export function clearOfRoofs(key:string,x:number,y:number,z:number){
 const rows=envelopes[key];
 if(!rows)return false;
 for(const building of rows){
  const dy=Math.max(0,y-building.top);
  if(dy>49)continue;
  const dx=x-building.x,dz=z-building.z;
  const radius=building.radius+Math.sqrt(49*49-dy*dy);
  if(dx*dx+dz*dz<=radius*radius)return false;
 }
 return true;
}
