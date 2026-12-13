import * as T from 'three';

const TAU=Math.PI*2;

// Broken gilt inlay. This is a plane behind the silhouette, so the crown,
// the palms and the suspended peaks occlude it from the player's own view.
function aureole(paint){
  return paint(1536,(g,s)=>{
    g.translate(s/2,s/2);
    const gold='#ffda8c';
    const arc=(r,w,start=0,end=TAU,ink=gold)=>{
      g.strokeStyle=ink;g.lineWidth=w;
      g.beginPath();g.arc(0,0,r,start,end);g.stroke();
    };
    // Gaps in the leaf let the dark sky show through between flares.
    for(let i=0;i<18;i++){
      const a=i*TAU/18;
      arc(546,i%3?1.6:3,a+.018,a+.318,i%3?'#edbe7eaa':'#ffe8af');
      if(i%3===1)arc(553,1.4,a-.042,a+.206);
    }
    const diamond=(y,w,h)=>{
      g.beginPath();g.moveTo(-w,y);g.lineTo(0,y-h);g.lineTo(w,y);g.lineTo(0,y+h);g.closePath();g.fill();
    };
    g.fillStyle=gold;
    for(let i=0;i<96;i++){
      g.rotate(TAU/96);
      if(i%12===0){diamond(547,5,35);diamond(595,2,7);}
      else if(i%3)diamond(546,1.25,3+(i%4)*2);
    }
  });
}

