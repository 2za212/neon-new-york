import * as T from 'three';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const rockMat=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.87,...opts});
const unlit=color=>new T.MeshBasicMaterial({color});
const cube=new T.BoxGeometry();
const clamp=T.MathUtils.clamp;
const fullTurn=2*Math.PI;
const trialSections=[[-78,1.5,6],[-74,5.4,8],[-70,7,10],[-64,12.4,13],[-58,12.7,13],
  [-53,9.2,14],[-44,10.5,18],[-33,11,17],[-23,8.8,13],[-18,6.7,11],[-14,6.7,10],
  [-11,9,12],[-6,13.4,16],[1,15,19],[8,13.4,16],[14,9,12],[19,3,7]];
const torchSections=[[-16,2.5,7],[-12,8.4,10],[-6,11.7,12],[2,12.5,15],[8,10.4,13],[13,5,9]];

function place(parent,geometry,material,x,y,z){
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function box(parent,material,x,y,z,w,h,d){
  const mesh=place(parent,cube,material,x,y,z);mesh.scale.set(w,h,d);return mesh;
}
function volume(x,y,z,w,h,d){
  return new T.Box3(new T.Vector3(x-w/2,y-h/2,z-d/2),new T.Vector3(x+w/2,y+h/2,z+d/2));
}
function surface(vertices,colors){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
function tri(vertices,colors,a,b,c,color){
  vertices.push(...a,...b,...c);
  for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
}
function profile(points,z){
  const end=points.length-1;
  if(z<=points[0][0])return points[0].slice(1);
  if(z>=points[end][0])return points[end].slice(1);
  const i=points.findIndex(row=>row[0]>=z),a=points[i-1],b=points[i],t=(z-a[0])/(b[0]-a[0]);
  return [T.MathUtils.lerp(a[1],b[1],t),T.MathUtils.lerp(a[2],b[2],t)];
}

function addWallStrata(scene,rows){
  const xs=[],transform=new T.Object3D(),tint=new T.Color();
  for(let r=1;r<rows.length-1;r+=3){
    const ring=rows[r],z=ring[0][2],w=ring[0][0],h=ring[(ring.length-1)/2][1];
    for(const sign of [-1,1]){
      const phase=r*.71+sign*2;
      // Each wall foot stays outside the movement envelope. Farther up the
      // wall larger slabs overhang at varied angles and break its silhouette.
      xs.push([sign*(w+1.7),.76,z,2.1,1.14,2.8,phase]);
      xs.push([sign*(w+1.55),h*(.38+.085*Math.cos(phase)),z-1,3.6,1.6,4.3,phase+.53]);
      if(r%2)xs.push([sign*w*.54,h*.88,z+.72,2.45,2.8,3.27,phase+1.13]);
    }
  }
  const mesh=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),rockMat('white',{flatShading:true}),xs.length);
  xs.forEach(([x,y,z,w,h,d,a],i)=>{
    transform.position.set(x,y,z);transform.scale.set(w,h,d);
    transform.rotation.set(.12*Math.sin(a),a*.37,.21*Math.cos(a));transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,tint.set('#798586').multiplyScalar(.82+.13*Math.sin(a*2.1)));
  });
  mesh.name='错层岩肩';scene.add(mesh);
}

