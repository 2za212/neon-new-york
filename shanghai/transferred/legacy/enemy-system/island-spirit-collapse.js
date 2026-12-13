import * as T from 'three';

const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*127.1+311.7)*43758.5453,1);
const firstBreak=.115;
const piecesEnd=.935;

// Sample the posed, skinned outer shell once per defeat. Keep a front
// vertex per broad voxel so densely modelled parts of the mask cannot
// drown out the shoulders. The surface stays on its original shader.
function pickShell(mesh,origin,heart){
  const grid=new Map(),point=new T.Vector3();
  const count=mesh.geometry.getAttribute('position').count;
  for(let i=0;i<Math.min(count,1280);i++){
    const index=Math.floor(count*i/Math.min(count,1280));
    mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld).sub(origin);
    const {x,y,z}=point;
    if(y<2.8||y>42||Math.abs(x)>37||z<-.5)continue;
    const cell=Math.floor(x/2.6)*32+Math.floor(y/2.6);
    if((grid.get(cell)?.p.z??-Infinity)<z)grid.set(cell,{index,p:point.clone()});
  }
  // Vertices are grouped by limb in the source mesh. Reserve both sides
  // of each region so the first sleeve cannot use the whole budget.
  const pieces=[],left=[8,8,10,10,6,6];
  for(const {index,p} of grid.values()){
    const region=Math.abs(p.x)>12?1:p.y>21?2:0;
    const bank=2*region+(p.x<0?1:0);
    if(left[bank]<=0)continue;
    left[bank]--;
    const radius=Math.min(1,p.distanceTo(heart)/28);
    const delay=.01+.13*radius+.068*noise(index)+(region===2?.11:0);
    // A broken plate and two chips share their exact detachment point.
    pieces.push({index,p,birth:firstBreak+delay,span:1.48+noise(index+1)*(region===1?2.04:1.21),
      spin:noise(index+2)*2-1,lift:noise(index+3),loose:false});
  }
  return pieces;
}

