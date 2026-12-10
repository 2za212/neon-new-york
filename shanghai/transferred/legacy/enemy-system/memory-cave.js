import * as T from 'three';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';
import {createMemoryChamberWorld,createCavePortal} from './memory-cave-worlds.js';

// Center lines are used to carve the rock, illuminate the openings and grade
// the floor. Each control point gives x, z and the radius at ankle height.
const tunnels = [
  [[0,23,7],[1,13,8],[-1,4,11.5],[0,-5,11],[0,-8,7.5]],
  [[0,-5,8],[-9,-16,7.5],[-18,-28,6.4],[-25,-38,5.8],[-30,-40,4.8]],
  [[0,-5,8],[10,-16,7.1],[20,-28,6.2],[15,-40,5.2],[10,-44,4.5]],
];
const cell=1, minX=-40, minZ=-53, nx=78, nz=89;
const levels=[-.8,.48,1.12,1.92,2.88,4.16,5.76,7.52,9.60,11.52,13.76,16,18.56,21.12,23.68,26.24,28.8,32];
const clamp=T.MathUtils.clamp;

function tunnelDistance(x,z){
  let margin=-Infinity, axis=Infinity;
  for(const path of tunnels)for(let n=1;n<path.length;n++){
    const [ax,az,ar]=path[n-1],[bx,bz,br]=path[n];
    const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    const d=Math.hypot(x-ax-t*dx,z-az-t*dz);
    margin=Math.max(margin,ar+t*(br-ar)-d);
    axis=Math.min(axis,d);
  }
  return {margin,axis};
}

function grain(x,z,seed=0){
  const n=Math.sin(x*127.1+z*311.7+seed*31.41)*43758.5453;
  return n-Math.floor(n);
}

