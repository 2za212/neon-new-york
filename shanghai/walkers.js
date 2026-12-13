import scheduled from './walkers.json';
import lanes from './sidewalk-life.json';
const routes=scheduled.concat(lanes.routes);
import parasols from './street-parasols.json';
import neighbours from './street-locals.json';
const locals=neighbours.concat(lanes.locals);
import {streetWall} from './street-walls.js';
import {streetStructureBlocks} from './street-structures.js';

// Keep the original walking, boarding and delivery schedules. Add stationary
// neighbours in surveyed free space at shop thresholds and transit shelters.
const wardrobes={browse:[1,7,5],commute:[0,5,6],takeout:[2],porter:[3,6],wait:[0,4],resident:[1,4,7],boarding:[5,7]};
const dwell={boarding:2,browse:5.5,resident:14,wait:13,porter:8};
const cell=x=>Math.floor(x/96),key=(x,z)=>x*128+z;
const bound=140;
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
const square=x=>x*x;

// The pair shares one clock regardless of culling or an LOD change. Both
// look at the other person's actual head instead of at a fixed compass angle.
function facePartner(person,other,clock){
 const bearing=Math.atan2(other.x-person.x,other.z-person.z)-person.yaw;
 person.gaze=Math.atan2(Math.sin(bearing),Math.cos(bearing));
 person.clock=clock;
}

function trajectory(person,time){
 const r=person.route;
 if(!r)return;
 const {points,speed,phase}=r,run=person.run,stop=person.stop,half=run+stop;
 const elapsed=(time+phase)%(2*half),back=elapsed>=half,leg=back?elapsed-half:elapsed;
 const t=Math.min(1,leg/run),v=(back?1-t:t)*(points.length-1);
 const i=Math.min(points.length-2,Math.floor(v)),a=points[i],b=points[i+1],f=v-i;
 person.x=a[0]+(b[0]-a[0])*f;
 person.y=a[1]+(b[1]-a[1])*f;
 person.z=a[2]+(b[2]-a[2])*f;
 person.pathYaw=Math.atan2(b[0]-a[0],b[2]-a[2]);
 const angle=person.pathYaw+(back?Math.PI:0);
 const sign=person.seed%2?1:-1;
 // Turn to the shop or station during a pause, then complete the turn
 // before the return leg. Decelerate the gait at either end.
 const stopped=leg-run;
 const rest=r.role==='wait'||r.role==='browse'||r.role==='resident'?1.27:.24;
 if(r.shopYaw!==undefined){
  // These paths are parallel to a surveyed shop. Finish the outward
  // stride, turn toward the actual glass, then continue the same turn
  // onto the return leg. Never wind the long way around ±pi.
  const face=Math.atan2(Math.sin(r.shopYaw-angle),Math.cos(r.shopYaw-angle));
  person.yaw=angle+face*smooth(stopped/.63)+(Math.sign(face)*Math.PI-face)*smooth((stopped-stop+.71)/.71);
 }else person.yaw=angle+sign*(rest*smooth(stopped/.47)+(Math.PI-rest)*smooth((stopped-stop+.61)/.61));
 person.walk=smooth(Math.min(leg,run-leg)/.23);
 person.gait=leg*speed*5.6+person.seed;
}

// Test a vertical pedestrian capsule against the actual third-person boom.
// Cover the near plane even when the boom is compressed into first person.
// The recovery margin belongs to the person, never the pooled mesh.
function obstructs(p,time,actor,camera,x,y,z){
 const margin=p.hiddenUntil===undefined?0:.28;
 const height=(p.rain?2.44:1.83)*p.sz;
 const extra=p.rain?.39:0;
 const body=Math.abs(actor.y-y)<1.74&&square(actor.x-x)+square(actor.z-z)<square(.91+extra+margin);
 let blocked=body;
 if(camera&&!blocked){
  const [cx,cy,cz]=camera;
  const dx=actor.x-cx,dz=actor.z-cz;
  const vx=x-cx,vz=z-cz;
  const eyeGap=Math.max(0,y-cy,cy-y-height);
  const span=dx*dx+dz*dz;
  const t=Math.max(0,Math.min(1,(dx*vx+dz*vz)/Math.max(.0001,span)));
  const ray=cy+(actor.y+1.12-cy)*t;
  const gap=Math.max(0,y-ray,ray-y-height);
  blocked=vx*vx+vz*vz+eyeGap*eyeGap<square(1.55+extra+margin)||
   square(vx-t*dx)+square(vz-t*dz)+gap*gap<square(.84+extra+margin);
 }
 if(blocked)p.hiddenUntil=time+.31;
 else if(time>=(p.hiddenUntil??0))p.hiddenUntil=undefined;
 return p.hiddenUntil!==undefined;
}

