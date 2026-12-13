import * as T from 'three';
import {Stones,fbm,flat,glow,group,hoop,mesh,mist,seed,swatch,tau} from '../eclipse/stone.ts';
import {heights} from './heights.ts';
import {clamp,lerp,Trial} from './trial.ts';

export function painted(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void,flip=true){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d')!);
  const map=new T.CanvasTexture(canvas);map.flipY=flip;map.colorSpace=T.SRGBColorSpace;
  return map;
}
function landscape(water:boolean){
  const w=water?1024:1664,h=water?512:936,rng=seed(6056);
  return painted(w,h,c=>{
    const image=c.createImageData(w,h),data=image.data;
    for(let i=0;i<w*h;i++){
      const x=((i%w)-w/2)/h,y=(Math.floor(i/w)-h/2)/h;
      const a=fbm(x*1.78+34,y*3.4,4);
      const b=fbm(x*3.95+a*1.72,7*y-.92*a,5);
      const n=fbm(x*6+b*1.63,y*13+b*1.36,6);
      const sun=Math.exp(-Math.hypot((x-.23)*1.4,y-.195)*4.24);
      let light=clamp(1.38-.94*n-.38*a-1.85*y-.4*Math.abs(x)+.29*sun);
      let r=lerp(11,139,light**1.83)+sun*124,g=lerp(26,193,light)+sun*70,bl=lerp(53,191,light)+sun*23;
      if(water){
        const ripple=fbm(x*8+1.2*b,y*113+3*a,5);
        const reflection=fbm((x+ripple*.018)*16,y+ripple*.47,4);
        light=clamp((y+.53)*.86+(ripple-.57)*.41+reflection*.47-.15);
        const gleam=clamp((ripple-.64)*8)*Math.exp(-Math.abs(x-.21)*5);
        r=lerp(6,79,light**2)+gleam*149;
        g=lerp(28,146,light**1.51)+gleam*110;
        bl=lerp(46,152,light**1.43)+gleam*73;
      }
      const grain=rng()*4;
      data.set([r+grain,g+grain,bl+grain,255],i*4);
    }
    c.putImageData(image,0,0);
  },false);
}
// A circular bronze astronomical instrument. The eight trigrams and the tick
// subdivisions are drawn once and rotate independently in world space.
export function chart(parent:T.Object3D,r:number,ink:string,glyphs:boolean){
  const tex=painted(1024,1024,c=>{
    c.translate(512,512);c.strokeStyle='white';c.fillStyle='white';
    const circle=(r:number,w:number)=>{c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=w;c.stroke();};
    circle(501,2);circle(489,4);circle(437,1.6);circle(350,2.8);circle(332,1.6);
    for(let i=0;i<144;i++){
      c.rotate(tau/144);
      c.fillRect(-1,446,2,i%6===0?35:13);
      if(i%18===0){
        c.fillRect(-4,468,8,34);
        for(let j=0;j<3;j++){
          const y=366+j*21;
          if((i/18>>j)&1)c.fillRect(-45,y,90,10);
          else{c.fillRect(-45,y,37,10);c.fillRect(8,y,37,10);}
        }
      }
    }
    if(glyphs){
      c.font='42px KaiTi,STKaiti,serif';c.textAlign='center';
      for(const word of '天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏'){
        c.fillText(word,0,-282);c.rotate(tau/24);
      }
      circle(266,2);
    }
  });
  const mat=glow(ink,1.6);mat.map=tex;
  return mesh(parent,new T.PlaneGeometry(2*r,2*r),mat);
}
function pine(s:Stones,x:number,y:number,z:number,scale:number,side:number){
  const rng=seed(Math.floor((x+105)*173)),wood='#282d30';
  for(let j=0;j<17;j++){
    const t=j/16,w=(.51-.34*t)*scale;
    const px=x+side*(t*t*2+Math.sin(t*7)*.28)*scale,py=y+t*scale*4.1;
    s.box(px,py,z,w,scale*.49,w,wood);
    if(j%3||j<5)continue;
    const direction=j%2===1?side:-side;
    for(let i=0;i<7;i++){
      const xx=px+direction*i*.33*scale,yy=py+Math.pow(i/6,3)*.62*scale;
      s.box(xx,yy,z,.44*scale,.17*scale,.22*scale,wood);
      if(i>3)for(let k=0;k<15;k++){
        const size=scale*(.19+rng()*.56);
        s.box(xx+(rng()-.5)*2*scale,yy+scale*(.38+rng()*.54),z+(rng()-.5)*1.61*scale,
          size,.22*scale+rng()*.18,size,'#1c5852',.59+.83*rng());
      }
    }
  }
}
function mountain(parent:T.Object3D,x:number,y:number,z:number,size:number,color:string,quality:number,tree=false){
  const rng=seed(Math.floor(x*200+z*137)),g=group(parent,x,y,z),s=new Stones();
  const stone=swatch(color);
  for(let i=-quality;i<=quality;i++){
    const u=i/quality,profile=Math.max(0,1-u*u);
    const h=profile*size*(1.06+.42*fbm(x*.14+u*2,z*.26,3))+.09*size*rng();
    const w=size*.56/quality;
    for(let j=0;j<3;j++){
      const top=h*(1-.13*j)+rng()*.072*size;
      const xx=i*w,zz=j*w+(.5-rng())*w*.84;
      const base=-size*(.24+.72*rng()+.42*profile);
      s.box(xx,(top+base)/2,zz,w*1.07,top-base,w*1.57,stone,.62+rng()*.62);
      s.box(xx,top,zz,w*1.1,.029*size,w*1.74,stone,1.2+rng()*.62);
      if(quality>6)for(let k=0;k<3;k++){
        const h2=top-size*rng();
        s.box(xx+w*.14,h2,zz+w*.78,w*(.4+rng()),w*(.3+rng()*.83),w*.84,stone,.71+rng()*.61);
      }
    }
  }
  if(tree)pine(s,-.038*size,1.31*size,0,size*.104,x>0?-1:1);
  s.build(g);return g;
}
function pavilion(land:T.Group,x:number,z:number,side:number){
  const g=group(land,x,0,z),s=new Stones();
  g.rotation.y=side*.41;
  const stone='#25454b';
  for(let i=0;i<6;i++)s.box(0,.16*i,0,5.7-i*.53,.18,5.7-i*.53,stone);
  for(const a of [-1,1])for(const b of [-1,1]){
    s.box(1.23*a,2.37,b*1.23,.27,3.3,.27,'#332d29');
    s.box(1.23*a,3.8,b*1.23,.52,.34,.52,'#896646');
    for(let i=0;i<5;i++)s.box(a*(2.3+i*.22),4.06+.12*i,b*(2.3+i*.22),.56-i*.086,.16,.56-i*.086,stone);
    s.box(2.77*a,3.73,b*2.77,.038,1.14,.038,'#423123');
    s.box(2.77*a,3.02,b*2.77,.125,.23,.125,'#eab770');
  }
  for(let j=0;j<9;j++)s.box(0,4+j*.2,0,5.37-j*.59,.24,5.37-j*.59,j===1?'#835f3e':stone);
  s.box(0,5.97,0,.13,.82,.13,'#bf9553');s.build(g);
}
// Distant forks light up the cloud bank ahead of the strike over the player.
function stormFront(scene:T.Scene,smoke:T.Texture,soft:T.Texture){
  const g=group(scene),rng=seed(7519);
  const forks=[-1,1].map(side=>{
    const holder=group(g,side*42,34,-62),flash=mist(holder,soft,0,0,1,79,58,'#c9a9ff',1.68);
    const mat=glow('#dfcdff',2.1);
    for(let j=0;j<3;j++){
      const from=new T.Vector3(),to=new T.Vector3();
      for(let i=0;i<16;i++){
        to.copy(from);to.x+=side*(j-1)*1.26+4.1*(rng()-.5);to.y-=.94+2*rng();to.z+=rng()*2;
        const seg=mesh(holder,new T.BoxGeometry(.094,.094,from.distanceTo(to)+.08),mat);
        seg.position.lerpVectors(from,to,.5);seg.lookAt(to);
        seg.scale.x=seg.scale.y=(1-i/18)*(j===1?2.44:1.19);from.copy(to);
      }
    }
    return {holder,flash,mat};
  });
  const clouds=Array.from({length:18},(_,i)=>{
    const x=(i-8.5)*8;
    return {x,m:mist(g,smoke,x,29+rng()*16,-55-rng()*18,44+rng()*24,24+rng()*16,'#302946',1,false)};
  });
  return (d:Trial)=>{
    g.visible=d.storm>0;
    if(!g.visible)return;
    const strike=d.casting?.kind==='thunder';
    const skyGlow=strike?.63*Math.exp(-Math.abs(d.timing-.71)*12)+Math.exp(-Math.abs(d.timing)*7):0;
    for(const [i,{holder,mat,flash}] of forks.entries()){
      const intensity=d.storm*skyGlow*(i===d.turns%2?1:.43);
      holder.visible=intensity>.04;mat.opacity=intensity;flash.material.opacity=intensity;
      holder.rotation.z=(i?1:-1)*Math.sin(d.turns)*.48;
    }
    for(const [i,{x,m}] of clouds.entries()){
      m.position.x=x+Math.sin(d.sceneTime*.69+i)*6.4;
      m.material.opacity=.91*d.storm;
      m.material.color.set('#302946').lerp(swatch('#b4a5f9'),skyGlow*.71);
    }
  };
}
export function realm(scene:T.Scene,soft:T.Texture,smoke:T.Texture){
  const tempest=stormFront(scene,smoke,soft);
  const rng=seed(6138);
  const backdrop=mesh(scene,new T.PlaneGeometry(648,346),new T.MeshBasicMaterial({map:landscape(false)}),0,0,-173);
  const sun=mesh(scene,new T.CircleGeometry(21.3,144),flat('#ffedc0',1.65),71,52,-139);
  const moonlight=mist(scene,soft,71,52,-138,118,118,'#f6d79c',.82);
  const summit=heights(scene,soft,smoke);
  const stars=new Stones(),starSeed=seed(177);
  for(let i=0;i<470;i++){
    const radius=.046+starSeed()**4*.22;
    stars.box((starSeed()-.5)*379,starSeed()*92+18,-151,radius,radius,.12,'#e9fff9',1.61);
  }
  stars.build(scene);
  const sea=group(scene),lake=mesh(sea,new T.PlaneGeometry(32.6,34),new T.MeshBasicMaterial({map:landscape(true)}),0,-.034,-2);
  lake.rotation.x=-Math.PI*.5;
  const focus=chart(sea,9.8,'#81efe2',false);focus.rotation.x=-Math.PI*.5;focus.material.opacity=.34;
  const terrain=new Stones();
  for(const side of [-1,1]){
    for(let i=0;i<148;i++){
      const x=side*(12.67+rng()*3.8),z=-18+rng()*29,h=.19+rng()**2*1.61;
      terrain.box(x,h*.3-.29,z,.72+1.36*rng(),h,1.08+rng(),'#233b44',.65+rng()*.68);
    }
    for(let i=0;i<29;i++){
      const x=side*(10.82+rng()*3.4),z=-14+rng()*22;
      terrain.box(x,.006,z,.36,.022,.38,'#358279');
      if(i%3===0){
        terrain.box(x,.16,z,.17,.26,.17,'#f8c3ac',1.4);
        for(const a of [-1,1])terrain.box(x+.12*a,.13,z,.08,.1,.14,'#e4756d',1.13);
      }
    }
  }
  pine(terrain,-15.31,.78,-.3,.72,1);pine(terrain,15.61,.85,-2.6,.87,-1);
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const x=side*12.11,z=6-i*4.47;
    terrain.box(x,.27,z,1.04,.58,1.07,'#1c3c41');
    terrain.box(x,.87,z,.33,.93,.36,'#3a4d4c');
    terrain.box(x,1.21,z,.74,.13,.74,'#ab7741');
    terrain.box(x,1.54,z,.44,.62,.45,'#ffbc60',2.6);
    for(let k=0;k<4;k++)terrain.box(x,1.87+k*.115,z,.9-.21*k,.13,.9-.21*k,'#283f43');
    mist(sea,soft,x,1.57,z+.27,4,4,'#ff9643',.94);
  }
  terrain.build(sea);pavilion(sea,-16,-11,-1);
  const strata=[group(scene),group(scene),group(scene)];
  for(let j=0;j<3;j++){
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const distance=131-j*28+rng()*17;
      const x=side*(.116+i*.14+.063*rng())*distance;
      mountain(strata[j],x,-18-rng()*9,-distance,(.12+rng()*.19)*distance+(j===0?9:3),
        ['#67959a','#467082','#264d60'][j],j===2?8:5,j===2);
    }
  }
  // Place spires behind the upper temples to keep the eye travelling into the distance.
  for(let i=0;i<16;i++){
    const x=(i%2?1:-1)*(70+6.4*i);
    const g=mountain(strata[0],x,-14,-138-rng()*11,41+rng()*21,'#476d80',6);
    g.scale.x=.47+rng()*.44;g.rotation.z=(rng()-.5)*.23;
  }
  const banks=Array.from({length:66},(_,i)=>{
    const x=(rng()-.5)*171,z=-37-rng()*78;
    const m=mist(scene,smoke,x,-14+rng()*23,z,24+rng()*38,8+rng()*13,i%4?'#b7d9ce':'#85afb6',1,false);
    return {m,x,y:m.position.y,opacity:.23+rng()*.38};
  });
  const lower=Array.from({length:22},(_,i)=>{
    const x=(rng()-.5)*62;
    return {x,m:mist(scene,smoke,x,-7-rng()*4,-19+rng()*24,19+rng()*12,8+rng()*5,i%2?'#5b888c':'#9bc6c3',1,false)};
  });
  const ripples=Array.from({length:4},()=>{const m=hoop(sea,1,.015,glow('#bcfcf3',1));m.rotation.x=-Math.PI/2;return m;});
  const flecks=new T.InstancedMesh(new T.BoxGeometry(.018,.027,.057),glow('#fff1b5',2.15),210);
  const dust=Array.from({length:flecks.count},()=>[rng()*44,rng()*29,rng()*38,rng()]);
  const o=new T.Object3D();scene.add(flecks);
  return (d:Trial)=>{
    const t=d.sceneTime,j=d.journey,f=d.storm;
    const light=1-.66*f;
    summit(d);tempest(d);
    sun.position.y=moonlight.position.y=52-8*j;
    sun.position.x=moonlight.position.x=71+6*j;
    moonlight.material.color.set('#f6d79c').lerp(swatch('#c1b5ff'),f);
    backdrop.material.color.setRGB(.92*light+.17*f,1.14*light-.24*f,1.05*light+.16*f);
    sun.material.color.set('#ffefb4').lerp(swatch('#e0ccff'),f).multiplyScalar(1.75);
    sea.position.y=-j*51;sea.rotation.z=-j*.25;sea.position.z=j*27;
    focus.rotation.z=t*.048;focus.material.opacity=.23+d.swords*.027;
    strata.forEach((m,i)=>{m.position.y=-j*(4+i*5.38);});
    ripples.forEach((m,i)=>{
      const age=(i*.25+t*.51)%1;
      m.position.set(d.x-age*d.vx*.18,.027,d.z-age*d.vz*.18);
      m.scale.setScalar(.31+age*1.46);m.material.opacity=(1-age)*.72*(1-clamp(d.y*.35));
    });
    banks.forEach(({m,x,y,opacity},i)=>{
      m.position.setX(x+6*Math.sin(i+t*.071));m.position.y=y+Math.sin(i+t*.35)*.65-3*j;
      m.material.opacity=opacity;m.material.color.set('#b1d7d2').lerp(swatch('#77678d'),f);
    });
    lower.forEach(({x,m},i)=>{
      m.position.x=x+Math.cos(i+t*.21)*4.42;
      m.position.z=-30+(i*13.72+d.travel*.58)%49;
      m.position.y=-8.6+Math.sin(i+t*.77)*1.72;
      m.material.color.set('#87bec3').lerp(swatch('#57497a'),f);
      m.material.opacity=j*.64*clamp((m.position.z+30)/8);
    });
    dust.forEach(([x,y,z,s],i)=>{
      o.position.set((x+t*(.4+s))%44-22,(y+t*(.23+s))%29-2,-27+z);
      o.rotation.set(1.55,i+t,i+t*.6);o.scale.setScalar(.52+s);o.updateMatrix();flecks.setMatrixAt(i,o.matrix);
    });flecks.instanceMatrix.needsUpdate=true;
  };
}
