import * as T from 'three';
import {clamp,mix} from './duel.ts';

export const tau=Math.PI*2;
export function seed(n:number){
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
export const swatch=(s:string|number,k=1)=>new T.Color(s).multiplyScalar(k);
export function group(parent:T.Object3D,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
export function flat(col:string,k=1){
  return new T.MeshBasicMaterial({color:swatch(col,k),side:T.DoubleSide});
}
export function glow(col:string,k=1,alpha=1){
  return new T.MeshBasicMaterial({color:swatch(col,k),side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,opacity:alpha,depthWrite:false});
}
export function mesh<G extends T.BufferGeometry,M extends T.Material>(parent:T.Object3D,geo:G,mat:M,x=0,y=0,z=0){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;
}
export function hoop(parent:T.Object3D,r:number,w:number,mat:T.Material,x=0,y=0,z=0,start=0,len=tau){
  return mesh(parent,new T.RingGeometry(r-w,r,Math.max(12,Math.floor(len*24)),1,start,len),mat,x,y,z);
}
const faces=[
  [1,0,0, 5,1,3,7,.79],[-1,0,0, 0,4,6,2,.57],
  [0,1,0, 6,7,3,2,1.5],[0,-1,0, 0,1,5,4,.36],
  [0,0,1, 4,5,7,6,.88],[0,0,-1, 1,0,2,3,1.13],
];
// Static block batches use independent corners for edge light and base occlusion.
// Right/up/forward are bits 0/1/2. The same geometry is also shared by animated parts.
export class Stones{
  p:number[]=[]; n:number[]=[]; c:number[]=[]; indices:number[]=[];
  box(x:number,y:number,z:number,w:number,h:number,d:number,tint:string|T.Color,k=1,topOnly=false){
    const color=typeof tint==='string'?swatch(tint):tint;
    for(const [nx,ny,nz,a,b,c,d1,shade] of faces){
      if(topOnly&&ny!==1)continue;
      const start=this.p.length/3;
      for(const v of [a,b,c,d1]){
        const right=!!(v&1),top=!!(v&2),back=!!(v&4);
        this.p.push(x+w*(right?.5:-.5),y+h*(top?.5:-.5),z+d*(back?.5:-.5));
        this.n.push(nx,ny,nz);
        const value=k*shade*(ny===0?(top?1.13:.61):back?.92:1.06);
        this.c.push(color.r*value,color.g*value,color.b*value);
      }
      this.indices.push(start,start+1,start+2,start,start+2,start+3);
    }
    return this;
  }
  build(parent:T.Object3D,mat:T.Material=new T.MeshBasicMaterial({vertexColors:true}),name=''){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.setIndex(this.indices);g.computeBoundingSphere();
    const result=mesh(parent,g,mat);result.name=name;result.receiveShadow=true;return result;
  }
}
const rand=seed(371);
const lattice=Float32Array.from({length:256*256},rand);
function field(x:number,y:number){
  const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
  const i=a&255,j=(a+1)&255,k=(b&255)*256,l=((b+1)&255)*256;
  return mix(mix(lattice[k+i],lattice[k+j],u*u*(3-2*u)),mix(lattice[l+i],lattice[l+j],u*u*(3-2*u)),v*v*(3-2*v));
}
export function fbm(x:number,y:number,n=6){
  let f=0,a=.51;
  for(let i=0;i<n;i++){f+=a*field(x,y);[x,y]=[1.81*x+.99*y+12,1.81*y-.99*x-4];a*=.5;}
  return f;
}
function texture(width:number,height:number,rgba:Uint8Array){
  // Bind generated pixels as a live canvas source so the first draw never races a bulk texture upload.
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}
export function haze(noisy=false){
  const size=noisy?256:96,rgba=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const f=noisy?fbm(u*2+3*field(u+2,v+1),v*3+4):1;
    const alpha=noisy?clamp((f-.24)*2.8)*clamp(1-u*u-v*v)**1.65:clamp(1-Math.sqrt(u*u+v*v))**2.8;
    rgba.set([255,255,255,Math.round(255*alpha)],(y*size+x)*4);
  }
  return texture(size,size,rgba);
}
export function mist(parent:T.Object3D,map:T.Texture,x:number,y:number,z:number,w:number,h:number,color:string,s=1,add=true){
  const mat=new T.SpriteMaterial({map,color:swatch(color,s),transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending});
  const m=new T.Sprite(mat);m.position.set(x,y,z);m.scale.set(w,h,1);parent.add(m);return m;
}
// Domain-warped cloud density and radial scattering around the occulted star.
// Its centre is fixed to the horizon, independent from the camera's dolly.
export function heavens(){
  const w=1536,h=864,data=new Uint8Array(w*h*4),dither=seed(300);
  for(let i=0;i<w*h;i++){
    const u=(i%w+.5-w*.5)/h,v=(Math.floor(i/w)+.5-h*.5)/h;
    const r=Math.hypot(u,v-.194),a=Math.atan2(v-.194,u);
    const f=fbm(3*u,4*v+31,4),g=fbm(5*u+2*f,7*v+f,5);
    const value=fbm(6*u+f*1.7,11*v+g*2.1+4,7);
    const depth=clamp(.36+1.4*value-.56*g-.47*f);
    const ray=.78+.44*field(56*a,2)+.2*field(193*a,8);
    const corona=Math.exp(-Math.max(0,r-.135)*10.7)*ray;
    const light=clamp(.64-(v-.02)*1.38+.34*f-.5*g);
    const edge=clamp(.98-depth*1.08);
    const power=light*(.15+1.19*edge);
    const hot=corona*(.18+edge*1.7)+Math.exp(-Math.abs(v-.026)*11)*edge*.67;
    const grit=dither()*3;
    data[i*4]=Math.min(255,12+74*power+199*hot+grit);
    data[i*4+1]=Math.min(255,18+129*power+90*hot+grit);
    data[i*4+2]=Math.min(255,33+153*power+33*hot+grit);
    data[i*4+3]=255;
  }
  const map=texture(w,h,data);map.colorSpace=T.SRGBColorSpace;return map;
}
export function disposeTree(root:T.Object3D){
  const geos=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),maps=new Set<T.Texture>();
  root.traverse(n=>{
    if(n instanceof T.Mesh||n instanceof T.Sprite){
      if(n instanceof T.Mesh)geos.add(n.geometry);
      for(const m of Array.isArray(n.material)?n.material:[n.material]){
        materials.add(m);if(m.map)maps.add(m.map);
      }
    }
  });
  for(const asset of [...geos,...materials,...maps])asset.dispose();
  root.clear();
}