// A single indexed batch of coloured blocks, outside the walkable rim.
// Distant forms share the sky colour, near forms keep dark individual facets.
function buildPeaks(){
  let seed=94103;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const blocks=[];
  const block=(x,y,z,w,h,d,c,rot=0,gain=1,tilt=0)=>blocks.push({x,y,z,w,h,d,c,rot,gain,tilt});
  const ink='#0e2534',jade='#153844',leaf='#125155',tile='#103141',beam='#642f21',lit='#ffb552';
  function pine(x,y,z,s,sign){
    block(x,y+1.1*s,z,.27*s,2.45*s,.31*s,ink,0,1,sign*.29);
    for(let i=0;i<4;i++){
      const k=i%2?1:-1,dx=(k*(.8-i*.12)-.36)*sign*s;
      const h=y+s*(1.25+i*.44);
      block(x+dx*.55,h,z,.18*s,.18*s,(1.3-i*.16)*s,ink,1.31);
      block(x+dx,h+.22*s,z,(2.14-i*.23)*s,.46*s,1.58*s,leaf,i*.41,.89);
      block(x+dx+.17*s,h+.51*s,z,(1.69-i*.19)*s,.3*s,1.17*s,jade,i*.41,1.32);
    }
  }
  function pagoda(x,y,z,k,count){
    block(x,y+.4*k,z,7.9*k,.92*k,7.9*k,tile);
    let base=y+.8*k;
    for(let n=0;n<count;n++){
      const s=k*(1-.077*n);
      block(x,base+1.27*s,z,4.64*s,2.54*s,4.64*s,beam);
      for(const face of [-1,1])for(let i=-2;i<=2;i++){
        block(x+i*1.03*s,base+1.44*s,z+face*2.34*s,.63*s,1.17*s,.12*s,lit,0,1.47);
        block(x+face*2.33*s,base+1.44*s,z+i*1.03*s,.12*s,1.17*s,.63*s,lit,0,1.2);
      }
      block(x,base+2.29*s,z,6.95*s,.32*s,6.95*s,lit,0,.76);
      for(let j=0;j<5;j++){
        const radius=(8.97-j*1.54)*s;
        block(x,base+(2.57+j*.34)*s,z,radius,.41*s,radius,tile,0,1.35-j*.07);
      }
      for(const i of [-1,1])for(const j of [-1,1]){
        block(x+i*4.16*s,base+2.92*s,z+j*4.16*s,1.26*s,.4*s,1.26*s,tile);
        block(x+i*4.63*s,base+3.29*s,z+j*4.63*s,.52*s,.46*s,.52*s,lit);
        block(x+i*3.54*s,base+1.98*s,z+j*3.54*s,.3*s,.74*s,.3*s,lit,0,2);
      }
      base+=3.76*s;
    }
    block(x,base+1.14*k,z,.27*k,3.33*k,.27*k,lit);
    for(let i=0;i<3;i++)block(x,base+(.38+i*.68)*k,z,(1.42-i*.38)*k,.22*k,(1.42-i*.38)*k,tile);
  }
  function ridge(x,top,z,r,depth,tint,segments){
    const rot=rand()*.63,high=top>31;
    const profile=top>31?2.48:.76;
    for(let i=0;i<segments;i++){
      const angle=i*2.4,offset=Math.sqrt(i/segments);
      const w=(.18+.36*rand())*r;
      const h=depth*(1-.65*offset*offset)*(.79+.42*rand());
      const px=x+Math.sin(angle)*r*offset,pz=z+Math.cos(angle)*r*offset;
      const py=top-(.16+profile*rand())*offset*r;
      if(high&&i%2===0){
        block(px-w*.08,py+.18*w,pz,.72*w,.56*w,.83*w,tint,rot,1.1);
        block(px-w*.19,py+.58*w,pz,.38*w,.36*w,.54*w,tint,rot,.83);
      }
      block(px,py-h*.5,pz,w,h,w*1.17,tint,rot,.67+rand()*.66);
      if(i%3===0)block(px,py,pz,w*1.04,.24+r*.034,w*1.19,'#5d918b',rot,.52+rand()*.47);
    }
  }
  for(let i=0;i<57;i++){
    const a=i*TAU/57,dist=151+79*rand(),width=7+rand()*13;
    const reveal=Math.min(1,Math.abs(Math.sin(a))*2.04);
    const h=(.025+.15*rand()+.056*Math.sin(a*6)**2)*dist*reveal;
    ridge(Math.sin(a)*dist,h,-Math.cos(a)*dist,width,h+85,rand()>.5?'#506880':'#617b90',18);
  }
  const falls=[];
  for(const [x,y,z,r,depth,spire] of [
    [-59,16,-69,12,36,3],[83,23,-104,7.8,41,2],[105,37,-115,10.6,69,0],
    [-108,33,-107,9.4,62,0],[-58,27,-142,6,46,2],[63,12,-96,9,55,0],
    [-44,6,-52,6.5,21,0],[45,9,-47,9,22,0],[98,22,-72,7,31,3],
    [-54,9,-22,8,29,2],[57,8,-35,11,31,0],[-43,24,34,11,38,3],
    [58,14,33,9,42,2],[-19,12,72,7,42,0],[19,16,68,11,34,4],
  ]){
    const remote=z<-95;
    const cliff=remote?'#39546b':z<-60?'#243d52':'#122b3c';
    ridge(x,y,z,r,depth,cliff,46);
    // Projecting shelves, broken ledges and wind-pruned pines introduce
    // familiar scale at the feet of the distant buildings.
    for(let k=0;k<13;k++){
      const side=k%2?1:-1,u=rand();
      const px=x+side*r*(.48+u*.75),pz=z+(.25+rand()*.72)*r;
      const py=y-r*(.34+u*.63+rand()*.39);
      const span=(.20+rand()*.27)*r;
      block(px,py-r*.49,pz,span,r*.98,span,cliff,0,.86+rand()*.58);
      block(px,py,pz,span*1.15,.38,span*1.1,remote?'#526f7c':'#376264');
      if(k%3===0)pine(px,py+.14,pz,.061*r+rand()*.54,side);
    }
    if(spire){
      block(x,y-.58*r,z,1.04*r,r*1.13,1.12*r,cliff);
      pagoda(x,y,z,r*(remote?.081:.094),spire);
    }
    for(const side of [-1,1]){
      const px=x+side*r*.75,pz=z+r*.54;
      block(px,y-r*.455,pz,r*.32,r*.64,r*.39,cliff);
      pine(px,y-r*.135,pz,r*.117,side);
    }
    for(let j=0;j<12;j++){
      const px=x-.43*r+.17*j,pz=z+r*1.12+.19*rand();
      const length=r*(1.88+rand()*.9);
      block(px,y-.44*r-length*.5,pz,.09+rand()*.15,length,.12,'#a2c5d4',0,.43+rand()*.53);
      falls.push({x:px,y:y-.44*r,z:pz+.13,length});
    }
  }
  const cube=new T.BoxGeometry(),face=cube.getAttribute('normal'),rgb=[];
  for(let j=0;j<face.count;j++){
    const light=.76+.31*face.getY(j)-.16*face.getX(j);
    rgb.push(light,light,light);
  }
  cube.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.InstancedMesh(cube,new T.MeshBasicMaterial({vertexColors:true}),blocks.length);
  mesh.name='云外山门 · 悬峰与楼阁';mesh.frustumCulled=false;
  const obj=new T.Object3D(),tint=new T.Color();
  blocks.forEach(({x,y,z,w,h,d,c,rot,gain,tilt},i)=>{
    obj.position.set(x,y,z);obj.rotation.set(0,rot,tilt);obj.scale.set(w,h,d);obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,tint.set(c).multiplyScalar(gain));
  });
  return {mesh,falls};
}

function cloudBrush(paint){
  return paint(512,(g,s)=>{
    g.translate(s/2,s/2);
    for(let i=0;i<362;i++){
      const x=Math.sin(17.21*i)*186,y=Math.sin(i*5.12)*41+Math.sin(x*.03)*27+28*Math.sin(x*.047+i*.12);
      const r=6+40*Math.sin(7.1*i)**4;
      const light=g.createRadialGradient(x,y,0,x,y,r);
      light.addColorStop(0,'#ffffff33');light.addColorStop(.68,'#eceede0d');light.addColorStop(1,'#dddddd00');
      g.fillStyle=light;g.fillRect(x-r,y-r,2*r,2*r);
    }
  });
}

