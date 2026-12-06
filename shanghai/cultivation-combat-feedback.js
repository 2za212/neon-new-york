// All positions passed to the renderer are world-space. The wrapper parks unused parts after each frame.
const flat=[Math.SQRT1_2,0,0,Math.SQRT1_2];
export function combatFeedback(r){
 const guides=[],contacts=[],seen=new WeakMap();
 function part(pool,key,shape,color){
  return pool[key]??(pool[key]=r.model(shape,color,true));
 }
 function warning(e,index,base){
  const casting=e.phase==='gather'||e.phase==='plant';
  if(!casting&&e.phase!=='strike')return;
  if(e.phase==='strike'&&e.kind==='spore')return;
  const source=casting?e:e.fired||e,yaw=source.yaw;
  const x=base[0]+source.x,y=base[1]+.048,z=base[2]+source.z;
  const locked=e.phase!=='gather',color=locked?'#ffc68c':'#ad7754',width=locked?.064:.038;
  const pool=guides[index]??(guides[index]={});
  const shape=(i,kind)=>part(pool,kind+i+locked,kind,color);
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  function line(i,ax,az,bx,bz){
   const lx=(ax+bx)*.5,lz=(az+bz)*.5,angle=(yaw+Math.atan2(bx-ax,bz-az))/2;
   r.pose(shape(i,'cube'),[x+cy*lx+sy*lz,y,z-sy*lx+cy*lz],[0,Math.sin(angle),0,Math.cos(angle)],[width,.025,Math.hypot(bx-ax,bz-az)]);
  }
  if(e.attack==='slam'||e.kind==='armor'){
   const radius=e.kind==='armor'?2:3.5;
   r.pose(shape(0,'ring'),[x,y,z],flat,[radius,radius,.38]);return;
  }
  if(e.kind==='student'||e.attack==='sweep'){
   const radius=e.kind==='student'?1.7:3;
   for(let i=0;i<6;i++){
    const a=(i/6-.5)*Math.PI,b=((i+1)/6-.5)*Math.PI;
    line(i,radius*Math.sin(a),radius*Math.cos(a),radius*Math.sin(b),radius*Math.cos(b));
   }
   return;
  }
  if(e.kind==='spore'){
   for(const [i,a] of [-.35,0,.35].entries())line(i,Math.sin(a)*.55,Math.cos(a)*.55,Math.sin(a)*10,Math.cos(a)*10);
   return;
  }
  if(e.rank&&e.rank!=='earth')return; // Ranked models carry their own locked lane.
  const reach=e.kind==='machine'?5:4.5,half=e.kind==='machine'?.6:1.7;
  line(0,-half,0,-half,reach);line(1,half,0,half,reach);line(2,-half,reach,half,reach);
 }
 function impact(event,index,base,orbit,clock,sound){
  if(!seen.has(event)){seen.set(event,clock);sound.play(event.incoming?'hurt':'hit');}
  const t=(clock-seen.get(event))/.20;if(t>=1)return;
  const row=contacts[index]??(contacts[index]={});
  const color=event.color,x=base[0]+event.x,y=base[1]+(event.height??.94),z=base[2]+event.z;
  for(let i=0;i<3;i++){
   const angle=i*2*Math.PI/3+.52,radius=.055+.22*t;
   const lateral=Math.sin(angle)*radius,a=orbit/2,b=-angle/2;
   r.pose(part(row,color+i,'cube',color),[x+Math.cos(orbit)*lateral,y+Math.cos(angle)*radius,z-Math.sin(orbit)*lateral],
    [Math.sin(a)*Math.sin(b),Math.sin(a)*Math.cos(b),Math.cos(a)*Math.sin(b),Math.cos(a)*Math.cos(b)],[.034*(1-t),(.23-.14*t)*(1-t),.035*(1-t)]);
  }
 }
 return {warning,impact};
}
