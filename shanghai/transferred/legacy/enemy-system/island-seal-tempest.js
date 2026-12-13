import * as T from 'three';

const ease=(lo,hi,p)=>T.MathUtils.smoothstep(p,lo,hi);

// All cues read the same combat time. A parried cast has no contact, a
// missed palm has one, and a bound palm has a contact but no circle.
export function sealWeather(state){
  if(!state||state.finished||state.phase==='dying')return null;
  const mark=state.circles?.find(m=>m.kind==='seal'&&m.status==='warn');
  if(mark){
    const rise=state.phase==='windup'?state.progress??0:1;
    const fall=state.phase==='active'?ease(0,.22,state.elapsed??0):0;
    return {x:mark.x,z:mark.z,rise,fall,age:-1,
      pull:ease(.035,.88,rise)*(1-fall),spin:ease(.04,1,rise)+fall*.24};
  }
  const event=state.impacts?.find(m=>m.kind==='seal'&&m.age>=0&&m.age<1.22);
  if(!event)return null;
  const age=event.age;
  return {x:event.x,z:event.z,age,rise:1,fall:1,pull:0,spin:1.24};
}

// The high cloud bank lives just beyond the fingers. The second sheet
// travels horizontally over the floor, always centred on the actual strike.
export function createSealStorm(root){
  const surface=new T.PlaneGeometry(1,1);
  const local=new T.Object3D();
  function layer(name,ground){
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{time:{value:0},phase:{value:0},glyph:{value:ground?1:0},shape:{value:0}}});
    mat.userData.effectFamily='seal-storm';
    const mesh=new T.InstancedMesh(surface,mat,1);
    mesh.name=name;mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);
    return mesh;
  }
  const vault=layer('镇灵印 · 风眼',false),wake=layer('镇灵印 · 震云',true);
  function clear(){
    vault.visible=wake.visible=false;vault.count=wake.count=0;
  }
  function draw(state,reduced,box){
    clear();
    const cast=sealWeather(state);
    if(!cast)return;
    const {x,z,age,fall,pull,spin}=cast;
    const air=age<0;
    const strength=air?pull:1-ease(.055,.9,age);
    if(strength<.003)return;
    const mesh=air?vault:wake,mat=mesh.material;
    const swirl=reduced?.38:spin;
    if(air){
      local.position.set(x-1.68,6.34-3.18*fall,z-9.9+2*fall);
      local.rotation.set(.15,-.035,.07);
      local.scale.set(39,24,1);
    }else{
      local.position.set(x,.143,z);
      local.rotation.set(-Math.PI/2,0,0);
      const radius=4.1+age*(41-16*age);
      local.scale.set(radius*2,radius*2,1);
    }
    local.updateMatrix();mesh.setMatrixAt(0,local.matrix);
    mesh.count=1;mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;
    mat.uniforms.phase.value=air?swirl:age;
    mat.uniforms.time.value=reduced?0:state.time??0;
    mat.uniforms.shape.value=fall;
    mat.opacity=strength*(reduced?.36:1);
    if(reduced)return;
    // Grit runs upwind into the palm, then blows away at ground level.
    // Keep the centre and the facing side of the dodge marker clear.
    for(let i=0;i<50;i++){
      const seed=i*2.39996,life=(i*.381966+spin*1.43)%1;
      const a=seed+4.8*life;
      const r=air?2.85+11.6*(1-life)**1.5:2.5+age*(6+13*Math.sin(seed)**2);
      const h=air?(.11+life*life*(2.9+4.2*Math.cos(i)**2))*(1-fall):
        Math.max(0,age*(4+6*Math.sin(seed*3)**2)-age*age*13);
      const weight=air?Math.sin(Math.PI*life):Math.min(1,h*3);
      const w=(.033+.092*Math.cos(3.7*i)**4)*strength*weight;
      if(w<.009)continue;
      const dz=Math.cos(a)*r;
      if(dz>1.1)continue;
      box(i%8===0?'sun':i%3?'slate':'stone',x+Math.sin(a)*r-1.3*life*pull,.12+h,z+dz-3.4*life*pull,
        w*1.67,a,seed+swirl*8+age*3,a+seed,w*.81,w);
    }
  }
  return {draw,clear};
}
