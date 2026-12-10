import * as T from 'three';

// One tile spans 80 cm of steel. A second set of coordinates marks the actual
// borders of each fabricated part, so only exposed edges lose their paint.
export function foundryFaceUv(p,normal,scale,tint,bounds) {
  const ax=Math.abs(normal.x),ay=Math.abs(normal.y),az=Math.abs(normal.z);
  const u=ax>=az && ax>ay?'z':'x',v=ay>=ax && ay>=az?'z':'y';
  const edge=axis=>(p[axis]-bounds.min[axis])/Math.max(.0001,bounds.max[axis]-bounds.min[axis]);
  const offset=tint.charCodeAt(0)*.073+tint.length*.271;
  return [p[u]*scale[u]/.8+offset,p[v]*scale[v]/.8-offset,edge(u),edge(v)];
}

const side=256;
function randomSequence(seed) {
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Periodic value noise. Different periods give rolled steel a brushed grain,
// broad uneven paint and isolated spots of oxidation.
function noiseTile(w,h,random) {
  const grid=Float32Array.from({length:w*h},random);
  return (x,y)=>{
    const px=x*w/side,py=y*h/side,ix=Math.floor(px),iy=Math.floor(py);
    const nextX=(ix+1)%w,nextY=(iy+1)%h;
    const fx=px-ix,fy=py-iy,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
    return T.MathUtils.lerp(T.MathUtils.lerp(grid[iy*w+ix],grid[iy*w+nextX],sx),
      T.MathUtils.lerp(grid[nextY*w+ix],grid[nextY*w+nextX],sx),sy);
  };
}

function steelMap() {
  const data=new Uint8Array(side*side*4),rand=randomSequence(85317);
  const cloudy=noiseTile(5,5,rand),pitting=noiseTile(28,28,rand),grain=noiseTile(9,128,rand);
  const clamp=T.MathUtils.clamp;
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=4*(y*side+x),cloud=cloudy(x,y),pit=pitting(x,y),brush=grain(x,y);
    data[i]=255*clamp(.50+(cloud-.50)*.63+(pit-.50)*.32+(brush-.50)*.25+(rand()-.5)*.13,0,1);
    data[i+2]=255*clamp((.58*cloud+.42*pit-.55)*4.9,0,.84);
  }
  function dab(x,y,channel,strength){
    const col=(Math.round(x)+side)%side,row=(Math.round(y)+side)%side;
    const i=4*(row*side+col)+channel;
    data[i]=Math.max(data[i],Math.round(255*strength));
  }
  // Handling scratches have a dark groove and an intermittent bright lip.
  for(let i=0;i<140;i++){
    const x=rand()*side,y=rand()*side,length=3+rand()**2*34;
    const angle=i%4===0?1.14+rand()*.45:-.55+rand()*.9;
    const dx=Math.cos(angle),dy=Math.sin(angle);
    for(let s=0;s<length;s++){
      const px=x+dx*s,py=y+dy*s,intensity=Math.sin(Math.PI*s/length)**.5;
      dab(px,py,3,intensity*(.50+.34*rand()));
      if(rand()>.24)dab(px-dy,py+dx,1,intensity*(.32+.55*rand()));
    }
  }
  const texture=new T.DataTexture(data,side,side,T.RGBAFormat);
  texture.name='熔炉监工·钢板磨损';texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return texture;
}

export function createFoundryFinish(material) {
  const texture=steelMap();
  material.map=texture;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec2 foundryEdge; varying vec2 plateUv;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nplateUv=foundryEdge;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 plateUv;')
      .replace('#include <map_fragment>','vec4 finish=texture2D(map,vMapUv);')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 inset=min(plateUv,1.-plateUv);
        float rim=1.-smoothstep(.002,.028,min(inset.x,inset.y));
        float wear=max(finish.g,rim*smoothstep(.37,.72,finish.r));
        diffuseColor.rgb*=mix(.64,1.34,finish.r)*(1.-.43*finish.a);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.150,.078,.037),finish.b*.33);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.44,.41),wear*.58);`)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.13*finish.b-.32*wear,.25,1.);')
      .replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.66,wear);');
  };
  material.customProgramCacheKey=()=>'overseer-industrial-steel';
  return texture;
}
