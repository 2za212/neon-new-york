import {clamp,MathUtils,quaternion} from './spatial.js';

const colors=['#344e58','#598989','#b69a62'];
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
  if(i%2===0)layers[2].push(box([x+dx*length*.09,.074-.022*t,z+dz*length*.09],[width*.37,.019,length*.22],yaw));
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
function airflowPlane(yaw,pitch=0){
 const rotation=pitch-Math.PI/2;
 const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2),sx=Math.sin(rotation/2),cx=Math.cos(rotation/2);
 return [cy*sx,sy*cx,-sy*sx,cy*cx];
}

export function flightWingMotion(r){
 let mount,hinge,pairs,visible=false,filmsVisible=false,cycle=0;
 const park=id=>r.pose(id,[0,-900,0],neutral,[.001,.001,.001]);
 function prepare(){
  if(mount)return;
  mount=r.wingMount();
  // Connected saddles keep the wing pivots at the shoulder blades as chord pitch changes.
  r.wingMesh(mount,[box([0,-.034,.025],[.30,.15,.17]),box([0,-.11,.04],[.16,.18,.14])],'#405958');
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
   const wakes=[
    {node:r.wingJoint(shoulder,[side*.30,.063,-.43]),segments:2,width:.55},
    {node:r.wingJoint(wrist,[side*.37,.061,-.48]),segments:3,width:.77},
    {node:r.wingJoint(wrist,[side*.80,.018,-.34]),segments:4,width:1}
   ].map(s=>({...s,flow:Array.from({length:s.segments},()=>r.spellPlane(19)),wake:[],sampledAt:-Infinity,flowing:false}));
   return {side,shoulder,wrist,wakes,films};
  });
 }
 function showFilms(visible){
  if(filmsVisible===visible)return;
  filmsVisible=visible;
  for(const pair of pairs)for(const film of pair.films)r.showWings(film,visible);
 }
 function clearWake(){for(const pair of pairs)pair.wakes.forEach(fadeWake);}
 function fadeWake(pair){
  if(!pair.flowing)return;
  pair.flow.forEach(park);
  pair.flowing=false;pair.wake.length=0;pair.sampledAt=-Infinity;
 }
 function drawWake(pair,point,t,speed){
  if(t-pair.sampledAt>=.082){
   pair.wake.unshift(point);
   pair.sampledAt=t;
   if(pair.wake.length>pair.flow.length)pair.wake.pop();
  }
  pair.flowing=true;
  let tip=point;
  for(let i=0;i<pair.flow.length;i++){
   const strand=pair.flow[i],end=pair.wake[i];
   if(!end){park(strand);continue;}
   const x=end[0]-tip[0],y=end[1]-tip[1],z=end[2]-tip[2];
   const along=Math.hypot(x,z),length=Math.hypot(along,y);
   const fade=1-i*.21;
   if(length>.16){
    const width=(.25+.22*clamp(speed/46,0,1))*fade*pair.width;
    r.pose(strand,[tip[0]+x*.5,tip[1]+y*.5-.018,tip[2]+z*.5],
     airflowPlane(Math.atan2(-x,-z),Math.atan2(y,along)),[width,length*1.56,1]);
   }else park(strand);
   tip=end;
  }
 }
 function draw(spread,phase,t,dt,speed,bank,lean,opening){
  const drawn=phase!=='dash';
  if(visible!==drawn){r.showWings(mount,drawn);visible=drawn;}
  const flowing=phase==='flight'&&speed>6;
  showFilms(flowing&&speed>10);
  if(!drawn){clearWake();return;}
  const glide=clamp(speed/42,0,1);
  // Cancel body pitch at the wing hinge while keeping roll around the airflow.
  const incidence=-(lean+.04+.15*glide)*.5,sin=Math.sin(incidence);
  r.turnWing(hinge,[Math.cos(bank)*sin,-Math.sin(bank)*sin,0,Math.cos(incidence)]);
  const flapRate=1.22-.60*glide,flapDrive=.66-.53*glide;
  cycle+=dt*(flapRate+opening*(1.7-flapRate));
  const drive=phase==='charge'?.14:phase==='land'?.37:flapDrive+opening*(.86-flapDrive);
  const sweep=stroke(cycle),late=stroke(cycle-.12);
  const fold=1-spread;
  for(const pair of pairs){
   const {side,shoulder,wrist,wakes}=pair;
   r.turnWing(shoulder,quaternion(0,side*(fold*1.18+.11+sweep*.13*drive),
    side*(.18+fold*.40+sweep*drive*spread)));
   r.turnWing(wrist,quaternion(0,side*(.07+fold*.95),
    side*(-.15+(late-sweep)*drive*.74+fold*.40)+bank*.17));

   for(const wake of wakes){
    if(flowing){
     const point=r.wingPoint(wake.node);
     if(point)drawWake(wake,point,t,speed);
    }else fadeWake(wake);
   }
  }
 }
 function clear(){
  if(!mount)return;
  if(visible){r.showWings(mount,false);visible=false;}
  showFilms(false);clearWake();cycle=0;
 }
 return {prepare,draw,clear};
}
