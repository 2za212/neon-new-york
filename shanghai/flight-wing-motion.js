import {clamp,MathUtils,quaternion} from './spatial.js';

// Dark blue lacquer, enamel vanes and a jade conductor. Visible signals
// on both surfaces share the existing inlay batch of each wing segment.
const colors=['#3a566b','#6dacad','#7be4d2'];
const neutral=[0,0,0,1];
const box=(position,scale,yaw=0)=>({kind:'box',position,scale,rotation:quaternion(0,yaw,0),color:''});

function featherRow(r,parent,side,outer){
 const layers=[[],[],[]];
 for(let i=0;i<7;i++){
  const t=i/6;
  const x=side*(.024+t*(outer?.76:.67));
  const z=(outer?.01:0)-(outer?.24:.21)*t*t;
  const length=outer?.77-.47*t:.37+.29*t;
  const width=outer?.18-.072*t:.16+.045*t;
  const yaw=Math.atan2(side*(outer?.32+.48*t:.18+.13*t),-1);
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  layers[0].push(box([x+dx*length*.44,-.022*t,z+dz*length*.44],[width,.085,length],yaw));
  layers[1].push(box([x+dx*length*.21,.047-.022*t,z+dz*length*.21],[width*.86,.051,length*.62],yaw));
  if(i%2===0){
   layers[2].push(box([x+dx*length*.13,.079-.022*t,z+dz*length*.13],[width*.29,.018,length*.36],yaw));
   // The viewer is below the vane on the upstroke. Put the lights near
   // the trailing edge rather than burying them inside the overlapped roots.
   layers[2].push(box([x+dx*length*.79,-.047-.022*t,z+dz*length*.79],[width*.41,.021,length*.18],yaw));
  }
  if(outer&&i>=4){
   layers[2].push(box([x+dx*length*.91,-.022*t,z+dz*length*.91],[width*.62,.092,length*.085],yaw));
  }
 }
 if(!outer)layers[0].push(box([side*.08,-.008,-.025],[.26,.14,.23]));
 layers.forEach((layer,i)=>r.wingMesh(parent,layer,colors[i],i===2));
}

const phaseWrap=phase=>((phase%1)+1)%1;
function stroke(phase){
 const p=phaseWrap(phase);
 return p<.34?1-2*MathUtils.smoothstep(p,0,.34):-1+2*MathUtils.smoothstep(p,.34,1);
}

// The plane's long axis lies along the airflow, even when the camera turns.
function airflowPlane(yaw,pitch,roll){
 const tilt=(pitch-Math.PI/2)*.5;
 const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2),sx=Math.sin(tilt),cx=Math.cos(tilt);
 const sn=Math.sin(roll/2),cs=Math.cos(roll/2);
 return [sx*(cy*cs+sy*sn),cx*(sy*cs+cy*sn),sx*(cy*sn-sy*cs),cx*(cy*cs-sy*sn)];
}

