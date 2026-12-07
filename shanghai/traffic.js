import roads from './routes.json';import banks from './banks.json';
function bank(x,side){const s=Math.max(0,Math.min(banks.length-1,(x+1350)/2)),i=Math.floor(s),f=s-i;return banks[i][side]*(1-f)+banks[Math.min(i+1,banks.length-1)][side]*f;}
const fairway=(x,lane)=>bank(x,0)*(1-lane)+bank(x,1)*lane,bankSlope=(fn,x)=>(fn(x+1)-fn(x-1))/2;
function air(mesh,phase,freight){  const start=[0,674,714,1188,1650,1695,392,428,2022,2955][phase],span=1530,turn=82,period=2*(span+turn),rate=freight?5.1:9.7;
  function point(t){
    const s=(t*rate+start)%period,near=freight?.45:.165+(phase%3)*.035,far=freight?.57:.70+(phase%2)*.035;
    let x,lane;
    if(s<span){x=s-span*.5;lane=near;}
    else if(s<span+turn){const a=(s-span)/turn*Math.PI;x=span*.5+23*Math.sin(a);lane=near+(far-near)*(.5-.5*Math.cos(a));}
    else if(s<2*span+turn){x=span*.5-(s-span-turn);lane=far;}
    else{const a=(s-2*span-turn)/turn*Math.PI;x=-span*.5-23*Math.sin(a);lane=far+(near-far)*(.5-.5*Math.cos(a));}
    const bridge=Math.exp(-((x+538)**2)/18000),height=freight?47+62*bridge:22+(phase%3)*3.15-11*bridge;
    return [x,height+1.35*Math.sin(x*.009),fairway(x,lane)];
  }
  return t=>{
    const p=point(t),q=point(t+.24);mesh.position.set(...p);mesh.rotation.y=-Math.atan2(q[2]-p[2],q[0]-p[0]);
  };
}
function ferry(mesh,x,lane,phase){return time=>{    const t=time*.0034+phase,xx=x+Math.sin(t)*107;
    const zz=fairway(xx,lane)+Math.sin(t*2.+phase)*3;
    const sign=Math.cos(t)>=0?1:-1,angle=Math.atan(bankSlope(v=>fairway(v,lane),xx))+(sign>0?0:Math.PI);
    mesh.position.set(xx,-1.23+.033*Math.sin(time*.8+phase),zz);mesh.rotation.y=-angle;
};}
export function traffic(make){
 const flights=Array.from({length:9},(_,i)=>{
   const freight=i===2||i===8,kind=freight?'cargo':'shuttle';
   const trail=!freight&&(i+1)%3===0?'shuttle-rose-trail':kind+'-trail';
   return air(make(kind,1,trail),i+1,freight);
 });
 const afloat=[ferry(make('ferry'),-115,.29,.19),ferry(make('ferry',.64),64,.66,2.45)];const metro=make('metro');
 const trips=[];for(const sys of roads){const laneTraffic=[];const path={length:sys.length,at(s){const a=Math.max(0,Math.min(sys.points.length-2,Math.floor(s/2))),p=sys.points[a],q=sys.points[a+1],distance=Math.hypot(q[0]-p[0],q[1]-p[1])||1,f=Math.min(1,Math.max(0,(s-a*2)/Math.min(2,sys.length-2*a)));return {x:p[0]+(q[0]-p[0])*f,z:p[1]+(q[1]-p[1])*f,dx:(q[0]-p[0])/distance,dz:(q[1]-p[1])/distance};}};
 sys.manifest.forEach((type,k)=>{const lane=sys.use==='cargo'?1.58:1.65,slot=sys.focus&&k<4?sys.focus+[-44,14,-20,64][k]:path.length*(k+.42)/sys.manifest.length;const trip={model:make(['bus','taxi','van','coach'][type]),type,k,sys,path,bank:sys.bank,berths:sys.stops||(sys.use==='cargo'?[path.length*.28,path.length*.78]:[]),lane,period:2*(path.length+Math.PI*lane),run:k%2?2*path.length+Math.PI*lane-slot:slot,speed:sys.base+k%3*.36,velocity:sys.base,hold:0,lastStop:-1,laneTraffic};trips.push(trip);laneTraffic.push(trip);});}
 let previous=0;return function tick(time,actor){const dt=Math.min(1.25,Math.max(0,time-previous));previous=time;for(let index=0;index<trips.length;index++){      const t=trips[index],len=t.path.length,lane=t.lane,arc=Math.PI*lane,period=t.period;
      let s=t.run%period,at,u,v,dx,dz;
      if(s<=len||s>=len+arc&&s<=2*len+arc){
        const reverse=s>len,dir=reverse?-1:1;at=t.path.at(reverse?2*len+arc-s:s);
        dx=at.dx*dir;dz=at.dz*dir;u=-dz*lane;v=dx*lane;
      }else{
        const end=s<2*len+arc,dir=end?1:-1,phase=(s-(end?len:2*len+arc))/lane;
        at=t.path.at(end?len:0);const tx=at.dx*dir,tz=at.dz*dir;
        u=lane*(tx*Math.sin(phase)-tz*Math.cos(phase));v=lane*(tz*Math.sin(phase)+tx*Math.cos(phase));
        dx=tx*Math.cos(phase)+tz*Math.sin(phase);dz=tz*Math.cos(phase)-tx*Math.sin(phase);
      }
      const x=at.x+u,z=at.z+v,distance=s<=len?s:Math.min(len,Math.max(0,2*len+arc-s));
      const serves=t.type===0||t.type===2||t.type===3&&t.sys.use==='feeder';
      const stop=serves?t.berths.findIndex(d=>Math.abs(d-distance)<4.5):-1;
      if(stop<0)t.lastStop=-1;
      if(stop>=0&&stop!==t.lastStop){t.hold=t.type===2?9+t.k%4:4.8+t.k%3;t.lastStop=stop;}
      const pedestrian=actor&&Math.abs(actor.y-t.bank)<2.7&&Math.hypot(actor.x-(x+dx*3.7),actor.z-(z+dz*3.7))<3.6;
      let target=t.hold>0||pedestrian?0:t.speed;
      for(const lead of t.laneTraffic){
        if(lead===t)continue;
        const gap=((lead.run-t.run)%period+period)%period;
        if(gap<20)target=Math.min(target,Math.max(0,(gap-(t.type===0?8.7:7.5))*.67));
      }
      t.hold=Math.max(0,t.hold-dt);
      t.velocity+=Math.sign(target-t.velocity)*Math.min(Math.abs(target-t.velocity),dt*(target<t.velocity?4.3:1.6));
      t.run+=dt*t.velocity;t.x=x;t.z=z;
      t.model.position.set(x,t.bank,z);t.model.rotation.y=-Math.atan2(dz,dx);
}
 for(const step of flights)step(time);for(const step of afloat)step(time);const x=Math.sin(time*.019+1.72)*525;metro.position.set(x,12.63,bank(x,1)+63);metro.rotation.y=-Math.atan((bank(x+2,1)-bank(x-2,1))/4);
 };}
