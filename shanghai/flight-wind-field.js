import {clamp,MathUtils} from './spatial.js';

const identity=[0,0,0,1];
const sides=[-1,1];

export function flightWindField(r,orient){
 let currents,fringes,downwash;
 let power=0,fringeVisible=false,currentVisible=false,burst=null;
 const park=nodes=>nodes.forEach(id=>r.pose(id,[0,-900,0],identity,[.001,.001,.001]));
 function prepare(){
  currents=sides.map(()=>r.windRibbon('current'));
  fringes=sides.map(()=>r.windRibbon('fringe'));
  downwash=sides.map(()=>r.windRibbon('downwash'));
 }
 function clearBurst(){
  if(!burst)return;
  park(downwash);burst=null;
 }
 function clear(){
  if(currentVisible)park(currents);
  if(fringeVisible)park(fringes);
  clearBurst();
  currentVisible=fringeVisible=false;power=0;
 }
 function draw(p,yaw,phase,t,dt,speed,pitch,bank,vertical,beat){
  if(phase==='dash'){clear();return;}
  const inFlow=phase==='flight'||phase==='launch';
  const target=inFlow?MathUtils.smoothstep(speed,3,43):0;
  power+=(target-power)*(1-Math.exp(-dt*(target>power?6.5:8.7)));
  const solid=power>.045,outer=power>.30&&!r.reducedEffects;
  const center=[p.x,p.y+.89,p.z];
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  for(const [i,side] of sides.entries()){
   const pressure=clamp(.90+side*bank*.63,.58,1.28);
   if(solid){
    const angle=orient(yaw+side*(.03+.065*power),pitch*.79,bank*.78);
    r.pose(currents[i],center,angle,[side*(.36+.71*power)*pressure,.56+.49*power,.39+.74*power]);
   }
   if(outer){
    const fade=MathUtils.smoothstep(power,.30,.82);
    const span=side*(.62+.81*fade)*pressure;
    const distant=[p.x+cos*side*.48-sin*.36,p.y+.74+side*bank*.42,p.z-sin*side*.48-cos*.36];
    r.pose(fringes[i],distant,orient(yaw+side*(.11+.12*fade),pitch*.64,bank*.92),
     [span,.65+.74*fade,.46+.73*fade]);
   }
  }
  if(!solid&&currentVisible)park(currents);
  if(!outer&&fringeVisible)park(fringes);
  currentVisible=solid;fringeVisible=outer;
  if(beat){
   const carry=speed*.54;
   burst={center,t,yaw,pitch,bank,x:sin*carry,y:vertical*.54,z:cos*carry};
  }
  if(!burst)return;
  const age=t-burst.t,progress=age/.39;
  if(progress>=1){clearBurst();return;}
  const strength=MathUtils.smoothstep(progress,0,.21)*(1-MathUtils.smoothstep(progress,.42,1));
  const reach=Math.max(.001,Math.sqrt(strength));
  const [x,y,z]=burst.center;
  for(const [i,side] of sides.entries()){
   const drift=side*progress*.66;
   const point=[x+burst.x*age+Math.cos(burst.yaw)*drift,y+burst.y*age-progress*.77,z+burst.z*age-Math.sin(burst.yaw)*drift];
   r.pose(downwash[i],point,orient(burst.yaw+side*.15*progress,burst.pitch*.46,burst.bank*.69),
    [side*(.68+progress*.68)*reach,(.52+progress*.57)*reach,reach*1.18]);
  }
 }
 return {prepare,draw,clear};
}