// A continuous arch with broad, faceted strata. The wall flares out above
// shoulder height, then curves back into a vaulted ceiling.
function carveVault(scene,sections,lava){
  const start=sections[0][0],end=sections.at(-1)[0],rows=[],v=[],c=[],colliders=[];
  const shades=['#68767a','#707b7d','#637279','#6a787f','#7d8888','#748083'].map(x=>new T.Color(x));
  const floorA=new T.Color('#667477'),floorB=new T.Color('#85918d'),tint=new T.Color();
  const sides=22,rowCount=Math.ceil((end-start)/1.8);
  let sliceZ=Array.from({length:rowCount+1},(_,r)=>start+(end-start)*r/rowCount);
  if(lava)sliceZ=[...new Set([...sliceZ,-53,-23])].sort((a,b)=>a-b);
  function width(xz){return profile(sections,xz)[0];}
  for(let r=0;r<sliceZ.length;r++){
    const z=sliceZ[r],[w,h]=profile(sections,z),ring=[];
    for(let k=0;k<=sides;k++){
      const a=Math.PI*k/sides,up=Math.sin(a);
      const ripple=up*(.53*Math.sin(z*.31+k*.79)+.59*Math.sin(z*.17-k*.89));
      ring.push([(w+ripple)*Math.cos(a)*(1+.16*up),(h+ripple)*up-.23,z]);
    }
    rows.push(ring);
    if(r===0)continue;
    const back=rows[r-1],nearZ=back[0][2],m=(z+nearZ)/2,half=width(m);
    for(let k=0;k<sides;k++){
      const band=Math.floor(k*.84+Math.sin(m*.175+k*.77)*1.5+12)%shades.length;
      tint.copy(shades[band]).multiplyScalar(.93+.065*Math.sin(r*.71+k*.18));
      tri(v,c,back[k],ring[k],ring[k+1],tint);tri(v,c,back[k],ring[k+1],back[k+1],tint);
    }
    for(const sign of [-1,1]){
      const b=volume(sign*(half+1.3),2,m,2.6,5,z-nearZ+.02);colliders.push(b);
      const arch=volume(sign*(half*.87+2.3),profile(sections,m)[1]*.88,m,4.6,2.5,z-nearZ+.02);
      colliders.push(arch);
    }
    if(lava&&m>-53&&m<-23)continue;
    const farW=width(nearZ),nearW=width(z);
    for(let k=0;k<10;k++){
      const t=-1+k*.2,T2=t+.2;
      tint.copy(floorA).lerp(floorB,.21+.15*Math.sin(r*.42+k*.92)+.12*Math.cos(k*.64-r*.24));
      tri(v,c,[t*farW,0,nearZ],[T2*nearW,0,z],[T2*farW,0,nearZ],tint);
      tri(v,c,[t*farW,0,nearZ],[t*nearW,0,z],[T2*nearW,0,z],tint);
    }
  }
  for(const row of [rows[0],rows.at(-1)]){
    for(let k=0;k<sides;k++)tri(v,c,[0,-.25,row[0][2]],row[k],row[k+1],shades[2]);
    colliders.push(volume(0,5,row[0][2],width(row[0][2])*2,12,.4));
  }
  const shell=place(scene,surface(v,c),rockMat('white',{vertexColors:true,side:T.DoubleSide}),0,0,0);
  shell.name='弧顶层岩';
  addWallStrata(scene,rows);
  const isInside=(x,z,r=0)=>z-r>start&&z+r<end&&Math.abs(x)+r<width(z);
  return {colliders,width,isInside,bounds:{minX:-16,maxX:16,minZ:start,maxZ:end}};
}

function setLighting(scene,bg,density,keyColor,ambient=1.24){
  scene.background=new T.Color(bg);scene.fog=new T.FogExp2(bg,density);
  scene.add(new T.HemisphereLight('#d3dddd','#9a8980',ambient));
  const sun=new T.DirectionalLight(keyColor,1.5);sun.position.set(-10,18,9);scene.add(sun);
}
function lamp(scene,x,y,z,color,power,range){
  const l=new T.PointLight(color,power,range,2);l.position.set(x,y,z);scene.add(l);return l;
}

function platformGeometry(w,d){
  const hw=w/2,hd=d/2,r=.21;
  const profile=[[-hw+r,-hd],[hw-r,-hd],[hw,-hd+r],[hw,hd-r],[hw-r,hd],[-hw+r,hd],[-hw,hd-r],[-hw,-hd+r]];
  const verts=[],colors=[],slate=new T.Color('#626973'),lip=new T.Color('#a0a49a'),top=new T.Color('#8f9994');
  const levels=[[-2.8,.72],[-.6,.93],[-.13,1],[0,.96]];
  const point=(i,j)=>[profile[i][0]*levels[j][1],levels[j][0],profile[i][1]*levels[j][1]];
  for(let i=0;i<8;i++){
    const next=(i+1)%8;
    tri(verts,colors,[0,0,0],point(next,3),point(i,3),top);
    for(let j=0;j<3;j++){
      const tint=j===2?lip:slate;
      tri(verts,colors,point(i,j),point(next,j+1),point(next,j),tint);
      tri(verts,colors,point(i,j),point(i,j+1),point(next,j+1),tint);
    }
  }
  return surface(verts,colors);
}

