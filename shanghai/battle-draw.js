import {returningBladeGroundRoute,thunderStrikePoints} from './skill-motion.js';
import {Pose,Vector3,quaternion} from './spatial.js';
const ORIGIN=[20,468*.445+3.4,410],ident=[0,0,0,1],pi=Math.PI;
const colors=['#f983db','#ff9b39','#7ef0cb','#a98dff','#7cdeff','#ffd478','#a9adff'];
export function battleDraw(render,{showHandWeapon=true}={}){
 const objects=[],fxPools=new Map();let visible=false,pointer=null,used=new Map(),hitFlash=null;
 function create(shape,color,emissive=false){const n=new Pose();n.shape=render.model(shape,color,emissive);objects.push(n);return n;}
 function part(parent,color,x,y,z,w,h,d,lit=false){const p=create('cube',color,lit);p.position.set(x,y,z);p.scale.set(w,h,d);parent.add(p);return p;}
 function humanoid(patrol){const group=new Pose(),rig=new Pose(),limbs=[];group.add(rig);
 const jacket=patrol?'#bc8248':'#334c61',plate=patrol?'#465962':'#3e5f6d';
 part(rig,jacket,0,1.05,0,.52,.52,.26);part(rig,plate,0,.85,0,.56,.095,.28);part(rig,patrol?'#506c70':'#b18c75',0,1.48,0,.39,.35,.34);part(rig,plate,0,1.64,0,.43,.09,.37);part(rig,plate,0,1.18,-.22,.68,.66,.20);
 const eyes=[];for(const sign of [-1,1]){eyes.push(part(rig,'#ffc77a',sign*.085,1.51,.173,.075,.046,.01,true));const arm=new Pose(),leg=new Pose();arm.position.set(sign*.35,1.26,0);leg.position.set(sign*.15,.76,0);rig.add(arm,leg);part(arm,plate,0,-.12,0,.18,.30,.21);part(arm,jacket,0,-.37,.02,.17,.24,.19);part(leg,jacket,0,-.31,0,.21,.62,.22);part(leg,plate,0,-.68,.043,.24,.16,.31);limbs.push({arm,leg,side:sign});}
 const lamp=patrol?part(group,'#ffaf50',0,1.99,0,.24,.11,.24,true):null;
 const lock=patrol?part(group,'#fff2c2',0,1.99,0,.5,.16,.5,true):null;
 if(lamp){lamp.visible=false;lock.visible=false;}
 return {group,rig,limbs,signal(on,t){if(lamp){lamp.visible=on&&t<.75;lock.visible=on&&t>=.75;lamp.scale.x=lamp.scale.z=.24+.42*Math.max(0,t);}},eyes:{color:{set(c){eyes.forEach(p=>p.scale.y=c==='#ff581c'?.08:.046);}}}};}
 function sync(){for(const o of objects){let p=o.position.clone(),angle=o.rotation.clone(),s=o.scale.clone(),on=visible&&o.visible;for(let n=o.parent;n;n=n.parent){const cx=Math.cos(n.rotation.x),sx=Math.sin(n.rotation.x),cy=Math.cos(n.rotation.y),sy=Math.sin(n.rotation.y);const a=p.x*n.scale.x,b=p.y*n.scale.y,c=p.z*n.scale.z;const y=b*cx-c*sx,z=b*sx+c*cx;p.set(a*cy+z*sy,y,-a*sy+z*cy).add(n.position);angle.add(n.rotation);s.set(s.x*n.scale.x,s.y*n.scale.y,s.z*n.scale.z);on&&=n.visible;}
 if(!on&&o.parked)continue;o.parked=!on;render.pose(o.shape,on?[p.x+ORIGIN[0],p.y+ORIGIN[1],p.z+ORIGIN[2]]:[0,-900,0],on?quaternion(angle.x,angle.y,angle.z):ident,on?s.toArray():[.0001,.0001,.0001]);}}
 function pooled(shape,color){const key=shape+color,list=fxPools.get(key)||[];fxPools.set(key,list);let id=used.get(key)||0;used.set(key,id+1);if(!list[id])list[id]=create(shape,color,true);const n=list[id];n.visible=true;n.rotation.set(0,0,0);return n;}
 function draw(shape,color,p,scale,rx=0,ry=0,rz=0){const n=pooled(shape,color);n.position.copy(p);n.scale.set(...scale);n.rotation.set(rx,ry,rz);return n;}
 function line(a,b,width,col){const p=a.clone().lerp(b,.5),delta=b.clone().sub(a);let n=draw('cube',col,p,[width,width,Math.max(.012,delta.length())]);n.lookAt(b);}
 const circle=(p,r,col)=>draw('ring',col,p,[r,r,Math.max(.3,r*.4)],-pi/2);
 function variant(skill,plan,target){const k=['rift','flare','fist','gravity','palm','sword','thunder'].indexOf(skill.id),color=colors[k],from=plan.from.clone(),to=plan.primary?.actor.position.clone()||plan.to.clone(),forward=plan.forward,side=plan.side;
 const recall=k===5?returningBladeGroundRoute(from,to,forward,side):null;
 const strikes=k===6?thunderStrikePoints(to,forward,side):null;
 return {animation(t){if(k===2&&t>.47)return {role:'charged-punch',start:.47,duration:1.04};return {role:skill.role,start:k>3?.08:0,duration:skill.duration}},dispose(){},play(t,hand){const age=t-skill.contact,origin=hand?.clone()||from.clone().add(new Vector3(0,1.08,0)),goal=to.clone().add(new Vector3(0,1.0,0));const f=Math.max(0,1-Math.abs(age)/.61);if(t<skill.contact){circle(from.clone().add(new Vector3(0,.045,0)),.26+.58*t/skill.contact,color);}
 if(k===0){const m=Math.max(0,Math.min(1,(t-.22)/.43));for(let j=0;j<6;j++){const a=origin.clone().lerp(goal,Math.max(0,m-j*.062)).addScaledVector(side,(j-2)*.055);line(a,a.clone().addScaledVector(side,.68).add(new Vector3(0,.58,0)),.041,color);} }
 if(k===1&&t>.24){const p=goal.clone().lerp(origin,1-Math.min(1,(t-.24)/.5));line(origin,p,.045+.11*f,color);line(origin,p,.026,'#fff4bf');}
 if(k===2){for(let j=0;j<3;j++){const age=t-[.60,.89,1.22][j];if(age>=-.12&&age<.27){const p=goal.clone().addScaledVector(side,(j-1)*.28);draw('ring',color,p,[.29+age,.29+age,.54],0,plan.heading,j*.45);line(origin,p,.075,'#f2fbd8');}}}
 if(k===3){for(let j=0;j<3;j++){circle(to.clone().add(new Vector3(0,.06+j*.25,0)),Math.max(.10,2.2*(1-Math.min(1,t/1.23))+.15*j),color);}if(f>.1)draw('sphere',color,goal,[f*.47,f*.47,f*.47]);}
 if(k===4&&age>-.23&&age<.67){for(let j=0;j<4;j++){let k=Math.max(0,Math.min(1,(age+.23-j*.055)*2.4));let p=origin.clone().lerp(goal,k);draw('ring',j%2?color:'#d5f9ff',p,[.23+k*.82,.23+k*.82,.5],0,plan.heading);}}
 if(k===5){const u=Math.max(0,Math.min(1,(t-.1)/Math.max(.15,skill.contact-.1)));const p=origin.clone().lerp(goal,u);if(age>0){const phase=Math.min(1,age/.85)*(recall.length-1),i=Math.min(recall.length-2,Math.floor(phase));p.copy(recall[i]).lerp(recall[i+1],phase-i);p.y+=1.0+.17*Math.sin(pi*phase/(recall.length-1));}draw('blade',color,p,[1,1,1],-pi/2,plan.heading);line(p.clone().addScaledVector(forward,-.55),p.clone().addScaledVector(forward,.67),.063,'#f7cc8c');line(p,p.clone().addScaledVector(forward,-1.6),.031,'#80c6ff');}
 if(k===6){circle(to.clone().add(new Vector3(0,.04,0)),Math.min(2.6,.42+t*2.7),color);for(let j=0;j<strikes.length;j++){const pulse=age-strikes[j].delay;if(pulse<-.08||pulse>.32)continue;const p=strikes[j].at.clone().add(new Vector3(0,.07,0));let a=p;for(let s=1;s<=5;s++){const b=p.clone().add(new Vector3(Math.sin(s*5+j)*.29,s*1.1,Math.cos(s*3+j)*.21));line(a,b,.045+(4-j)*.011,j%2?color:'#bceeff');a=b;}}}
 if(age>=0&&age<.37){for(let j=0;j<9;j++){const a=j*2.399;const p=goal.clone().add(new Vector3(Math.sin(a)*age*3,age*(2+j%3),Math.cos(a)*age*3));draw('cube',color,p,[.036,.11,.032],a,t*6,a);}}}};}
 return {add(){},dummy:humanoid,officer:()=>humanoid(false).group,weapon:()=>showHandWeapon?create('blade','#d2b49c'):new Pose(),trace:()=>create('cube','#87e8d7',true),createVariant:variant,
 aim(plan){pointer=plan},start(){used.clear();for(const list of fxPools.values())for(const n of list)n.visible=false;pointer=null;},finish(on){if(!on&&!visible)return;visible=on;if(on&&pointer?.to)circle(pointer.to.clone().add(new Vector3(0,.07,0)),pointer.skill?.radius||.52,'#80e4e8');if(on&&hitFlash){line(hitFlash.a,hitFlash.b,.034,'#f8be8b');}sync();},
 effects:{clear(){hitFlash=null},play(role,p,yaw,range,width,ttl){const a=p.clone().add(new Vector3(0,1.1,0));hitFlash={a,b:a.clone().add(new Vector3(Math.sin(yaw)*range,0,Math.cos(yaw)*range)),ttl:.11}},update(dt){if(hitFlash&&(hitFlash.ttl-=dt)<=0)hitFlash=null;}}
 };
}