export function createSpiritCollapse(group,model,uniforms){
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let skin;
  model.traverse(n=>{if(n.isSkinnedMesh&&!skin)skin=n;});
  const cube=new T.BoxGeometry(),stamp=new T.Object3D();
  const shards=[];
  function batch(name,tint,capacity,glyph=0){
    const mat=new T.ShaderMaterial({uniforms:{time:uniforms.uTime,tint:{value:new T.Color(tint)},glyph:{value:glyph}}});
    mat.userData.effectFamily='island-jade';
    const mesh=new T.InstancedMesh(cube,mat,capacity);
    mesh.name=name;mesh.visible=false;mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(mesh);shards.push(mesh);
    return mesh;
  }
  const plates=batch('法相瓦解 · 玄玉甲片','#072a34',48);
  const chips=batch('法相瓦解 · 碎玉','#2b8179',96);
  const flecks=batch('法相瓦解 · 裂金','#e6a050',48,1);
  const bones=[];
  function joint(name,pitch,bank,fall){
    const node=model.getObjectByName(name);
    if(node)bones.push({node,pitch,bank,fall,rest:new T.Quaternion(),parent:new T.Quaternion()});
  }
  joint('spine_02',-.22,.067,.35);
  joint('head',-.17,-.072,.24);
  joint('upperarm_r',-.12,-.24,.18);
  joint('upperarm_l',-.13,.19,.15);
  const impulse=new T.Quaternion(),angles=new T.Euler();
  const home=new T.Vector3(),heart=new T.Vector3(),offset=new T.Vector3();
  let captured=false,pieces=[],quiet=false;

  function capture(){
    captured=true;quiet=!!reduced?.matches;
    group.updateMatrixWorld(true);
    home.copy(model.position);
    heart.copy(uniforms.uHeart.value).sub(group.position);
    for(const b of bones){
      b.rest.copy(b.node.quaternion);
      b.node.parent.getWorldQuaternion(b.parent);
    }
    if(!quiet&&skin)pieces=pickShell(skin,group.position,heart);
  }

  function block(pool,x,y,z,w,h,d,rx,ry,rz){
    stamp.position.set(x,y,z);stamp.scale.set(w,h,d);stamp.rotation.set(rx,ry,rz);
    stamp.updateMatrix();pool.setMatrixAt(pool.count++,stamp.matrix);
  }
  function crumble(p,duration){
    // A plate sheds its gilded seam as it tumbles. The chips inherit its
    // initial velocity, then travel on separate arcs into the chasm.
    for(const piece of pieces){
      const age=p-piece.birth;
      if(age<0)continue;
      const {index,p:from,spin,span,lift}=piece;
      if(!piece.loose){
        skin.getVertexPosition(index,from).applyMatrix4(skin.matrixWorld).sub(group.position);
        piece.loose=true;
      }
      const t=age*duration,sign=Math.sign(from.x-heart.x)||1;
      const swell=smooth(0,.055,age),sink=1-smooth(.68,piecesEnd,p);
      const x=from.x+sign*(1.4+2.6*lift)*t-(from.x-heart.x)*t*t*.32;
      const y=from.y+(1.3+4.6*lift)*t-32*t*t;
      const z=from.z+.31+3.5*t;
      const scale=span*swell*sink*smooth(-1,4,y)*(1-smooth(.28,.53,age));
      const pitch=t*(.66+1.23*lift),roll=t*spin*2.56;
      if(scale>.04){
        block(plates,x,y,z,scale,scale*(.68+.33*lift),scale*.81,pitch,spin*t,roll);
        if(index%3!==0){
          offset.set(0,.37*scale,.36*scale).applyQuaternion(stamp.quaternion);
          block(chips,x+offset.x,y+offset.y,z+offset.z,scale*.79,scale*.19,scale*.24,pitch,spin*t,roll);
        }
      }
      for(let j=0;j<2;j++){
        const u=t-.06*j;
        if(u<=0)continue;
        const h=from.y+(6+lift*8-3*j)*u-34*u*u;
        const r=(.29+.37*lift)*swell*sink*smooth(0,3,h)*(1-smooth(.35,.56,age));
        if(r<.025)continue;
        block(j?flecks:chips,x+(j?1:-1)*(2+6*spin)*u,h,z+4*u,r,r*(j?1.7:1),r*.79,u*5,spin*6*u,u*4);
      }
    }
  }
  function update(progress,duration){
    if(!captured)capture();
    const p=progress,force=quiet?.24:1;
    const recoil=smooth(0,.092,p)*(1-smooth(.092,.31,p));
    const sag=smooth(.13,.56,p);
    model.position.copy(home);
    model.position.z+=force*(-2.14*recoil+1.49*sag);
    model.position.y+=force*(.83*recoil-10.8*smooth(.17,.81,p));
    for(const {node,pitch,bank,fall,rest,parent} of bones){
      angles.set((pitch*recoil+fall*sag)*force,0,bank*(recoil-sag)*force);
      impulse.setFromEuler(angles);
      node.quaternion.copy(parent).invert().multiply(impulse).multiply(parent).multiply(rest);
    }
    // The killing blow reaches the chest before any surface detaches.
    uniforms.uForm.value=1-smooth(.19,.84,p);
    uniforms.uFade.value=1-smooth(.18,.815,p);
    uniforms.uCharge.value=.42*(1-smooth(.08,.39,p));
    uniforms.uFlash.value=(quiet?.20:.68)*(1-smooth(.035,.21,p));
    uniforms.uGaze.value=1-smooth(.095,.39,p);
    uniforms.uHeartLight.value=(1+.67*force*recoil)*(1-smooth(.115,.355,p));
    for(const mesh of shards)mesh.count=0;
    if(p>=firstBreak&&p<piecesEnd&&pieces.length){
      model.updateMatrixWorld(true);
      crumble(p,duration);
    }
    for(const mesh of shards){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function reset(){
    if(!captured)return;
    for(const {node,rest} of bones)node.quaternion.copy(rest);
    for(const mesh of shards){mesh.visible=false;mesh.count=0;}
    model.position.copy(home);captured=false;pieces=[];
  }
  return {update,reset,dispose(){
    reset();
    for(const mesh of shards){mesh.dispose();mesh.material.dispose();mesh.removeFromParent();}
    cube.dispose();
  }};
}
