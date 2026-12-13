import * as T from 'three';
import {Stones,flat,glow,group,hoop,mesh,mist,seed,swatch,tau} from '../eclipse/stone.ts';
import {clamp,lerp,smooth,Trial,sealMax} from './trial.ts';
import {chart,painted} from './realm.ts';

const jade='#31565b',ink='#122d3d',silk='#627878',silver='#b2c4ba',gold='#c19e61';
function hand(parent:T.Group,side:number,soft:T.Texture){
  const arm=group(parent),palm=group(arm,0,0,0),s=new Stones();
  const stone='#526d70',light='#86988a';
  for(let i=0;i<9;i++){
    const a=i/8,w=3.6+.74*Math.sin(a*3.1);
    s.box(0,i*.52,0,w,.55,1.84-.57*a,stone,.72+.29*a);
    s.box(side*(w*.5-.16),i*.52,.05,.3,.57,1.64-.34*a,light,.83);
  }
  // The first two fingers extend in the sword mudra. The other two fold into the palm.
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.97*side;
    const straight=side===-1?j<2:false;
    const len=straight?(j===0?5.6:6.24):j===3?3.2:4.16;
    for(let k=0;k<11;k++){
      const u=k*.1,a=u*len;
      const bend=straight?.21:side===1?.83:3.87;
      const y=4+len*Math.sin(u*bend)/bend,z=.09+len*(1-Math.cos(u*bend))/bend;
      const r=(.94-.27*u)*(k===10?.74:1);
      s.box(x+(j-1.5)*a*(straight?.001:.12)*side,y,z,r,r*.95,r,stone,.91+.16*u);
      if(k===9)s.box(x+(j-1.5)*a*(straight?.001:.12)*side,y,z+.33,r*.58,r*.69,.12,silver,.74);
    }
  }
  for(let j=0;j<7;j++){
    const u=j/6;
    s.box(-side*(2.01+.8*Math.sin(u*Math.PI)),1.2+2.44*u,.2+u*1.46,1.06,1,1,stone);
  }
  s.build(palm);
  const cuff=new Stones();
  for(let i=-8;i<=8;i++){
    const w=5.8+Math.sin(i*.28)*.41;
    cuff.box(i*.39,-3.74,-1.9,.47,7.1+.31*Math.cos(i*.7),w,Math.abs(i)===7?silk:jade,.75+.23*Math.cos(i*1.2));
    cuff.box(i*.39,-.61,-1.91,.48,.58,w+.24,i%3?gold:silver,.79);
    cuff.box(i*.39,-1.29,-1.91,.44,.22,w+.16,ink);
  }
  for(const sign of [-1,1]){
    for(let i=0;i<8;i++){
      const x=sign*(.37+i*.34),y=-2.35-.31*i;
      cuff.box(x,y,1.13,.39,.24,.26,'#a7925c');
      cuff.box(x,y-.41,1.13,.39,.12,.26,'#638e89');
    }
  }
  cuff.build(arm);
  const sign=chart(palm,2,'#fbd583',false);sign.position.set(0,2.21,1.14);
  const veil=mist(palm,soft,0,2.21,1.22,8,8,'#ffe597',.44);
  const beads=new Stones();
  for(let i=0;i<17;i++)beads.box(2.66*Math.cos(i*tau/17),.05,1.72*Math.sin(i*tau/17),.53,.61,.54,i%4?ink:gold);
  beads.build(arm);

  const sleeve=group(parent),cloth=new Stones();
  // Link the moving wrist back to the shoulder. Width increases at the elbow.
  for(let j=0;j<15;j++){
    const f=j/14,w=5.9+2.7*Math.sin(f*2.1);
    cloth.box(0,-j-.5,0,w,1.04,w*.82,ink,1+.17*Math.cos(j*1.85));
    for(let i=-3;i<=3;i++){
      cloth.box(i*w*.13,-j-.5,w*.413+.17*Math.cos(i*2+j*.66),w*.154,1.04,.38,
        i===-2||i===2?silk:jade,1.04-.31*f);
    }
    if(j===2||j===3||j===12)cloth.box(0,-j-.43,0,w+.074,.17,w*.86,gold,.77);
  }
  cloth.build(sleeve);
  const attachment=new T.Vector3(),shoulder=new T.Vector3(side*11.82,6.34,1.64);
  return (d:Trial,t:number,death:number)=>{
    const c=d.casting,phase=d.journey;
    let charge=0,push=0;
    if(c){
      const both=c.kind==='net'||c.kind==='thunder'||c.kind==='tide';
      const align=both||c.side===side;
      if(align){
        charge=smooth(c.age/.43)*(1-smooth((c.age-c.delay+.24)/.34));
        push=smooth((c.age-c.delay+.19)/.19)*(1-smooth((c.age-c.delay)/.46));
      }
    }
    const x=side*(11.23-.91*phase+Math.sin(t*.55)*.61);
    // Show the inside of each palm when the storm gathers. Keep the wrists
    // on either side of the heart so the return path remains legible.
    const thunder=c?.kind==='thunder'?charge:0;
    const y=side===-1?2.77:4.42;
    arm.position.set(x-side*(charge*2.4+push*1.5-thunder*1.66),
      y+Math.cos(t*.88+side)*.43+phase*1.23+charge*3.21-thunder*3.31-push*2.7-death*24,
      15-phase*1.64+push*6.75-thunder*1.82);
    arm.rotation.set(.36+.17*charge+.26*push-thunder*.48,-side*(.36+.22*thunder),side*(.22+charge*.33));
    if(side===1){palm.rotation.x=.62-thunder*.59;palm.rotation.z=-.65+thunder*.57;}
    arm.updateMatrix();
    attachment.set(0,-5.17,-1.97).applyMatrix4(arm.matrix);sleeve.position.copy(attachment);
    const axis=shoulder.clone().sub(attachment);
    sleeve.scale.y=axis.length()/15;sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),axis.normalize());
    sign.rotation.z=t*.66;sign.material.opacity=.22+.66*charge;veil.material.opacity=.28+charge*.37;
  };
}
function seal(scene:T.Scene,side:number,soft:T.Texture){
  const root=group(scene),rune=new Stones();
  const green='#205551';
  rune.box(0,0,0,2.35,5.81,.57,green).box(0,0,.33,2.11,5.54,.1,'#0f3739');
  for(const s of [-1,1]){
    rune.box(s*1.08,0,.32,.056,5.56,.145,gold);
    rune.box(0,s*2.68,.32,2.17,.08,.14,gold);
    for(let i=0;i<4;i++)rune.box(0,s*(2.92+i*.19),0,1.84-i*.41,.23,.46,i===3?gold:green);
  }
  rune.build(root);
  const map=painted(192,480,c=>{
    c.textAlign='center';c.fillStyle='#fef1bc';c.font='170px KaiTi,serif';
    c.fillText(side===-1?'乾':'坤',96,276);
    c.strokeStyle='#fff2a9';c.lineWidth=4;
    for(const sign of [-1,1]){
      c.save();c.translate(96,229+sign*162);c.scale(1,sign);
      c.beginPath();c.moveTo(0,-65);c.lineTo(0,45);c.moveTo(-53,3);c.lineTo(0,41);c.lineTo(53,3);
      c.moveTo(-31,-8);c.lineTo(0,-52);c.lineTo(31,-8);c.closePath();c.stroke();
      for(let i=-1;i<=1;i++)c.fillRect(i*43-4,46,8,19);
      c.restore();
    }
  });
  const writing=mesh(root,new T.PlaneGeometry(2.07,5.33),glow('#ffdf8b',2.1),0,0,.42);
  writing.material.map=map;
  const area=chart(root,3.94,'#ffd171',false);area.position.z=-.54;
  const aura=mist(root,soft,0,0,.49,6.57,9.36,'#ffaf38',.54);
  const gauge=hoop(root,3.16,.056,glow('#fcce7b',2),0,0,.6);
  const at=new T.Vector3();
  return (d:Trial,t:number)=>{
    const health=d.seals[side===-1?0:1],aim=d.side===side;
    root.visible=health>0;
    root.position.set(side*(8.3+.37*Math.cos(t*.7)),5.41+.6*Math.sin(t+side)+d.y*.38,-9.74);root.scale.setScalar(.84);
    root.rotation.y=-side*.279;
    area.rotation.z=side*t*.39;
    gauge.visible=aim;gauge.scale.setScalar(.72+.32*health/sealMax);
    aura.material.opacity=aim?.92:.08;area.material.opacity=aim?.88:.28;
    writing.material.opacity=aim?1:.61;
    root.getWorldPosition(at);return at;
  };
}
export function immortal(scene:T.Scene,smoke:T.Texture,soft:T.Texture){
  const rng=seed(133),body=group(scene,0,0,-34),form=group(body),robe=new Stones();
  for(let j=0;j<44;j++){
    const y=j*.59-13,u=j/43;
    const span=16.4-2.8*u-8.45*smooth((u-.77)/.23);
    for(let i=-16;i<=16;i++){
      const x=span*i/16,z=4.74*Math.sqrt(1-(i/17)**2)+.45*Math.cos(i*.98);
      const tone=(i%4===0?jade:ink),distance=Math.abs(x-(y-5)*.94);
      robe.box(x,y,z-3.7,span/15.2+.064,.62,7.6,
        distance<1.27?silk:distance<1.68?gold:tone,.74+.24*rng());
    }
  }
  // Layered cross collar, wide sleeves, streaming lengths of silk.
  for(const side of [-1,1]){
    for(let j=0;j<28;j++){
      const f=j/27;
      robe.box(side*(5.87-f*6.65),11.62-f*7.31,4.95+f*.64,.97,.52,.47,
        j%7===0?gold:silver,.86);
      robe.box(side*(7.49-f*6.66),11.74-f*7.33,4.68+f*.45,.98,.57,.41,jade);
      const h=9+rng()*2.4-5*f;
      robe.box(side*(8.3+f*12.2),h-12,1.61+.46*Math.sin(j),.61,24,7.62+1.44*Math.cos(j*.75),j%6===0?silk:ink,.78);
    }
  }
  robe.build(form);
  const head=group(form,0,15.51,1.15),mask=new Stones();
  mask.box(0,-3,0,6.57,4.79,5.02,ink);
  mask.box(0,-1,-.54,9.28,6.68,5.74,'#122932');
  for(let i=-8;i<=8;i++){
    const h=8.26-.049*i*i;
    mask.box(.502*i,.52,0,.52,h,7.3-.048*i*i,'#10252e');
    mask.box(.502*i,h*.5+.4,-.26,.53,.73,6.66-.054*i*i,silver,.81);
  }
  for(let i=0;i<5;i++)mask.box(0,4.71+i*.44,-1.13,3.62-i*.46,.55,3.54-i*.33,i===1?gold:silver,.88);
  mask.box(0,5.72,-.77,6.9,.16,.24,'#a98750');
  mask.box(3.55,5.72,-.77,.61,.42,.46,gold);
  const hairGroups:T.Group[]=[];
  for(const side of [-1,1]){
    const locks=group(head,side*3.19,2.74,1.3);hairGroups.push(locks);
    const hair=new Stones();
    for(let i=0;i<19;i++){
      const spread=i/18,length=10+rng()*9;
      for(let j=0;j<21;j++){
        const t=j/20;
        const x=side*(spread*(2+t*9.1)+.84*Math.sin(t*6+spread*3))+(side===1?1:-1)*1.87*t*t;
        const z=2.15+2.72*t-1.85*spread+.57*Math.sin(t*6+spread*4);
        hair.box(x,-t*length,z,.3+.43*spread+.43*t,length/18,.94,
          i%4===0?silver:i%4===1?'#899f96':'#547175',(1.09+.32*rng())*(1-.56*t));
      }
    }
    hair.build(locks);
  }
  mask.build(head);
  const veil=Array.from({length:22},(_,i)=>{
    const x=(rng()-.5)*11.33,y=(rng()-.5)*6.34;
    const v=mist(head,smoke,x,y,5+rng()*1.19,9.6+rng()*9.1,6+rng()*5,i%5?'#203a42':'#69898a',1,false);
    v.material.opacity=i%5?.82:.52;return {x,y,v};
  });
  const wheel=chart(body,16.4,'#f9da91',true);wheel.position.set(0,13.4,-5);
  const halo=mist(body,soft,0,14,-6,64,56,'#f0c788',1.65);
  const circles=group(body,0,13.4,-5.6);
  for(const r of [16.72,17.9,18.21])hoop(circles,r,.062,glow('#fff1b3',1.54));
  for(let i=0;i<12;i++){
    const a=i/12*tau;
    const seal=mesh(circles,new T.BoxGeometry(.35,.35,.34),flat('#ffde8f',2.4),Math.sin(a)*17.39,Math.cos(a)*17.39,0);
    seal.rotation.z=.785;
  }
  const sleeves=[hand(body,-1,soft),hand(body,1,soft)];
  const left=seal(scene,-1,soft),right=seal(scene,1,soft);
  const centre=group(form,0,6.23,7.02),lotus=chart(centre,3.28,'#ffe8b3',true);
  const centerLight=mist(centre,soft,0,0,0,8,8,'#b1fffa',1.5);
  const curtain=Array.from({length:19},(_,i)=>{
    const x=rng()*49-24.5;
    const v=mist(body,smoke,x,-3.15+rng()*4,8+rng()*5,14+rng()*18,8+rng()*9,'#729196',1,false);
    return {v,x};
  });
  // Silk tassels cross the silhouette of the robe and follow the motion of the upper body.
  const streamers=[-1,1].map(side=>{
    const strand=group(form,side*4.27,10.91,6.16),trim=new Stones();
    for(let i=0;i<25;i++){
      const y=-i*.74,x=side*(i*.137+.68*Math.sin(i*.26));
      trim.box(x,y,0,1.14,.82,.24,'#57928f',1.12-i*.019);
      trim.box(x+side*.51,y,.13,.087,.84,.09,gold,.87);
    }
    trim.build(strand);return strand;
  });
  const focal=new T.Vector3();
  return (d:Trial)=>{
    const t=d.sceneTime,death=d.mode==='won'?smooth(d.finishTime/1.84):0,j=d.journey;
    body.position.set(.56*Math.sin(t*.33),j*1.17+.28*Math.cos(t*.87)-death*43,-34+j*1.2+d.storm*.75);
    // The projection grows as we approach. Keep the target and the wrists in the same frame.
    body.scale.setScalar(1.12+.136*j+.096*d.storm);
    const hit=[...d.effects].reverse().find(e=>e.kind==='cut'&&e.side===0);
    const recoil=hit?clamp(1-hit.age/.28)*Math.min(1,hit.strength/200):0;
    form.rotation.y=Math.sin(t*.37)*.06+d.x*.012;form.rotation.x=-.048*recoil+.2*death;
    head.rotation.y=.13*Math.sin(t*.31)+d.x*.015;head.rotation.x=.17+.061*Math.sin(t*.79)-.16*d.storm;
    hairGroups.forEach((g,i)=>{g.rotation.z=.076*Math.cos(t*1.4+i)+d.storm*.13;g.rotation.x=-.079*Math.sin(t*1.26+i);});
    for(const [i,{x,y,v}] of veil.entries()){
      v.position.x=x+Math.cos(t*.64+i*3)*1.96;v.position.y=y+.56*Math.sin(t*.48+i);
    }
    curtain.forEach(({x,v},i)=>{
      v.position.x=x+Math.sin(i+t*.43)*4.2;
      v.material.opacity=.47+.13*Math.sin(t*.83+i);v.material.color.set('#729196').lerp(swatch('#51475f'),d.storm);
    });
    streamers.forEach((strip,i)=>{strip.rotation.z=.082*Math.cos(t*1.42+i);strip.rotation.x=-.1-.06*Math.cos(t*.8+i);});
    for(const fn of sleeves)fn(d,t,death);
    wheel.rotation.z=.074*t+d.storm*.3;wheel.material.opacity=.86;
    halo.material.opacity=.67+Math.sin(t)*.12;circles.rotation.z=-.08*t;
    lotus.rotation.z=-t*.67;lotus.material.opacity=.27+.69*j;
    centerLight.material.opacity=.09+.29*j+recoil;
    return [left(d,t),centre.getWorldPosition(focal),right(d,t)];
  };
}
