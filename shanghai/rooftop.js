import {Vector3,quaternion,clamp} from './spatial.js';
import {createMotor} from './motor.js';
import {roofSite as roof,onRoof,atCushion,onRoofLift} from './rooftop-site.js';
import clips from './durations.json';
const [lx,lz]=roof.lift,[mx,mz]=roof.cushion,Y=roof.deckY,ident=[0,0,0,1];
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

export function rooftopPieces(sign){
 const parts=[];
 function box(x,y,z,w,h,d,color,glow=false){parts.push({kind:'box',position:[x,y,z],scale:[w,h,d],rotation:ident,color,glow});}
 // The raised deck clears the existing rooftop plant. Its west gangway meets the outside lift.
 box(lx,-.28,lz,2.16,.20,2.92,'#576365');
 box(169.7,Y-.24,-671.05,16.2,.46,9.8,'#5e6b6a');
 box(160.3,Y-.17,lz,3,.30,2.9,'#525f60');
 for(let x=162.1;x<177.6;x+=.65)box(x,Y-.01,-671.05,.62,.036,9.5,'#77817a');
 for(const z of [-675.9,-666.2]){
  for(let x=161.9;x<=177.75;x+=1.92){
   box(x,Y+.12,z,.34,.24,.30,'#676861');
   box(x,Y+.57,z,.18,.86,.18,'#475759');
   box(x,Y+.96,z,.26,.19,.26,'#85877a');
   box(x,Y+1.08,z,.19,.08,.19,'#a49979');
  }
  for(const h of [.53,1])box(169.75,Y+h,z,15.9,.072,.078,'#9aa7a0');
 }
 for(const x of [161.87,177.7])for(const [z,d] of (x>170?[[-671.05,9.72]]:[[-674.24,3.32],[-667.88,3.36]])){
   for(const h of [.52,1])box(x,Y+h,z,.08,.074,d,'#9aa7a0');
   box(x,Y+.5,z,.09,1,.09,'#52615e');
 }
 for(const z of [lz-1.42,lz+1.42]){
  box(160.15,Y+.95,z,3.45,.085,.09,'#9aa7a0');
  box(lx+.98,Y/2,z,.13,Y+1.8,.14,'#596964');
  box(lx-.97,Y/2,z,.13,Y+1.8,.14,'#596964');
 }
 box(mx,Y+.055,mz,1.68,.10,1.46,'#87724f');
 box(mx,Y+.119,mz,1.46,.03,1.24,'#b49b74');
 for(let i=-3;i<=3;i++)box(mx+i*.17,Y+.139,mz,.025,.012,1.17,'#93805b');
 const plate={kind:'sign',image:sign('七街大厦','天台外梯'),position:[lx,2.55,lz+1.43],scale:[1.72,.63,1],rotation:quaternion(0,Math.PI,0),color:'#ffffff'};
 parts.push(plate);return parts;
}