export function pedestrians(make,place,visible,visibleAt){
 const blocks=new Map(),pool=new Map(),nearby=[];
 function register(person,minX,maxX,minZ,maxZ){
  person.head=person.seed%2?'head-alt':'head';
  // Preserve the exact span of the surveyed umbrella rig.
  person.width=person.rain?1:.93+.022*((person.seed*3+person.style)%6);
  for(let x=cell(minX-bound);x<=cell(maxX+bound);x++)
   for(let z=cell(minZ-bound);z<=cell(maxZ+bound);z++){
    const k=key(x,z);
    if(!blocks.has(k))blocks.set(k,[]);
    blocks.get(k).push(person);
   }
 }
 for(const [i,r] of routes.entries()){
  const step=parasols.walking[i];
  const xs=r.points.map(p=>p[0]),zs=r.points.map(p=>p[2]);
  const run=r.length/r.speed,stop=r.role==='boarding'?Math.max(2,23-run):(dwell[r.role]??2.3);
  const list=wardrobes[r.role],style=list[r.seed%list.length];
  register({route:r,rain:step!==undefined,step:step??1.03,run,stop,seed:r.seed,style,sz:r.human,gesture:0},
   Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs));
 }
 const waiting=new Set(parasols.waiting),partners=new Map();
 for(const [i,[x,y,z,yaw,style,gesture,seed,site]] of locals.entries()){
  const person={x,y,z,yaw,style,gesture,seed,rain:waiting.has(i),sz:.947+.013*(seed%8),walk:0,gait:0};
  if(gesture===1)partners.set(site,person);
  if(gesture===2&&partners.has(site)){
   const other=partners.get(site);
   const clock={offset:other.seed*.77,rate:.67+.028*(seed%7)};
   facePartner(person,other,clock);
   facePartner(other,person,clock);
  }
  register(person,x,x,z,z);
 }
 // A reusable garment part has one mesh per palette, including its buttons,
 // piping and held items. This avoids per-voxel materials or transform writes.
 function take(name){
  let slot=pool.get(name);
  if(!slot){slot={items:[],used:0,active:0};pool.set(name,slot);}
  const i=slot.used++;
  let id=slot.items[i];
  if(id===undefined){
   id=name==='shadow'?make('foot-shadow','foot-shadow'):make('street-walker',name);
   slot.items.push(id);
  }else if(i>=slot.active)visible(id,true);
  return id;
 }
 function draw(p,time,eye,ground,detail,camera){
  let {x,y,z,yaw,style,seed,gesture,sz,walk,gait}=p;
  // Lock the passing side for the encounter, including a turn at a stop.
  // Try a smaller clear step if the chosen side meets street furniture.
  if(p.route&&ground&&p.distance<2.65**2&&Math.abs(eye.y-y)<1.74){
   const distance=Math.sqrt(p.distance);
   const s=Math.sin(p.pathYaw),c=Math.cos(p.pathYaw);
   const side=(eye.x-x)*c-(eye.z-z)*s>=0?-1:1;
   p.passing??=side;
   // A wide canopy may only use the lateral room validated along
   // the entire route. The normal body guard still protects the player.
   const shift=p.step*smooth((2.65-distance)/1.76);
   for(const fraction of [1,.68,.32]){
    const u=x+c*shift*p.passing*fraction,v=z-s*shift*p.passing*fraction,h=ground(u,v);
    if(h===null||Math.abs(h-y)>.12||streetWall(u,v)||streetStructureBlocks(u,v,h))continue;
    x=u;z=v;y=h;break;
   }
  }else p.passing=undefined;
  // A panorama supplies a free observer, no actor or gameplay boom.
  if(camera||ground){
   if(obstructs(p,time,eye,camera,x,y,z))return;
  }else p.hiddenUntil=undefined;
  const c=Math.cos(yaw),s=Math.sin(yaw),cy=Math.cos(yaw*.5),sy=Math.sin(yaw*.5);
  const width=sz*p.width,scale=[width,sz,sz],garment=style+'/';
  function part(name,dx,dy,rx=0,ry=0,dz=0,roll=0){
   const a=Math.sin(rx*.5),b=Math.cos(rx*.5);
   const qy=ry===0?sy:Math.sin((yaw+ry)*.5);
   const qw=ry===0?cy:Math.cos((yaw+ry)*.5);
   // Compose yaw, pitch and local roll in that order. In particular, the
   // planted legs and umbrella never inherit a conversational head tilt.
   const r=roll?Math.sin(roll*.5):0,t=roll?Math.cos(roll*.5):1;
   place(take(garment+name),[x+dx*c*width+dz*s*sz,y+.006+dy*sz,z-dx*s*width+dz*c*sz],
    [qw*a*t+qy*b*r,qy*b*t-qw*a*r,qw*b*r-qy*a*t,qw*b*t+qy*a*r],scale);
  }
  // Keep distant silhouettes grounded and skip near-only animation work.
  if(!detail){part(p.rain?'far-rain':'far',0,0,0,.043*Math.sin(gait)*walk);return;}
  const phase=time+seed*1.71,idle=1-walk;
  const breathing=Math.sin(phase*(2.13+.095*(seed%7)));
  const stride=Math.sin(gait)*walk;
  const bob=.008*idle*breathing+.03*Math.abs(stride);
  const foot=idle*(seed%2?-.046:.046);
  place(take('shadow'),[x,y+.022,z],[0,sy,0,cy],[.92*width,1,.72*sz]);
  // One foot is planted while its counterpart is in swing. The sole is
  // offset by the rotated toe/heel extent to prevent cutting through paving.
  for(const side of [-1,1]){
   const swing=-side*stride*.39;
   const raised=.072*Math.max(0,side*Math.cos(gait))*walk;
   const toe=swing>0?.198:.096;
   const hip=.74*Math.cos(swing)+toe*Math.abs(Math.sin(swing))+raised;
   part('leg',side*.106,hip,swing,side*idle*.078,side*foot);
  }
  // A turn of speech, a brief pause, then the other person's reply. A
  // listener nods and shifts weight without lifting either sole.
  const clock=p.clock;
  const beat=clock?Math.sin(time*clock.rate+clock.offset)*(gesture===1?1:-1):0;
  const talk=smooth((beat-.13)*1.76),listen=smooth((-beat-.18)*1.81);
  const accent=.5+.5*Math.sin(phase*4.21),wave=talk*(.72+.28*accent);
  const carry=style===1||style===7,tea=style===4;
  const reading=!carry&&!tea;
  const attention=gesture?0:idle*smooth((Math.sin(phase*.87)+.06)*1.7);
  const glance=idle*(.027*breathing+.13*listen*accent-.058*wave)+attention*(reading?.36:tea?.13:.044);
  const peek=smooth((Math.sin(phase*.91)-.45)*1.82)*(seed%2?1:-1);
  const look=clock?p.gaze*(.61+.29*listen)-Math.sign(p.gaze)*.24*peek*peek*(1-listen):
   peek*(.35-.28*attention)+attention*(reading?-.49:tea?-.21:.18);
  // A nearby visitor can catch the attention of a free neighbour.
  // Keep conversations and held umbrellas undisturbed. The analytic
  // beat survives a camera cut without catching up hidden NPC ticks.
  let greet=0,follow=0;
  if(!clock&&!p.rain&&ground&&p.distance<37&&Math.abs(eye.y-y)<1.78&&seed%3!==1){
   const angle=Math.atan2(eye.x-x,eye.z-z)-yaw;
   const relative=Math.atan2(Math.sin(angle),Math.cos(angle));
   const near=smooth((36-p.distance)/21)*smooth((1.53-Math.abs(relative))/.74);
   greet=near*smooth((Math.sin(phase*1.22)-.12)*1.63)*(1.-walk*.71);
   follow=greet*Math.max(-.72,Math.min(.72,relative));
  }
  const tilt=p.rain?0:.019*listen+.012*wave+.014*attention+.018*walk;
  const turn=.084*stride+idle*(.047*Math.sin(phase*1.31)+(clock ? .24*p.gaze : .17*peek)-.085*attention);
  const shoulder=p.rain?0:.278*turn;
  const lean=p.rain?0:.019*Math.sin(phase*1.17)*idle-.021*wave+.012*stride;
  const shift=-1.222*lean;
  const tip=lean+.092*listen-.057*wave-.081*attention;
  part('body',0,bob,tilt,turn,0,lean);
  part(p.head,-1.302*lean,1.302+bob,glance*(1.-greet)+tilt+.081*greet*Math.sin(phase*5.2),look*(1.-greet)+follow+.062*Math.sin(phase*1.17),1.302*tilt,tip);
  // Keep the umbrella's shaft in the gripping hand. A conversational
  // forearm is folded at the elbow, leaving the palm free to gesture.
  if(p.rain)part('right-rain',.278,1.222+bob,.019*stride-idle*(.014*breathing+.018*wave));
  else if(clock)part('right-talk',.278+shift,1.222+bob,.17-.74*wave-.05*breathing,
   turn+.19*wave,1.222*tilt-shoulder,lean+.06+.16*wave);
  else part('right',.278+shift,1.222+bob,.42*stride-.084-idle*(.075*breathing+.121*attention+.61*greet),
   turn,1.222*tilt-shoulder,lean+.061);
  const raise=carry ? .06 : tea ? .63 : .58;
  const lift=clock?(carry ? .09 : .34)*listen:raise*attention;
  part('left',-.278+shift,1.222+bob,-.145*stride-.06-idle*(.043*breathing+lift),
   turn+(carry?0:.23*attention),1.222*tilt+shoulder,lean-(carry ? .094 : .055));
 }
 let last=-Infinity,previousX=Infinity,previousZ=Infinity,previousY=Infinity,previousYaw=0,lastReduced=false;
 let prevCamera;
 return function update(time,eye,ground,cameraYaw,aspect,reduced=false,camera=null){
  const x=eye?.x??Infinity,z=eye?.z??Infinity,y=eye?.y??0;
  const moved=Math.abs(previousX-x)+Math.abs(previousZ-z)+Math.abs(previousY-y);
  if(!eye&&previousX===Infinity)return;
  const cut=!!camera!==!!prevCamera||(camera&&prevCamera&&(
   Math.abs(camera[0]-prevCamera[0])+Math.abs(camera[1]-prevCamera[1])+Math.abs(camera[2]-prevCamera[2])>.21));
  if(eye&&time>=last&&time-last<(reduced?1/14:1/24)&&lastReduced===reduced&&!cut&&moved<(camera?.17:1)&&Math.abs(previousYaw-cameraYaw)<.16)return;
  prevCamera=camera;
  previousX=x;previousZ=z;previousY=y;previousYaw=cameraYaw;last=time;lastReduced=reduced;
  for(const slot of pool.values())slot.used=0;
  nearby.length=0;
  if(eye&&y<49){
   const fx=-Math.sin(cameraYaw),fz=-Math.cos(cameraYaw),slope=Math.max(1,aspect)*.68;
   const radius2=square(reduced?82:bound),full2=square(reduced?18:33);
   for(const p of blocks.get(key(cell(x),cell(z)))??[]){
    trajectory(p,time);
    const dx=p.x-x,dz=p.z-z,d=dx*dx+dz*dz;
    if(d>radius2)continue;
    if(cameraYaw!==null&&d>100){
     const forward=dx*fx+dz*fz;
     if(forward< -7||Math.abs(dx*fz-dz*fx)>Math.max(0,forward)*slope+9)continue;
    }
    if(visibleAt&&!visibleAt(p.x,p.z))continue;
    p.distance=d;nearby.push(p);
   }
   nearby.sort((a,b)=>a.distance-b.distance);
   const count=Math.min(nearby.length,reduced?18:38);
   for(let i=0;i<count;i++){
    const p=nearby[i];
    const detail=i<(reduced?5:12)&&p.distance+square(y-p.y)<full2;
    draw(p,time,eye,ground,detail,camera);
   }
  }
  for(const slot of pool.values()){
   for(let i=slot.used;i<slot.active;i++)visible(slot.items[i],false);
   slot.active=slot.used;
  }
 };
}
