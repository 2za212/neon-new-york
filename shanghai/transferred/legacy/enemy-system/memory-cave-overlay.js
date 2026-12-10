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

// Use the animated avatar itself as the mask. A circular screen cutout would
// also reveal the rock behind its arms and would drift when the camera moves.
export function createCaveMistPass() {
  const mask = new T.WebGLRenderTarget(1, 1, {depthBuffer:true, stencilBuffer:false});
  const ink = new T.MeshBasicMaterial({color:0xffffff, toneMapped:false});
  const screen = new T.Scene(), lens = new T.Camera();
  const material = new T.ShaderMaterial({
    uniforms:{maskMap:{value:mask.texture}, fogAmount:{value:0}, clock:{value:0}},
    depthTest:false, depthWrite:false, transparent:true,
    vertexShader:`varying vec2 st;
      void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D maskMap;uniform float fogAmount,clock;
      float hash(vec2 p){return fract(sin(dot(p,vec2(17.3,53.7)))*4171.7);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=st*vec2(9.,5.)+vec2(clock*.22,clock*.06);
        float bank=noise(p)*.65+noise(p*2.23+.3*clock)*.25+noise(p*4.32)*.1;
        float edge=clamp(length((st-vec2(.5,.49))*vec2(1.5,1.)),0.,1.);
        float strength=clamp(fogAmount+(1.-fogAmount)*fogAmount*(edge+.3*bank),0.,1.);
        float silhouette=texture2D(maskMap,st).a;
        vec3 fog=mix(vec3(.69,.75,.76),vec3(.92,.94,.925),bank);
        vec3 tint=mix(fog,vec3(.19,.22,.235),silhouette);
        gl_FragColor=vec4(tint,strength*mix(1.,.73,silhouette));
      }`,
  });
  const triangle = new T.BufferGeometry();
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3));
  const quad = new T.Mesh(triangle,material); quad.frustumCulled = false; screen.add(quad);
  const size = new T.Vector2(), savedColor = new T.Color(), hidden = [];
  return function draw(renderer, scene, camera, avatar, amount) {
    if (!(amount > 0)) return;
    renderer.getDrawingBufferSize(size);
    const width = Math.max(1,Math.round(size.x*.5)), height = Math.max(1,Math.round(size.y*.5));
    if (mask.width !== width || mask.height !== height) mask.setSize(width,height);
    const target=renderer.getRenderTarget(), auto=renderer.autoClear, alpha=renderer.getClearAlpha();
    renderer.getClearColor(savedColor);
    const background=scene.background, override=scene.overrideMaterial, shadow=renderer.shadowMap.enabled;
    try {
      scene.background=null; scene.overrideMaterial=ink;
      for (const child of scene.children) {
        if (child !== avatar && child.visible) {hidden.push(child); child.visible=false;}
      }
      renderer.shadowMap.enabled=false;renderer.autoClear=false;
      renderer.setRenderTarget(mask);renderer.setClearColor(0,0);renderer.clear();
      renderer.render(scene,camera);
      renderer.setRenderTarget(target);
      material.uniforms.fogAmount.value=amount;
      material.uniforms.clock.value=performance.now()*.001;
      renderer.render(screen,lens);
    } finally {
      for (const child of hidden) child.visible=true;
      hidden.length=0;scene.background=background;scene.overrideMaterial=override;
      renderer.setRenderTarget(target);renderer.setClearColor(savedColor,alpha);
      renderer.autoClear=auto;renderer.shadowMap.enabled=shadow;
    }
  };
}
