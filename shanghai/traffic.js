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
export function skyTraffic(make){
 const flights=Array.from({length:9},(_,i)=>{
   const freight=i===2||i===8,kind=freight?'cargo':'shuttle';
   const trail=!freight&&(i+1)%3===0?'shuttle-rose-trail':kind+'-trail';
   return air(make(kind,1,trail),i+1,freight);
 });
 const afloat=[ferry(make('ferry'),-115,.29,.19),ferry(make('ferry',.64),64,.66,2.45)];const metro=make('metro');
 return function tick(time){
 for(const step of flights)step(time);for(const step of afloat)step(time);const x=Math.sin(time*.019+1.72)*525;metro.position.set(x,12.63,bank(x,1)+63);metro.rotation.y=-Math.atan((bank(x+2,1)-bank(x-2,1))/4);
 };}

// Author distances are metres along the published centreline. Never dispatch
// through ground-level buildings on the market/ferry roads or the shared
// sections of the freight and ring roads. Overhead crossings remain open.
function intervals(sys){
 const end=sys.length-8;
 switch(sys.name){
  case '七街夜市客运道':return [[8,1130],[1178,end]];
  case '轮渡接驳干道':return [[8,1346],[1626,end]];
  case '江东货运线':return [[8,354],[560,1440],[1736,end]];
  default:return [[8,end]];
 }
}

const sizes=[[3.51,1.12,2.49],[2.23,.96,1.87],[2.95,1.06,2.42],[2.76,1.04,1.7]];
let active=[];
function overlaps(t,x,z,y){
 if(Math.abs(x-t.x)>5||Math.abs(z-t.z)>5||y>t.bank+t.height+.04||y<t.bank-1.75)return false;
 const a=x-t.x,b=z-t.z;
 return Math.abs(a*t.dx+b*t.dz)<t.half+.36&&Math.abs(b*t.dx-a*t.dz)<t.width+.36;
}
export function trafficBlocks(x,z,y){
 for(let i=0;i<active.length;i++){
  const t=active[i];
  if(!t.hidden&&overlaps(t,x,z,y))return true;
 }
 return false;
}

function ease(d){return .5+.5*Math.cos(Math.PI*Math.min(1,Math.max(0,(Math.abs(d)-4)/17)));}
function marketBend(s){return 1.55*(ease(s-1290)-ease(s-1228));}

function place(t){
 const {sys,start,length,lane,run}=t,arc=lane*Math.PI;
 const dir=run<length+arc?1:-1;
 const d=dir===1?run:2*length+arc-run;
 const along=start+Math.max(0,Math.min(length,d));
 const i=Math.min(sys.points.length-2,Math.floor(along*.5)),p=sys.points[i],q=sys.points[i+1];
 const ax=q[0]-p[0],az=q[1]-p[1],scale=1/Math.hypot(ax,az),f=along*.5-i;
 const tx=ax*scale,tz=az*scale;
 const turn=d>length||d<0;
 const phase=turn?(dir===1?d-length:-d)/lane:0;
 const u=dir*lane*Math.sin(phase),v=dir*lane*Math.cos(phase);
 const bend=sys.use==='market'&&along>1200&&along<1320;
 const offset=v+(bend?marketBend(along):0);
 t.x=p[0]+ax*f+tx*u-tz*offset;t.z=p[1]+az*f+tz*u+tx*offset;
 let dx=(tx*v+tz*u)/lane,dz=(tz*v-tx*u)/lane;
 if(bend){
  const slope=dir*(marketBend(along+.5)-marketBend(along-.5));
  dx-=tz*slope;dz+=tx*slope;
  const inv=1/Math.hypot(dx,dz);dx*=inv;dz*=inv;
 }
 t.dx=dx;t.dz=dz;t.along=along;t.nearTurn=d<7||d>length-7;
}

export function roadTraffic(make){
 const trips=[];
 for(const sys of roads)for(const [start,end] of intervals(sys)){
  const length=end-start,lane=sys.use==='cargo'?1.58:1.65,arc=Math.PI*lane,period=2*(length+arc);
  const stops=sys.stops||(sys.use==='cargo'?[sys.length*.28,sys.length*.78]:[]);
  // Shorter headways outside Seven Street. Keep the market dispatch
  // slots, boarding stops and the measured clear intervals unchanged.
  const spacing=sys.use==='cargo'?171:sys.use==='market'?89:123;
  const group=[];
  function dispatch(d,reverse,k){
   const type=sys.manifest[k%sys.manifest.length];
   const run=reverse?2*length+arc-d:d;
   const [half,width,height]=sizes[type];
   const t={model:make(['bus','taxi','van','coach'][type]),sys,k,start,length,period,lane,run,half,width,height,bank:sys.bank,
    stops:type===1||type===3&&sys.use!=='feeder'?[]:stops,dwell:type===2?9+k%4:4.8+k%3,
    speed:sys.base+k%3*.36,velocity:sys.base,hold:0,lastStop:-1};
   place(t);trips.push(t);group.push(t);
  }
  const count=Math.max(2,Math.round(period/spacing));
  const focus=sys.focus>start&&sys.focus<end?sys.focus:0;
  for(let k=0;k<count;k++){
   const d=(k+.5+.14*Math.sin(k*3.6))*length/count;
   if(!focus||Math.abs(start+d-focus)>90)dispatch(d,k%2===1,k);
  }
  if(focus)[-62,-41,-15,6,29,54,78].forEach((d,k)=>dispatch(focus+d-start,k%2===1,k));
  group.sort((a,b)=>a.run-b.run);
  group.forEach((t,i)=>t.next=group[(i+1)%group.length]);
 }
 active=trips;
 let previous=0;
 return function tick(time,actor){
  const dt=Math.min(.16,Math.max(0,time-previous));previous=time;
  for(const t of trips){
   let stop=-1;
   for(let j=0;j<t.stops.length;j++)if(Math.abs(t.stops[j]-t.along)<4.5){stop=j;break;}
   if(stop>=0&&stop!==t.lastStop)t.hold=t.dwell;
   t.lastStop=stop;
   const gap=(t.next.run-t.run+t.period)%t.period;
   let clear=Math.max(0,gap-10);
   if(actor&&actor.y<t.bank+t.height+.25&&actor.y>t.bank-1.75){
    const x=actor.x-t.x,z=actor.z-t.z,along=x*t.dx+z*t.dz;
    if(along>0&&Math.abs(z*t.dx-x*t.dz)<t.width+.61)clear=Math.min(clear,Math.max(0,along-t.half-.85));
   }
   const target=t.hold>0?0:Math.min(t.nearTurn?1.75:t.speed,clear*.76);
   t.hold=Math.max(0,t.hold-dt);
   t.velocity+=Math.sign(target-t.velocity)*Math.min(Math.abs(target-t.velocity),dt*(target<t.velocity?5.8:1.6));
   const before=t.run;
   t.run=(before+Math.min(clear,t.velocity*dt))%t.period;place(t);
   if(actor&&overlaps(t,actor.x,actor.z,actor.y)){
    t.run=before;t.velocity=0;place(t);
    // A teleport or landing directly inside the footprint must allow escape.
    t.hidden=overlaps(t,actor.x,actor.z,actor.y);
   }else t.hidden=false;
   t.model.position.set(t.x,t.hidden?-1000:t.bank,t.z);
   t.model.rotation.y=-Math.atan2(t.dz,t.dx);
  }
 };
}
export function traffic(make){
 const sky=skyTraffic(make),street=roadTraffic(make);
 return (time,actor)=>{sky(time);street(time,actor);};
}