export function createIslandHorizon(scene,root,paint){
  const {mesh,falls}=buildPeaks();
  const sky=scene.children.find(node=>node.material?.userData?.effectFamily==='island-sky')?.material;
  const disk=aureole(paint),cloud=cloudBrush(paint);
  const seal=new T.Mesh(new T.PlaneGeometry(110,110),new T.MeshBasicMaterial({
    map:disk,color:new T.Color(1.23,.84,.53),side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,
  }));
  seal.name='法相背光 · 八卦金轮';seal.position.set(0,25,-81);
  seal.renderOrder=0;
  const wind=new T.Group();wind.name='悬瀑与云气';
  const banks=[];
  if(cloud){
    for(let i=0;i<26;i++){
      const angle=TAU*i/26,dist=54+51*Math.sin(i*.69)**2;
      const node=new T.Sprite(new T.SpriteMaterial({map:cloud,color:i%3?'#96afc7':'#c5d4dc',
        transparent:true,opacity:.66,depthWrite:false}));
      node.scale.set(73+(i%3)*16,18+(i%4)*6,1);
      node.renderOrder=0;
      banks.push({node,x:Math.sin(angle)*dist,y:(i%7)*2.55+1.9,z:-Math.cos(angle)*dist});
      wind.add(node);
    }
  }
  const breath=[];
  if(cloud)for(let i=0;i<8;i++){
    const node=new T.Sprite(new T.SpriteMaterial({map:cloud,color:i<4?'#93b9cf':'#78a6b2',
      transparent:true,depthWrite:false,opacity:i<4?.62:.35}));
    node.scale.set(45+i%3*9,18+i%3*4,1);
    node.renderOrder=2;
    wind.add(node);breath.push(node);
  }
  const flecks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(1.35,2.14,1.95),
    transparent:true,depthWrite:false,opacity:.54,blending:T.AdditiveBlending}),falls.length+94);
  flecks.frustumCulled=false;flecks.name='飞瀑流光';
  const tmp=new T.Object3D();
  root.add(mesh,seal,wind,flecks);
  function draw(t,state,reduced,flash){
    const power=state?.phase==='windup'?state.progress:0;
    const present=state?(state.phase==='forming'?state.progress:state.phase==='dying'?1-state.progress:1):0;
    const slow=reduced?0:t;
    if(sky){
      sky.uniforms.time.value=slow;
      sky.uniforms.phase.value=power;
      sky.uniforms.progress??={value:0};
      sky.uniforms.progress.value=flash*(reduced?.17:1);
    }
    mesh.visible=wind.visible=flecks.visible=true;
    seal.visible=!!disk;
    seal.rotation.z=slow*.028;
    seal.scale.setScalar(.90+present*.10+(reduced?0:power*.022));
    seal.material.opacity=.09+present*.58+(reduced?0:.12*power);
    const hit=reduced?0:state?.flash||0;
    const shock=4*hit*(1-hit);
    breath.forEach((node,i)=>{
      const side=i%2?1:-1;
      node.position.set(side*(6+5*(i%4)+shock*11+Math.sin(slow*.18+i*7)*6),
        3.4+i*1.9+.7*Math.cos(i+slow*.41)+power*2+shock*2.4,-34-(i%4)*3.25);
      node.material.opacity=(i<4?.48:.28)*(1.+flash*.24);
    });
    banks.forEach(({node,x,y,z},i)=>{
      node.position.set(x+7*Math.sin(i+slow*.055),y+.53*Math.sin(slow*.24+i),z);
    });
    for(let i=0;i<flecks.count;i++){
      const drop=falls[i],a=i*2.4;
      if(drop){
        const f=(slow*(.39+.092*Math.sin(a))+i*.378)%1;
        tmp.position.set(drop.x,drop.y-f*drop.length,drop.z);
        tmp.rotation.set(0,0,0);tmp.scale.set(.103,.46+1.47*Math.sin(f*Math.PI),.092);
      }else{
        const f=(slow*.064+i*.617)%1,r=21+20*Math.cos(i)**2;
        tmp.position.set(Math.sin(a)*r+1.4*Math.sin(slow*.44+a),f*24-1,Math.cos(a)*r);
        tmp.rotation.set(.25,slow*.81+i,.54);
        tmp.scale.setScalar((.053+.071*Math.sin(i*3.11)**2)*Math.sin(Math.PI*f));
      }
      tmp.updateMatrix();flecks.setMatrixAt(i,tmp.matrix);
    }
    flecks.instanceMatrix.needsUpdate=true;
  }
  function dispose(){
    for(const {node} of banks)node.material.dispose();
    for(const node of breath)node.material.dispose();
    disk?.dispose();cloud?.dispose();
  }
  return {draw,dispose};
}