function createRock(scene){
  const nk=levels.length-1, air=new Uint8Array(nx*nz*nk),floor=new Float32Array(nx*nz);
  const margins=new Float32Array(nx*nz),axes=new Float32Array(nx*nz);
  const index=(i,j)=>j*nx+i;
  function open(i,j,k){
    return i>=0&&i<nx&&j>=0&&j<nz&&k>=0&&k<nk&&air[(k*nz+j)*nx+i]===1;
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=minX+(i+.5)*cell,z=minZ+(j+.5)*cell,idx=index(i,j);
    const {margin,axis}=tunnelDistance(x,z);
    const fracture=.72*Math.sin(z*.46+x*.13)+.52*Math.cos(x*.61-z*.19)+.29*Math.cos(z*1.08+x*.58);
    margins[idx]=margin+fracture;axes[idx]=axis;
    floor[idx]=.08*Math.round(Math.max(0,3.5-margin*.58)+.45*Math.sin(x*.64+z*.37));
    const vault=(z > -14 ? 25 : x<0 ? 17.5 : 21) + 2.4*Math.cos(x*.21-z*.16)+1.3*Math.sin(x*.59+z*.13);
    for(let k=0;k<nk;k++){
      const y=(levels[k]+levels[k+1])*.5;
      // Cliffs flare into the chamber overhead before the vault folds in.
      const shelf=Math.min(1,Math.max(0,(y-2)/5))*(1.8+1.4*Math.sin(y*.76+z*.24)+.8*Math.cos(x*.35+y*.45));
      const crown=Math.max(0,y-vault*.6);
      if(y<vault&&margin+fracture+shelf>crown*crown*.102)air[(k*nz+j)*nx+i]=1;
    }
  }

  const coords=[],normals=[],colors=[],indices=[],stoneCorners=new Map();
  let smoothRock=false;
  function face(a,b,c,d,normal,color){
    const start=coords.length/3;
    coords.push(...a,...b,...c,...d);
    for(let n=0;n<4;n++){normals.push(...normal);colors.push(color.r,color.g,color.b);}
    indices.push(start,start+1,start+2,start,start+2,start+3);
    if(smoothRock){
      const corners=[a,b,c,d].map((p,n)=>{
        const key=p.join('/');
        if(!stoneCorners.has(key))stoneCorners.set(key,{p,neighbors:new Set(),indices:[]});
        const corner=stoneCorners.get(key);corner.indices.push((start+n)*3);return corner;
      });
      for(let n=0;n<4;n++){
        corners[n].neighbors.add(corners[(n+1)%4]);corners[n].neighbors.add(corners[(n+3)%4]);
      }
    }
  }
  const basalt=new T.Color('#546373'), shale=new T.Color('#343e50'), mineral=new T.Color('#81949b');
  const wet=new T.Color('#465d65'), silt=new T.Color('#6a7779'), faceColor=new T.Color();
  function cliffColor(i,j,k,shade){
    const band=Math.sin(k*1.72+i*.13+j*.09)*.5+.5;
    faceColor.copy(shale).lerp(basalt,.18+.74*band);
    const seam=Math.sin(i*.11+j*.09-k*2.32)+.19*Math.cos(j*.5+i*.44);
    if(seam>.96)faceColor.lerp(mineral,.28);
    return faceColor.multiplyScalar(shade*(.90+.2*grain(i,j,k)));
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=minX+i*cell,z=minZ+j*cell,X=x+cell,Z=z+cell,idx=index(i,j);
    smoothRock=false;
    if(open(i,j,0)){
      const y=floor[idx];
      const river=.5+.5*Math.sin(x*.49+z*.28+.8*Math.cos(z*.34));
      const bank=clamp((axes[idx]-1)/7,0,1);
      faceColor.copy(wet).lerp(silt,.25+bank*.35+river*.24);
      faceColor.multiplyScalar(.86+.1*grain(i,j)+.13*Math.sin(x*.23+z*.43));
      face([x,y,z],[x,y,Z],[X,y,Z],[X,y,z],[0,1,0],faceColor);
      for(const [di,dj,n,a,b] of [
        [-1,0,[-1,0,0],[x,y,Z],[x,y,z]],[1,0,[1,0,0],[X,y,z],[X,y,Z]],
        [0,-1,[0,0,-1],[x,y,z],[X,y,z]],[0,1,[0,0,1],[X,y,Z],[x,y,Z]]]){
        const low=floor[index(i+di,j+dj)];
        if(open(i+di,j+dj,0)&&low<y)
          face(a,b,[b[0],low,b[2]],[a[0],low,a[2]],n,faceColor);
      }
    }
    smoothRock=true;
    for(let k=0;k<nk;k++){
      if(!open(i,j,k))continue;
      const y=levels[k],Y=levels[k+1];
      // Faces point into the void. Closed cells only contribute their exposed skin.
      if(!open(i-1,j,k))face([x,y,Z],[x,y,z],[x,Y,z],[x,Y,Z],[1,0,0],cliffColor(i,j,k,.95));
      if(!open(i+1,j,k))face([X,y,z],[X,y,Z],[X,Y,Z],[X,Y,z],[-1,0,0],cliffColor(i,j,k,1.03));
      if(!open(i,j-1,k))face([x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[0,0,1],cliffColor(i,j,k,1.04));
      if(!open(i,j+1,k))face([X,y,Z],[x,y,Z],[x,Y,Z],[X,Y,Z],[0,0,-1],cliffColor(i,j,k,.90));
      if(!open(i,j,k+1))face([x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z],[0,-1,0],cliffColor(i,j,k,.77));
      if(k>0&&!open(i,j,k-1))face([x,y,z],[x,y,Z],[X,y,Z],[X,y,z],[0,1,0],cliffColor(i,j,k,1.18));
    }
  }
  // Round the shared edges of the excavated volume while keeping its metre
  // grid as the collision envelope. Flat-shaded strata retain their facets.
  for(let pass=0;pass<2;pass++){
    for(const corner of stoneCorners.values()){
      const mean=[0,0,0];
      for(const nb of corner.neighbors)for(let a=0;a<3;a++)mean[a]+=nb.p[a]/corner.neighbors.size;
      corner.next=corner.p.map((v,a)=>v+.58*(mean[a]-v));
    }
    for(const corner of stoneCorners.values())corner.p=corner.next;
  }
  for(const corner of stoneCorners.values())for(const i of corner.indices)
    for(let a=0;a<3;a++)coords[i+a]=corner.p[a];
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  geo.computeVertexNormals();
  const rock=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.89}));
  rock.name='层岩与洞床';rock.receiveShadow=true;scene.add(rock);

  // Merge contiguous boundary cells. The physique and camera see the same rock
  // as the renderer, including ledges and vaults, without colliding each quad.
  const colliders=[];
  for(let k=0;k<nk;k++){
    let prior=new Map();
    for(let j=0;j<nz;j++){
      const row=new Map();
      function exposed(i){
        return !open(i,j,k)&&(open(i-1,j,k)||open(i+1,j,k)||open(i,j-1,k)||open(i,j+1,k)||open(i,j,k-1)||open(i,j,k+1));
      }
      for(let i=0;i<nx;){
        if(!exposed(i)){i++;continue;}
        const start=i++;
        while(i<nx&&exposed(i))i++;
        const key=start+'/'+i;
        let b=prior.get(key);
        if(b)b.max.z=minZ+(j+1)*cell;
        else{
          b=new T.Box3(new T.Vector3(minX+start*cell,levels[k],minZ+j*cell),
            new T.Vector3(minX+i*cell,levels[k+1],minZ+(j+1)*cell));colliders.push(b);
        }
        row.set(key,b);
      }
      prior=row;
    }
  }
  const cellAt=(x,z)=>[Math.floor((x-minX)/cell),Math.floor((z-minZ)/cell)];
  function ground(x,z){const [i,j]=cellAt(x,z);return open(i,j,0)?floor[index(i,j)]:0;}
  function playable(x,z,r=0){return [[-r,-r],[r,-r],[-r,r],[r,r]].every(([dx,dz])=>{
    const [i,j]=cellAt(x+dx,z+dz);return open(i,j,0);
  });}
  return {colliders,ground,playable,margins};
}