function addLava(scene){
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec3 wp; void main(){vec4 p=modelMatrix*vec4(position,1.);
      wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec3 wp;uniform float time;
      vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.55);}
      void main(){
        vec2 p=wp.xz*.84+vec2(time*.038,-time*.063);
        p+=.16*vec2(sin(p.y*1.77+time*.24),sin(p.x*1.21+time*.22));
        vec2 id=floor(p),f=fract(p);float d1=5.,d2=6.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 ij=vec2(float(i),float(j)),q=ij+.13+.74*hash(id+ij)-f;
          float d=dot(q,q);if(d<d1){d2=d1;d1=d;}else{d2=min(d,d2);}
        }
        float vein=exp(-12.*(sqrt(d2)-sqrt(d1)));
        float current=.5+.5*sin(p.x*.8+p.y*.7+sin(p.y*.38)-time*.4);
        vec3 col=mix(vec3(.24,.036,.016),vec3(.70,.13,.027),current*.67);
        col=mix(col,vec3(1.,.56,.095),vein*.86);gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,side:T.DoubleSide,
  });
  const mesh=place(scene,new T.PlaneGeometry(24,30),material,0,CAVE_LAYOUT.trial.lavaY,-38);
  mesh.rotation.x=-Math.PI/2;mesh.name='熔岩与浮壳';return material.uniforms.time;
}

function cutChasm(scene,rock){
  const l=CAVE_LAYOUT.trial,start=l.lavaStart.z,end=l.lavaEnd.z,bottom=l.lavaY;
  const rim=[],colliders=rock.colliders;
  const nearW=rock.width(start),farW=rock.width(end);
  const steps=12;
  for(let i=0;i<steps;i++)rim.push([T.MathUtils.lerp(-nearW,nearW,i/steps),start]);
  for(let i=0;i<steps;i++){const z=T.MathUtils.lerp(start,end,i/steps);rim.push([rock.width(z),z]);}
  for(let i=0;i<steps;i++)rim.push([T.MathUtils.lerp(farW,-farW,i/steps),end]);
  for(let i=0;i<steps;i++){const z=T.MathUtils.lerp(end,start,i/steps);rim.push([-rock.width(z),z]);}
  const verts=[],colors=[],hues=['#798385','#505b62','#666d72','#373f47','#58585a','#62463b','#874a34'];
  const rings=[0,-.56,-2.1,-4.4,-6.8,-9.7,-12,bottom-.3].map((y,k)=>
    rim.map(([x,z],i)=>{
      const depth=y/bottom,overhang=.65*Math.sin(k*1.43+i*.85)*Math.min(1,Math.abs(y));
      const sx=x*(1-depth*.19)+overhang*Math.sign(x);
      const sz=-38+(z+38)*(1-depth*.035)+overhang*.46;
      return [sx,y+(k>1?.50*Math.sin(i*.38+k*.72):0),sz];
    }));
  const tint=new T.Color();
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<rim.length;i++){
    const n=(i+1)%rim.length;
    tint.set(hues[k]).multiplyScalar(.88+.12*Math.sin(i*.68+k));
    tri(verts,colors,rings[k][i],rings[k+1][i],rings[k+1][n],tint);
    tri(verts,colors,rings[k][i],rings[k+1][n],rings[k][n],tint);
  }
  const walls=place(scene,surface(verts,colors),rockMat('white',{vertexColors:true,side:T.DoubleSide}),0,0,0);
  walls.name='深崖断层';
  for(const [z,w,sign] of [[start,nearW,1],[end,farW,-1]]){
    colliders.push(volume(0,bottom/2,z+sign*.7,2*w,-bottom,1.4));
  }
  for(const sign of [-1,1])for(let i=0;i<steps;i++){
    const z=T.MathUtils.lerp(start,end,(i+.5)/steps),w=rock.width(z);
    colliders.push(volume(sign*(w+.95),bottom/2,z,1.8,-bottom,(start-end)/steps+.03));
  }
  lamp(scene,-3,bottom+2,-35,'#ff844b',270,24);
  lamp(scene,4,bottom+2,-45,'#ff9860',210,23);
}

