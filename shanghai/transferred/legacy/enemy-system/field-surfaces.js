import * as T from 'three';

const kinds = {acid:0, regeneration:1, electric:2, explosion:3};
const vertexShader = `
  attribute vec4 fieldData;
  varying vec2 ground;
  varying vec4 field;
  void main() {
    ground = position.xz;
    field = fieldData;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
  }`;
const fragmentShader = `
  varying vec2 ground;
  varying vec4 field;
  float band(float distance, float width) {
    float aa = max(.006, fwidth(distance));
    return 1. - smoothstep(width, width + aa, abs(distance));
  }
  void main() {
    float kind=field.x, age=field.y, progress=field.z, radius=field.w;
    float r=length(ground), angle=atan(ground.y, ground.x+.00001);
    vec2 metres=ground*radius;
    float inset=(1.-r)*radius;
    float rim=band(inset-.045,.035);
    float ink,alpha;
    vec3 base,light;
    if (kind<.5) {
      // Thin pools expose the paving between drifting islands of surface film.
      float swirls=sin(metres.x*6.+.9*sin(metres.y*7.+age))+
        .7*sin(metres.y*5.-age*.8)+.5*sin((metres.x+metres.y)*10.+age*.55);
      float film=smoothstep(.55,1.1,swirls);
      float lacing=band(swirls-.70,.085)*smoothstep(.06,.2,inset);
      base=vec3(.082,.17,.009); light=vec3(.53,.82,.095);
      ink=max(rim*.94,max(film*.31,lacing*.56)*(1.-.45*progress));
      alpha=.25+.12*film+.48*ink;
    } else if (kind<1.5) {
      // Slow inward bands follow the conduit. The perimeter stays visible
      // while the field is dealing damage, even between successive bands.
      float travelling=fract(r-age*.18);
      float pulse=band(travelling-.58,.022)*smoothstep(.16,.36,r);
      float notches=step(.52,cos(angle*24.))*band(inset-.19,.075);
      base=vec3(.015,.13,.12); light=vec3(.17,.77,.68);
      ink=max(rim,max(pulse*.44,notches*.72));
      alpha=.10+.60*ink;
    } else if (kind<2.5) {
      float spoke=abs(fract(angle*1.27324+.07*sin(r*11.))-.5)*radius*r;
      float circuit=band(spoke,.025)*smoothstep(.18,.46,r);
      float charge=smoothstep(.45,1.,progress);
      base=vec3(.035,.072,.14); light=vec3(.38,.79,1.);
      ink=max(rim,circuit*(.36+.53*charge));
      alpha=.14+.62*ink;
    } else {
      // The closing band shows time to detonation. The outer hazard never contracts.
      float closing=band((r-(1.-progress))*radius,.045);
      float ticks=step(.76,cos(angle*32.))*band(inset-.17,.085);
      base=mix(vec3(.22,.048,.012),vec3(.40,.035,.008),progress);
      light=mix(vec3(1.,.47,.065),vec3(1.,.75,.37),progress);
      ink=max(rim,max(closing*.75,ticks*.72));
      alpha=.15+.13*progress+.52*ink;
    }
    gl_FragColor=vec4(mix(base,light,ink),alpha);
    #include <colorspace_fragment>
  }`;

// A single surface draw per room, even with overlapping acid pools. The
// snapshots own the footprints and clocks, including pools left by dead enemies.
export function createArenaZones(scene) {
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,
    depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const transform=new T.Matrix4();
  let mesh,capacity=0;
  function reserve(count) {
    if (count<=capacity) return;
    if (mesh) {mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
    capacity=Math.max(16,2**Math.ceil(Math.log2(count)));
    const geometry=new T.CircleGeometry(1,96).rotateX(-Math.PI/2);
    geometry.setAttribute('fieldData',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage));
    mesh=new T.InstancedMesh(geometry,material,capacity);
    mesh.name='腐液与地脉场';mesh.userData.excludeFromAO=true;mesh.renderOrder=1;
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
  }
  function update(states) {
    let count=0;
    for (const state of states) count+=state.fields?.length??0;
    reserve(count);
    if (!mesh) return;
    const data=mesh.geometry.attributes.fieldData;
    let index=0;
    for (const state of states) for (const field of state.fields??[]) {
      const {origin,range,kind}=field;
      if (!Object.hasOwn(kinds,kind) || !(range>0)) continue;
      const progress=field.total>0?T.MathUtils.clamp(1-field.remaining/field.total,0,1):0;
      transform.makeScale(range,1,range).setPosition(origin.x,(origin.y??0)+.033,origin.z);
      mesh.setMatrixAt(index,transform);
      data.setXYZW(index++,kinds[kind],(state.time??0)%1200,progress,range);
    }
    mesh.count=index;mesh.visible=index>0;
    data.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
  }
  return {update,clear(){if(mesh){mesh.count=0;mesh.visible=false;}},dispose(){
    if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();mesh=null;}
    material.dispose();capacity=0;
  }};
}