export function rooftopScene({r,position,command,data,yaw,turn,axes,sprinting,cameraQ,aspect,ground,leave}){
 let seatStart=null;
 let phase='',age=0,bodyYaw=0,lastSaved=null,saveTimer=0,platform,lights,lastLiftY,liftArmed=false,lower=0;
 const walker=createMotor({ground:()=>Y,isPlayable:onRoof,
  bounds:{minX:roof.west,maxX:roof.east,minZ:roof.south,maxZ:roof.north},colliders:[]},new Vector3(lx,Y,lz),1.7);
 function lift(y){
  platform??=r.model('cube','#526368');
  if(lastLiftY!==y){r.pose(platform,[lx,y-.12,lz],ident,[2.08,.22,2.84]);lastLiftY=y;}
 }
 function enter(next){phase=next;age=0;}
 function begin(restoring=false,arrival=null){
  const city=data().city;
  const p=position(),x=restoring?city.x:p.x,z=restoring?city.z:p.z;
  lower=ground(x,z)??ground(lx,lz)??0;
  walker.reset(arrival?.heading??Math.PI/2);
  walker.position.set(onRoof(x,z)?x:lx,restoring?Y:lower,onRoof(x,z)?z:lz);
  turn(arrival?.yaw??-Math.PI/2);bodyYaw=arrival?.heading??Math.PI/2;lastSaved=null;saveTimer=0;
  liftArmed=!onRoofLift(walker.position.x,walker.position.z);
  enter(restoring?(city.meditating?'seated':'roof'):'ascending');
  if(city.meditating){seatStart=[walker.position.x,walker.position.z];bodyYaw=0;r.motion('meditate-enter',true);}
 }
 function save(force=false){
  if(phase!=='roof')return true;
  const {x,z}=walker.position;
  if(!force&&lastSaved&&Math.hypot(x-lastSaved[0],z-lastSaved[1])<.4)return true;
  if(!command('roofMove',null,{x,z}))return false;
  lastSaved=[x,z];return true;
 }
 function startMeditation(){
  if(!save(true)||!command('sitOnRoof'))return;
  seatStart=[walker.position.x,walker.position.z];bodyYaw=0;r.motion('meditate-enter',true);enter('seated');
 }
 function prompt(){
  if(phase==='saveFailed')return '重试觉醒';
  return '';
 }
 function finish(){
  if(command('awake'))enter('awakened');else enter('saveFailed');
 }
 function interact(){
  if(phase==='saveFailed')finish();
 }
 function sky(t,fade){
  if(!lights)lights=[r.spellPlane(12),r.spellPlane(1),r.spellPlane(0),...Array.from({length:14},()=>r.spellPlane(2))];
  const gain=Math.max(.001,fade);
  r.pose(lights[0],[mx,Y+7.2,mz+20],ident,[43*gain,13*gain,1]);
  r.pose(lights[1],[mx,Y+5.8,mz+.26],ident,[.50*gain,11*gain,1]);
  r.pose(lights[2],[mx,Y+.165,mz],quaternion(-Math.PI/2,t*.22,0),[3.1*gain,3.1*gain,1]);
  for(let i=3;i<lights.length;i++){
   const f=(i*.173+t*.32)%1,a=i*2.4+t*.73,rad=.23+(1-f)*4.6,size=(.23+.36*Math.sin(Math.PI*f))*gain;
   r.pose(lights[i],[mx+Math.cos(a)*rad,Y+.9+(1-f)*5.7,mz+Math.sin(a)*rad],ident,[size,size,1]);
  }
 }
 function clearSky(){if(lights)for(const id of lights)r.pose(id,[0,-900,0],ident,[.001,.001,.001]);}
 function tick(dt){
  if(!phase)return false;
  age+=dt;const p=walker.position;
  let angle=yaw(),pitch=.16,distance=3.8,lookUp=1.1;
  if(phase==='ascending'||phase==='descending'){
   const up=phase==='ascending',f=smooth(age/4.6);
   p.y=lower+(Y-lower)*(up?f:1-f);lift(p.y);r.motion('Idle');
   if(age>=4.6){
    const {x,y,z}=p;
    if(up&&command('ascendRoof',null,{x,z}))enter('roof');
    if(!up&&command('descendRoof',null,{x,y,z})){
     position().copy(p);phase='';leave({yaw:angle,heading:bodyYaw,continuous:true});return true;
    }
   }
  }else if(phase==='roof'){
   lift(Y);
   const input=axes(),st=walker.update(dt,{moveX:input.x,moveZ:-input.z,sprint:sprinting()},angle);
   if(st.speed>.08)bodyYaw=st.heading;
   r.motion(st.speed>.08?(st.sprinting?'Running':'Walking'):'Idle');
   const aboard=onRoofLift(p.x,p.z);
   if(!aboard)liftArmed=true;
   if(aboard&&liftArmed&&save(true)){
    liftArmed=false;lower=ground(p.x,p.z)??ground(lx,lz)??0;enter('descending');
   }else if(!data().flags.awake&&atCushion(p.x,p.z))startMeditation();
   else if((saveTimer+=dt)>2){saveTimer=0;save();}
  }else{
   lift(Y);angle=Math.PI+.18;distance=5;lookUp=1.35;pitch=.09;
   if(phase==='seated'){
    const settle=smooth(age/.8);p.x=seatStart[0]+(mx-seatStart[0])*settle;p.z=seatStart[1]+(mz-seatStart[1])*settle;
    const entry=clips['meditate-enter'],rise=clips['meditate-rise'];
    r.motion(age<entry?'meditate-enter':age<entry+rise?'meditate-rise':'meditate-idle');
    if(age>entry+rise+1.2)enter('omen');
   }else if(phase==='omen'){
    const swell=smooth(age/2);distance+=2*swell;lookUp+=1.05*swell;pitch-=.11*swell;
    sky(age,swell);if(age>=5.4)finish();
   }else if(phase==='saveFailed')r.motion('meditate-idle');
   else if(phase==='awakened'){
    const tail=1-smooth(age/2.2);sky(5.4+age,tail);distance+=2*tail;lookUp+=1.05*tail;pitch-=.11*tail;
    if(age>=2.3){clearSky();r.motion('meditate-rise',true,-1,clips['meditate-rise']-.02);enter('standing');}
   }else if(phase==='standing'){
    if(age>=clips['meditate-rise'])r.motion('meditate-enter',false,-1,clips['meditate-enter']-.02);
    if(age>=clips['meditate-rise']+clips['meditate-enter']){turn(angle);enter('roof');}
   }
  }
  position().copy(p);
  r.actor([p.x,p.y+(phase==='roof'||phase==='ascending'||phase==='descending'?0:.14),p.z],bodyYaw,true,0,0,phase==='roof');
  r.camera([p.x+Math.sin(angle)*distance,p.y+lookUp+Math.sin(pitch)*distance,p.z+Math.cos(angle)*distance],cameraQ(angle,pitch),aspect());
  r.blend(dt);return true;
 }
 return {begin,tick,save,interact,prompt,end(){phase='';clearSky();},get phase(){return phase;},get heading(){return bodyYaw;},dispose:clearSky};
}