function stoneGate(scene,colliders){
  const z=CAVE_LAYOUT.trial.stoneGate.z;
  const stone=rockMat('#324960'),dark=rockMat('#162138'),edge=rockMat('#ae885c');
  const jade=unlit('#5df5ed'),gold=unlit('#ffbb64');
  for(const side of [-1,1]){
    box(scene,jade,3.39*side,2.78,z+.827,.085,5.1,.095);
    for(let i=0;i<4;i++){
      const x=side*(3.97+i*.83),y=5.23-i*.49;
      box(scene,dark,x,y,z+1.17,.86,.43,.44);
      box(scene,gold,x,y+.12,z+1.41,.87,.07,.08);
      box(scene,jade,x,y-.41,z+1.31,.105,.49,.09);
    }
    for(let i=0;i<10;i++){
      const x=side*(2.32+.66*Math.sin(i*.54)),pz=z+1.42+i*2.5;
      box(scene,stone,x,.017,pz,.12,.027,1.98);
      box(scene,i%3?jade:gold,x,.042,pz,.052,.026,i%3?.61:1.41);
      box(scene,gold,x+side*.18,.035,pz-.6,.29,.032,.07);
    }
    lamp(scene,side*3.45,2.57,z+2.1,'#27dce7',74,8.5);
    lamp(scene,side*5.8,2.9,-1.4,'#da7b41',115,11);
  }
  lamp(scene,0,4,10,'#7dceff',98,12);
  for(const r of [2.65,2.84,3.62]){
   const ring=place(scene,new T.RingGeometry(r,r+.035,64),r===2.84?gold:jade,0,.066,1);
   ring.rotation.x=-Math.PI/2;
  }
  // The flanks fill the rock passage. Only the centre slab retracts.
  for(const sign of [-1,1]){
    for(const [i,[w,h]] of [[3.9,6.5],[3.6,4.9],[3.3,3.4]].entries()){
      box(scene,i===1?stone:dark,sign*(3.2+w/2),h/2,z+i*.47-.48,w,h,1.34);
    }
    colliders.push(volume(sign*5.2,3.5,z,4,7,2.3));
    box(scene,edge,sign*3.27,2.75,z+.64,.21,5.5,.24);
  }
  box(scene,dark,0,6.0,z,8.1,1.5,1.78);box(scene,edge,0,6.65,z+.30,8.5,.31,1.45);
  colliders.push(volume(0,6,z,8.1,1.5,1.8));
  const slab=new T.Group();slab.position.z=z;slab.name='缓升石门';scene.add(slab);
  box(slab,stone,0,2.78,0,6.42,5.58,1.09);
  for(const x of [-2.8,-1.6,1.6,2.8])box(slab,dark,x,2.8,.57,.07,4.7,.07);
  for(const y of [.53,2.78,5.03])box(slab,edge,0,y,.57,5.76,.105,.09);
  const relief=box(slab,edge,0,2.78,.62,1.12,1.12,.15);relief.rotation.z=Math.PI/4;
  const seal=box(slab,dark,0,2.78,.74,.78,.78,.12);seal.rotation.z=Math.PI/4;
  for(const r of [1.09,1.32,1.64])place(slab,new T.RingGeometry(r,r+(r===1.32?.075:.029),48),r===1.32?gold:jade,0,2.78,.852);
  for(let j=0;j<12;j++){
   const a=j*fullTurn/12;
   box(slab,gold,1.49*Math.cos(a),2.78+1.49*Math.sin(a),.88,.21,.063,.06).rotation.z=a;
  }
  box(slab,jade,0,2.78,.88,.5,.5,.11).rotation.z=Math.PI*.25;
  const block=volume(0,2.79,z,6.43,5.58,1.18);colliders.push(block);
  let target=0,step=0;
  return {set(open){target=open?1:0;},update(dt){
    step=T.MathUtils.clamp(step+Math.sign(target-step)*Math.min(Math.abs(target-step),dt*.32),0,1);
    slab.position.y=step*step*(3-2*step)*5.7;
    block.min.y=slab.position.y;block.max.y=slab.position.y+5.58;
  },blocked(x,pz,r){return Math.abs(pz-z)<.58+r&&Math.abs(x)<3.22+r&&block.min.y<1.78;}};
}

