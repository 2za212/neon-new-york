import {clamp,MathUtils} from './spatial.js';

const identity=[0,0,0,1];
const parked=[0,-900,0];
const sides=[-1,1];

export function flightWindField(r,orient){
 let emitters,downwash,burst=null;
 const park=id=>r.pose(id,parked,identity,[.001,.001,.001]);
 function prepare(){
  emitters=sides.map(side=>({side,next:null,index:0,
   wisps:['current','fringe'].map(shape=>({id:r.windRibbon(shape),puff:null}))}));
  downwash=sides.map(()=>r.windRibbon('downwash'));
 }
 function clearWisp(wisp){
  if(!wisp.puff)return;
  park(wisp.id);wisp.puff=null;
 }
 function clearBurst(){
  if(!burst)return;
  downwash.forEach(park);burst=null;
 }
 function clear(){
  for(const emitter of emitters){
   emitter.wisps.forEach(clearWisp);
   emitter.next=null;
  }
  clearBurst();
 }
 function shed(emitter,p,yaw,t,speed,pitch,bank,vertical,load,reduced){
  const {side,wisps,index}=emitter;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const variation=.5+.5*Math.sin(t*9.1+side*2.3);
  const carry=speed*(.77+.06*variation);
  const flank=side*(.77+.26*load+.12*variation),back=.43+.26*variation;
  const spread=side*(.45+.56*variation);
  wisps[index].puff={
   x:p.x+cos*flank-sin*back,y:p.y+.82+side*bank*.18,z:p.z-sin*flank-cos*back,
   dx:sin*carry+cos*spread,dy:vertical*.75-.37,dz:cos*carry-sin*spread,
   t,life:.27+.07*load+.055*variation,yaw,pitch,bank,variation,
   load:load*clamp(.87+side*bank*.43,.63,1.21)
  };
  emitter.index=1-index;
  emitter.next=t+(reduced?.34:.19)+.075*(1-load)+.05*variation;
 }
 function drawWisp(wisp,side,t){
  const f=wisp.puff;
  if(!f)return;
  const age=t-f.t,progress=age/f.life;
  if(progress>=1){clearWisp(wisp);return;}
  const build=MathUtils.smoothstep(progress,0,.20);
  const fade=1-MathUtils.smoothstep(progress,.38,1);
  const breadth=Math.max(.001,Math.sqrt(build*fade));
  const width=(.44+.39*f.load+.14*progress)*breadth;
  const curl=side*(.05+(.16+.10*f.variation)*progress);
  r.pose(wisp.id,[f.x+f.dx*age,f.y+f.dy*age-.22*progress*progress,f.z+f.dz*age],
   orient(f.yaw+curl,f.pitch*.70-.10*progress,f.bank*.51+side*(.14+.28*progress)),
   [side*width,width*(.93+.18*f.variation),.56+.25*f.load+.12*progress]);
 }
 function drawDownwash(t){
  if(!burst)return;
  const age=t-burst.t;
  if(age>=.35){clearBurst();return;}
  for(const [i,side] of sides.entries()){
   const progress=clamp((age-i*.025)/.32,0,1);
   const strength=MathUtils.smoothstep(progress,0,.23)*(1-MathUtils.smoothstep(progress,.32,1));
   const reach=Math.max(.001,Math.sqrt(strength));
   const drift=side*progress*.43;
   const point=[burst.x+burst.dx*age+burst.cos*drift,burst.y+burst.dy*age-progress*.47,
    burst.z+burst.dz*age-burst.sin*drift];
   r.pose(downwash[i],point,orient(burst.yaw+side*.22*progress,burst.pitch*.43,burst.bank*.64),
    [side*(.61+progress*.33)*reach,(.49+progress*.37)*reach,reach*.87]);
  }
 }
 function draw(p,yaw,phase,t,speed,pitch,bank,vertical,beat){
  if(phase==='dash'){clear();return;}
  const inFlow=phase==='flight'||phase==='launch';
  const load=inFlow?MathUtils.smoothstep(speed,4,43):0;
  for(const emitter of emitters){
   if(load>.045){
    emitter.next??=t+(emitter.side>0?.07:0);
    if(t>=emitter.next)shed(emitter,p,yaw,t,speed,pitch,bank,vertical,load,r.reducedEffects);
   }else emitter.next=null;
   for(const wisp of emitter.wisps)drawWisp(wisp,emitter.side,t);
  }
  if(beat){
   const sin=Math.sin(yaw),cos=Math.cos(yaw),carry=speed*.65;
   burst={x:p.x,y:p.y+.68,z:p.z,t,yaw,pitch,bank,sin,cos,dx:sin*carry,dy:vertical*.57,dz:cos*carry};
  }
  drawDownwash(t);
 }
 return {prepare,draw,clear};
}
