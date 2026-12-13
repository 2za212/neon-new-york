import * as T from 'three';
import {Duel,clamp,mix} from './duel.ts';
import {seed,swatch,Stones,group,mist,mesh,hoop,flat,glow,tau} from './stone.ts';

const ink='#141d2b',jade='#264252',steel='#324558',gold='#c68b49',dark='#0e1422';
function relief(s:Stones,x:number,y:number,z:number,w:number,h:number,depth:number,value=1){
  s.box(x,y,z,w,h,depth,ink,value);
  s.box(x,y,z+depth*.46,w*.95,h*.88,depth*.27,steel,value);
  s.box(x,y,z+depth*.59,w*.79,h*.77,depth*.21,jade,value);
  s.box(x,y+h*.45,z+depth*.57,w*.94,h*.046,depth*.17,gold,value);
  s.box(x,y-h*.41,z+depth*.58,w*.95,h*.061,depth*.16,'#775435',value);
}
function giantHand(parent:T.Object3D,side:number){
  const root=group(parent),hand=group(root);
  const s=new Stones();
  relief(s,0,.5,-.52,3.91,2.46,3.16);
  const fingers=Array.from({length:4},(_,j)=>{
    const x=(j-1.5)*.96*side;
    const length=[1.84,2.19,2,1.53][j];
    s.box(x,.4,1.32,.94,1.73,1.18,steel);
    relief(s,x,.42,1.74,.89,1.22,.64,.93);
    const joint=group(hand,x,-.29,1.86),finger=new Stones();
    finger.box(0,-.47,0,.84,1.1,.96,jade);
    finger.box(0,-.77,0,.87,.14,.997,gold);
    finger.box(0,-.92,0,.85,.07,.97,ink);
    finger.box(0,-length+.58,-.18,.77,length-1,.92,steel);
    finger.box(0,-length+.64,.25,.54,.61,.27,ink);
    finger.box(0,-length+.59,.38,.26,.091,.04,'#bf8247');
    finger.build(joint);
    return joint;
  });
  s.box(-side*2.23,.05,.41,.94,1.19,1.57,steel);
  s.box(-side*2.37,-.59,1.03,.91,1.31,1.11,jade);
  s.box(-side*2.37,-.49,1.03,.94,.115,1.14,gold);
  for(let k=0;k<3;k++){
    const w=4.3+.38*k;
    s.box(0,.8,-2.2-k*.54,w,2.94+.37*k,.53,ink);
    s.box(0,.8,-2.04-k*.54,w+.042,3.05+.37*k,.075,k===1?gold:'#785637');
  }
  for(let i=0;i<5;i++)s.box((i-2)*.75,1.8,-.31,.43,.34,.93,'#826346');
  s.build(hand,undefined,'擎天手');
  const gem=mesh(hand,new T.BoxGeometry(.46,.46,.22),flat('#ffa34e',2.4),0,.46,2.26);
  gem.rotation.z=Math.PI*.25;
  const arm=group(parent),sleeve=new Stones();
  for(let j=0;j<8;j++){
    const w=3.43+.27*j;
    sleeve.box(0,0,-j-.5,w,w*.8,1.06,ink);
    sleeve.box(0,0,-j-.6,w+.19,w*.81,.16,j===2||j===5?'#846037':steel);
    sleeve.box(0,w*.427,-j-.5,w*.84,.27,.94,steel);
    for(const sign of [-1,1]){
      sleeve.box(sign*w*.498,0,-j-.51,.26,.32,.99,'#946037');
      sleeve.box(sign*w*.502,.39,-j-.51,.27,.086,.92,gold);
    }
  }
  sleeve.build(arm);
  root.userData.occludesHero=arm.userData.occludesHero=true;
  const end=new T.Vector3();
  let lastTime=0,descending=false,retract=0;
  const from=new T.Vector3();
  return (t:number,d:Duel,sag:number,loss:number,burst:number)=>{
    const mark=d.marks.find(m=>m.side===side&&(m.move==='palm'||m.move==='twins'));
    let x=side*(8.76+.43*Math.sin(t*.61+side)),y=3.55+.47*Math.cos(t*.94+side)-sag*1.03-loss*13,z=-7.36+Math.sin(t*.79+side);
    let tilt=side===-1?-.43:.23,turn=-.21*side,pitch=.051;
    if(side===-1){y+=1.12;z+=1.64;x+=.69;}
    let flex=0;
    if(mark){
      const v=mark.age-mark.delay,raise=clamp(mark.age/.59),drop=clamp(1+v/.254)**3;
      const release=clamp((v-.094)/.62),weight=Math.sin(raise*1.571)*(1-release*release*(3-2*release));
      x=mix(x,mark.x,weight);
      y=mix(y,8.71-6.99*drop+Math.sin(release*Math.PI)*3.6,weight);
      z=mix(z,mark.z-2.87,weight);flex=weight;
      tilt*=1-weight;turn*=1-weight;pitch-=.24*weight*(1-drop);
    }else if(d.active==='wave'){
      const m=d.marks[0];
      if(m)y+=Math.sin(clamp(m.age/m.delay)*Math.PI)*3.96;
    }else if(d.active==='spears')y+=1.55*Math.sin(clamp((d.marks[0]?.age??0)/1.75)*Math.PI);
    fingers.forEach((joint,i)=>{
      joint.rotation.x=(.42*Math.sin(t*1.57+i*1.3+side)-.24)*(1-flex)+.32*flex;
      joint.rotation.z=side*(i-1.5)*.126*(1-flex);
    });
    if(descending&&!mark&&root.position.distanceTo(end.set(x,y,z))>2.3){
      from.copy(root.position);retract=1;
    }
    descending=!!mark;
    if(mark)retract=0;
    retract=clamp(retract-(t-lastTime)*3.2);lastTime=t;
    root.position.set(x,y+burst*.31,z).lerp(from,retract*retract*(3-2*retract));
    root.position.y+=2.9*Math.sin(Math.PI*retract);
    root.rotation.set(pitch,turn,tilt);
    end.set(side*11,7.28-sag*2-loss*12,-19.6);
    root.updateMatrixWorld(true);arm.position.set(0,.66,-2.56).applyMatrix4(root.matrixWorld);
    arm.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),end.clone().sub(arm.position).normalize());
    arm.scale.z=arm.position.distanceTo(end)/8;
    arm.updateMatrixWorld(true);
  };
}
export function makeGuardian(scene:T.Scene,soft:T.Texture,smoke:T.Texture){
  const rng=seed(719),body=group(scene,0,0,-23.4),torso=new Stones();
  for(let i=0;i<14;i++){
    const y=i-4,w=5+Math.min(8,i*.66);
    torso.box(0,y,0,w,1.04,6.71,ink);
    for(const side of [-1,1])for(let j=0;j<6;j++){
      const x=side*(.5+j*.96),r=1-Math.abs(x)/(w*.5);
      if(r<0)continue;
      const z=3.2+.78*r+.45*rng();
      torso.box(x,y,z,.94,.969,.73,steel,.47+rng()*.38);
      if(rng()<.22)torso.box(x,y,z+.4,.7,.049,.05,'#907044',.58);
    }
  }
  for(const side of [-1,1]){
    // Lamellar collar and horn-shaped pauldrons framing the head.
    for(let j=0;j<11;j++){
      const x=side*(1.08+.67*j),y=6.12+.46*j;
      torso.box(x,y,4.26,.75,1.96,1.2,steel);
      torso.box(x,y+.71,4.95,.74,.167,.24,gold);
      torso.box(x,y-.14,4.95,.69,.66,.29,ink);
      torso.box(x,y-.14,5.12,.16,.21,.12,gold);
    }
    const shoulder=group(body,9.53*side,7.95,0),plates=new Stones();
    shoulder.rotation.z=.29*side;shoulder.rotation.y=-.28*side;
    for(let i=0;i<4;i++){
      const w=8.35-i*.42;
      relief(plates,0,2-i*1.54,0,w,2.16,6.55,.77);
      for(let k=0;k<8;k++)plates.box((k-3.5)*w/9,1.96-1.54*i,4.61,.14,.32,.18,'#99704c');
    }
    for(let i=0;i<7;i++){
      const y=3+i*.38;
      plates.box(side*(1.5+.5*i),y,0,5.5-i*.66,.53,5.9-.73*i,i===1?gold:steel);
      plates.box(side*(4.2+.145*i),y,.37,.18,.4,4-i*.51,gold);
    }
    plates.build(shoulder);
    for(let j=0;j<10;j++){
      const x=side*(4.6+j*.32),y=8.94+.29*j;
      const height=3.78+rng()*7;
      torso.box(x,y-height*.5,4,.1,height,.14,'#963725');
      torso.box(x,y-height,4,.27,.57,.26,'#d48c3b');
    }
  }
  torso.build(body,undefined,'镇阙 · 玄甲');
  const head=group(body,0,12.43,1),crown=new Stones();
  crown.box(0,-2.2,-.1,4.3,3,4,ink).box(0,.24,0,5.9,5.72,5.22,dark);
  crown.box(0,.18,2.58,4.88,4.53,.86,'#090f19');
  for(const side of [-1,1]){
    for(let j=0;j<7;j++){
      crown.box(side*(2.46+.14*j),.7-.42*j,2.3-.16*j,.81,1.93,1.28,ink);
      crown.box(side*(2.8+.14*j),.61-.42*j,2.84-.16*j,.087,1,.29,'#88683e',.72);
      const x=side*(2.73+j*.47),y=2.73+.16*j+.055*j*j;
      crown.box(x,y,0,1.35-j*.12,2.23-j*.24,2.6-j*.23,steel);
      crown.box(x,y+.98-.11*j,0,1.36-j*.12,.22,2.61-j*.23,gold);
    }
  }
  for(let j=0;j<6;j++){
    const w=8.6-.85*j;
    crown.box(0,2.19+j*.36,.1,w,.37,6-j*.54,j===1?'#ac7944':ink);
    crown.box(0,2.19+j*.36,3.1-j*.27,w,.048,.075,gold);
  }
  for(let i=-8;i<=8;i++){
    const h=1.37+rng()*2+.82*Math.abs(i)/8;
    crown.box(i*.45,2-h*.5,3.38,.065,h,.065,'#62452f');
    crown.box(i*.45,2-h,3.38,.13,.22,.13,'#f5ab49');
    crown.box(i*.45,2.05,3.4,.18,.28,.14,gold);
  }
  crown.build(head,undefined,'垂旒 · 无相');
  const clouds=Array.from({length:19},(_,i)=>{
    const x=(rng()-.5)*9,y=(rng()-.5)*4;
    const cloud=mist(head,smoke,x,y,4+rng()*1.4,9+rng()*6,4+rng()*6,i%4?'#152130':'#314155',1,false);
    return {x,y,cloud};
  });
  const core=group(body,0,5.65,5.79),ring=group(core);
  for(let i=0;i<3;i++){
    const frame=new Stones(),r=1.06+.46*i;
    for(const side of [-1,1]){
      frame.box(0,side*r,0,r*2,.17,.45,side===1?gold:steel);
      frame.box(side*r,0,0,.17,r*2+.17,.45,side===1?steel:gold);
    }
    frame.build(ring);
  }
  const stone=mesh(core,new T.BoxGeometry(1.22,1.22,1.22),flat('#ffac52',2.9));
  const flare=mist(core,soft,0,0,1,10,10,'#ff6518',1.5);
  const flash=mist(core,soft,0,0,1.3,13,11,'#9affff',1.72);
  hoop(core,2.55,.042,glow('#ff982e',2));
  const hands=[giantHand(scene,-1),giantHand(scene,1)];
  const shadows=[-1,1].map(side=>{
    const mat=new T.MeshBasicMaterial({map:soft,color:'#10101d',opacity:.53,transparent:true,depthWrite:false});
    const shade=mesh(scene,new T.PlaneGeometry(12,9),mat);shade.rotation.x=-Math.PI*.5;
    return {shade,side};
  });
  return (t:number,d:Duel,defeat:number)=>{
    const hit=[...d.pulses].reverse().find(e=>e.kind==='hit'),burst=hit?clamp(1-hit.t/.183):0;
    const sag=clamp(Math.min((3-d.stagger)*4,d.stagger*2.5));
    body.position.y=.25*Math.sin(t*1.46)-sag*2.63-defeat*28;
    body.rotation.x=sag*.14-burst*.042+defeat*.37;
    body.rotation.y=.049*Math.sin(t*.67)+d.x*.013;
    head.rotation.y=.09*Math.sin(t*.8);head.rotation.x=.09+.052*Math.cos(t*1.42)+.19*sag;
    for(const [i,{x,y,cloud}] of clouds.entries()){
      cloud.position.x=x+Math.sin(t*.45+i)*1.83;
      cloud.position.y=y+Math.sin(i*3+t*.64)*.56-.44;
      cloud.material.opacity=i%4?.89:.52;
    }
    ring.rotation.z=tau/8+Math.sin(t*.87)*.13+sag*tau/8;
    stone.rotation.set(t*.86,t*.57,.74);
    stone.material.color.copy(swatch(sag?'#8fffff':d.phase===1?'#ffab44':'#ff3612',3.25));
    flare.material.opacity=.72+.19*Math.sin(t*3.7);flash.material.opacity=burst;
    for(const update of hands)update(t,d,sag,defeat,burst);
    for(const {shade,side} of shadows){
      const m=d.marks.find(m=>m.side===side&&(m.move==='palm'||m.move==='twins'));
      const p=m?clamp(m.age/m.delay)*clamp(1-(m.age-m.delay)*1.6):0;
      shade.position.set(m?m.x:side*8,.038,m?m.z:-5);
      shade.material.opacity=m?.31+.67*p:.5;
      shade.scale.setScalar(m?1.2-.44*p:1.1);
    }
    return core.getWorldPosition(new T.Vector3());
  };
}
