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
function airflowPlane(yaw){
 const sy=Math.sin(yaw/2)*Math.SQRT1_2,cy=Math.cos(yaw/2)*Math.SQRT1_2;
 return [-cy,sy,sy,cy];
}

export function flightWingMotion(r){
 let mount,pairs,visible=false,cycle=0;
 const park=id=>r.pose(id,[0,-900,0],neutral,[.001,.001,.001]);
 function init(){
  mount=r.wingMount();
  pairs=[-1,1].map(side=>{
   const shoulder=r.wingJoint(mount,[side*.098,0,0]);
   const wrist=r.wingJoint(shoulder,[side*.69,.008,-.23]);
   const tip=r.wingJoint(wrist,[side*.83,-.025,-.35]);
   featherRow(r,shoulder,side,false);
   featherRow(r,wrist,side,true);
   return {side,shoulder,wrist,tip,flow:[],gust:null,gustAge:1,flowing:false};
  });
 }
 function clearWind(pair){
  if(pair.flowing){pair.flow.forEach(park);pair.flowing=false;}
  if(pair.gustAge<.55){park(pair.gust);pair.gustAge=1;}
 }
 function draw(yaw,spread,phase,dt,speed){
  if(!mount)init();
  const drawn=phase!=='dash';
  if(visible!==drawn){r.showWings(mount,drawn);visible=drawn;}
  if(!drawn){pairs.forEach(clearWind);return;}
  const glide=clamp(speed/22,0,1);
  const previous=cycle;
  cycle+=dt*(phase==='launch'?1.7:1.22-.60*glide);
  const drive=phase==='launch'?.86:phase==='charge'?.14:phase==='land'?.37:.66-.38*glide;
  const sweep=stroke(cycle),late=stroke(cycle-.12);
  const downbeat=Math.floor(previous+.80)!==Math.floor(cycle+.80);
  const fold=1-spread,orientation=airflowPlane(yaw),sin=Math.sin(yaw),cos=Math.cos(yaw);
  for(const pair of pairs){
   const {side,shoulder,wrist,tip}=pair;
   r.turnWing(shoulder,quaternion(0,side*(fold*1.18+.11+sweep*.13*drive),
    side*(.18+fold*.40+sweep*drive*spread)));
   r.turnWing(wrist,quaternion(0,side*(.07+fold*.95),
    side*(-.15+(late-sweep)*drive*.74+fold*.40)));

   const point=r.wingPoint(tip);
   if(!point)continue;
   if(phase==='flight'&&speed>3.5){
    if(!pair.flow.length)pair.flow=[r.spellPlane(19),r.spellPlane(19)];
    pair.flowing=true;
    const length=1.2+glide*4.6;
    pair.flow.forEach((id,i)=>{
     const tail=length*.44+i*.8,outer=side*(.13+i*.31);
     r.pose(id,[point[0]-sin*tail+cos*outer,point[1]-.08-i*.23,point[2]-cos*tail-sin*outer],
      orientation,[.40+i*.19,length*(1-i*.24),1]);
    });
   }else if(pair.flowing){pair.flow.forEach(park);pair.flowing=false;}

   if(downbeat&&spread>.47&&drive>.25){
    pair.gust??=r.spellPlane(20);
    pair.gustOrigin=point;pair.gustAge=0;
   }
   if(pair.gustAge<.55){
    pair.gustAge+=dt;
    const f=pair.gustAge/.55,[x,y,z]=pair.gustOrigin;
    if(f>=1)park(pair.gust);
    else{
     const outward=side*f*.77,back=f*(1.40+glide*2.4),size=(.54+1.6*f)*(1-.66*f*f);
     r.pose(pair.gust,[x-sin*back+cos*outward,y-f*.75,z-cos*back-sin*outward],
      orientation,[size,size*1.1,1]);
    }
   }
  }
 }
 function clear(){
  if(!mount)return;
  if(visible){r.showWings(mount,false);visible=false;}
  pairs.forEach(clearWind);cycle=0;
 }
 return {draw,clear};
}
