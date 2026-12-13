import * as T from 'three';
import {Stones,group,mist,seed,glow,swatch} from '../eclipse/stone.ts';
import {clamp,Trial} from './trial.ts';

// A tiled roof is built in stepped courses. Only the corner rafters lift.
function tower(s:Stones,x:number,z:number,size:number,tiers:number){
  const tile='#193a48',post='#71392e',brass='#d8ac67',stone='#577776';
  const block=(dx:number,y:number,dz:number,w:number,h:number,d:number,color:string,light=1)=>
    s.box(x+dx*size,y*size,z+dz*size,w*size,h*size,d*size,color,light);
  for(let i=0;i<4;i++)block(0,.21*i,0,8.2-i*.61,.26,6.25-i*.43,stone);
  let base=.72;
  for(let n=0;n<tiers;n++){
    const w=3.3-n*.28,h=n?1.97:2.82,r=w+1.63;
    block(0,base+h*.5,0,w*1.64,h,w*1.36,post);
    for(let i=-3;i<=3;i++){
      block(i*w*.25,base+h*.51,w*.69,w*.182,h*.61,.06,'#ffba61',1.95);
      block(i*w*.25,base+h*.51,w*.71,.073,h*.65,.06,post);
    }
    for(const a of [-1,1]){
      block(0,base+.29,a*(w*.86),2*w,.084,.092,brass);
      for(let j=-3;j<=3;j++)block(j*w/3,base+h*.5,a*w*.832,.14,h,.17,post);
      block(a*.832*w,base+h*.48,0,.09,h*.51,w*1.16,'#ef9d47',1.55);
      for(const b of [-1,1]){
        for(let j=0;j<5;j++){
          const k=j/4;
          block(a*(r-.73+k*1.2),base+h+.12+k*k*.91,b*(r*.8-.72+k*1.16),.44,.34,.48,j===4?brass:tile);
        }
        block(a*(r-.12),base+h-.47,b*r*.78,.063,1,.063,brass);
        block(a*(r-.12),base+h-1,b*r*.78,.224,.46,.22,'#ff8a39',2.34);
      }
    }
    base+=h;
    for(let i=0;i<=8;i++){
      const t=i/8;
      block(0,base+.15*i,0,r*2*(1-t*.57),.19,r*1.6*(1-t*.64),i===0||i===8?brass:tile);
    }
    base+=1.28;
  }
  for(let i=0;i<=8;i++)block(0,base+.205*i,0,4.7-.51*i,.22,3.36-.36*i,tile);
  block(0,base+2.62,0,.17,2.6,.17,brass,1.32);
  for(let i=0;i<4;i++)block(0,base+2+i*.36,0,.72-.11*i,.19,.72-.11*i,brass);
}

// Cliff tops, sheltered courtyards, and a narrow ridge road. Long vertical
// streams provide a scale reference from the lake all the way to the upper sky.
function sanctuary(parent:T.Group,side:number,tiers:number,soft:T.Texture,smoke:T.Texture){
  const rng=seed(117+side+tiers*18),g=group(parent),s=new Stones();
  const rock=swatch('#245062'),jade=swatch('#40766c');
  for(let i=-10;i<=10;i++)for(let k=-2;k<=2;k++){
    const h=9+12*rng()+27*Math.sqrt(1-(i/11)**2)*(1-.12*Math.abs(k));
    const x=i*1.31,z=k*2.54+1.3*rng(),y=-.24-1.5*rng()*(k===2||Math.abs(i)>8?1:.16);
    s.box(x,y-h/2,z,1.41,h,3.04,rock,.53+rng()*.82);
    s.box(x,y,z,1.6,.46,3.13,jade,.65+rng()*.77);
    if(k===2)for(let j=0;j<4;j++)s.box(x+.7*rng(),y-rng()*h*.74,z+1.57,.27+rng(),1.26+rng()*4.4,1.3,rock,.58+rng()*.96);
  }
  s.box(0,-.23,0,21,.44,9.4,'#80908a');
  tower(s,0,-.63,1.09,tiers);
  for(const a of [-1,1]){
    tower(s,a*7.78,1.33,.64,a===side?2:1);
    tower(s,a*10.92,-3.51,.53,1);
    for(let i=0;i<19;i++){
      const x=a*(1.12+i*.56);
      s.box(x,.5,4.29,.103,1.05,.134,'#aa905c');
      s.box(x,.93,4.29,.59,.091,.11,'#efd192');
    }
  }
  for(let i=0;i<10;i++){
    s.box(0,.44-i*.39,3.7+.67*i,3.24,.47,.77,'#839994');
    for(const a of [-1,1])s.box(a*1.67,.82-i*.39,3.7+.67*i,.21,1.38,.23,'#4e655f');
  }
  s.box(0,-3.5,10.41,5.5,.68,3.22,'#637875');
  for(const a of [-1,1])s.box(a*1.73,-3.21,11.41,.34,.64,.34,'#ffbf70',1.98);
  s.build(g);
  const veil=mist(g,smoke,0,-16,11,46,27,'#82babe',.81,false);
  veil.material.opacity=.7;
  const lamp=mist(g,soft,0,4,5,22,16,'#fca250',.78);
  const falls=new Stones();
  for(const x of [-8.7,-4.7,4.2,9.4]){
    const width=.38+rng()*1.49;
    for(let j=-4;j<=4;j++){
      const y=-.8-1.3*rng(),len=27+16*rng();
      falls.box(x+j*width*.125,y-len*.5,9.86+rng()*.18,width*.145,len,.21,j%3?'#62b3b8':'#b3e4d8',.83);
      falls.box(x+j*width*.125,y,7.85,width*.144,.76,4.58,'#8acdc8');
    }
    mist(g,smoke,x,-29,10.8,15,22,'#b4e9df',.74,false);
  }
  falls.build(g);
  const drops=new T.InstancedMesh(new T.BoxGeometry(.09,1,.08),glow('#b9f3ef',1.12,.56),88);
  const rain=Array.from({length:drops.count},(_,i)=>[[-8.7,-4.7,4.2,9.4][i%4]+rng()*.43-.215,rng()*30,1.1+rng()*4]);
  const o=new T.Object3D();g.add(drops);
  return {g,flow(t:number){
    lamp.material.opacity=.68+.13*Math.cos(4*t);
    rain.forEach(([x,y,l],i)=>{
      o.position.set(x,-3-(y+t*(13+l*2))%30,10.26);
      o.scale.y=l;o.updateMatrix();drops.setMatrixAt(i,o.matrix);
    });
    drops.instanceMatrix.needsUpdate=true;
  }};
}
function viaduct(parent:T.Group){
  const s=new Stones();
  for(let i=-64;i<=64;i++){
    const x=i*1.34,arch=(i+72)%16/8-1;
    const base=-13+11.12*Math.sqrt(1-arch*arch);
    s.box(x,base*.5,0,1.4,-base,2.96,'#315261');
    s.box(x,-.19,0,1.4,.48,3.63,'#799291');
    if(i%16===0)s.box(x,-17,0,2.78,33,3.32,'#284659');
    for(const a of [-1,1]){
      s.box(x,.58,a*1.53,1.42,.13,.13,'#956952');
      s.box(x,.45,a*1.53,.19,1.1,.21,'#674b39');
      if(i%4===0)s.box(x,1.26,a*1.53,.32,.56,.32,'#ffb255',2.16);
    }
  }
  return s.build(parent);
}