export function flightWingMotion(r){
 let mount,hinge,pairs,visible=false,filmsVisible=false,cycle=-.12;
 const park=id=>r.pose(id,[0,-900,0],neutral,[.001,.001,.001]);
 function prepare(){
  if(mount)return;
  mount=r.wingMount();
  // Connected saddles keep the wing pivots at the shoulder blades as chord pitch changes.
  r.wingMesh(mount,[box([0,-.034,.025],[.30,.15,.17]),box([0,-.11,.04],[.16,.18,.14])],'#aa8459');
  hinge=r.wingJoint(mount,[0,0,0]);
  const flat=quaternion(Math.PI/2,0,0);
  pairs=[-1,1].map(side=>{
   const shoulder=r.wingJoint(hinge,[side*.083,0,0]);
   const wrist=r.wingJoint(shoulder,[side*.69,.008,-.23]);
   featherRow(r,shoulder,side,false);
   featherRow(r,wrist,side,true);
   const films=[
    r.wingFilm({parent:shoulder,pos:[side*.32,.093,-.245],quat:flat,scale:[.68,.76,1]}),
    r.wingFilm({parent:wrist,pos:[side*.35,.078,-.265],quat:flat,scale:[.74,.75,1]})
   ];
   const gusts=[
    {node:r.wingJoint(shoulder,[side*.24,.034,-.31]),beat:.11,span:.82,length:1.04},
    {node:r.wingJoint(wrist,[side*.31,.017,-.41]),beat:.20,span:.64,length:1.29},
    {node:r.wingJoint(wrist,[side*.68,.006,-.38]),beat:.29,span:.46,length:1.54}
   ].map(gust=>({...gust,plane:r.spellPlane(19),puff:null}));
   return {side,shoulder,wrist,gusts,films};
  });
 }
 function showFilms(visible){
  if(filmsVisible===visible)return;
  filmsVisible=visible;
  for(const pair of pairs)for(const film of pair.films)r.showWings(film,visible);
 }
 function clearGust(gust){
  if(!gust.puff)return;
  park(gust.plane);gust.puff=null;
 }
 function clearGusts(){for(const pair of pairs)pair.gusts.forEach(clearGust);}
 function shed(gust,side,t,yaw,pitch,bank,speed,vertical,drive){
  const point=r.wingPoint(gust.node);
  if(!point)return;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const carry=speed*.63,out=side*(.54+gust.beat*2.7);
  gust.puff={point,start:t,yaw,pitch,bank,life:.22+gust.beat*.27,drive,
   x:sin*carry+cos*out,y:vertical*.63-.72-drive*2.1,z:cos*carry-sin*out};
 }
 function drawGust(gust,side,t){
  const puff=gust.puff;
  if(!puff)return;
  const age=t-puff.start,progress=age/puff.life;
  if(progress>=1){clearGust(gust);return;}
  const [x,y,z]=puff.point;
  const grow=MathUtils.smoothstep(progress,0,.16);
  const fade=1-MathUtils.smoothstep(progress,.54,1);
  const size=Math.max(.001,grow*fade);
  const turn=side*(.11+.48*progress);
  r.pose(gust.plane,[x+puff.x*age,y+puff.y*age-.09*progress*progress,z+puff.z*age],
   airflowPlane(puff.yaw+turn,-puff.pitch+.18*progress,puff.bank*.46+side*(.28+.62*progress)),
   [side*gust.span*size*(.76+.47*progress),gust.length*size*(.78+.31*puff.drive),1]);
 }
 function draw(spread,phase,t,dt,speed,bank,lean,opening,yaw,pitch,vertical){
  const drawn=spread>=0&&phase!=='dash'&&phase!=='impact'&&(phase!=='land'||spread>.012);
  if(visible!==drawn){r.showWings(mount,drawn);visible=drawn;}
  const shedding=spread>.23&&(phase==='launch'||phase==='flight');
  showFilms(shedding&&speed>8);
  if(!drawn){clearGusts();return;}
  const glide=clamp(speed/42,0,1);
  // Keep the wings aligned with the flight path as the torso leans into it.
  const incidence=-(lean+pitch*.83+.04+.15*glide)*.5,sin=Math.sin(incidence);
  r.turnWing(hinge,[Math.cos(bank)*sin,-Math.sin(bank)*sin,0,Math.cos(incidence)]);
  const flapRate=1.22-.60*glide,flapDrive=.66-.53*glide;
  const advance=dt*(flapRate+opening*(1.7-flapRate));
  cycle+=advance;
  const drive=phase==='charge'?.14:phase==='land'?.37:flapDrive+opening*(.86-flapDrive);
  const sweep=stroke(cycle),late=stroke(cycle-.12);
  const load=clamp(drive+glide*.54,0,1);
  const fold=1-spread;
  for(const pair of pairs){
   const {side,shoulder,wrist,gusts}=pair;
   r.turnWing(shoulder,quaternion(0,side*(fold*1.18+.11+sweep*.13*drive),
    side*(.18+fold*.40+sweep*drive*spread)));
   r.turnWing(wrist,quaternion(0,side*(.07+fold*.95),
    side*(-.15+(late-sweep)*drive*.74+fold*.40)+bank*.17));

   for(const gust of gusts){
    if(shedding&&phaseWrap(cycle-gust.beat)<advance)shed(gust,side,t,yaw,pitch,bank,speed,vertical,load);
    drawGust(gust,side,t);
   }
  }
  return shedding&&phaseWrap(cycle-.23)<advance;
 }
 function clear(){
  if(!mount)return;
  if(visible){r.showWings(mount,false);visible=false;}
  showFilms(false);clearGusts();cycle=-.12;
 }
 return {prepare,draw,clear};
}
