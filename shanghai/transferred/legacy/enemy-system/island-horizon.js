import * as T from 'three';
import {sealWeather} from './island-seal-tempest.js';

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
    // Bronzed, segmented wheel above the distant peaks.
    for(let i=0;i<24;i++){
      const a=i*TAU/24;
      arc(633,6,a+.005,a+.24,'#ffce78dc');
      arc(643,2,a+.03,a+.24,'#fff0be');
      arc(526,5,a+.016,a+.247,'#f8ac44aa');
      arc(656,1.3,a+.056,a+.206,'#ffdb93b8');
      g.rotate(TAU/24);
      diamond(632,8,37);diamond(686,2.7,12);
      for(let k=0;k<6;k++){
        g.rotate(TAU/144);
        diamond(604,2.4,k%3===0?17:6);
      }
    }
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
  const ink='#192c39',jade='#285552',leaf='#366957',tile='#233e4b',beam='#693e31',lit='#ffc069';
  const moss='#5e856f',lichen='#738771';
  function pine(x,y,z,s,sign){
    // A crooked, rooted trunk. Boughs spread farther on one side of the ridge.
    const size=s*(.8+.4*rand()),side=size*sign;
    block(x+.26*side,y+.78*size,z,.32*size,1.84*size,.30*size,ink,0,1,-sign*.32);
    block(x+.40*side,y+2*size,z,.21*size,1.40*size,.22*size,ink,0,1,sign*.21);
    const layers=rand()<.44?3:4;
    for(let i=0;i<layers;i++){
      const u=i/(layers-1),azimuth=.75*rand()-.36;
      const dx=(i%2?-1:1)*(1-u)*side*(i===0?1.8:.9);
      const px=x+.35*side+dx,pz=z-dx*Math.sin(azimuth);
      const py=y+size*(1.5+1.24*u);
      const span=size*(1.9-u*.68+rand()*.66);
      if(i<layers-1)block(px-dx*.49,py-.15*size,pz+dx*Math.sin(azimuth)*.49,
        Math.abs(dx)*1.16,.19*size,.21*size,ink,azimuth,.82,Math.sign(dx)*.25);
      block(px,py,pz,span,.32*size,1.37*size,jade,azimuth,.66);
      for(const b of [-1,1]){
        const offset=span*.255*b;
        block(px+offset,py+size*(.16+.15*rand()),pz-offset*Math.sin(azimuth),
          span*(.54+.13*rand()),size*(.37+.19*rand()),1.2*size,leaf,azimuth,.7+.4*rand());
      }
      block(px+.1*side,py+.49*size,pz,size*(.74+.4*rand()),.23*size,.94*size,moss,azimuth,.79);
    }
  }
  function pagoda(x,y,z,k,count){
    block(x,y+.38*k,z,7.9*k,.84*k,7.9*k,tile);
    let base=y+.8*k;
    for(let n=0;n<count;n++){
      const s=k*(1-.080*n);
      const b=(dx,h,dz,a,v,d,t,gain=1)=>block(x+dx*s,base+h*s,z+dz*s,a*s,v*s,d*s,t,0,gain);
      b(0,.16,0,6.5,.28,6.5,ink);
      b(0,1.32,0,4.8,2.22,4.8,beam,.84);
      for(const side of [-1,1])for(const j of [-1,0,1]){
        const glow=.33+.8*rand();
        b(j*1.42,1.33,side*2.43,.86,1.15,.09,lit,glow);
        b(side*2.43,1.33,j*1.42,.09,1.15,.86,lit,.91*glow);
      }
      b(0,2.16,0,6.24,.38,6.24,beam);
      b(0,2.42,0,7.35,.21,7.35,'#ac7240');
      // Concave stepped hip roofs with kicked-up corner ridges and hung bells.
      for(let j=0;j<5;j++){
        const edge=9.38-1.54*j;
        b(0,2.66+j*.29,0,edge,.32,edge,tile,1.23+j*.13);
      }
      for(const i of [-1,1])for(const j of [-1,1]){
        b(i*2.84,1.32,j*2.84,.34,2.23,.34,beam);
        b(i*3.66,2.26,j*3.66,1.23,.43,1.23,beam);
        b(i*4.21,2.99,j*4.21,1.32,.41,1.32,tile,1.27);
        b(i*4.85,3.36,j*4.85,.64,.52,.64,tile,1.55);
        b(i*4.19,2.20,j*4.19,.22,.77,.22,'#a2774c');
        b(i*4.19,1.77,j*4.19,.39,.36,.39,lit,.88);
      }
      base+=3.82*s;
    }
    block(x,base+1.14*k,z,.25*k,3.33*k,.25*k,'#9c7541');
    for(let i=0;i<3;i++)block(x,base+(.38+i*.68)*k,z,(1.42-i*.38)*k,.22*k,(1.42-i*.38)*k,tile);
  }
  function ridge(x,top,z,r,depth,tint,segments){
    const rotation=(rand()-.5)*.57,sharp=top>30;
    const slope=rand()>.5?-1:1;
    for(let i=0;i<segments;i++){
      const angle=i*2.4,offset=Math.sqrt(i/segments);
      const w=(.21+.35*rand())*r,az=rotation+.14*rand();
      const h=depth*(1-.45*offset*offset)*(.84+.3*rand());
      const px=x+Math.sin(angle)*r*offset,pz=z+Math.cos(angle)*r*offset;
      const drop=(.37+(sharp?1.21:.27)*(1+slope*.45*Math.sin(angle))+.46*rand())*offset*r;
      const py=top-drop,shade=.78+.49*rand();
      block(px,py-h*.5,pz,w,h,w*1.21,tint,az,shade);
      if(i%3===0||sharp&&i%2===0){
        const tooth=sharp?.82:.32;
        block(px+w*.09*slope,py+tooth*w*.39,pz,.72*w,w*tooth,.76*w,tint,az,shade*1.06);
      }
      if(i%4===0)block(px,py,pz,w*1.04,.24+r*.032,w*1.23,sharp?'#5f777f':'#456565',az,.89+.18*rand());
    }
  }
  // A pale jagged range and a cooler, darker middle ridge. Keep the break
  // behind the figure so the aureole and the shoulders read against the sky.
  for(let i=0;i<54;i++){
    const a=i*TAU/54,far=i%3===0,dist=far?223+41*rand():149+47*rand();
    const width=far?16+10*rand():10+11*rand();
    const reveal=Math.min(1,Math.abs(Math.sin(a))*2.04);
    const h=(.053+.115*rand()+.064*Math.sin(a*6)**2+(far?.051:0))*dist*reveal;
    ridge(Math.sin(a)*dist,h,-Math.cos(a)*dist,width,h+85,far?'#76869b':'#506b81',16);
  }
  const falls=[];
  for(const [x,y,z,r,depth,spire] of [
    [-61,14,-71,12,36,3],[83,23,-104,7.8,41,2],[105,37,-115,10.6,69,0],
    [-108,33,-107,9.4,62,0],[-58,27,-142,6,46,2],[63,12,-96,9,55,0],
    [-44,6,-52,6.5,21,0],[45,9,-47,9,22,0],[98,22,-72,7,31,3],
    [-54,9,-22,8,29,2],[57,8,-35,11,31,0],[-43,24,34,11,38,3],
    [58,14,33,9,42,2],[-19,12,72,7,42,0],[19,16,68,11,34,4],
  ]){
    const remote=z<-95;
    const cliff=remote?'#39556a':z<-60?'#284354':'#1c3444';
    ridge(x,y,z,r,depth,cliff,39);
    for(let k=0;k<9;k++){
      const side=k%2?1:-1,u=rand();
      const px=x+side*r*(.48+u*.72),pz=z+(.25+rand()*.72)*r;
      const py=y-r*(.34+u*.63+rand()*.39);
      const span=(.20+rand()*.27)*r;
      block(px,py-r*.49,pz,span,r*.98,span,cliff,0,.86+rand()*.58);
      block(px,py,pz,span*1.15,.38,span*1.10,remote?'#526f7c':'#376264');
      block(px+.13*span,py-.98,pz+.49*span,.58*span,2.1,.33*span,cliff,0,.85);
      if(k===1||k===6)pine(px,py+.14,pz,.10*r+rand()*.58,side);
    }
    if(spire){
      block(x,y-.58*r,z,1.04*r,r*1.13,1.12*r,cliff);
      pagoda(x,y,z,r*(remote?.088:.101),spire);
    }
    for(const side of [-1,1]){
      const px=x+side*r*.75,pz=z+r*.54;
      block(px,y-r*.455,pz,r*.32,r*.64,r*.39,cliff);
      block(px,y-r*.135,pz,r*.37,.28,r*.41,lichen,0,.58);
      pine(px,y-r*.135,pz,r*(.091+.05*rand()),side);
    }
    if((x+z)%3===0)continue;
    // Recess the spillway in the lip. The water thins into strands and
    // breaks into a fine tail before the clouds swallow it.
    const center=x-r*(.18+.35*rand()),lip=y-r*.42,front=z+r*1.20;
    const span=r*(.16+.17*rand());
    block(center,lip-r*.49,front-.21*r,span*2,.963*r,.40*r,cliff);
    block(center,lip-.13,front-r*.067,span*1.08,.24,r*.17,'#76a1a8');
    for(const side of [-1,1]){
      block(center+side*span*.8,lip-.18,front-.72,.69*span,1.20,1.53,cliff,0,1.28);
      block(center+side*span*.9,lip+.45,front-.78,.73*span,.21,1.68,moss,.12,.94);
    }
    for(let j=0;j<10;j++){
      const px=center+span*(j-4.5)*.10,pz=front+.09*rand();
      const length=r*(1.39+rand()*.90),w=span*(.064+rand()*.052);
      block(px,lip-length*.30,pz,w,length*.6,.12,'#a4cbd5',0,.38+.39*rand());
      block(px,lip-length*.80,pz,w*.85,length*.40,.11,'#6694ae',0,.51+.41*rand());
      falls.push({x:px,y:lip,z:pz+.12,length});
    }
  }
  // All positions on a leaning stele, including the eyes that carry the
  // chains, share the same local basis. A stepped roof shelters the tablet.
  const rock='#203242',edge='#455564',brass='#996139',rune='#e0aa65';
  const patina='#406462',recess='#142738',rim='#617079';
  function stele(x,y,z,h,w,lean,side){
    const basis=new T.Quaternion().setFromEuler(new T.Euler(0,-side*.39,lean,'ZXY'));
    const point=(u,v,l)=>new T.Vector3(u,v,l).multiplyScalar(w).applyQuaternion(basis).add(new T.Vector3(x,y,z));
    const H=h/w;
    function stone(u,v,l,a,b,d,c,gain=1,angle=0){
      const q=angle?basis.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle)):basis;
      const p=point(u,v,l);
      block(p.x,p.y,p.z,a*w,b*w,d*w,c,q,gain);
    }
    stone(0,.03,0,1.48,1.26,1.18,rock);
    stone(0,.84,0,1.20,.55,.97,edge);
    stone(0,1.21,0,1.06,.26,.91,recess);
    stone(0,H*.45,0,.94,H*.93,.64,recess);
    const cap=H-.71,n=Math.round(H*1.17),step=(cap-1.26)/n;
    for(let i=0;i<n;i++){
      const v=1.26+(i+.5)*step;
      const shade=.74+rand()*.40;
      stone(0,v,0,.94,step-.013,.704+.018*rand(),rock,shade);
      for(const k of [-1,1]){
        const worn=rand()<.24;
        stone(k*.455,v,0,worn?.103:.137,step-.02,worn?.71:.782,edge,.78+.35*rand());
        if(worn)stone(k*.378,v-.17*step,.36,.079,step*.62,.033,patina,.87);
        if(i%3!==1)stone(k*.32,v,.373,.035,step,.035,brass,.6+.58*rand());
      }
    }
    // Deep central stone with aged copper brackets and recessed seal strokes.
    stone(0,H*.55,.37,.52,H*.50,.057,ink,.72);
    const cuts=h>16?3:1;
    for(let i=0;i<cuts;i++){
      const v=H*(.55+(i-(cuts-1)*.5)*.157),sign=(side>0?6:3)-i;
      for(let j=0;j<3;j++){
        const at=v+(j-1)*.107;
        if((sign>>j)&1)stone(0,at,.409,.334,.058,.037,rune,.83);
        else for(const k of [-1,1])stone(k*.113,at,.409,.113,.058,.037,rune,.78);
      }
      for(const k of [-1,1])stone(k*.218,v,.41,.013,.43,.025,brass,.86);
    }
    for(const v of [1.46,cap-.24]){
      stone(0,v,0,1.14,.25,.95,recess);
      stone(0,v,0,1.17,.128,.98,brass);
      for(const k of [-1,1])stone(.376*k,v,.49,.131,.13,.091,rune,.89,Math.PI/4);
    }
    // Interlocking bracket arms support the eaves; the copper bells hang
    // from the raised outer corners instead of hovering beside the roof.
    stone(0,cap,0,1.38,.20,1.1,edge);
    stone(0,cap+.14,0,1.26,.10,1.01,brass);
    for(const k of [-1,1]){
      stone(k*.44,cap+.27,0,.43,.21,1.12,beam);
      stone(k*.67,cap+.40,0,.59,.17,.66,beam,1.2,k*.31);
      for(const l of [-1,1]){
        stone(k*.62,cap+.51,l*.48,.23,.19,.49,brass,.92);
        stone(k*.82,cap+.58,l*.56,.39,.12,.19,beam);
      }
    }
    stone(0,cap+.49,0,1.44,.25,1.28,recess);
    stone(0,cap+.63,0,1.93,.088,1.48,brass);
    stone(0,cap+.75,0,2.06,.165,1.54,tile);
    stone(0,cap+.89,0,1.70,.139,1.17,edge,.93);
    stone(0,cap+1.01,0,1.37,.137,.76,tile,1.48);
    stone(0,cap+1.12,0,1.52,.095,.43,rim);
    stone(0,cap+1.21,0,1.76,.129,.29,tile);
    for(const k of [-1,1]){
      stone(k*.878,cap+1.29,0,.40,.12,.3,patina,1.19,k*.51);
      stone(k*1.034,cap+1.43,0,.123,.22,.31,brass);
      stone(k*1.043,cap+.82,0,.52,.138,1.52,edge,1,k*.32);
      stone(k*1.24,cap+.99,0,.21,.23,1.54,tile);
      stone(k*1.288,cap+1.12,0,.19,.079,1.58,patina,1.3);
      stone(k*1.22,cap+.53,.6,.034,.71,.032,brass);
      stone(k*1.22,cap+.12,.60,.168,.18,.15,'#b5884f');
      stone(k*1.22,cap+.023,.60,.235,.067,.22,brass);
      stone(k*1.22,cap-.257,.60,.06,.505,.06,'#a0432b');
    }
    function eye(k,t){
      const v=t*H;
      stone(0,v,0,1.15,.45,1.02,patina,.78);
      for(const d of [-1,1])stone(0,v+.176*d,0,1.20,.067,1.09,brass);
      stone(.39*k,v,.55,.27,.29,.15,rune,.74,Math.PI/4);
      stone(.61*k,v,0,.27,.26,.3,brass);
      for(const d of [-1,1]){
        stone(.80*k,v+d*.126,0,.32,.063,.083,brass,1.29);
        stone(k*(.8+.132*d),v,0,.062,.28,.084,brass);
      }
      return point(.8*k,v,0);
    }
    return eye;
  }
  function cable(a,b,sag){
    const p=t=>a.clone().lerp(b,t).add(new T.Vector3(0,-sag*4*t*(1-t),0));
    const count=Math.ceil((a.distanceTo(b)+sag*.47)/1.09);
    const normal=new T.Vector3().subVectors(b,a).cross(new T.Vector3(0,1,0)).normalize();
    for(let j=0;j<count;j++){
      const u=p(j/count),v=p((j+1)/count);
      const center=u.clone().lerp(v,.5),run=v.clone().sub(u),span=run.length();
      const tangent=run.normalize(),up=normal.clone().cross(tangent);
      const lift=(j%2?normal:up).clone().applyAxisAngle(tangent,.14*Math.sin(j*2.7));
      const cross=tangent.clone().cross(lift);
      const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(tangent,lift,cross));
      const c=j%7===0?'#885c3b':'#303b41';
      // Overlap successive eyes and turn each link through the previous one.
      for(const k of [-1,1]){
        const r=center.clone().addScaledVector(lift,.243*k);
        const end=center.clone().addScaledVector(tangent,k*(span*.5+.097));
        block(r.x,r.y,r.z,span+.22,.157,.163,c,q,k>0?1.32:.74);
        block(end.x,end.y,end.z,.15,.52,.17,c,q,.87);
      }
    }
  }
  for(const side of [-1,1]){
    const gate=stele(34*side,-3,-31,side===1?26:20,3.2,-side*.19,side);
    const low=stele(28*side,-4,-35,10,2,-side*.11,side);
    const high=stele(44*side,-4,-15,32,4,side*.15,side);
    cable(low(side,.656),gate(-side,.477),1.17);
    cable(gate(side,.625),high(-side,.787),3.86);
    // Low ruined parapet, deliberately broken across the centre.
    for(let i=0;i<13;i++){
      if(i===0||i===4||i+side===8)continue;
      const th=.206+i*.069,x=side*Math.sin(th)*46.7,z=-Math.cos(th)*39.1;
      const h=(i%5===1?1.64:.47)+.42*Math.sin(i*8+side);
      block(x,h*.5-1,z,1.19,h+2,1.12,rock,-side*th);
      block(x,h-.11,z,1.33,.14,1.36,brass,-side*th);
      block(x,h+.15,z,1.64,.34,1.52,edge,-side*th);
      if(i%5===1){
        block(x,h+.47,z,1.15,.24,1.15,rock);
        block(x,h+.91,z,.72,.69,.71,rune,0,1.53);
        for(const k of [-1,1])for(const j of [-1,1])block(x+k*.38,h+.91,z+j*.38,.113,.72,.113,beam);
        block(x,h+1.29,z,1.31,.22,1.31,rock);
        block(x,h+1.48,z,.93,.19,.93,edge);
        block(x,h+1.69,z,.39,.28,.39,brass);
      }
      if(i%4!==2&&i!==3&&i+side!==7)block(x+1.33*side*Math.cos(th),.42,z+1.26*Math.sin(th),3.07,.44,.58,edge,-side*th);
    }
  }
  const cube=new T.BoxGeometry(),face=cube.getAttribute('normal'),xyz=cube.getAttribute('position'),rgb=[];
  for(let j=0;j<face.count;j++){
    const y=xyz.getY(j),upper=face.getY(j);
    const light=.85+.29*upper-.15*face.getX(j)+.32*y;
    // Cool occluded foot, sun-warmed ledge. The gradient is baked once in
    // local coordinates and follows the stone through each rotated block.
    rgb.push(light*(1+.15*y+.10*upper),light,light*(1-.14*y-.14*upper));
  }
  cube.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.InstancedMesh(cube,new T.MeshBasicMaterial({vertexColors:true}),blocks.length);
  mesh.name='云外山门 · 悬峰与楼阁';mesh.frustumCulled=false;
  const obj=new T.Object3D(),tint=new T.Color();
  blocks.forEach(({x,y,z,w,h,d,c,rot,gain,tilt},i)=>{
    obj.position.set(x,y,z);
    if(rot?.isQuaternion)obj.quaternion.copy(rot);
    else obj.rotation.set(0,rot,tilt);
    obj.scale.set(w,h,d);obj.updateMatrix();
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
  const seal=new T.Mesh(new T.PlaneGeometry(128,128),new T.MeshBasicMaterial({
    map:disk,color:new T.Color(2.68,1.43,.69),side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,
  }));
  seal.name='法相背光 · 八卦金轮';seal.position.set(0,30,-81);
  seal.renderOrder=0;
  const wind=new T.Group();wind.name='悬瀑与云气';
  const banks=[];
  if(cloud){
    for(let i=0;i<26;i++){
      const angle=TAU*i/26,dist=54+51*Math.sin(i*.69)**2;
      const node=new T.Sprite(new T.SpriteMaterial({map:cloud,color:i%3?'#7890a1':'#b9a894',
        transparent:true,opacity:.30+.075*(i%3),depthWrite:false}));
      node.scale.set(62+(i%3)*12,11+(i%4)*4,1);
      node.renderOrder=0;
      banks.push({node,x:Math.sin(angle)*dist,y:(i%7)*1.97-1.7,z:-Math.cos(angle)*dist});
      wind.add(node);
    }
  }
  const breath=[];
  if(cloud)for(let i=0;i<8;i++){
    const node=new T.Sprite(new T.SpriteMaterial({map:cloud,color:i<4?'#678398':'#526f80',
      transparent:true,depthWrite:false,opacity:i<4?.62:.35}));
    node.scale.set(37+i%3*7,16+i%3*3,1);
    node.renderOrder=2;
    wind.add(node);breath.push(node);
  }
  const flecks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(1.35,2.14,1.95),
    transparent:true,depthWrite:false,opacity:.54,blending:T.AdditiveBlending}),falls.length+94);
  flecks.frustumCulled=false;flecks.name='飞瀑流光';
  const tmp=new T.Object3D();
  root.add(mesh,seal,wind,flecks);
  // A single outward gust reaches the falls and banks at different times.
  // Remember the landing after its short-lived impact marker has expired.
  let gust=null,lastClock=-1;
  function pressure(x,z,now){
    if(!gust)return 0;
    const u=(now-gust.at-Math.hypot(x-gust.x,z-gust.z)/85)/1.06;
    return u<=0||u>=1?0:Math.sin(u*Math.PI)*(1-u)*gust.force;
  }
  function draw(t,state,reduced,flash,flow){
    const storm=sealWeather(state);
    const impact=storm&&storm.age>=0?storm.age:2;
    const recoil=1-T.MathUtils.smoothstep(impact,0,.78);
    // Keep the sky dark for the last frames of descent and unwind after
    // contact. The low mist releases first, the high banks follow later.
    const drive=flow?.power??0;
    const drawIn=Math.max(storm?.pull??0,storm?.age<0?storm.fall:0,recoil,
      drive*(flow?.kind==='orb'?.52:.86))*(reduced?.2:1);
    const twist=reduced?0:storm?storm.spin*drawIn:
      drive*(flow?.kind==='orb'?.47*(flow.side??1):.53)*Math.sin((flow?.progress??0)*1.6);
    const power=state?.phase==='windup'?state.progress:0;
    const present=state?(state.phase==='forming'?state.progress:state.phase==='dying'?1-state.progress:1):0;
    const slow=reduced?0:t;
    const now=state?.time??t;
    if(!state||state.finished||reduced||now<lastClock||gust&&now-gust.at>3.4)gust=null;
    lastClock=now;
    if(state&&!state.finished&&!reduced){
      for(const m of state.impacts??[]){
        if(m.kind==='seal'&&m.age>=0&&m.age<.65&&gust?.key!==m.key){
          gust={x:m.x,z:m.z,at:now-m.age,force:1,key:m.key};
        }
      }
      const w=state.wrist;
      if(w?.stage==='sweep'&&w.sweep&&gust?.key!==w.key){
        gust={x:w.sweep.from.x,z:w.sweep.from.z,at:now-(w.age??0),force:.63,key:w.key};
      }
    }
    const tide=state?.bloodTide;
    const swell=!tide||reduced?0:tide.stage==='impact'?1-(tide.progress??0):
      tide.stage==='breaking'?1:(tide.progress??0);
    const clasp=state?.clasp;
    const closing=clasp&&!reduced?(clasp.closure??0)*(clasp.stage==='closing'?1:1-(clasp.progress??0)):0;
    if(sky){
      sky.uniforms.time.value=slow;
      sky.uniforms.phase.value=power;
      sky.uniforms.progress??={value:0};
      sky.uniforms.progress.value=flash*(reduced?.17:1);
      sky.uniforms.fill??={value:0};sky.uniforms.pale??={value:0};
      sky.uniforms.fill.value=drawIn;
      sky.uniforms.pale.value=twist;
      sky.uniforms.veil??={value:0};sky.uniforms.seed??={value:0};
      sky.uniforms.veil.value=flow?.tone??0;
      sky.uniforms.seed.value=drive;
      sky.uniforms.progress.value+=recoil*(reduced?.04:.42);
    }
    mesh.visible=wind.visible=flecks.visible=true;
    seal.visible=!!disk;
    seal.rotation.z=slow*.028+twist*.72;
    seal.scale.setScalar(.90+present*.10+(reduced?0:power*.022));
    seal.material.opacity=(.09+present*.76+(reduced?0:.14*power))*(1-.79*drawIn);
    const hit=reduced?0:state?.flash||0;
    const shock=4*hit*(1-hit);
    breath.forEach((node,i)=>{
      const side=i%2?1:-1;
      node.position.set(side*(6+5*(i%4)+shock*11+Math.sin(slow*.18+i*7)*6),
        1.1+i*1.62+.7*Math.cos(i+slow*.41)+power*2+shock*2.4,-34-(i%4)*3.25);
      node.position.x+=side*(recoil*(reduced?0:15)-8*drawIn);
      node.position.z+=drive*(9+5*Math.cos(i+twist*4));
      node.position.y+=drawIn*(2.8+2.1*Math.sin(i+twist*6));
      node.material.rotation=side*(.34*drawIn+.14*Math.sin(i+twist*8)*drawIn);
      node.material.opacity=(i<4?.33:.12)*(1.+flash*.12+drawIn*1.4);
    });
    banks.forEach(({node,x,y,z},i)=>{
      const push=pressure(x,z,now);
      // The banks lift with the red sea and pull in with the two palms.
      const turn=twist*(.26+.16*Math.sin(i));
      node.position.set((x*Math.cos(turn)-z*Math.sin(turn))*(1-.12*closing-.21*drawIn)+7*Math.sin(i+slow*.055)+Math.sign(x)*push*8.5,
        y+.53*Math.sin(slow*.24+i)+push*5.4+swell*3.4+drawIn*(4+i%4*2),
        z*Math.cos(turn)+x*Math.sin(turn)+Math.sign(z)*push*4.1);
    });
    for(let i=0;i<flecks.count;i++){
      const drop=falls[i],a=i*2.4;
      if(drop){
        const age=(slow*(.48+.085*Math.sin(a))+i*.378)%1;
        const f=age*(.42+.58*age);
        const drift=pressure(drop.x,drop.z,now)*Math.sign(drop.x);
        const shear=drift*2.5-drive*(3.7+2.6*Math.sin(twist))*Math.sign(drop.x);
        tmp.position.set(drop.x+shear*f,drop.y-f*drop.length,drop.z+f*drive*4);
        tmp.rotation.set(-drive*.22,0,shear*.062);tmp.scale.set(.085,.32+1.65*Math.sin(f*Math.PI),.072);
      }else{
        const f=(slow*.064+i*.617)%1,r=21+20*Math.cos(i)**2;
        const x=Math.sin(a)*r,z=Math.cos(a)*r,push=pressure(x,z,now);
        tmp.position.set(x*(1-.21*closing+.073*push)+1.4*Math.sin(slow*.44+a),
          f*24-1+push*1.9+swell*2.6,z*(1+.081*push));
        tmp.rotation.set(.25,slow*.81+i,.54);
        tmp.scale.setScalar((.032+.041*Math.sin(i*3.11)**2)*Math.sin(Math.PI*f));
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
