const MiB=1024*1024;

// A high orbit should not wake both dense downtown street meshes just
// outside the approach radius. Prefer the complete surveyed skyline there.
// Measure from the cell centre, allowing for the half-diagonal and the
// 19 m camera step. Keep nearby blocks in every direction during a turn.
export function highDetailRange(distance:number,ahead:number,visible:boolean,heavy:boolean){
 const core=visible?393:346;
 if(distance<=core)return true;
 if(heavy)return false;
 return distance<(visible?620:528)&&ahead+166>distance*(visible?.5:.61);
}
type RoadTrip={model:{road:boolean};pos:readonly number[];slot?:unknown};

// Maintain only a short ranked list. Reuse it across all traffic updates.
// Still-visible cars have a small lead so equal-distance lanes don't flicker.
export function flightTraffic(limit=10){
 const keys=new Int32Array(limit),scores=new Float64Array(limit);
 let size=0;
 return {
  select(trips:readonly RoadTrip[],x:number,z:number,fx:number,fz:number){
   size=0;
   for(let i=0;i<trips.length;i++){
    const t=trips[i]!;
    if(!t.model.road||t.pos[1]!< -500)continue;
    const dx=t.pos[0]!-x,dz=t.pos[2]!-z;
    const r=t.slot?362:326,d2=dx*dx+dz*dz;
    if(d2>=r*r)continue;
    const ahead=dx*fx+dz*fz;
    const score=d2-112*ahead-(t.slot?8100:0);
    let k=size;
    while(k>0&&scores[k-1]!>score)k--;
    if(k>=limit)continue;
    for(let j=Math.min(size,limit-1);j>k;j--){keys[j]=keys[j-1]!;scores[j]=scores[j-1]!;}
    keys[k]=i;scores[k]=score;
    size=Math.min(size+1,limit);
   }
  },
  contains(i:number){for(let j=0;j<size;j++)if(keys[j]===i)return true;return false;}
 };
}

// Separate trim generation from upload for protected flight swaps, including
// urgent coverage with a visible fallback. Never defer an uncovered road.
export function splitFlightTrim(bytes:number,urgent:boolean,covered:boolean){
 return bytes>=512*1024&&(!urgent||covered);
}

type Resident={tile:{x:number;z:number;key:string};source:{bytes:number}};

// Keep a very small return path in *unused* district space. These are
// existing, hidden entities, not additional meshes or a second cache.
export function flightReturnTiles(retiring:readonly Resident[],x:number,z:number,spare:number){
 const keep=new Set<string>();
 let room=Math.min(48*MiB,spare);
 if(room<10*MiB)return keep;
 const nearby=retiring.map(({tile,source})=>({
  key:tile.key,bytes:source.bytes,distance:Math.hypot(tile.x-x,tile.z-z)
 })).filter(t=>t.distance<960&&t.bytes>=10*MiB);
 nearby.sort((a,b)=>a.distance-b.distance);
 for(const t of nearby){
  if(t.bytes>room)continue;
  keep.add(t.key);room-=t.bytes;
  if(keep.size===2)break;
 }
 return keep;
}

// The building shell and its glazing stay visible from every altitude.
// Window recesses and fittings, unlike the shell, are only noticeable
// near their own 3D bounds. Use separate entry and exit radii on descent.
export function fittingRange(component:boolean,current:boolean,dx:number,dy:number,dz:number){
 const distance=(component?59:40)+(current?10:0);
 return dx*dx+dy*dy+dz*dz<distance*distance;
}

// Cool down after braking. The next optional replacement must not share
// the re-entry frame with the first close-range detail or a rising floor.
// A real approach or a hole always bypasses this optional budget.
export function flightHandoff(){
 let last=-Infinity,gate=-Infinity;
 return {
  reset(){last=gate=-Infinity;},
  note(frame:number){last=frame;},
  brake(frame:number){gate=frame+9;},
  eligible(frame:number){return frame>=gate&&frame-last>=4;}
 };
}

// A frontage read is normally independent of the district upload lease.
// In flight the main-thread fallback can decode both on the same frame.
// Use the tail of the existing braking window for one pending read, then
// leave a complete presentation between its decode and optional uploads.
export function flightDetailBudget(){
 let afterDecode=0,quietUntil=0,resumeBy=0;
 // Extended frames are often consecutive. Give input and the camera time
 // to catch up. Budget only optional work. Uncovered tiles and landings
 // are always admitted, even if no short frame arrives.
 function presented(frame:number,gap:number){
  if(gap<43)return;
  if(frame>=resumeBy)resumeBy=frame+16;
  quietUntil=Math.min(resumeBy-1,Math.max(quietUntil,frame+(gap>110?9:4)));
 }
 const recovering=(frame:number)=>frame<quietUntil;
 function ready(frame:number,now:number,nextFrame:number,nextAt:number,inUse:number){
  return !inUse&&!recovering(frame)&&frame>=Math.max(nextFrame,afterDecode)&&now>=nextAt;
 }
 return {
  presented,recovering,
  start(frame:number,now:number,nextFrame:number,nextAt:number,inUse:number,cruising:boolean,speed:number,roadWaiting:boolean){
   return (!cruising||speed<=5&&!roadWaiting)&&ready(frame,now,nextFrame,nextAt,inUse);
  },
  decoded(frame:number){afterDecode=frame+2;},
  canUpload(frame:number,reads:number){return !reads&&!recovering(frame)&&frame>=afterDecode;}
 };
}

// The small flight surveys are much cheaper to retain across a turn than
// to decode and upload twice. This allowance is carved from spare bytes
// after the existing landing and large-block return reservations.
export function keepApproach(retiring:readonly Resident[],x:number,z:number,available:number){
 const keep=flightReturnTiles(retiring,x,z,available);
 let room=available;
 for(const r of retiring)if(keep.has(r.tile.key))room-=r.source.bytes;
 room=Math.min(room,13*MiB);
 let count=0;
 const small=retiring.filter(t=>t.source.bytes<4*MiB);
 const d2=(t:Resident)=>(t.tile.x-x)**2+(t.tile.z-z)**2;
 small.sort((a,b)=>d2(a)-d2(b));
 for(const t of small){
  if(d2(t)>825**2||count===6)break;
  if(t.source.bytes>room)continue;
  room-=t.source.bytes;count++;
  keep.add(t.tile.key);
 }
 return keep;
}
