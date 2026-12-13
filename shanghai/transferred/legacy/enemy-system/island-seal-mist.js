import * as T from 'three';

// The same banks and veils that wrap the distant spirit curl up at the
// heel of the impression. No opaque cap, tether or second forearm.
export function createSealMist(root){
  const sheet=new T.PlaneGeometry(1,1);
  const pose=new T.Object3D();
  function layer(name,family,count){
    const surface=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{time:{value:0},uForm:{value:1},uCharge:{value:0},layer:{value:.6}}});
    surface.userData.effectFamily=family;
    const node=new T.InstancedMesh(sheet,surface,count);
    node.name=name;node.frustumCulled=false;node.visible=false;node.count=0;
    node.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(node);
    return node;
  }
  const cloud=layer('镇灵印 · 掌根云气','spirit-cloud',5);
  const veil=layer('镇灵印 · 离形','spirit-veil',4);
  function clear(){cloud.count=veil.count=0;cloud.visible=veil.visible=false;}
  function draw(heel,unit,gain,lift,time,motion){
    const span=unit*gain;
    const pull=(motion?.side??1)*(motion?.drag??0);
    const strain=(motion?.recoil??0)+(motion?.press??0)*.28;
    function piece(node,x,y,z,w,h,yaw,roll){
      pose.position.set(heel.x+x*span,heel.y+y*span,heel.z+z*span);
      pose.rotation.set(0,yaw,roll,'YXZ');
      pose.scale.set(span*w,span*h,1);
      pose.updateMatrix();node.setMatrixAt(node.count++,pose.matrix);
    }
    for(let i=0;i<5;i++){
      const u=i/4,t=time*.84+i*.76;
      const x=.11*Math.sin(t)-.24*u*u-.24*pull*u;
      piece(cloud,x,.09+.57*u*lift,-.09-.34*u,1.08+.23*u,(.62+.74*lift)*(1-.34*u),
        i%2?.86:-.67,.62*Math.sin(t));
    }
    for(let j=0;j<4;j++){
      const dx=(j-1.5)*.13;
      const sway=.09*Math.sin(time*1.27+j*.61);
      const rise=(1.51-.44*Math.abs(dx)+sway+strain*.36)*lift;
      piece(veil,dx-.12-.26*pull,rise*.42,-.22-j*.063,.69+Math.abs(dx),rise,
        j%2?.72:-.32,.23+sway+pull*.53);
    }
    function show(node,opacity){
      node.material.uniforms.time.value=time;
      node.material.uniforms.uCharge.value=strain;
      node.material.opacity=opacity*gain;
      node.instanceMatrix.needsUpdate=true;node.visible=true;
    }
    show(cloud,1.21);show(veil,1.46);
  }
  return {draw,clear};
}
