import {
  BoxGeometry, BufferGeometry, Color, DataTexture, DirectionalLight, Float32BufferAttribute,
  FogExp2, Group, HemisphereLight, LinearFilter, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PointLight, Scene, Sprite, SpriteMaterial,
} from 'three';

const layer=.5;
const key=(x:number,y:number,z:number)=>`${x}/${y}/${z}`;
const noise=(x:number,y:number,z:number)=>{
  const n=Math.sin(x*127.1+y*37.7+z*311.7)*43758.5453;
  return n-Math.floor(n);
};
const faces=[
  {normal:[1,0,0],corners:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],shade:.85},
  {normal:[-1,0,0],corners:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],shade:.94},
  {normal:[0,1,0],corners:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]],shade:1.18},
  {normal:[0,-1,0],corners:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],shade:.62},
  {normal:[0,0,1],corners:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],shade:.97},
  {normal:[0,0,-1],corners:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],shade:.82},
];
type Point=[number,number];
type Bounds=[number,number,number,number,number,number];

function inside(points:Point[],x:number,z:number){
  let result=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,az]=points[i]!,[bx,bz]=points[j]!;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)result=!result;
  }
  return result;
}

function voxels(){
  const cells=new Map<string,[number,number,number,number]>();
  const surfaces=new Map<string,number>();
  function put(x:number,y:number,z:number,stone:number){
    cells.set(key(x,y,z),[x,y,z,stone]);
  }
  function column(x:number,z:number,bottom:number,top:number,stone:number,walk=false){
    for(let y=bottom;y<top;y++)put(x,y,z,stone);
    if(walk)surfaces.set(key(x,0,z),top);
  }
  function block([x0,y0,z0,x1,y1,z1]:Bounds,stone:number,walk=false){
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++)column(x,z,y0,y1,stone,walk);
  }
  function slab(points:Point[],centre:Point,top:number,thickness:number,stone:number,walk=false){
    const xs=points.map(([x])=>x),zs=points.map(([,z])=>z);
    const bounds=[Math.floor(Math.min(...xs)-5),Math.ceil(Math.max(...xs)+5),
      Math.floor(Math.min(...zs)-5),Math.ceil(Math.max(...zs)+5)];
    for(let offset=0;offset<thickness;offset++){
      const level=top-offset-1;
      const shrink=1-Math.max(0,offset-3)/thickness*.65;
      const lip=offset>2&&offset<8?.04:0;
      for(let z=bounds[2]!;z<bounds[3]!;z++)for(let x=bounds[0]!;x<bounds[1]!;x++){
        const [cx,cz]=centre,grain=noise(x,Math.floor(offset/3),z)-.5;
        const nx=cx+(x+.5-cx+grain*.93)/(shrink+lip);
        const nz=cz+(z+.5-cz+grain*.86)/(shrink+lip);
        if(!inside(points,nx,nz))continue;
        put(x,level,z,stone);
        if(walk&&offset===0)surfaces.set(key(x,0,z),top);
      }
    }
  }
  function mesh(name:string,material:MeshStandardMaterial){
    const vertices:number[]=[],normals:number[]=[],colours:number[]=[],indices:number[]=[];
    const palette=['#59636c','#485559','#61635f','#46575d','#394950'].map(value=>new Color(value));
    const colour=new Color();
    for(const [x,y,z,stone] of cells.values()){
      for(const {normal,corners,shade} of faces){
        const [dx,dy,dz]=normal;
        if(cells.has(key(x+dx!,y+dy!,z+dz!)))continue;
        const base=vertices.length/3;
        const band=.92+.12*Math.sin(y*.61+x*.12-z*.13);
        const chip=.81+.33*noise(x,y,z);
        colour.copy(palette[stone]!).multiplyScalar(band*chip*shade);
        for(const [u,v,w] of corners){
          vertices.push(x+u!,layer*(y+v!),z+w!);
          normals.push(...normal);
          colours.push(colour.r,colour.g,colour.b);
        }
        indices.push(base,base+1,base+2,base,base+2,base+3);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new Float32BufferAttribute(colours,3));
    geometry.setIndex(indices);geometry.computeBoundingSphere();
    const result=new Mesh(geometry,material);
    result.name=name;result.receiveShadow=true;result.castShadow=true;
    return result;
  }
  return {block,column,slab,mesh,ground:(x:number,z:number)=>{
    const ix=Math.floor(x),iz=Math.floor(z),y=surfaces.get(key(ix,0,iz));
    return y===undefined||cells.has(key(ix,y,iz))?undefined:y*layer;
  }};
}