function addMinerals(scene,ground,margins){
  const chips=[],matrix=new T.Matrix4(),quat=new T.Quaternion(),p=new T.Vector3(),size=new T.Vector3();
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const edge=margins[j*nx+i],r=grain(i,j,21);
    if(edge<1||edge>5.1||r<.78)continue;
    const x=minX+i+.5,z=minZ+j+.5;
    for(let n=0;n<2+Math.floor(r*2);n++){
      const px=x+(grain(i,j,n+33)-.5),pz=z+(grain(i,j,n+45)-.5);
      p.set(px,ground(px,pz)+.035,pz);
      size.set(.12+grain(i,j,n+3)*.55,.06+grain(i,j,n+9)*.09,.12+grain(i,j,n+16)*.38);
      quat.setFromAxisAngle(new T.Vector3(0,1,0),Math.round(grain(i,j,n)*3)*Math.PI/12);
      chips.push(matrix.compose(p,quat,size).clone());
    }
  }
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:'#637276',roughness:.71}),chips.length);
  mesh.name='岸边碎页岩';chips.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
}

// A soft, view-facing cross section through the light from a high seam.
function addShaft(scene,top,bottom,width,color,strength){
  const a=new T.Vector3(...top),b=new T.Vector3(...bottom);
  const material=new T.ShaderMaterial({
    uniforms:{a:{value:a},b:{value:b},beamWidth:{value:width},tint:{value:new T.Color(color)},strength:{value:strength}},
    vertexShader:`uniform vec3 a,b;uniform float beamWidth;varying vec2 st;varying float eyeDepth;
    void main(){st=uv;vec3 center=mix(b,a,uv.y);
      vec3 side=normalize(cross(normalize(a-b),normalize(cameraPosition-center)));
      vec3 p=center+side*(uv.x-.5)*beamWidth*mix(1.,.34,uv.y);
      vec4 viewPos=viewMatrix*vec4(p,1.);eyeDepth=-viewPos.z;
      gl_Position=projectionMatrix*viewPos;}`,
    fragmentShader:`uniform vec3 tint;uniform float strength;varying vec2 st;varying float eyeDepth;
    void main(){float s=st.x*2.-1.;float edge=exp(-s*s*7.)*(1.-smoothstep(.64,1.,abs(s)));
      float fade=smoothstep(0.,.22,st.y)*(1.-smoothstep(.88,1.,st.y));
      fade*=smoothstep(1.,5.,eyeDepth)*(1.-.84*smoothstep(18.,46.,eyeDepth));
      gl_FragColor=vec4(tint,strength*edge*fade);
      #include <colorspace_fragment>
    }`,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  });
  const beam=new T.Mesh(new T.PlaneGeometry(1,1),material);
  beam.name='岩隙漏光';beam.frustumCulled=false;scene.add(beam);
}

