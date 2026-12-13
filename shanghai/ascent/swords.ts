import * as T from 'three';
import {Stones,flat,glow,group,hoop,mesh,mist,seed,tau} from '../eclipse/stone.ts';
import {clamp,lerp,smooth,swordCount,Trial} from './trial.ts';
import {chart} from './realm.ts';

const white='#ede7d6',green='#32767b',midnight='#12273a',jet='#10222c',gold='#efba69';
export function jian(parent:T.Object3D,bright=false){
  const g=group(parent),s=new Stones(),light=bright?'#ffe8a1':'#8ffef6';
  s.box(0,-.62,0,.043,.45,.051,midnight).box(0,-.87,0,.103,.09,.106,gold,1.43);
  for(let i=0;i<6;i++)s.box(0,-.76+i*.064,0,.066,.016,.07,gold);
  for(const a of [-1,1]){
    for(let j=0;j<4;j++)s.box(a*(.046+j*.038),-.39+j*j*.007,0,.069,.059,.095,gold,1.25);
    s.box(a*.055,.464,0,.046,1.67,.052,light,2.15);
    s.box(a*.025,.426,0,.026,1.62,.069,'#f8fdfa',1.72);
  }
  s.box(0,.32,0,.035,1.38,.068,green);
  s.box(0,-.34,0,.112,.15,.115,gold,1.24);
  s.box(0,1.37,0,.076,.19,.05,light,2.4).box(0,1.49,0,.035,.089,.042,white,2.7);
  s.build(g);
  return g;
}
// Trail samples stay in the frame of the passing mountains. Lateral movement,
// height changes and bank angles therefore bend the wake even after a dodge.
function swordWake(scene:T.Scene){
  const strips=new T.InstancedMesh(new T.BoxGeometry(1,1,1),glow('#70ebe7',2.3,.69),112);
  const samples:{t:number;distance:number;points:T.Vector3[]}[]=[];
  scene.add(strips);
  const m=new T.Object3D(),a=new T.Vector3(),b=new T.Vector3();
  return (d:Trial,avatar:T.Group,lift:number)=>{
    const now=d.sceneTime,distance=d.travel+now*7;
    if(lift<.26||d.mode!=='fight'||now<(samples[0]?.t??0))samples.length=0;
    strips.count=0;
    if(lift>=.26&&d.mode==='fight'&&now-(samples[0]?.t??-1)>.006){
      avatar.updateMatrixWorld();
      const points=[-.15,0,.15].map(x=>new T.Vector3(x,-.05,.81).applyMatrix4(avatar.matrixWorld));
      samples.unshift({t:now,distance,points});
    }
    while(samples.length>36||samples.length&&now-samples[samples.length-1].t>.33)samples.pop();
    for(let i=1;i<samples.length;i++){
      const p=samples[i-1],q=samples[i],age=(now-q.t)/.33;
      for(let k=0;k<3;k++){
        a.copy(p.points[k]);a.z+=distance-p.distance;
        b.copy(q.points[k]);b.z+=distance-q.distance;
        const width=(1-age)*(k===1?.057:.023);
        m.position.lerpVectors(a,b,.5);m.lookAt(b);
        m.scale.set(width,width*.6,a.distanceTo(b)+.02);m.updateMatrix();
        strips.setMatrixAt(strips.count++,m.matrix);
      }
    }
    strips.visible=strips.count>0;
    strips.instanceMatrix.needsUpdate=true;
  };
}
export function cultivator(scene:T.Scene,soft:T.Texture){
  const trail=swordWake(scene);
  const avatar=group(scene),body=group(avatar,0,.98,0),s=new Stones();
  const hair='#1a202a';
  // Narrow shoulders, cross-lapped collar and a split ankle-length robe.
  for(let j=0;j<11;j++){
    const f=j/10,w=.39+.13*f+.06*Math.sin(f*3.141);
    s.box(0,.065*j,0,w,.084,.309,j===2?gold:white);
    s.box(.27-.043*j,.065*j,-.155,.046,.065,.04,j%3?green:gold);
  }
  s.box(0,.073,0,.5,.185,.35,green).box(0,.015,0,.52,.052,.366,gold);
  for(const side of [-1,1]){
    s.box(side*.157,.44,.159,.037,.43,.029,green);
    s.box(side*.179,.44,.163,.015,.44,.029,gold);
  }
  s.box(0,.63,0,.61,.109,.34,green);s.build(body);
  const head=group(body,0,.879,0),h=new Stones(),rng=seed(117);
  h.box(0,-.034,-.033,.364,.474,.331,'#f9c7a4');
  h.box(0,.075,.046,.446,.434,.411,hair);
  h.box(0,.258,.045,.39,.117,.39,hair);
  h.box(0,.36,.058,.249,.168,.237,jet);
  h.box(0,.354,.058,.274,.041,.263,gold);
  h.box(0,.455,.058,.183,.081,.197,jet);
  h.box(-.043,.405,.063,.583,.027,.042,gold);
  h.box(-.35,.405,.063,.079,.083,.085,'#a7f7df');
  for(let i=0;i<10;i++){
    const len=.25+rng()*.183;
    h.box((i-4.5)*.043,.182-len*.5,.24,.044,len,.052,i%3?jet:midnight);
  }
  for(const side of [-1,1]){
    h.box(side*.187,.017,-.098,.079,.46,.22,hair);
    h.box(side*.21,-.163,-.125,.052,.268,.092,jet);
    h.box(side*.22,-.197,-.046,.038,.1,.054,gold);
  }
  h.build(head);
  const limbs=[-1,1].map(side=>{
    const arm=group(body,side*.331,.58,0),sleeve=new Stones(),boot=new Stones();
    for(let j=0;j<11;j++){
      const f=j/10;
      sleeve.box(side*f*.064,-.055*j,.075*f,.191+.125*f,.073,.26+.27*f,
        j>8?green:j===8?gold:white);
    }
    sleeve.box(side*.057,-.637,-.078,.125,.15,.124,'#f3c5ac');
    sleeve.build(arm);
    const leg=group(avatar,side*.13,.99,0);
    boot.box(0,-.45,0,.192,.8,.22,midnight);
    boot.box(0,-.843,0,.18,.201,.204,jet).box(0,-.927,-.046,.19,.107,.305,jet);
    boot.box(0,-.785,0,.192,.036,.212,gold);
    boot.build(leg);
    const skirt=group(body,side*.112,-.043,0),cloth=new Stones();
    for(let i=0;i<13;i++){
      const w=.235+.01*i;
      cloth.box(side*.0062*i,-.057*i,.019*i,w,.075,.33+.008*i,i===11?gold:i===12?green:white);
      cloth.box(side*(.052+.011*i),-.057*i,.171+.023*i,.045,.075,.036,green);
    }
    cloth.build(skirt);
    return {arm,leg,skirt,side};
  });
  const tails=Array.from({length:5},(_,i)=>{
    const links=[];
    for(let k=0;k<14;k++){
      const w=i===0?.203-k*.007:i<3?.081:.101;
      links.push(mesh(body,new T.BoxGeometry(w,.136,.111),flat(i===0?hair:i<3?'#5cd6cc':k===12?gold:green)));
    }
    return links;
  });
  const board=jian(avatar);
  board.rotation.set(-Math.PI/2,0,0);board.scale.set(3.88,1.79,1.23);board.position.set(0,-.009,.12);
  const wake=mist(avatar,soft,0,-.087,.09,3.15,.6,'#67ffff',1.95);
  const shade=mesh(scene,new T.PlaneGeometry(2.61,1.88),new T.MeshBasicMaterial({map:soft,transparent:true,color:'#11212a',depthWrite:false}));
  shade.rotation.x=-Math.PI*.5;
  const seal=chart(avatar,1.19,'#abf7ee',false);seal.position.y=-.128;seal.rotation.x=-Math.PI/2;
  return (d:Trial)=>{
    const t=d.sceneTime,moving=clamp(Math.hypot(d.vx,d.vz)/9),lift=clamp(d.y*.84+d.journey),dash=clamp(d.dash*7);
    const pulse=clamp(d.swordLock/.1),ready=d.held?smooth(d.gathering/.26):0;
    avatar.position.set(d.x,d.y+.037+lift*(.46+.13*Math.sin(t*2.2))+d.journey*.4,d.z);
    avatar.rotation.y=Math.atan2(d.x,d.z+26)-d.vx*.024-.72*lift+.19*ready;
    avatar.rotation.z=-.022*d.vx-dash*d.dx*.3;
    board.visible=lift>.04;wake.material.opacity=lift;
    seal.rotation.z=t*.88;seal.material.opacity=lift*(ready*.53+.23);
    shade.position.set(d.x,.012,d.z+.03);shade.material.opacity=.85*(1-lift);shade.visible=lift<1;
    body.rotation.x=-.17*moving-.12*pulse-.23*dash+.24*clamp(d.recoil*7);
    body.rotation.y=-.3*ready+.43*pulse;
    head.rotation.y=-body.rotation.y;head.rotation.x=-.14+.043*Math.sin(2*t);
    const fall=d.mode==='lost'?smooth(d.finishTime/.92):0;
    body.position.y=.98-.38*fall+.018*Math.sin(t*3.2);body.rotation.x-=fall*.93;
    for(const {leg,arm,skirt,side} of limbs){
      const stride=Math.sin(t*17)*moving*(1-lift)*side;
      leg.rotation.x=stride*.68+lift*side*.41-.38*fall;
      leg.rotation.z=side*.058;
      skirt.rotation.x=stride*.34-.26*lift-.185*moving-.08*Math.sin(4*t+side);
      skirt.rotation.z=side*(.094+.086*lift);
      arm.rotation.z=side*(.161+.38*lift+.53*ready+.79*clamp(d.flourish*2));
      arm.rotation.x=side===1?.22+.68*ready+1.16*pulse+.24*lift:-.29*moving+.4*ready;
    }
    tails.forEach((links,j)=>{
      const si=j%2?-1:1;
      links.forEach((m,i)=>{
        const f=i/13,v=f*(1+.19*lift),speed=clamp(.44*moving+.49*lift+dash+.23*ready);
        const length=j===0?1.19:j<3?1.18:1.13;
        const x=(j===0?-.02:si*.17)-v*(.47+speed*.22+.28*Math.sin(t*2.6-3*f+j))+(j===0?0:si*.28*f);
        const y=(j===0?1.05:j<3?.57:.04)-v*length*(.92-.53*speed)+.126*f*Math.sin(t*4-i*.43+j);
        m.position.set(x,y,.266+v*(.23+.68*speed));
        m.rotation.z=-.33;m.rotation.x=-speed*.49;
      });
    });
    trail(d,avatar,lift);return avatar.position;
  };
}
function beam(parent:T.Object3D,color:string){
  return mesh(parent,new T.BoxGeometry(.019,.019,1),glow(color,2.2));
}
function between(m:T.Mesh,a:T.Vector3,b:T.Vector3,w=1){
  m.position.lerpVectors(a,b,.5);m.scale.set(w,w,Math.max(.003,a.distanceTo(b)));m.lookAt(b);
}
const up=new T.Vector3(0,1,0);
export function armory(scene:T.Scene,soft:T.Texture){
  const basic=jian(scene),amber=jian(scene,true);basic.visible=amber.visible=false;
  const blades=Array.from({length:swordCount},(_,i)=>{
    const sword=basic.clone();scene.add(sword);sword.visible=true;
    const aura=mist(sword,soft,0,.26,0,.92,3.9,'#15f6ff',1.2);
    return {sword,aura};
  });
  const launch=Array.from({length:4},()=>Array.from({length:7},()=>{
    const sword=basic.clone();scene.add(sword);
    const tail=beam(scene,'#8bfffc');
    return {sword,tail};
  }));
  const formation=group(scene);
  const flood=Array.from({length:42},(_,i)=>{
    const sword=amber.clone();formation.add(sword);sword.visible=true;
    return {sword,tail:beam(formation,'#ffe89a')};
  });
  const giant=amber.clone();scene.add(giant);
  const ring=chart(scene,5.6,'#ffcf62',true);
  const stepLines=Array.from({length:6},()=>beam(scene,'#c1fbff'));
  const fan=(i:number,spread:number,pos:T.Vector3,t:number)=>{
    const a=(i-3)*.38;
    return new T.Vector3(pos.x+Math.sin(a)*(1.91+.89*spread),pos.y+1.15+Math.cos(a)*(1.46+spread*.81)+.085*Math.sin(3*t+i),pos.z-.19-.21*Math.cos(a));
  };
  function flight(obj:T.Group,tail:T.Mesh,at:(p:number)=>T.Vector3,p:number,size:number){
    const here=at(p),before=at(Math.max(0,p-.32)),dir=at(p+.01).sub(here).normalize();
    obj.position.copy(here);obj.scale.setScalar(size);obj.quaternion.setFromUnitVectors(up,dir);between(tail,before,here,1.62*size);
  }
  return (d:Trial,player:T.Vector3,targets:T.Vector3[])=>{
    const t=d.sceneTime;
    blades.forEach(({sword,aura},i)=>{
      const order=[5,3,1,0,2,4,6];
      const has=order[i]<d.swords,spread=smooth(d.gathering/.42);
      sword.visible=d.mode!=='lost'&&d.mode!=='won'&&!d.swordLock;
      sword.position.copy(fan(i,spread,player,t));
      sword.rotation.set(-.22-.48*spread,.18*Math.sin(t*2+i),-(i-3)*.295+.081*Math.cos(i+t*2));
      sword.scale.setScalar(has?.84:.47);
      aura.material.opacity=has?.94:.07;
    });
    ring.visible=formation.visible=giant.visible=false;
    for(const row of launch)for(const {sword,tail} of row)sword.visible=tail.visible=false;
    d.flights.forEach((f,k)=>{
      const target=targets[f.target+1],from=new T.Vector3(f.x,f.y+.33+d.journey*.53,f.z);
      if(f.ultimate){
        const p=f.age/f.time;
        formation.visible=ring.visible=giant.visible=true;
        ring.position.copy(from);ring.position.y+=2.82;ring.position.z-=1.5;ring.rotation.z=t*.94;
        ring.material.opacity=.72*Math.sin(p*Math.PI);
        flood.forEach(({sword,tail},i)=>{
          const a=tau*(i%21)/21+t*.55,r=i>=21?4.06:5;
          const start=ring.position.clone().add(new T.Vector3(Math.sin(a)*r,Math.cos(a)*r*.74,-1));
          const path=(u:number)=>start.clone().lerp(target,u*u).add(new T.Vector3(Math.cos(a),Math.sin(a),0).multiplyScalar(Math.sin(u*Math.PI)*2));
          const u=clamp((p-.11-(i%7)*.029)*1.48);
          flight(sword,tail,path,u,.83);
        });
        giant.position.lerpVectors(from,target,clamp((p-.28)/.72)**2);giant.position.y+=Math.sin(p*Math.PI)*4.1;
        giant.quaternion.setFromUnitVectors(up,target.clone().sub(giant.position).normalize());
        giant.scale.setScalar(2.65*smooth(p/.36));
      }else{
        for(let i=0;i<f.count;i++){
          const {sword,tail}=launch[k%4][i],p=clamp((f.age-.016*i)/(f.time-.016*i));
          const start=f.count===1?from.clone().add(new T.Vector3(.61,1.25,0)):fan([3,2,4,1,5,0,6][i],f.count/7,from,t);
          const path=(u:number)=>start.clone().lerp(target,u*u).add(new T.Vector3(([3,2,4,1,5,0,6][i]-3)*1.44,1.7+Math.cos(i)*1.51,0).multiplyScalar(Math.sin(u*Math.PI)));
          sword.visible=tail.visible=true;flight(sword,tail,path,p,f.spirit?1.51:.81);
          tail.material.color.set(f.spirit?'#e1b4ff':'#60fbff').multiplyScalar(3.2);
        }
      }
    });
    stepLines.forEach((m,i)=>{
      m.visible=!!d.dash;
      if(!m.visible)return;
      const a=player.clone().add(new T.Vector3(.23*Math.cos(i),i*.27+.25,.23*Math.sin(i)));
      between(m,a,a.clone().add(new T.Vector3(-d.dx,.036*Math.cos(i),-d.dz).multiplyScalar(d.dash*19)),1.57);
    });
  };
}
