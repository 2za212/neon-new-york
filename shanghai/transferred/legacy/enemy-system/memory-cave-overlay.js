import * as T from 'three';

export function createMemoryCaveOverlay({document=globalThis.document}={}) {
  const shutter = document.createElement('div');
  shutter.setAttribute('aria-hidden', 'true');
  shutter.style.cssText = 'position:fixed;inset:0;background:#040509;z-index:8;pointer-events:none';
  shutter.hidden = true;
  document.body.append(shutter);
  return {
    update(state) {
      shutter.hidden = !(state.black > 0);
      if (!shutter.hidden) shutter.style.opacity = String(state.black);
    },
    hide() {shutter.hidden = true;},
    dispose(){shutter.remove();},
  };
}

// Both draws use the encounter camera. The sheet covers both rooms through
// the cut; the character still draws once in its real pose.
export function createCaveMistPass() {
  const amount={value:0};
  const material=new T.ShaderMaterial({name:'Cave gate mist',uniforms:{gateMist:amount,clock:{value:0}},
    transparent:true,depthTest:false,depthWrite:false});
  const sheet=new T.Mesh(new T.PlaneGeometry(2,2),material);
  sheet.name='白雾过门';sheet.renderOrder=100;sheet.frustumCulled=false;
  const original=new Map(),mistMaterials=new Map();
  function fogged(source) {
    if(mistMaterials.has(source))return mistMaterials.get(source);
    const fog=new T.ShaderMaterial({name:'Cave gate silhouette',uniforms:{
      mistSubject:amount,map:{value:source.map??null},tint:{value:source.color??new T.Color(1,1,1)},
      roughness:{value:source.roughness??1},metallic:{value:source.metalness??0}
    },transparent:true,depthWrite:true});
    fog.userData.transferredLayer=101;
    mistMaterials.set(source,fog);return fog;
  }
  function hide() {
    if(!sheet.parent)return;
    sheet.removeFromParent();
    for(const [node,material] of original)node.material=material;
    original.clear();
    for(const mat of mistMaterials.values())mat.dispose();
    mistMaterials.clear();amount.value=0;
  }
  return {
    update(scene,camera,avatar,value,time) {
      if(!(value>0)){hide();return;}
      if(!sheet.parent)avatar.traverse(node=>{
        if(!node.isMesh||node.userData.nativeActorNode===undefined)return;
        const source=node.material;original.set(node,source);
        node.material=Array.isArray(source)?source.map(fogged):fogged(source);
      });
      if(sheet.parent!==scene)scene.add(sheet);
      amount.value=value;material.uniforms.clock.value=time;
      // A near-camera bank stays clear of the chamber’s own distance fog.
      const distance=camera.near*1.1;
      sheet.position.set(0,0,-distance).applyQuaternion(camera.quaternion).add(camera.position);
      sheet.quaternion.copy(camera.quaternion);
      const height=distance*Math.tan(camera.fov*Math.PI/360)/camera.zoom;
      sheet.scale.set(height*camera.aspect*1.002,height*1.002,1);
    },
    hide,dispose(){hide();sheet.geometry.dispose();material.dispose();}
  };
}
