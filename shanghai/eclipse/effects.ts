import * as T from 'three';
import {Duel,clamp,mix,waveZ} from './duel.ts';
import {swatch,glow,group,hoop,mesh,mist,seed,tau} from './stone.ts';

function ribbon(){
  const p:number[]=[],c:number[]=[],index:number[]=[];
  for(let j=0;j<=44;j++){
    const f=j/44,a=(f-.5)*2.94;
    for(let k=0;k<3;k++){
      const r=1-[.53,.06,0][k]*Math.sin(f*Math.PI);
      p.push(r*Math.sin(a),0,-r*Math.cos(a));
      c.push(...(k===0?[0,.07,.12,0]:k===1?[.16,.97,1,.76]:[1,1,1,1]));
      const i=j*3+k;
      if(j&&k)index.push(i-4,i-3,i,i-4,i,i-1);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,4));g.setIndex(index);return g;
}
export function makeEffects(scene:T.Scene,soft:T.Texture){
  const red=glow('#ff4220',2.8),hot=glow('#ffad48',3.3),blue=glow('#50edff',3);
  const wash=new T.MeshBasicMaterial({color:swatch('#fe330e',1.4),transparent:true,opacity:.245,depthWrite:false,side:T.DoubleSide});
  const pool=Array.from({length:5},()=>{
    const root=group(scene);
    const sign=group(root);sign.rotation.x=-Math.PI*.5;
    mesh(sign,new T.CircleGeometry(1,80),wash);
    hoop(sign,1,.022,red);hoop(sign,.936,.007,hot);
    const timer=hoop(sign,1,.031,hot);
    for(let i=0;i<4;i++)hoop(sign,.89,.037,red,0,0,0,i*tau/4,.31);
    const impact=hoop(root,1,.044,hot);impact.rotation.x=-Math.PI*.5;
    const shaft=mesh(root,new T.BoxGeometry(.47,15,.47),hot,0,7.5,0);
    const burn=mist(root,soft,0,1,.74,6,5,'#ff4713',2.8);
    return {root,sign,timer,impact,shaft,burn};
  });
  const wave=group(scene);
  mesh(wave,new T.BoxGeometry(25,.136,.32),hot,0,.26,0);
  mesh(wave,new T.BoxGeometry(25,.065,.092),red,0,.06,.47);
  mesh(wave,new T.BoxGeometry(25,.82,.12),wash,0,.44,-.16);
  for(let i=-6;i<=6;i++)mist(wave,soft,i*2,.31,0,4.2,2,'#ff4c13',1.4);
  const localSlash=group(scene),geo=ribbon(),arc=mesh(localSlash,geo,glow('#d0ffff',2.92));
  const edge=hoop(localSlash,1.02,.014,blue,0,0,0,.31,2.52);edge.rotation.x=-Math.PI/2;
  const projectile=group(scene);
  const flying=mesh(projectile,geo,glow('#85ffff',3));
  const trail=mist(projectile,soft,0,0,-.52,4,1.9,'#08cfff',2.6);
  const volley=group(scene);
  for(let i=-5;i<=5;i++){
    const sword=group(volley,i*1.05,.72+Math.sin(i*.74)*1.3,Math.abs(i)*.39);
    mesh(sword,new T.BoxGeometry(.087,.12,4.23),hot);
    mesh(sword,new T.BoxGeometry(.64,.12,.15),hot,0,0,1.42);
    mist(sword,soft,0,0,0,1.8,4.8,'#ff9d28',1.6);
    sword.rotation.y=i*.042;
  }
  const shock=hoop(scene,1,.014,blue);shock.rotation.x=-Math.PI/2;
  const pulse=mist(scene,soft,0,0,0,9,6,'#5adfff',2);
  const impactLight=new T.PointLight('#ff5319',0,8);scene.add(impactLight);
  const box=new T.BoxGeometry(1,1,1),sparks=new T.InstancedMesh(box,hot,240),chips=new T.InstancedMesh(box,blue,96);
  const rubble=new T.InstancedMesh(box,new T.MeshBasicMaterial({color:'#54473f'}),80);
  scene.add(sparks,chips,rubble);
  const rng=seed(4367),paths=Array.from({length:240},()=>[rng()*tau,rng(),rng(),rng()]);
  const o=new T.Object3D(),dir=new T.Vector3();
  function particles(batch:T.InstancedMesh,count:number,x:number,y:number,z:number,age:number,size:number,rubble=false){
    const f=age/.56;
    for(let i=0;i<count&&batch.count<batch.instanceMatrix.count;i++){
      const [a,b,c,j]=paths[i],speed=1+size*(.5+2*b),v=(2+c*13)*size*.36;
      dir.set(Math.sin(a)*speed,v,Math.cos(a)*speed);
      o.position.set(x+dir.x*(age+.09),y+v*age-8.4*age*age,z+dir.z*(age+.09));
      const k=(1-f)*(.4+.7*j);
      if(rubble){o.scale.setScalar((.077+c*.23)*k);o.rotation.set(a+age*9,j+age*13,j);}
      else{o.scale.set(k*.038,k*.038,k*(.18+b*.67));o.lookAt(o.position.clone().add(dir));}
      o.updateMatrix();batch.setMatrixAt(batch.count++,o.matrix);
    }
  }
  return (d:Duel,t:number,core:T.Vector3)=>{
    wave.visible=false;impactLight.intensity=0;
    pool.forEach(({root,sign,timer,impact,shaft,burn},i)=>{
      const m=d.marks[i];
      root.visible=!!m&&m.move!=='wave';
      if(!m)return;
      const p=clamp(m.age/m.delay),age=m.age-m.delay;
      if(m.move==='wave'){
        wave.visible=true;wave.position.z=m.fired?waveZ(m):-7;
        wave.scale.y=m.fired?1:clamp(p)*.97;
        return;
      }
      root.position.set(m.x,.058,m.z);
      sign.visible=!m.fired;sign.scale.setScalar(m.r);sign.rotation.z=-t*2.6;
      timer.scale.setScalar(Math.max(.01,p));
      impact.visible=m.fired;impact.scale.setScalar(m.r*(.45+clamp(age/.45)*1.22));
      shaft.visible=m.move==='spears'&&age>-.146&&age<.38;
      shaft.position.y=7.5+Math.max(0,-age)*86;
      shaft.scale.set(1-clamp(age/.38),1,1-clamp(age/.38));
      burn.material.opacity=m.fired?clamp(1-age*2.1):.045*p;
      if(m.fired&&age<.37){
        impactLight.position.set(m.x,1.65,m.z);
        impactLight.intensity=128*clamp(1-age/.37);
      }
    });
    const a=d.action;
    localSlash.visible=!!a;
    if(a){
      const p=clamp(a.age/a.duration),side=a.stage===2?-1:1;
      const alpha=clamp((p-.053)*6)*clamp(1.48-p*2);
      localSlash.position.set(d.x,1.04,d.z);
      localSlash.rotation.set(.08,side*(p*3.74-1.78),a.stage===3?.72:side*.29,'ZXY');
      localSlash.scale.setScalar((a.boost?3.83:a.stage===3?3.08:2.43)*(.78+p*.51));
      arc.material.opacity=alpha;blue.opacity=alpha;
      arc.material.color.copy(swatch(a.boost?'#ffb543':'#a8feff',3.8));
    }else blue.opacity=1;
    const b=d.blades.at(-1);
    projectile.visible=!!b;volley.visible=!!a&&a.stage===4;
    if(b){
      const p=clamp(b.age/b.flight);
      projectile.position.set(mix(b.x,core.x,p),mix(1.21,core.y,p),mix(b.z,core.z,p));
      projectile.rotation.set(.17,Math.atan2(b.x,b.z-core.z),b.stage===3?.73:b.stage===2?-.49:.27,'YXZ');
      projectile.scale.set(b.boost?4.2:2.27,1,.68);
      flying.material.color.copy(swatch(b.boost?'#ffcb5d':'#b6ffff',3.6));
      trail.material.color.copy(swatch(b.boost?'#ff8d23':'#11dfff',1.8));
    }
    if(a?.stage===4){
      const p=clamp((a.age-.35)/.31);
      volley.scale.setScalar(Math.max(.01,1-p*.84));
      volley.position.set(mix(d.x,core.x,p),mix(2.74,core.y,p),mix(d.z,core.z,p));
      volley.rotation.y=Math.atan2(d.x,d.z-core.z);volley.visible=p<1;
    }
    sparks.count=chips.count=rubble.count=0;shock.visible=false;pulse.visible=false;
    for(const e of d.pulses){
      if(e.t>.56)continue;
      if(e.kind==='impact'){
        particles(sparks,42,e.x,.1,e.z,e.t,4.5);
        particles(rubble,16,e.x,.16,e.z,e.t,3.6,true);
      }
      if(e.kind==='hit'||e.kind==='break'||e.kind==='won')
        particles(sparks,74,core.x,core.y,core.z,e.t,e.power>75||e.kind!=='hit'?8:4);
      if(e.kind==='dash'||e.kind==='perfect'||e.kind==='burst'){
        particles(chips,32,e.x,.31,e.z,e.t,2.36);
        if(e.kind!=='dash'){
          shock.visible=true;shock.position.set(e.x,.078,e.z);shock.scale.setScalar(.27+e.t*14.3);
          pulse.visible=true;pulse.position.set(e.x,.62,e.z);pulse.material.opacity=clamp(1-e.t*3);
        }
      }
    }
    for(const batch of [sparks,chips,rubble])batch.instanceMatrix.needsUpdate=true;
  };
}
