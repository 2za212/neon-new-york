import {riverCurrent,waterLevel} from './river-channel.ts';
import {quaternion} from './spatial.js';

const flat=quaternion(Math.PI/2,0,0),identity=[0,0,0,1],hidden=[0,-900,0],tiny=[.001,.001,.001];
export function riverEffects(r){
 let pool,cursor=0,time=0,lastStep=0,lastSplash=null;
 function splash(p,strength){
  if(lastSplash&&time-lastSplash.at<.55&&Math.hypot(lastSplash.x-p.x,lastSplash.z-p.z)<.82&&lastSplash.strength>strength+.09)return;
  pool??=Array.from({length:3},()=>({ring:r.model('ring','#466c79',true),
   drops:Array.from({length:r.reducedEffects?3:5},()=>r.model('cube','#668b95',true)),burst:null}));
  const {x,z}=p;
  lastSplash={x,z,at:time,strength};
  const slot=pool[cursor];cursor=(cursor+1)%pool.length;
  slot.burst={x,z,at:time,strength,current:riverCurrent(x,z)};
 }
 function tick(now){
  time=now;
  if(!pool||time-lastStep<1/35)return;
  lastStep=time;
  for(const slot of pool){
   if(!slot.burst)continue;
   const {x,z,at,strength,current}=slot.burst,age=time-at,life=.65+.32*strength;
   if(age>life){
    r.pose(slot.ring,hidden,flat,tiny);
    for(const drop of slot.drops)r.pose(drop,hidden,identity,tiny);
    slot.burst=null;continue;
   }
   const cx=x+current.x*age,cz=z+current.z*age,reach=.09+age*(.92+1.7*strength);
   const fade=(1-age/life)**2;
   r.pose(slot.ring,[cx,waterLevel+.024,cz],flat,[reach,reach*.86,reach*fade]);
   for(let i=0;i<slot.drops.length;i++){
    const phase=i*2.399,vel=.76+1.57*strength+i%3*.21;
    const rise=age*(vel-4.9*age);
    const spread=age*(.52+strength*1.84+i%3*.16);
    const point=rise>0?[cx+Math.cos(phase)*spread,waterLevel+rise,cz+Math.sin(phase)*spread]:hidden;
    const size=.040+.035*strength;
    r.pose(slot.drops[i],point,identity,[size,size*(1.5-age),size]);
   }
  }
 }
 return {splash,tick};
}