function fogDoor(scene,z){
  const arch=rockMat('#717e83'),silk=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0},power:{value:0}},
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform float time,power;
    float hash(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
    void main(){
      vec2 p=st*vec2(4.4,2.8)+vec2(time*.12,-time*.17);
      float n=.56*noise(p+vec2(noise(p*.76),0.))+.29*noise(2.1*p+7.)+.15*noise(4.13*p+18.);
      float profile=pow(abs(st.x*2.-1.),3.)+pow(st.y,2.7);
      float rim=(1.-smoothstep(.53,1.,profile))*smoothstep(0.,.16,st.y);
      vec3 c=mix(vec3(.16,.22,.24),vec3(.54,.65,.64),power*.75+n*.20);
      gl_FragColor=vec4(c,(.16+.60*smoothstep(.20,.78,n))*rim);
      #include <colorspace_fragment>
    }`,
  });
  for(const sign of [-1,1]){
    const pier=box(scene,arch,sign*3.8,2.5,z,.85,5,1.2);pier.rotation.z=sign*-.10;
    const shoulder=box(scene,arch,sign*2.5,5.1,z,3,.82,1.2);shoulder.rotation.z=sign*-.3;
  }
  box(scene,arch,0,5.5,z,2.5,.68,1.3);
  place(scene,new T.PlaneGeometry(8,5.8),silk,0,2.8,z);return silk.uniforms;
}

function createTrial(scene,helpers){
  const layout=CAVE_LAYOUT.trial,rock=carveVault(scene,trialSections,true),colliders=rock.colliders;
  setLighting(scene,'#263951',.022,'#a0c2dc',.96);
  helpers.addShaft(scene,[-7,16,1],[-3,-.4,4],6.1,'#e3e7da',.12);
  helpers.addShaft(scene,[8,13,-65],[2,-.4,-61],5.2,'#eae3ce',.10);
  lamp(scene,1,6,-11,'#dac6ac',85,17);lamp(scene,0,3,-38,'#ff9359',110,24);
  const stone=stoneGate(scene,colliders),mist=fogDoor(scene,layout.shoreFog.z),time=addLava(scene);
  cutChasm(scene,rock);
  const material=rockMat('white',{vertexColors:true,side:T.DoubleSide}),pads=[];
  const roots=layout.casterLedges.map(p=>({...p,x:p.x+Math.sign(p.x)*3.35,y:p.y-.12,w:4.5,d:p.d*.83}));
  for(const [i,p] of [...layout.platforms,...layout.casterLedges,...roots].entries()){
    const mesh=place(scene,platformGeometry(p.w,p.d),material,p.x,p.y,p.z);
    mesh.name=i<layout.platforms.length?(p.lift?'升降石板':'固定石板'):'侧岸法台';
    const b=volume(p.x,p.y-1.3,p.z,p.w,2.6,p.d);
    colliders.push(b);pads.push({p,mesh,b,phase:i*1.43});
  }
  // The retaining faces coincide with the nominal jumping edges.
  const bank=rockMat('#687674');
  for(const [z,sign] of [[-23,1],[-53,-1]]){
    box(scene,bank,0,-1.4,z+sign*.6,rock.width(z)*2,2.8,1.2);
    box(scene,bank,0,-.14,z+sign*.45,rock.width(z)*2,.28,.9);
  }
  let clock=0,shoreOpen=false;
  function covered(x,z){return pads.find(({b})=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z);}
  const inRiver=z=>z<-23&&z>-53;
  function ground(x,z,limit=Infinity){
    if(!inRiver(z))return 0;
    const slab=covered(x,z);return slab&&slab.b.max.y<=limit+.001?slab.b.max.y:layout.lavaY-2.1;
  }
  function updateMemoryCave(dt){
    clock+=dt;time.value=clock;mist.time.value=clock;stone.update(dt);
    for(const {p,b,mesh,phase} of pads){
      if(!p.lift)continue;
      mesh.position.y=p.y+Math.sin(clock*1.15+phase)*p.lift;
      b.max.y=mesh.position.y;b.min.y=b.max.y-2.6;
    }
  }
  updateMemoryCave(0);
  return {ground,colliders,bounds:rock.bounds,updateMemoryCave,
    isPlayable:(x,z,r=0)=>rock.isInside(x,z,r)&&!stone.blocked(x,z,r)&&(shoreOpen||z>-69.8+r),
    isLava:(x,z)=>inRiver(z)&&!covered(x,z),
    setStoneGateOpen:stone.set,setShoreGateOpen(open){shoreOpen=Boolean(open);mist.power.value=shoreOpen?1:0;},
  };
}

function createTorchHall(scene,helpers){
  const rock=carveVault(scene,torchSections,false),ground=()=>0;
  setLighting(scene,'#413357',.025,'#edbd90',1);
  helpers.addShaft(scene,[-3,13,-5],[-5,-.4,0],5.4,'#ddedee',.11);
  const chamber=helpers.addFireChamber(scene,{ground,colliders:rock.colliders});
  return {ground,colliders:rock.colliders,bounds:rock.bounds,
    setLitTorches:chamber.setLitTorches,updateMemoryCave:chamber.update,
    isPlayable:(x,z,r=0)=>rock.isInside(x,z,r)&&chamber.obstacles.every(b=>
      x+r<b.min.x||x-r>b.max.x||z+r<b.min.z||z-r>b.max.z)};
}

function rimRadius(a,seed){
  return .94+.029*Math.sin(3*a+seed)+.034*Math.sin(5*a+seed*.7)+.016*Math.cos(9*a-seed);
}

function islandGeometry(w,d,depth,seed,segments){
  const v=[],colors=[],rings=[],tint=new T.Color();
  const shape=[[0,1],[-.045,1.015],[-.28,.92],[-.57,.68],[-.80,.47],[-1,.11]];
  for(const [h,scale] of shape){
    const ring=[];
    for(let i=0;i<segments;i++){
      const a=i/segments*fullTurn,r=rimRadius(a,seed)*scale;
      const cut=h<-.1?.075*Math.cos(a*5+h+seed):0;
      ring.push([Math.cos(a)*w*.5*r+Math.sin(seed+h)*h*w*.10,
        depth*(h+cut),Math.sin(a)*d*.5*r+h*d*.095]);
    }
    rings.push(ring);
  }
  const bands=['#b5b5a9','#878d86','#777f83','#59646b','#455360'].map(c=>new T.Color(c));
  const crowns=[.29,.56,.80,1];
  for(let i=0;i<segments;i++){
    const n=(i+1)%segments,pa=rings[0][i],pb=rings[0][n];
    for(let j=0;j<crowns.length;j++){
      const lo=j?crowns[j-1]:0,hi=crowns[j];
      const left=[pa[0]*lo,0,pa[2]*lo],right=[pb[0]*lo,0,pb[2]*lo],
        outerA=[pa[0]*hi,0,pa[2]*hi],outerB=[pb[0]*hi,0,pb[2]*hi];
      tint.set('#98a3a0').multiplyScalar(.89+.06*Math.sin(i*.48+j*.82+seed)+.03*Math.cos(i*1.45-j));
      tri(v,colors,left,outerB,outerA,tint);if(j)tri(v,colors,left,right,outerB,tint);
    }
    for(let j=0;j<shape.length-1;j++){
      tint.copy(bands[j]).multiplyScalar(.9+.11*Math.sin(i*1.34-seed+j));
      tri(v,colors,rings[j][i],rings[j][n],rings[j+1][n],tint);
      tri(v,colors,rings[j][i],rings[j+1][n],rings[j+1][i],tint);
    }
    tri(v,colors,rings.at(-1)[i],rings.at(-1)[n],[0,-depth*1.06,-.09*d],bands.at(-1));
  }
  return surface(v,colors);
}

export function createCavePortal(scene,point,name,color){
  const group=new T.Group();group.name=name;group.position.set(point.x,.025,point.z);scene.add(group);
  const glow=unlit(color),stone=rockMat('#899394'),dark=rockMat('#4e626b');
  function ring(r1,r2,material,raise){
    const plane=place(group,new T.RingGeometry(r1,r2,48),material,0,raise,0);plane.rotation.x=-Math.PI/2;
  }
  ring(2.63,2.96,stone,.012);ring(2.48,2.56,dark,.014);ring(2.40,2.44,glow,.017);
  ring(1.46,1.52,glow,.015);ring(.27,.33,glow,.018);
  for(let i=0;i<12;i++){
    const a=i/12*fullTurn,r=i%3===0?1.75:2.06;
    const ray=box(group,i%3===0?glow:stone,Math.sin(a)*r,.026,Math.cos(a)*r,i%3===0?.12:.07,.03,i%3===0?1.0:.51);
    ray.rotation.y=a;
  }
  return group;
}

function islandFaults(scene,layout){
  const vertices=[],colors=[],tint=new T.Color('#637275');
  for(let i=0;i<19;i++){
    let angle=i*fullTurn/19,scale=.91,width=.14;
    let x=layout.width*.5*Math.cos(angle)*scale,z=layout.depth*.5*Math.sin(angle)*scale;
    const parts=3+i%4;
    for(let j=0;j<parts;j++){
      scale-=.056;angle+=.044*Math.sin(i*4+j*3.1);
      const xx=layout.width*.5*Math.cos(angle)*scale,zz=layout.depth*.5*Math.sin(angle)*scale;
      const len=Math.hypot(xx-x,zz-z),dx=(zz-z)/len,dz=(x-xx)/len;
      const endWidth=j===parts-1?.012:width*.83;
      const a=[x-dx*width,.008,z-dz*width],b=[x+dx*width,.008,z+dz*width],
        c=[xx-dx*endWidth,.008,zz-dz*endWidth],d=[xx+dx*endWidth,.008,zz+dz*endWidth];
      tri(vertices,colors,a,c,d,tint);tri(vertices,colors,a,d,b,tint);x=xx;z=zz;width=endWidth;
    }
  }
  place(scene,surface(vertices,colors),rockMat('white',{vertexColors:true,side:T.DoubleSide}),0,0,0);
}

function createIslandHall(scene){
  const layout=CAVE_LAYOUT.boss;
  setLighting(scene,'#294963',.00174,'#ffdfa8',1.33);
  const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
    void main(){vec3 d=normalize(dir);
      vec2 p=vec2(d.x+.57*d.z,d.y)*vec2(4.4,9.2);
      float n=.60*noise(p)+.27*noise(2.1*p+8.)+.13*noise(4.17*p+2.);
      float height=d.y+.065*d.x+.09*d.z;
      float haze=exp(-abs(height+.10+.065*n)*4.8);
      vec3 col=mix(vec3(.012,.020,.043),vec3(.044,.058,.093),smoothstep(-.6,.6,d.y));
      col+=haze*mix(vec3(.041,.072,.111),vec3(.16,.125,.19),n);
      float ribbon=exp(-abs(height-.14-.14*n)*17.)*(.16+.84*n);
      col+=ribbon*vec3(.101,.105,.155);
      col+=exp(-abs(height+.27+.11*n)*15.)*vec3(.049,.069,.095);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`});
  sky.uniforms.time={value:0};sky.uniforms.phase={value:0};
  sky.userData.effectFamily="island-sky";
  place(scene,new T.SphereGeometry(380,40,20),sky,0,0,0);
  const islandMat=rockMat('white',{vertexColors:true,side:T.DoubleSide});
  const satelliteMat=rockMat('#6a9299',{vertexColors:true,side:T.DoubleSide});
  const main=place(scene,islandGeometry(layout.width,layout.depth,23,0,52),islandMat,0,0,0);
  main.name='浮空主岛';
  islandFaults(scene,layout);
  // Scales are relative to the playable island. Camera-height clusters frame
  // the approach, and a second, lower belt remains visible from the rim.
  const satellites=[[-1.05,.20,.27,19,9,11,.27,-.18],[-.96,-.05,-.73,12,8,19,-.68,.32],
    [-.93,.37,-1.31,25,8,7,.44,-.25],[-.74,.15,-1.30,6,7,13,.55,-.55],
    [.73,.25,-1.62,12,8,20,-.34,.59],[.98,.50,-1.31,17,8,9,-.53,-.61],
    [.76,.06,-1.16,12,14,15,.82,.19],[1.13,.32,-.51,21,9,5,.16,.41],
    [1.38,-.20,.20,20,11,18,.59,-.33],[.91,.36,1.02,16,6,22,-.43,.28],
    [-.48,.25,1.25,22,8,9,.19,-.59],[-1.29,-.2,-.43,15,5,16,.49,-.32]];
  const drifting=satellites.map(([px,py,pz,w,d,depth,rx,rz],i)=>{
    const x=px*layout.width*.5,y=py*layout.depth*.5,z=pz*layout.depth*.5;
    const island=place(scene,islandGeometry(w,d,depth,i+2,13+i%6),satelliteMat,x,y,z);
    island.name='虚空碎岛';island.rotation.set(rx,i*1.47,rz);
    if(pz<-.6)island.scale.setScalar(i===6?.46:.25);
    return {island,x,y,rx,rz,phase:i*2.27};
  });
  // One draw call for all smaller detached pieces. Give them different
  // silhouettes and slow angular velocities instead of scattering identical rocks.
  const pieces=[],temp=new T.Object3D(),tint=new T.Color();
  for(const [i,s] of drifting.entries()){
    for(let j=0;j<2+i%3;j++){
      const angle=i*1.07+j*2.17,distance=5+j*2.05;
      pieces.push({x:s.x+Math.cos(angle)*distance,y:s.y-3.3+j*2.1,z:s.island.position.z+Math.sin(angle)*distance,
        sx:.64+(i+j)%3*.53,sy:.8+((i*3+j)%5)*.59,sz:.56+(j%3)*.45,a:angle});
    }
  }
  const fragments=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),rockMat('white',{flatShading:true}),pieces.length);
  fragments.name='悬浮裂片';fragments.instanceMatrix.setUsage(T.DynamicDrawUsage);fragments.frustumCulled=false;
  pieces.forEach((p,i)=>fragments.setColorAt(i,tint.set(i%3===0?'#9c9bac':'#88939e')));
  scene.add(fragments);
  function moveIslands(time){
    for(const {island,x,y,rx,rz,phase} of drifting){
      const a=time*(.17+.021*Math.sin(phase))+phase;
      island.position.setX(x+.56*Math.cos(a*.78));
      island.position.y=y+.74*Math.sin(a);
      island.rotation.x=rx+.038*Math.cos(a*.83);
      island.rotation.z=rz+.061*Math.sin(a*.71);
    }
    pieces.forEach((p,i)=>{
      const a=time*(.19+.017*(i%5))+p.a;
      temp.position.set(p.x+.43*Math.cos(a*.83),p.y+.69*Math.sin(a),p.z+.28*Math.sin(a*.76));
      temp.rotation.set(.52*p.a+.16*time,(i%2?1:-1)*time*.09+p.a,a*.34);
      temp.scale.set(p.sx,p.sy,p.sz);temp.updateMatrix();fragments.setMatrixAt(i,temp.matrix);
    });
    fragments.instanceMatrix.needsUpdate=true;
  }
  moveIslands(0);
  const start=createCavePortal(scene,layout.spawn,'降临阵','#bfdfdc');
  const exit=createCavePortal(scene,layout.exit,'归途阵','#f4d6a4');exit.visible=false;
  const dust=new Float32Array(42*3),sprite=new T.BufferGeometry();
  sprite.setAttribute('position',new T.BufferAttribute(dust,3).setUsage(T.DynamicDrawUsage));
  const sparks=new T.Points(sprite,new T.PointsMaterial({color:'#ffe8ba',size:.115,transparent:true,
    opacity:.72,depthWrite:false,blending:T.AdditiveBlending}));
  sparks.frustumCulled=false;exit.add(sparks);
  function inside(x,z,r=0){
    const nx=x/(layout.width*.5-r),nz=z/(layout.depth*.5-r);
    return Math.hypot(nx,nz)<rimRadius(Math.atan2(nz,nx),0)-.012;
  }
  let clock=0;
  return {ground:()=>0,colliders:[],bounds:{minX:-layout.width/2,maxX:layout.width/2,minZ:-layout.depth/2,maxZ:layout.depth/2},
    isPlayable:inside,setExitPortalOpen(open){exit.visible=Boolean(open);},
    updateMemoryCave(dt){
      clock+=dt;moveIslands(clock);start.rotation.y=.028*clock;exit.rotation.y=-.05*clock;
      if(!exit.visible)return;
      for(let i=0;i<dust.length/3;i++){
        const t=(clock*.23+i*.618)%1,a=i*2.40+t*1.72,r=(1.15+i%6*.20)*(1-t*.32);
        dust[i*3]=Math.cos(a)*r;dust[i*3+1]=t*3.6;dust[i*3+2]=Math.sin(a)*r;
      }
      sprite.attributes.position.needsUpdate=true;
    },
  };
}

export function createMemoryChamberWorld(zone,helpers){
  const scene=new T.Scene(),factories={trial:createTrial,torches:createTorchHall,boss:createIslandHall};
  if(!factories[zone])throw new RangeError('Unknown memory cave zone '+zone);
  const world=factories[zone](scene,helpers);
  const point=CAVE_LAYOUT[zone].spawn,spawn=new T.Vector3(point.x,world.ground(point.x,point.z),point.z);
  return {...world,zone,scene,spawn,spawnHeading:Math.PI,spawnFacing:new T.Vector3(0,0,-1),
    cameraColliders:world.colliders,solidsNear:()=>world.colliders};
}
