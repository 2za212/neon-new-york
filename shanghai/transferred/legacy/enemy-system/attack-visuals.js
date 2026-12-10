import * as T from 'three';

// All visible strokes share one draw and one fixed buffer per room. Widths
// are world-space metres; a curved claw stays readable from any camera angle.
export const maxAttackStrokeSections=2048;
const maxSections=maxAttackStrokeSections;
const across=new T.Vector3(),before=new T.Vector3(),after=new T.Vector3();
const av=new T.Vector3(),bv=new T.Vector3();
const pigments=Object.fromEntries(Object.entries({
  amber:'#e79b42', hot:'#ff593f', acid:'#a6e541', sap:'#539924',
  ice:'#49d4f0', arc:'#5a8eff', pearl:'#c5f2ff', dark:'#4b2671',
  violet:'#bc66f4', jade:'#58d5ac', ochre:'#bba47c',
}).map(([name,hex])=>[name,new T.Color(hex)]));
const vertexShader=`
  attribute vec3 heading;
  attribute vec2 stroke;
  attribute float strength;
  varying vec3 ink;
  varying float across, amount;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec3 d=mat3(modelViewMatrix)*heading;
    vec3 side=cross(normalize(-p.xyz),d);
    if(dot(side,side)<.00001) side=vec3(1.,0.,0.);
    p.xyz+=normalize(side)*stroke.x*stroke.y;
    gl_Position=projectionMatrix*p;
    across=stroke.x;amount=strength;ink=color;
  }`;
const fragmentShader=`
  varying vec3 ink;
  varying float across,amount;
  void main(){
    float s=abs(across);
    float body=1.-smoothstep(.35,1.,s);
    float core=1.-smoothstep(.04,.40,s);
    vec3 tint=mix(ink*.65,ink*1.12+vec3(.20)*core,body);
    gl_FragColor=vec4(tint,amount*body);
    #include <colorspace_fragment>
  }`;

export function createAttackStrokes(parent) {
  const geometry=new T.BufferGeometry();
  const vertices=maxSections*4;
  const positions=new T.Float32BufferAttribute(vertices*3,3);
  const headings=new T.Float32BufferAttribute(vertices*3,3);
  const colours=new T.Float32BufferAttribute(vertices*3,3);
  const strokeData=new T.Float32BufferAttribute(vertices*2,2);
  const strengths=new T.Float32BufferAttribute(vertices,1);
  for(const [name,attribute] of Object.entries({position:positions,heading:headings,color:colours,stroke:strokeData,strength:strengths}))
    geometry.setAttribute(name,attribute.setUsage(T.DynamicDrawUsage));
  const faces=new Uint16Array(maxSections*6);
  for(let i=0;i<maxSections;i++){
    const v=4*i;
    faces.set([v,v+1,v+2,v+2,v+1,v+3],6*i);
  }
  geometry.setIndex(new T.BufferAttribute(faces,1));
  geometry.setDrawRange(0,0);
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='EnemyFX/attackStrokes';mesh.frustumCulled=false;mesh.visible=false;
  mesh.userData.excludeFromAO=true;parent.add(mesh);
  let count=0;
  function reset(){count=0;geometry.setDrawRange(0,0);mesh.visible=false;}
  function pair(index,p,dir,colour,width,opacity){
    for(let side=0;side<2;side++){
      const v=index+side;
      positions.setXYZ(v,p.x,p.y,p.z);headings.setXYZ(v,dir.x,dir.y,dir.z);
      colours.setXYZ(v,colour.r,colour.g,colour.b);strokeData.setXY(v,side*2-1,width);
      strengths.setX(v,opacity);
    }
  }
  function draw(ink,width,opacity,segments,sample,closed=false){
    if(opacity<.015||width<=.001||count+segments>maxSections)return;
    const pigment=pigments[ink];
    const endWidth=t=>closed?width:width*Math.pow(Math.max(0,4*t*(1-t)),.56);
    av.copy(sample(0));bv.copy(sample(1/segments));before.subVectors(bv,av).normalize();
    for(let i=0;i<segments;i++){
      const t=(i+1)/segments;
      if(i+1<segments){
        across.copy(sample((i+2)/segments));
        after.subVectors(across,av).normalize();
      }else after.subVectors(bv,av).normalize();
      const v=count*4;
      pair(v,av,before,pigment,endWidth(i/segments),opacity);
      pair(v+2,bv,after,pigment,endWidth(t),opacity);
      count++;av.copy(bv);bv.copy(across);before.copy(after);
    }
  }
  function finish(){
    mesh.visible=count>0;geometry.setDrawRange(0,count*6);
    if(!count)return;
    for(const attribute of Object.values(geometry.attributes)){
      attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*4*attribute.itemSize);
      attribute.needsUpdate=true;
    }
  }
  function dispose(){reset();mesh.removeFromParent();geometry.dispose();material.dispose();}
  return {draw,reset,finish,dispose,get sections(){return count;}};
}

export function coverEndpoint(start,end,visibleDistance){
  if(!visibleDistance)return end;
  const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z,length=Math.hypot(dx,dy,dz);
  if(length<=.0001)return end;
  const open=visibleDistance(start,end);
  if(open>=length-.00001||!Number.isFinite(open))return end;
  const u=Math.max(0,open)/length;
  return {x:start.x+dx*u,y:start.y+dy*u,z:start.z+dz*u};
}