function mistTexture(){
  const w=128,h=64,rgba=new Uint8Array(w*h*4);
  // Interpolated seeded noise keeps each distant cloud soft at all view angles.
  function field(x:number,y:number){
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    const blend=(t:number)=>t*t*(3-2*t);
    return MathUtils.lerp(
      MathUtils.lerp(noise(a,b,7),noise(a+1,b,7),blend(u)),
      MathUtils.lerp(noise(a,b+1,7),noise(a+1,b+1,7),blend(u)),blend(v));
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)/w,v=(y+.5)/h;
    const envelope=Math.max(0,1-((u-.5)*2)**2-((v-.5)*2)**2);
    const clouds=.72*field(u*7+4,v*4)+.28*field(u*19,v*11+8);
    const index=(x+y*w)*4;
    rgba.set([255,255,255,Math.round(255*envelope**1.9*clouds)],index);
  }
  const texture=new DataTexture(rgba,w,h);
  texture.magFilter=texture.minFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function createIslandPreviewScene(){
  const scene=new Scene();
  scene.name='虚空岛 · 断崖战台';
  scene.background=new Color('#14262e');
  scene.fog=new FogExp2('#24414a',.013);
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.89,metalness:.035});
  const island=voxels();
  island.slab([[-17,-19],[3,-22],[13,-18],[20,-12],[20,2],[17,8],[17,13],
    [10,18],[-7,19],[-16,16],[-20,7],[-21,-4]],[-1,-1],0,42,0,true);
  island.slab([[-37,23],[-38,12],[-34,2],[-25,0],[-20,9],[-21,19],[-25,26]],
    [-29,14],5,43,1);
  // The entry is a carved volume. Its three walls frame the lamp from the arena.
  island.block([-35,5,10,-32,26,21],1);
  island.block([-27,5,11,-23,22,20],1);
  island.block([-32,5,10,-27,23,13],1);
  island.block([-32,16,13,-27,23,20],1);
  island.block([-36,23,10,-29,28,15],1);
  island.block([-32,-4,13,-27,5,24],2,true);
  island.block([-28,-5,20,-22,5,24],2,true);
  for(let i=0;i<5;i++){
    const x=-22+i;
    island.block([x,-14,19-Math.floor(i/2),x+1,4-i,24-Math.floor(i/2)],2,true);
  }
  island.block([-17,-17,14,-11,0,22],0,true);
  island.block([-12,-17,14,-7,0,23],0,true);
  // Use the same physical edges for the visible deck and the walkable surface.
  for(const [x,z,h] of [[-15,12,1],[-16,11,2],[-17,9,2],[16,-10,1],[17,-9,2],[-12,-17,2],[-11,-18,1]]){
    island.column(x!,z!,0,h!,1);
  }
  for(let i=0;i<11;i++){
    const z=-21-i,x=-6+Math.floor(i/3);
    island.block([x,-14,z,x+5,Math.floor(i*.55),z+1],1);
  }
  scene.add(island.mesh('主战台、洞口与贴崖石阶',material));

  const rim=voxels();
  rim.slab([[24,20],[22,13],[26,3],[26,-5],[31,-10],[37,-8],[41,2],[39,12],[32,18]],
    [31,6],-17,31,3);
  for(let i=0;i<9;i++)rim.block([28+i,-19,8-Math.floor(i*.4),29+i,-16+Math.floor(i*.48),12-Math.floor(i*.4)],2);
  rim.slab([[-11,-54],[6,-60],[32,-52],[35,-37],[30,-25],[19,-28],[7,-32],[-5,-36]],
    [13,-47],43,31,4);
  rim.slab([[-65,-40],[-40,-55],[-32,-43],[-36,-27],[-48,-22],[-62,-28]],[-50,-36],16,38,4);
  rim.slab([[-52,8],[-39,6],[-32,-2],[-31,-14],[-52,-17],[-59,-6]],[-44,-6],8,28,4);
  rim.slab([[41,-41],[47,-50],[65,-46],[61,-29],[50,-26]], [54,-40],1,28,4);
  rim.slab([[42,-13],[59,-20],[66,-17],[67,-9],[51,-3]], [56,-12],-26,25,4);
  scene.add(rim.mesh('断开的下层台、悬岩及远崖',material));

  const lampGeo=new BoxGeometry(.32,.54,.34);
  const lampMat=new MeshBasicMaterial({color:'#ffb158'});
  const lamp=new Mesh(lampGeo,lampMat);lamp.position.set(-31.4,4.5,15.45);scene.add(lamp);
  const lantern=new PointLight('#ffb36b',78,12,2);lantern.position.set(-30.8,4.8,15.8);scene.add(lantern);
  scene.add(new HemisphereLight('#a0c6d9','#38746f',2.05));
  const light=new DirectionalLight('#d7edff',2.72);
  light.position.set(-27,43,-16);light.target.position.set(0,0,4);
  light.castShadow=true;light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-44,right:44,top:44,bottom:-44,near:.2,far:145});
  scene.add(light,light.target);

  const texture=mistTexture();
  const fogLayers=[
    [-3,-18,19,37,15,.36],[21,-10,16,32,12,.28],[28,-17,-9,42,19,.38],
    [38,-14,8,43,16,.36],[-22,-18,1,36,14,.31],[-27,-5,-19,42,11,.27],
    [13,-8,-31,48,15,.39],[-6,4,-43,49,15,.26],[34,1,-43,51,13,.24],
    [-25,-4,-49,32,15,.33],[10,-18,-2,44,23,.28],
  ].map(([x,y,z,w,h,opacity],i)=>{
    const card=new Sprite(new SpriteMaterial({color:i<5?'#598e8a':'#648d94',map:texture,
      transparent:true,depthWrite:false,opacity:opacity!}));
    card.scale.set(w!,h!,1);scene.add(card);
    return {card,x:x!,y:y!,z:z!,phase:1.8*i};
  });
  const wild=new Group();scene.add(wild);
  const debrisGeometry=new BoxGeometry(1,1,1);
  const debrisMaterial=new MeshStandardMaterial({color:'#48575b',roughness:.91});
  const debris=Array.from({length:20},(_,i)=>{
    const mesh=new Mesh(debrisGeometry,debrisMaterial);
    const x=22+noise(i,4,9)*21,y=-25+noise(i,2,3)*18,z=-24+noise(i,11,9)*57;
    const size=.24+noise(i,2,7)*1.25;
    mesh.scale.set(size,size*(.6+noise(i,3,1)),size);wild.add(mesh);
    return {mesh,x,y,z,phase:i*1.83};
  });
  function animate(seconds:number){
    for(const {card,x,y,z,phase} of fogLayers){
      const t=seconds*.09+phase;
      card.position.set(x+4.5*Math.sin(t),y+1.25*Math.sin(t*.8+phase),z+3.6*Math.cos(t*.73));
    }
    for(const {mesh,x,y,z,phase} of debris){
      const t=seconds*.21+phase;
      mesh.position.set(x+.8*Math.cos(t*.65),y+.9*Math.sin(t),z+.54*Math.sin(t*.78));mesh.rotation.y=t*.12;
    }
    lantern.intensity=78+5*Math.sin(seconds*5.4)+3*Math.sin(seconds*8.7);
  }
  animate(0);
  return {scene,ground:island.ground,animate,metrics:{fogLayers:fogLayers.length,floatingBlocks:debris.length},
    dispose(){
      scene.traverse(node=>{if(node instanceof Mesh&&node.geometry!==debrisGeometry&&node.geometry!==lampGeo)node.geometry.dispose();});
      lampGeo.dispose();lampMat.dispose();debrisGeometry.dispose();debrisMaterial.dispose();
      for(const {card} of fogLayers)card.material.dispose();
      texture.dispose();material.dispose();scene.clear();
    },
  };
}
