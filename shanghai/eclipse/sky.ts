import * as T from 'three';
import {clamp} from './duel.ts';
import {flat,glow,group,heavens,hoop,mesh,mist,seed,Stones,swatch,tau,fbm} from './stone.ts';

const gold='#ca9452',tile='#263548';
function tower(parent:T.Object3D,x:number,y:number,z:number,size:number,tiers:number){
  const g=group(parent,x,y,z),s=new Stones();
  const wall='#324554',roof='#233243';
  s.box(0,-4,0,3,9,3,wall);
  for(let i=0;i<tiers;i++){
    const w=2.5-i*.29,h=i*2;
    s.box(0,h+.9,0,w,2,w,wall).box(0,h+.15,0,w+.4,.19,w+.4,roof);
    for(let j=-2;j<=2;j++){
      s.box(j*w/5,h+.83,w/2,.18,.56,.06,'#ffb362',2);
      s.box(w/2,h+.83,j*w/5,.06,.56,.18,'#ffa245',1.5);
    }
    for(let k=0;k<4;k++)s.box(0,h+1.43+k*.18,0,w+1.6-.44*k,.2,w+1.6-.44*k,roof);
    for(const a of [-1,1])for(const b of [-1,1])for(let k=0;k<4;k++)
      s.box(a*(w/2+.62+k*.13),h+1.46+.12*k,b*(w/2+.62+.13*k),.58-.1*k,.16,.58-.1*k,k===3?gold:roof);
  }
  for(let i=0;i<6;i++)s.box(0,tiers*2+i*.38,0,1.18-.2*i,.4,1.18-.2*i,i===5?gold:roof);
  s.build(g);g.scale.setScalar(size);g.rotation.y=.48;return g;
}
function lamp(s:Stones,x:number,y:number,z:number,size:number){
  for(const [offset,w,h,c] of [[.18,.84,.36,tile],[.6,.44,.7,tile],[.99,.81,.12,gold],[1.32,.46,.59,'#ffa044'],
    [1.65,.94,.12,tile],[1.78,.67,.17,tile],[1.93,.38,.17,gold],[2.12,.14,.28,tile]] as const)
    s.box(x,y+size*offset,z,w*size,h*size,w*size,c,c==='#ffa044'?4:1);
  for(const i of [-1,1])s.box(x+i*.21*size,y+1.3*size,z+.25*size,.075*size,.66*size,.075*size,tile);
}
function buildFloor(scene:T.Scene,soft:T.Texture){
  const s=new Stones(),rng=seed(2997);
  // Broken ashlar. Occlusion, long shadows and warm pools are baked into the vertex colours.
  const slate=swatch('#475265'),edge=swatch('#8f826d'),shade=swatch('#263247');
  for(let row=-15;row<23;row++){
    let x=-14+Math.max(0,Math.abs(row-3)-11)*.52+rng()*.55;
    const z=row*.585;
    while(x<13.35-Math.max(0,Math.abs(row-3)-11)*.48){
      const w=.52+Math.floor(rng()*4)*.285,m=x+w/2;x+=w;
      const rim=(Math.abs(m)>11.45||row<=-13)&&(Math.abs(m)>7.8||row<=-14);
      const wear=fbm(m*.46,z*.6,3),seam=.009+rng()*.014;
      const raised=rim?Math.max(-.63,.56*rng()+wear-.72):-.014*rng();
      const pool=Math.exp(-((m+.37*z-2)**2)/12)*.52+Math.exp(-((m+.34*z+6)**2)/7)*.33;
      const shine=Math.exp(-Math.abs(m)*.28)*clamp((2-z)*.21);
      const base=slate.clone().lerp(edge,pool*.57+shine*.47).lerp(shade,clamp(.68-pool-.15*wear));
      const light=(.46+.64*wear+.24*rng()+pool+shine)*(.5+.5*clamp((13-Math.abs(m))*.39));
      s.box(m,raised-.166,z,w-seam,.33,.585-seam,base,light);
      s.box(m,raised-.002,z-.282+seam*.5,w-seam,.009,.014,'#b79a76',.23*light,true);
      if(rim)s.box(m,-2.8+raised,z,w-.01,4.97,.61,tile);
      if(rng()<.65)for(let j=0;j<3;j++){
        const chip=.018+.085*rng();
        s.box(m+(rng()-.5)*(w-.14),raised+.005,z+(rng()-.5)*.48,chip,.009,chip*.64,base,light*(rng()>.5?1.34:.54),true);
      }
    }
  }
  s.box(0,-.53,2.1,23,.54,19.78,'#151c27');
  for(const side of [-1,1]){
    for(let j=0;j<16;j++){
      const x=side*(11.9+rng()*1.2),z=j*.92-6.8;
      const h=.1+rng()**3*1.5;
      s.box(x,h*.5-.28,z,1.08,h+.52,.94,tile);
      for(let i=0;i<8;i++){
        const l=.075+rng()*.22;
        s.box(x-side*(.43+rng()*.98),l*.3,z+rng()-.5,l,l*.68,l*.92,'#3d4a57',.86);
      }
    }
    for(let j=0;j<3;j++){
      const x=side*(j===0?8.35:11.35),z=j*6.35-6.8;
      lamp(s,x,.06,z,1.17);
      mist(scene,soft,x,1.64,z+.4,4,4,'#ff6512',1.42);
      const light=new T.PointLight('#ff7a24',11,5);light.name='灯火';
      light.position.set(x,1.53,z+.13);scene.add(light);
    }
    for(let j=0;j<20;j++){
      const x=side*(13.5+j*.17),z=-3-j*.58;
      s.box(x,j*.23-2.23,z,3,4.4,.59,tile,1.12);
      s.box(x-side*1.43,j*.23+.18,z,.28,.56,.59,'#364457');
    }
  }
  const floor=s.build(scene,new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.14}),'天阙 · 金错玄武岩');
  floor.receiveShadow=true;
  const seal=group(scene,0,.012,1.7);seal.rotation.x=-Math.PI*.5;
  const inlay=flat('#957044',.86),dim=flat('#5e574b',.86);
  for(const [r,w] of [[7.43,.047],[7.24,.028],[6.63,.032],[6.55,.012],[3.28,.018],[3.19,.035],[1.42,.03]]){
    hoop(seal,r,w,r>5?inlay:dim);
  }
  const markings=new Stones();
  for(let i=0;i<96;i++){
    const a=i*tau/96,r=i%4===0?7.01:7.11;
    markings.box(Math.sin(a)*r,.02,1.7+Math.cos(a)*r,.06,.008,.06,gold,.66,true);
    if(i%4!==0)continue;
    for(let k=0;k<3;k++){
      const span=k===0?.081:k===1?.103:.136;
      const line=hoop(seal,6.93-.115*k,.052,inlay,0,0,.005,a-span/2,span);
      if(i%3===0&&k===1)line.visible=false;
    }
  }
  markings.build(scene);
}
function gateway(scene:T.Scene,soft:T.Texture,side:number){
  const g=group(scene,side*12.2,0,-6),s=new Stones();
  g.rotation.z=-side*(side===1?.135:.055);g.rotation.y=-side*.27;
  const dark='#1c2738',silver='#4d5360';
  for(let i=0;i<10;i++){
    s.box(0,.53+i*1.17,0,1.76,1.154,1.76,dark,.8+.12*Math.sin(i));
    for(const k of [-1,1])s.box(k*.73,.53+i*1.17,.85,.13,1.156,.15,silver);
  }
  for(const h of [.3,.94,2.2,2.42,7.54,8.1,10,10.4,11.25]){
    s.box(0,h,0,2.15,.19,2.15,silver).box(0,h+.13,0,2.13,.044,2.13,gold,.86);
  }
  for(let j=0;j<7;j++){
    const y=3.24+j*.58;
    s.box(0,y,.91,.24,.225,.06,gold,1.27);
    for(const k of [-1,1])s.box(.19*k,y+.12*k,.91,.25,.05,.064,gold);
  }
  s.box(side*1.8,9,0,10,.54,1.68,dark).box(side*1.8,9.32,0,10,.12,1.7,gold);
  for(let k=0;k<6;k++)s.box(side*(.8+k*.12),11.43+.25*k,0,8-k*.58,.28,3.56-k*.4,k===1?gold:dark);
  const bx=-side*2.75;
  s.box(bx,8.28,0,.061,1,.061,gold).box(bx,7.38,0,.45,.97,.45,'#ff8b29',3);
  for(const j of [-1,1])s.box(bx,7.38+.51*j,0,.61,.12,.61,dark);
  s.box(bx,6.35,0,.11,1,.11,'#b82920');
  s.build(g);mist(g,soft,bx,7.38,.28,4.2,4.2,'#ff5712',1.65);
  const flag=group(g,-side*1.18,8.71,.45),silk=new Stones();
  for(let i=0;i<9;i++){
    const height=3.9+.87*Math.cos(i*.89);
    silk.box((i-4)*.133,-height/2,Math.cos(i*.8)*.1,.14,height,.05,i===1||i===7?'#e0974c':'#91231d');
  }
  silk.build(flag);
  return flag;
}
export function makeSky(scene:T.Scene,soft:T.Texture,smoke:T.Texture){
  const rng=seed(9876);
  const backdrop=mesh(scene,new T.PlaneGeometry(384,216),new T.MeshBasicMaterial({map:heavens(),color:swatch('#ffffff',1.6)}),0,3,-153);
  const sun=group(scene,0,16.1,-43);
  const disk=flat('#152031');
  mesh(sun,new T.CircleGeometry(10.6,144),disk);
  const flame=glow('#ff8b31',3);
  hoop(sun,10.79,.26,flat('#ffac53',5),0,0,.05);
  hoop(sun,10.54,.07,flat('#fff0bc',3),0,0,.06);
  hoop(sun,11.34,.044,flame);
  const sigil=group(sun);
  for(let i=0;i<40;i++){
    const a=tau*i/40;
    hoop(sigil,11.9,i%5?.08:.22,flame,0,0,0,a,.101);
    if(i%5===0)hoop(sigil,12.24,.036,flame,0,0,0,a-.33,.79);
    const x=Math.cos(a)*10.75,y=Math.sin(a)*10.75;
    mist(sun,soft,x,y,.4,6,6,'#ff580a',.56);
  }
  const flicker=mist(sun,soft,0,0,-.5,65,61,'#ff852e',3.3);
  const stars=new Stones();
  for(let i=0;i<850;i++){
    const l=.023+rng()**4*.16;
    stars.box((rng()-.5)*180,3+rng()*55,-92,l,l,l,'#fce4bf',rng()*1.8);
  }
  stars.build(scene);
  // Staggered ridgelines, suspended shrine complexes and drop-offs below the combat floor.
  const cliffs=new Stones(),far=['#536579','#46586a','#304659'];
  for(const side of [-1,1]){
    for(let j=0;j<3;j++)for(let i=0;i<26;i++){
      const x=side*(8+i*2.2),z=-65+j*19+rng()*3;
      const y=1+Math.sin(i*.44+j)*4+Math.min(16,.36*i)+rng()*4-3.5*j;
      for(let p=0;p<6;p++){
        const h=y-rng()*4;
        cliffs.box(x+rng()*2.5,h*.5-8,z+rng()*2,1.3,h+18,2,far[j],.7+.24*rng());
      }
    }
    for(const [x,y,z,size,n] of [[31,7,-40,1.37,5],[42,8,-51,1.8,6],[24,5,-29,.92,4],[16,-1,-23,.74,3],[20,1,-12,.88,5]]){
      tower(scene,side*x,y+(side===1?1.3:0),z,size,n);
    }
    for(let i=0;i<12;i++){
      const x=side*(14+rng()*31),z=-13-rng()*33,y=1+rng()*27,w=.57+rng()*2.6;
      for(let j=-3;j<=3;j++){
        const h=(4-Math.abs(j))*.42*w+rng()*1.2;
        cliffs.box(x+j*w*.18,y-h/2,z,w*.2,h,w*.6,'#374559',.72);
      }
    }
    for(let j=0;j<100;j++){
      const t=j/99;
      const x=side*(11.8+t*15),y=8-5*Math.sin(t*3.14)+t*6,z=-6-t*14;
      cliffs.box(x,y,z,.19,.16,.23,tile);
      if(j%6===0)cliffs.box(x,y-.34,z,.13,.46,.19,'#e08637',1.6);
    }
  }
  cliffs.build(scene);
  const flags=[gateway(scene,soft,-1),gateway(scene,soft,1)];
  const banks=Array.from({length:36},(_,i)=>{
    const x=(rng()-.5)*81,z=-14-rng()*33;
    const m=mist(scene,smoke,x,-3+rng()*9,z,17+rng()*26,6+rng()*12,i%3?'#648499':'#c17b52',.47);
    return {m,x};
  });
  buildFloor(scene,soft);
  const fragments=Array.from({length:58},(_,i)=>{
    const rock=mesh(scene,new T.BoxGeometry(1,.88,1.21),flat(i%3?'#273649':'#a47441'));
    const size=.062+rng()**3*.72;
    rock.scale.setScalar(size);rock.position.set((rng()<.5?-1:1)*(5+rng()*22),rng()*24,-7-rng()*24);
    return {rock,y:rock.position.y};
  });
  const motes=new T.InstancedMesh(new T.BoxGeometry(.023,.031,.087),glow('#ffb34d',2.3),180);
  scene.add(motes);
  const dust=Array.from({length:motes.count},()=>[rng()*31,rng()*11,rng()*24,rng()]);
  const o=new T.Object3D();
  return (t:number,fury:number)=>{
    sigil.rotation.z=t*.036;flame.color.copy(swatch('#ff9431',3+.54*Math.sin(t*2)));
    disk.color.set('#142135').lerp(swatch('#551622'),fury);
    backdrop.material.color.set('#ffffff').lerp(swatch('#ffad8b'),fury).multiplyScalar(1.58);
    flicker.material.opacity=.8+.13*Math.sin(t*1.6);
    flags.forEach((f,i)=>{f.rotation.z=.18+.12*Math.sin(t*2+i);f.rotation.x=.13*Math.cos(3*t+i);});
    for(const [i,{m,x}] of banks.entries())m.position.x=x+Math.sin(i+t*.087)*4.5;
    fragments.forEach(({rock,y},i)=>{rock.rotation.set(t*.13+i,i*.6+t*.27,i);rock.position.y=y+Math.sin(i+t*.7)*.52;});
    dust.forEach(([x,y,z,s],i)=>{
      o.position.set((x+t*(.8+s))%31-15.5,(y+t*(.47+s))%11,-15+z);
      o.rotation.set(.63,-1.34,.24+t*.67+i);o.scale.setScalar(.45+.8*s);o.updateMatrix();motes.setMatrixAt(i,o.matrix);
    });
    motes.instanceMatrix.needsUpdate=true;
  };
}