const gate={x:12,z:-18,dx:.64,dz:-.768};
function depthAtGate(x,z){return (x-gate.x)*gate.dx+(z-gate.z)*gate.dz;}

// Cross-sections give the mist depth from the side as well as head on. A
// fixed, full-width bank seals the rock edge. The freestanding wisps travel
// toward the junction in world space and fade before their positions repeat.
function addBranchMist(scene){
  const shader=new T.ShaderMaterial({
    uniforms:{time:{value:0},seed:{value:0},density:{value:1},veil:{value:0},pale:{value:0},
      caveTint:{value:scene.fog.color}},
    vertexShader:`varying vec2 st;varying vec3 distances;
      void main(){
        st=uv;vec4 p=modelMatrix*vec4(position,1.);vec4 viewPos=viewMatrix*p;
        vec3 planeNormal=normalize(modelMatrix[2].xyz);
        float planeGap=abs(dot(cameraPosition-modelMatrix[3].xyz,planeNormal));
        distances=vec3(-viewPos.z,planeGap,p.y);gl_Position=projectionMatrix*viewPos;
      }`,
    fragmentShader:`varying vec2 st;varying vec3 distances;uniform vec3 caveTint;
      uniform float time,seed,density,veil,pale;
      float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
      float clouds(vec2 p){return .54*noise(p)+.28*noise(p*2.09+8.)+.13*noise(p*4.13+17.)+.05*noise(p*8.23);}
      void main(){
        vec2 p=st*vec2(6.8,3.7)+vec2(seed,time*-.18);
        float shape=clouds(p+vec2(.65*noise(p*.64+time*.11),.38*noise(p.yx+seed)));
        float side=abs(st.x*2.-1.);
        float bank=(1.-smoothstep(.32,1.,side))*(1.-smoothstep(.23,.98,st.y+.36*(.5-shape)));
        float body=(1.-smoothstep(.7,1.,side))*(1.-smoothstep(.60,1.,st.y));
        float alpha=mix(bank*smoothstep(.19,.76,shape),body*(.89+.1*shape),veil);
        float silver=clamp(shape*.94+pow(max(0.,1.-side),3.)*.29,0.,1.);
        vec3 dark=mix(vec3(.0018,.0022,.0045),vec3(.036,.043,.062),shape*shape*shape);
        vec3 pearl=mix(vec3(.25,.33,.37),vec3(.71,.76,.79),silver);
        float eyeFade=smoothstep(1.2,5.8,distances.x)*smoothstep(.55,2.7,distances.y);
        float baseFade=smoothstep(.015,.18,st.y)*smoothstep(-.09,.57,distances.z+(shape-.5)*.27);
        float farHaze=smoothstep(18.,46.,distances.x);
        vec3 color=mix(mix(dark,pearl,pale),caveTint,.72*farHaze);
        gl_FragColor=vec4(color,min(.985,alpha*density)*eyeFade*baseFade*(1.-.79*farHaze));
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  });
  const quad=new T.PlaneGeometry(),sections=[];
  function section(x,z,dx,dz,w,h,base,options){
    const m=shader.clone(),plane=new T.Mesh(quad,m);
    m.uniforms.pale.value=options.pale?1:0;
    m.uniforms.veil.value=options.veil??0;
    m.uniforms.seed.value=sections.length*13.43;
    plane.name=options.pale?'银白洞雾':'外涌墨雾';
    plane.position.set(x,base+h*.5,z);
    plane.scale.set(w,h,1);plane.rotation.y=Math.atan2(dx,dz);
    scene.add(plane);
    sections.push({plane,x,z,dx,dz,...options});
  }
  // Steady bank deeper inside the left opening. Near wisps stay low, leaving
  // the playable approach and the silver-lit interaction spot visible.
  section(-13,-21,.63,.78,16,6,-.7,{pale:true,alpha:.70,veil:.24});
  section(-18,-28,.6,.8,14,8,-.7,{pale:true,alpha:.62,veil:.21});
  section(-25,-38,.6,.8,10,3.8,-.35,{pale:true,alpha:.40,veil:.10});
  for(let i=0;i<3;i++)
    section(-12,-20,.63,.78,12-i,1.1+i*.58,-.2,{pale:true,alpha:.63,travel:4.5,phase:i/3});
  section(gate.x+gate.dx*.7,gate.z+gate.dz*.7,-gate.dx,-gate.dz,22,17,-1,{alpha:1,veil:1});
  section(gate.x,gate.z,-gate.dx,-gate.dz,21,11,-.5,{alpha:.93,veil:.60});
  for(let i=0;i<5;i++)
    section(gate.x,gate.z,-gate.dx,-gate.dz,17-i*.85,1.75+(i%3)*.95,-.35,
      {alpha:1.05,travel:8.5,phase:i/5});
  shader.dispose();
  let time=0,opacity=1;
  return function update(dt,open){
    time+=dt;
    opacity=T.MathUtils.damp(opacity,open?0:1,open?2.15:6,dt);
    for(const s of sections){
      const visible=s.pale?1:opacity;
      s.plane.visible=visible>.004;
      if(!s.plane.visible)continue;
      const u=s.plane.material.uniforms;u.time.value=time;
      let strength=s.alpha;
      if(s.travel){
        const phase=(s.phase+time*(s.pale?.074:.115))%1;
        s.plane.position.x=s.x+s.dx*s.travel*phase;
        s.plane.position.z=s.z+s.dz*s.travel*phase;
        strength*=Math.sin(phase*Math.PI);
      }
      u.density.value=strength*visible;
    }
  };
}

// Pixel-cut pictograms are legible on both sides of each bronze fire bowl.
const symbols={
  rain:['0011100','0111110','1111111','0000000','0101010','0101010','1000100'],
  flower:['0010100','0111110','1101011','0111110','0010100','0001000','0011000'],
  leaf:['0000011','0001111','0011101','0111010','0110110','0101100','1000000'],
  sprout:['0000000','1100011','0110110','0011100','0001000','0001000','0011100'],
};

function addFireChamber(scene,rock){
  const masonry=[],hearths=[],obstacles=[],unit=new T.BoxGeometry();
  const transform=new T.Object3D();
  function block(target,x,y,z,w,h,d,tint,angle=0){
    transform.position.set(x,y,z);transform.scale.set(w,h,d);
    transform.rotation.set(0,angle,0);transform.updateMatrix();
    target.push({matrix:transform.matrix.clone(),tint});
  }
  function assemble(target,material,name){
    const mesh=new T.InstancedMesh(unit,material,target.length);
    const color=new T.Color();
    target.forEach(({matrix,tint},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(tint));});
    mesh.name=name;return mesh;
  }
  function addObstacle(x,y,z,hw,height,hd){
    const box=new T.Box3(new T.Vector3(x-hw,y-.3,z-hd),new T.Vector3(x+hw,y+height,z+hd));
    obstacles.push(box);rock.colliders.push(box);
  }
  const layout=CAVE_LAYOUT.torches;
  for(const [i,t] of layout.torches.entries()){
    const y=rock.ground(t.x,t.z),angle=Math.atan2(layout.center.x-t.x,layout.center.z-t.z);
    function base(lx,ly,lz,w,h,d,tint,rot=0){
      const x=t.x+lx*Math.cos(angle)+lz*Math.sin(angle),z=t.z-lx*Math.sin(angle)+lz*Math.cos(angle);
      block(masonry,x,y+ly,z,w,h,d,tint,angle+rot);
    }
    base(0,.11,0,.91,.26,.91,'#434d53');base(0,.30,0,.76,.16,.76,'#8c8e7f');
    base(0,.73,0,.62,.80,.62,'#526366');base(0,.78,0,.64,.62,.64,'#25383e');
    for(const side of [1,-1]){
      symbols[t.id].forEach((row,v)=>[...row].forEach((p,u)=>{
        if(p==='1')base((u-3)*.068*side,.78+(3-v)*.068,side*.326,.066,.066,.025,'#e6d9ac');
      }));
    }
    base(0,1.16,0,.77,.12,.77,'#957856');base(0,1.28,0,.92,.17,.92,'#453b36');
    base(0,1.39,0,1.03,.10,1.03,'#ad8c5e');base(0,1.46,0,.87,.09,.87,'#312a2b');
    for(const sign of [-1,1]){
      base(0,1.50,sign*.46,1.07,.16,.11,'#78664d');
      base(sign*.46,1.50,0,.11,.16,.84,'#8a7655');
    }
    addObstacle(t.x,y,t.z,.59,1.55,.59);
    const tongues=[];
    block(tongues,0,.13,0,.53,.26,.49,'#ff751e');
    block(tongues,.06,.38,0,.35,.37,.33,'#ffac36',.15);
    block(tongues,.11,.68,.01,.18,.31,.17,'#ffd76a',.15);
    block(tongues,-.15,.68,-.05,.13,.24,.14,'#ff8d3a');
    block(tongues,-.21,.43,-.04,.17,.32,.19,'#ff7a29');
    block(tongues,-.03,.20,.19,.21,.30,.15,'#ffe798');
    block(tongues,.14,1.03,-.03,.07,.10,.07,'#ffd786');
    const flame=assemble(tongues,new T.MeshBasicMaterial({toneMapped:false}),t.name+'炬火');
    flame.position.set(t.x,y+1.49,t.z);flame.visible=false;scene.add(flame);
    const light=new T.PointLight('#ffae5c',0,7,2);
    light.position.set(t.x,y+2.08,t.z);scene.add(light);
    hearths.push({id:t.id,phase:i*2.19,flame,light});
  }
  const tablet=layout.clue;
  const {x,z}=tablet,y=rock.ground(x,z),angle=.5;
  function stone(lx,ly,lz,w,h,d,tint,rot=0){
    block(masonry,x+lx*Math.cos(angle)+lz*Math.sin(angle),y+ly,z-lx*Math.sin(angle)+lz*Math.cos(angle),
      w,h,d,tint,angle+rot);
  }
  stone(0,.11,0,1.42,.24,.78,'#696b64');
  stone(0,.28,0,1.22,.18,.60,'#8b9286');
  stone(0,.98,0,1.04,1.38,.44,'#536467');
  stone(-.04,1.76,0,.97,.18,.42,'#849994');stone(-.17,1.92,0,.65,.17,.38,'#a6b6ae');
  stone(0,1.04,.23,.80,.98,.045,'#30464a');
  // Silver incisions suggest a text to examine. Keep the actual
  // clue in the interaction panel where it can be read at any display size.
  for(let row=0;row<5;row++)for(let col=0;col<5;col++){
    const gap=grain(col,row,37);
    if(gap<.17)continue;
    stone((col-2)*.13,1.33-row*.15,.258,.05+gap*.053,.025,.02,'#d0ddd3');
    if(gap>.56)stone((col-2)*.13,1.31-row*.15,.258,.018,.06,.02,'#add3ca');
  }
  addObstacle(x,y,z,.71,2,.51);
  const pieces=assemble(masonry,new T.MeshStandardMaterial({roughness:.78}),'四盏火炬与刻文石碑');
  pieces.receiveShadow=true;scene.add(pieces);
  let time=0;
  return {obstacles,setLitTorches(ids){
    const lit=new Set(ids);for(const h of hearths){h.flame.visible=lit.has(h.id);h.light.intensity=h.flame.visible?10:0;}
  },update(dt){
    time+=dt;
    for(const h of hearths){
      if(!h.flame.visible)continue;
      const a=time*7+h.phase,pulse=Math.sin(a)*.09+Math.cos(a*1.73)*.05;
      h.flame.scale.set(1-pulse*.48,1+pulse,1+Math.cos(a*1.19)*.04);
      h.flame.rotation.z=Math.cos(a*.74)*.065;h.light.intensity=10+14*pulse;
    }
  }};
}

export function createMemoryCaveWorld(zone='fork'){
  if(zone!=='fork')return createMemoryChamberWorld(zone,{addFireChamber,addShaft});
  const scene=new T.Scene();
  scene.name='记忆碎片 · 雾中洞穴';
  scene.background=new T.Color('#809498');scene.fog=new T.FogExp2('#809498',.024);
  const rock=createRock(scene);
  addMinerals(scene,rock.ground,rock.margins);
  scene.add(new T.HemisphereLight('#d1e1e4','#96908b',1.11));
  const key=new T.DirectionalLight('#d9ede9',1.5);key.position.set(-12,19,-8);scene.add(key);
  const shafts=[
    [[-7,20,-1],[-2,-1,4],5,'#c5e3df',.095,120],
    [[-15,16,-20],[-10,-1,-16],6,'#d6e3ee',.105,70],
    [[-28,14,-41],[-25,-.4,-38],4.4,'#dce7ef',.10,54],
  ];
  for(const [a,b,w,c,s,power] of shafts){
    addShaft(scene,a,b,w,c,s);
    const lamp=new T.PointLight(c,power,20,2);
    lamp.position.set(b[0],4.6,b[2]);scene.add(lamp);
  }
  const spawn=new T.Vector3(0,rock.ground(0,22),22);
  const stepMist=addBranchMist(scene);
  const rightFog=CAVE_LAYOUT.fork.rightFog;
  const transport=createCavePortal(scene,rightFog,'右洞传送阵','#c9ddd9');
  transport.position.y+=rock.ground(rightFog.x,rightFog.z);transport.visible=false;
  let gateOpen=false;
  const gateBoxes=[];
  for(let z=-31;z<=-8;z++)for(let x=1;x<=25;x++){
    if(Math.abs(depthAtGate(x+.5,z+.5))>1.5||!rock.playable(x+.5,z+.5))continue;
    gateBoxes.push(new T.Box3(new T.Vector3(x,-1,z),new T.Vector3(x+1,33,z+1)));
  }
  const staticCount=rock.colliders.length;
  rock.colliders.push(...gateBoxes);
  // Cache local collision sets; repeated motor substeps need only nearby rock.
  const buckets=new Map(),keyAt=(i,j)=>i+','+j;
  for(const box of rock.colliders){
    for(let j=Math.floor((box.min.z-1)/6);j<=Math.floor((box.max.z+1)/6);j++){
      for(let i=Math.floor((box.min.x-1)/6);i<=Math.floor((box.max.x+1)/6);i++){
        const key=keyAt(i,j);
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(box);
      }
    }
  }
  const whenOpen=new Map();
  const gates=new Set(gateBoxes);
  for(const [key,set] of buckets){
    if(set.some(box=>gates.has(box)))whenOpen.set(key,set.filter(box=>!gates.has(box)));
  }
  function setRightGateOpen(open){
    if(gateOpen===Boolean(open))return;
    gateOpen=Boolean(open);
    transport.visible=gateOpen;
    if(gateOpen)rock.colliders.splice(staticCount,gateBoxes.length);
    else rock.colliders.push(...gateBoxes);
  }
  function updateMemoryCave(dt){stepMist(dt,gateOpen);if(gateOpen)transport.rotation.y+=dt*.042;}
  updateMemoryCave(0);
  return {zone,scene,spawn,spawnHeading:Math.PI,spawnFacing:new T.Vector3(0,0,-1),
    bounds:{minX,maxX:minX+nx*cell,minZ,maxZ:minZ+nz*cell},ground:rock.ground,
    isPlayable:(x,z,r=0)=>rock.playable(x,z,r)&&(gateOpen||x+r<=0||depthAtGate(x,z)<-r),
    setRightGateOpen,updateMemoryCave,
    colliders:rock.colliders,cameraColliders:rock.colliders,
    solidsNear:(x,z)=>{
      const key=keyAt(Math.floor(x/6),Math.floor(z/6));
      return (gateOpen?whenOpen.get(key):null)??buckets.get(key)??[];
    },
  };
}
