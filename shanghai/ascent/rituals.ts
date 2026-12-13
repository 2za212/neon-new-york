import * as T from 'three';
import {group,Stones,glow,mesh,mist,hoop,seed,tau,swatch} from '../eclipse/stone.ts';
import {clamp,lerp,smooth,Trial} from './trial.ts';
import {chart} from './realm.ts';

export function rituals(scene:T.Scene,soft:T.Texture,smoke:T.Texture){
  const rng=seed(221),spell=group(scene);
  const tide=group(spell),wavePaint=glow('#3cbfcb',.85);
  const foam=Array.from({length:31},(_,i)=>{
    const x=(i-15)*1.25;
    const m=mist(tide,smoke,x,0,rng()*2.1,6+rng()*5,3+rng()*4,'#69e2c6',.74);
    return {m,x,y:rng()*1.59};
  });
  const foamLines=Array.from({length:7},(_,i)=>mesh(tide,new T.BoxGeometry(39,.091,.12),wavePaint,0,i*.31,-i*.55));
  const net=group(spell),netChart=chart(net,16.7,'#ff9457',true);
  netChart.rotation.x=-Math.PI*.5;
  const wire=glow('#ff7549',1.6);
  for(let i=-8;i<=8;i++){
    mesh(net,new T.BoxGeometry(.032,.043,24),wire,i*1.5,0,0);
    mesh(net,new T.BoxGeometry(24,.043,.032),wire,0,0,i*1.5);
  }
  const mountain=group(spell),s=new Stones();
  for(let x=-6;x<=6;x++)for(let z=-6;z<=6;z++){
    const r=Math.hypot(x,z);if(r>6.29)continue;
    const h=(7-r)*1.21+1.13*rng();
    s.box(x*.49,h/2,z*.49,.504,h,.506,'#253743',.78+.41*rng());
    s.box(x*.49,h,z*.49,.511,.176,.51,'#668881');
    if(r>5.24&&rng()>.61)s.box(x*.49,.27*h,z*.49,.57,h*.53,.57,'#ff8244',1.32);
  }
  s.build(mountain);
  const weight=chart(mountain,4.17,'#ff8b57',true);weight.rotation.x=-Math.PI*.5;weight.position.y=-.02;
  const sweep=group(spell),silk=glow('#ff8050',1.39);
  const streams=Array.from({length:27},(_,i)=>mesh(sweep,new T.BoxGeometry(.047,.062,20),silk,0,i*.47,0));
  for(let j=0;j<6;j++)mist(sweep,smoke,0,j*1.96,0,9,5,'#fa8745',.82);
  const ink=new T.MeshBasicMaterial({color:'#f84928',transparent:true,opacity:.19,depthWrite:false,side:T.DoubleSide});
  const circle=group(spell),disc=mesh(circle,new T.CircleGeometry(3.6,64),ink);disc.rotation.x=-Math.PI*.5;
  const line=hoop(circle,3.6,.072,glow('#ff904d',2.78));line.rotation.x=-Math.PI*.5;
  const danger=chart(circle,3.65,'#ff9b5a',false);danger.rotation.x=-Math.PI*.5;
  const half=mesh(spell,new T.PlaneGeometry(12.5,20),ink);
  half.rotation.x=-Math.PI*.5;
  const thunder=group(spell),thunderMat=glow('#b595ff',3.1);
  const lightning=Array.from({length:4},(_,i)=>Array.from({length:15},(_,j)=>
    mesh(thunder,new T.BoxGeometry(i?.05:.135,i?.05:.125,1),thunderMat)));
  const field=chart(spell,4.42,'#c797ff',true);field.rotation.x=-Math.PI*.5;
  const heart=mist(spell,soft,0,0,0,9,8,'#a865ff',1.8);
  const pulse=mist(scene,soft,0,0,0,13,13,'#ffeab4',2.15);
  const castRipple=hoop(scene,1,.044,glow('#ff995b',2.46));castRipple.rotation.x=-Math.PI*.5;
  const shock=hoop(scene,1,.024,glow('#bcfff8',2.18));
  const fragments=new T.InstancedMesh(new T.BoxGeometry(.06,.06,.61),glow('#ffe091',1.83),155);
  const spray=Array.from({length:155},()=>[rng()*tau,rng(),rng()]);
  scene.add(fragments);
  const tmp=new T.Object3D();
  const here=new T.Vector3(),there=new T.Vector3(),v=new T.Vector3();
  return (d:Trial,player:T.Vector3,targets:T.Vector3[])=>{
    const t=d.sceneTime,c=d.casting;
    spell.visible=!!c;
    if(c){
      const age=c.age-c.delay,u=clamp(c.age/c.delay),strike=smooth((age+.23)/.23),exit=smooth(age/.45);
      const layer=d.journey*.84+.092;
      tide.visible=c.kind==='tide';net.visible=c.kind==='net';mountain.visible=c.kind==='mountain';
      circle.visible=mountain.visible;sweep.visible=half.visible=c.kind==='sweep';
      thunder.visible=field.visible=heart.visible=c.kind==='thunder';
      if(tide.visible){
        tide.position.set(0,layer+.11,lerp(-18,d.z,u*u)+Math.max(0,age)*22);
        tide.scale.y=(.3+u*.84)*(1-exit*.91);
        foam.forEach(({m,x,y},i)=>{m.position.y=.44+y+.71*Math.sin(i*.53+t*3);m.material.opacity=.44;m.position.x=x+Math.sin(t*3+i*.84);});
        foamLines.forEach((m,i)=>m.position.y=.13+i*.26+.29*Math.cos(i+4.3*t));
      }
      if(net.visible){
        net.position.y=lerp(18,layer+4.43,smooth(u))+(exit*11);net.rotation.y=t*.047;
        netChart.material.opacity=.39+.52*u;wire.opacity=(.24+.53*u)*(1-exit);
      }
      if(mountain.visible){
        mountain.position.set(c.x,lerp(16-6*u,layer-.3,strike)-exit*11,c.z-.86);
        weight.rotation.z=t*1.74;
        circle.position.set(c.x,Math.max(layer,d.y+layer-.2),c.z);
        circle.visible=!c.hit;danger.rotation.z=t*.82;danger.scale.setScalar(Math.max(.01,u));
      }
      if(sweep.visible){
        const x=lerp(20,-.5,u*u)-exit*8;
        half.position.set(c.side*5.75,d.y+layer,1.12);half.visible=!c.hit;
        sweep.position.set(c.side*x,layer,0);
        streams.forEach((m,i)=>{m.position.x=Math.sin(i*.55+t*3.9)*.76;m.rotation.y=Math.cos(i)*.12;});
        silk.opacity=(.18+u*.58)*(1-exit);
      }
      if(thunder.visible){
        const aim=c.reflected?targets[1]:player,thick=c.reflected||age>-.09&&age<.2;
        field.visible=!c.hit&&!c.reflected;
        field.position.copy(player);field.position.y+=3.9;field.rotation.z=-t*1.29;
        field.scale.setScalar(1.21-.75*u);
        heart.position.copy(aim);heart.position.y+=c.hit?1:3.9;
        heart.material.opacity=thick?.78:.23;
        thunderMat.opacity=thick?.96:.28;
        thunderMat.color.set(c.reflected?'#85ffff':'#b985ff').multiplyScalar(thick?3.42:1.91);
        lightning.forEach((row,i)=>{
          here.copy(aim);here.y+=thick?.82:3.91;
          row.forEach((m,k)=>{
            const v=(k+1)/15,a=k*7.75+Math.floor(17*t)+i*9.14;
            there.copy(aim);there.y+=(thick?.82:3.91)+v*21;
            there.x+=Math.sin(a)*.77+(i-1.5)*v*7;
            there.z+=Math.cos(a*.68)*.89+v*3;
            m.position.lerpVectors(here,there,.5);m.lookAt(there);m.scale.set(thick?1.32:.48,thick?1.32:.48,here.distanceTo(there)+.04);
            here.copy(there);
          });
        });
      }
    }
    fragments.count=0;castRipple.visible=pulse.visible=shock.visible=false;
    for(const e of d.effects){
      if(e.age>.68)continue;
      const impact=e.kind==='impact';
      if(e.kind!=='cut'&&e.kind!=='break'&&!impact&&e.kind!=='reflect'&&e.kind!=='won')continue;
      const f=e.age/.68;
      const spark=e.kind==='cut'&&e.strength<32;
      if(impact){
        v.set(e.x,e.y+d.journey*.83+.13,e.z);
        castRipple.visible=true;castRipple.position.copy(v);castRipple.scale.setScalar(.72+8.13*f);
      }else{
        v.copy(targets[e.side+1]);
        if(spark&&f>.32)continue;
        pulse.visible=shock.visible=true;
        pulse.position.copy(v);pulse.position.z+=.67;
        pulse.material.opacity=clamp(1-f*2.4)*(spark?.27:.73);
        shock.position.copy(v);shock.scale.setScalar(.52+f*(e.kind==='break'?12:5));
        shock.material.opacity=(1-f)*(spark?.28:1);
      }
      for(const [angle,speed,l] of spray.slice(0,spark?10:impact?40:e.kind==='cut'?48:82)){
        if(fragments.count>=155)break;
        const r=(.42+f*6)*(.44+speed);
        tmp.position.set(v.x+r*Math.cos(angle),v.y+r*(impact?Math.abs(Math.sin(angle)):Math.sin(angle))-.54*f*f,v.z+2*f*l);
        tmp.lookAt(v);tmp.scale.setScalar((1-f)*(.6+l));tmp.updateMatrix();fragments.setMatrixAt(fragments.count++,tmp.matrix);
      }
    }
    fragments.instanceMatrix.needsUpdate=true;
  };
}