export function heights(scene:T.Scene,soft:T.Texture,smoke:T.Texture){
  const rng=seed(1950),root=group(scene);
  // The two levels are separated by a real vertical interval. The nearer
  // chain passes the camera as the distant ridges remain on the horizon.
  const islands=[[-47,6,-51,5],[52,6,-56,4],[-64,51,-74,3],[51,47,-57,5],
    [-125,47,-126,5],[123,13,-123,5]].map(([x,y,z,n],i)=>{
    const isle=sanctuary(root,Math.sign(x),n,soft,smoke);
    isle.g.rotation.y=-Math.sign(x)*(.2+.16*rng());
    isle.g.scale.setScalar(i>=4?.89:i===2?1.25:1);
    return {...isle,x,y,z};
  });
  const arches=[viaduct(root),viaduct(root)];
  arches[0].rotation.y=-.05;arches[1].rotation.y=.07;
  // Small peaks fly past below, leaving a clear lane down the centre.
  const cliffs=Array.from({length:20},(_,i)=>{
    const s=new Stones(),g=group(root);
    for(let j=-6;j<=6;j++){
      const top=3-j*j*.16+1.73*rng(),length=12+rng()*13;
      s.box(j*.79,top-length*.5,0,.91,length,2.5+3*rng(),'#1b4154',.61+rng()*.91);
      s.box(j*.79,top,0,1,.46,4.2,'#508077');
    }
    if(i%3===0)tower(s,0,0,.46,1);
    s.build(g);
    const sign=i%2?1:-1;
    g.rotation.y=sign*rng()*1.1;g.scale.setScalar(.6+rng()*.78);
    const x=sign*(15+rng()*23),z=i*5.5,y=rng()*15-19;
    return {g,x,z,y};
  });
  const slip=new T.InstancedMesh(new T.BoxGeometry(.023,.024,1),glow('#94e7ed',1.84),122);
  const motes=Array.from({length:slip.count},(_,i)=>[(i%2?1:-1)*(4.8+15*rng()),rng()*22-8,rng()*38,.33+rng()]);
  const v=new T.Object3D();scene.add(slip);
  return (d:Trial)=>{
    const j=d.journey,t=d.sceneTime,storm=d.storm;
    islands.forEach(({g,x,y,z,flow},i)=>{
      const drop=i>=4?41:46;
      const extra=i===2||i===3||i===4?64*(1-j):0;
      g.position.set(x,y-drop*j+extra+Math.sin(i+t*.66)*.53,z+4.3*j);
      g.visible=g.position.y<126&&g.position.y>-68;
      if(g.visible)flow(t);
    });
    arches[0].position.set(0,2-j*47,-55+41*j);
    arches[1].position.set(0,-45+40*j,-89+j*52);
    cliffs.forEach(({g,x,y,z},i)=>{
      const depth=(z+d.travel)%110;
      g.position.set(x,y-39*(1-j)+.83*Math.sin(i+t*.8)-Math.max(0,29-depth),depth-83);
      g.visible=j>.03&&depth<106;
    });
    const speed=3.2*Math.sin(j*Math.PI)+d.dash*10+.39*j;
    slip.visible=speed>.04;slip.material.opacity=clamp(speed*.34);
    if(!slip.visible)return;
    motes.forEach(([x,y,z,k],i)=>{
      v.position.set(x,y+d.y,(z+d.travel*1.33+t*15)%38-24);
      v.scale.z=1+speed*k;v.updateMatrix();slip.setMatrixAt(i,v.matrix);
    });
    slip.material.color.set('#9dece6').lerp(swatch('#c1b0fa'),storm);
    slip.instanceMatrix.needsUpdate=true;
  };
}
