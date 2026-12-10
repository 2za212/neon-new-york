import * as T from 'three';
import {createFoundryFinish,foundryFaceUv} from './foundry-finish.js';

// A rigid-skinned foundry crab. Parts are laid out in metres in the bind pose,
// facing +Z. Each vertex belongs to one joint, like a bolted steel assembly.
const cache=new WeakMap();
const paint={
  iron:'#303940', graphite:'#20292e', joint:'#52616a', chrome:'#a1aca6', pale:'#c0bba3',
  side:'#726c55', sand:'#a09977', shell:'#beb492', ochre:'#bc833d', yellow:'#e4ae55',
  rust:'#885039', ember:'#e7692d', lamp:'#ffd98c', teal:'#8cd0c2', soot:'#192126',
};
const colour=Object.fromEntries(Object.entries(paint).map(([label,hex])=>[label,new T.Color(hex)]));
const up=new T.Vector3(0,1,0);
const point=(x,y,z)=>new T.Vector3(x,y,z);
const rotation=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));

function makeShell(object,skin) {
  const vertices=[],colours=[],uvs=[],edgeUVs=[],joints=[],weights=[],indices=[[],[]];
  const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,8,1,false);
  const frames=new Map(),modelInverse=object.matrixWorld.clone().invert();
  skin.skeleton.bones.forEach((bone,index)=>{
    // Invert the exact bind-pose transform used by Three's applyBoneTransform.
    const bindToWorld=skin.matrixWorld.clone().multiply(skin.bindMatrixInverse)
      .multiply(bone.matrixWorld).multiply(skin.skeleton.boneInverses[index]).multiply(skin.bindMatrix);
    frames.set(bone.name,{index,toBind:bindToWorld.invert().multiply(object.matrixWorld),
      centre:bone.getWorldPosition(new T.Vector3()).applyMatrix4(modelInverse)});
  });
  const vertex=new T.Vector3(),localPoint=new T.Vector3(),localNormal=new T.Vector3();
  const pose=new T.Matrix4(),frame=new T.Matrix4();
  let height=0;
  function add(primitive,bone,tint,centre,scale,orient,lit=false) {
    const anchor=frames.get(bone);
    const start=vertices.length/3,positions=primitive.getAttribute('position');
    const normals=primitive.getAttribute('normal'),colourValue=colour[tint];
    if(!primitive.boundingBox)primitive.computeBoundingBox();
    pose.compose(centre,orient,scale);frame.multiplyMatrices(anchor.toBind,pose);
    for(let i=0;i<positions.count;i++){
      localPoint.fromBufferAttribute(positions,i);localNormal.fromBufferAttribute(normals,i);
      const [u,v,edgeU,edgeV]=foundryFaceUv(localPoint,localNormal,scale,tint,primitive.boundingBox);
      uvs.push(u,v);edgeUVs.push(edgeU,edgeV);
      vertex.copy(localPoint).applyMatrix4(pose);height=Math.max(height,vertex.y);
      vertex.copy(localPoint).applyMatrix4(frame);
      vertices.push(vertex.x,vertex.y,vertex.z);colours.push(colourValue.r,colourValue.g,colourValue.b);
      joints.push(anchor.index,0,0,0);weights.push(1,0,0,0);
    }
    const batch=indices[lit?1:0],index=primitive.index;
    for(let i=0;i<(index?.count??positions.count);i++)batch.push(start+(index?index.getX(i):i));
  }
  function block(bone,tint,x,y,z,w,h,d,pitch=0,yaw=0,roll=0,lit=false) {
    add(cube,bone,tint,point(x,y,z),point(w,h,d),rotation(pitch,yaw,roll),lit);
  }
  function cylinder(bone,tint,x,y,z,diameter,length,axis='y',lit=false) {
    const orient=rotation(axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0);
    add(drum,bone,tint,point(x,y,z),point(diameter,length,diameter),orient,lit);
  }
  function link(bone,tint,a,b,width,depth=width,round=false) {
    const delta=b.clone().sub(a),r=new T.Quaternion().setFromUnitVectors(up,delta.clone().normalize());
    add(round?drum:cube,bone,tint,a.clone().lerp(b,.5),point(width,delta.length(),depth),r);
  }
  // Stacked cut-corner steel plate, with a distinct sloped chine along its top.
  function plate(bone,tint,x,y,z,w,h,d,corner=.08,bevel=.035) {
    const geom=new T.BufferGeometry(),flat=[];
    function rim(at,width,depth) {
      const u=width/2,v=depth/2,c=Math.min(corner,u*.72,v*.72);
      return [[-u+c,at,v],[u-c,at,v],[u,at,v-c],[u,at,-v+c],
        [u-c,at,-v],[-u+c,at,-v],[-u,at,-v+c],[-u,at,v-c]];
    }
    const lower=rim(-h/2,w,d),shoulder=rim(h/2-bevel,w,d),top=rim(h/2,w-2*bevel,d-2*bevel);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      flat.push(...lower[i],...lower[j],...shoulder[j],...lower[i],...shoulder[j],...shoulder[i]);
      flat.push(...shoulder[i],...shoulder[j],...top[j],...shoulder[i],...top[j],...top[i]);
      flat.push(0,h/2,0,...top[i],...top[j],0,-h/2,0,...lower[j],...lower[i]);
    }
    geom.setAttribute('position',new T.Float32BufferAttribute(flat,3));
    geom.computeVertexNormals();
    add(geom,bone,tint,point(x,y,z),point(1,1,1),rotation());geom.dispose();
  }

  const body='carapace',base='chassis',face='head_sensor',back='abdomen';
  plate(base,'graphite',0,.69,-.04,1.20,.36,.94,.15,.055);
  plate(body,'side',0,.90,-.04,1.33,.29,1.00,.19,.055);
  plate(body,'sand',0,1.075,-.06,1.36,.22,.97,.21,.07);
  // Raised engine cowl, set back from the visor, with longitudinal service ribs.
  plate(body,'shell',0,1.225,-.12,.79,.19,.70,.13,.045);
  block(body,'iron',0,1.314,-.16,.37,.037,.48);
  for(let i=0;i<6;i++)block(body,'joint',0,1.337,-.35+.077*i,.31,.033,.031);
  for(const side of [-1,1]){
    block(body,'ochre',side*.48,1.176,-.06,.17,.050,.61);
    for(let i=0;i<3;i++)block(body,'graphite',side*.48,1.206,-.25+i*.15,.17,.014,.056,0,side*.21);
    block(body,'iron',side*.65,.964,-.13,.055,.14,.47);
    for(let i=0;i<4;i++)block(body,'pale',side*.683,.968,-.305+.11*i,.017,.074,.032,-.23);
    // Raised inspection cover leaves a shadow gap and exposes the fixing pins.
    block(body,'side',side*.38,1.102,.395,.24,.115,.05,0,side*.16);
    for(const offset of [-.072,.072])cylinder(body,'joint',side*.38+offset,1.108,.430,.026,.015,'z');
    block(body,'side',side*.29,1.315,-.13,.048,.018,.37);
    for(const z of [-.27,.02])cylinder(body,'iron',side*.29,1.330,z,.027,.015);
  }

  // A squat angled brow sits above a single warm inspection slit. Below it the
  // octagonal suction coupling has an open-looking bore and four retaining lugs.
  plate(face,'graphite',0,.942,.442,.83,.31,.37,.084,.035);
  plate(face,'shell',0,1.093,.438,.91,.15,.40,.10,.04);
  block(face,'soot',0,1.006,.625,.63,.135,.062);
  block(face,'ochre',0,1.033,.659,.46,.049,.021);
  block(face,'lamp',0,1.042,.672,.35,.025,.012,0,0,0,true);
  cylinder(face,'iron',0,.792,.568,.34,.23,'z');
  cylinder(face,'ochre',0,.792,.685,.293,.065,'z');
  cylinder(face,'soot',0,.792,.723,.212,.022,'z');
  cylinder(face,'ember',0,.792,.740,.106,.016,'z',true);
  for(const side of [-1,1]){
    block(face,'chrome',side*.146,.792,.720,.040,.068,.043);
    block(face,'chrome',0,.792+side*.145,.720,.067,.040,.043);
    // Floating cheek plates and recessed louvers leave a clear central bore.
    block(face,'joint',side*.299,.896,.602,.206,.145,.096,0,side*.16,-side*.10);
    block(face,'iron',side*.296,.896,.654,.156,.090,.026,0,side*.16,-side*.10);
    for(let slot=0;slot<3;slot++)
      block(face,'joint',side*.295,.867+slot*.029,.670,.117,.012,.018,0,side*.16,-side*.10);
    cylinder(face,'chrome',side*.382,.945,.623,.029,.032,'z');
    cylinder(face,'side',side*.229,.834,.665,.038,.023,'z');
    block(base,'joint',side*.269,.607,.457,.209,.089,.086,0,side*.22);
    block(base,'side',side*.398,.648,.405,.078,.095,.112,0,side*.22);
  }

  // An iron furnace door on the stern, punched vents and paired hollow stacks.
  plate(back,'iron',0,.89,-.48,.94,.55,.30,.077,.05);
  block(back,'rust',0,.910,-.626,.64,.33,.07);
  block(back,'soot',0,.914,-.666,.52,.243,.024);
  for(let r=0;r<3;r++)for(let c=0;c<5;c++)
    block(back,r===1&&c>0&&c<4?'lamp':'ember',(c-2)*.092,.84+r*.073,-.682,.070,.044,.013,0,0,0,true);
  for(const side of [-1,1]){
    const x=side*.43;
    cylinder(body,'graphite',x,1.20,-.40,.291,.29);
    cylinder(body,'rust',x,1.365,-.40,.219,.37);
    cylinder(body,'side',x,1.485,-.40,.235,.075);
    cylinder(body,'graphite',x,1.575,-.40,.224,.145);
    cylinder(body,'joint',x,1.644,-.40,.255,.054);
    cylinder(body,'soot',x,1.673,-.40,.177,.009);
    cylinder(body,'joint',x,1.331,-.40,.236,.031);
    cylinder(body,'iron',x,1.409,-.40,.226,.020);
    block(body,'iron',x+side*.102,1.389,-.399,.037,.25,.051);
    for(const y of [1.332,1.486])cylinder(body,'chrome',x+side*.124,y,-.399,.041,.031,'x');
    block(body,'ochre',x,1.526,-.508,.071,.041,.015);
    block(back,'ochre',side*.397,.91,-.627,.093,.30,.071);
  }

  // The paired breakers mount to the two animated tool pivots. The starboard
  // jaw has broad teeth, the port one carries a shorter blunt press.
  for(const side of [-1,1]){
    const suffix=side<0?'L':'R',arm='side_arm_'+suffix,tool='side_arm_tip_'+suffix;
    const shoulder=frames.get(arm).centre,end=frames.get(tool).centre;
    link(arm,'graphite',shoulder,point(side*.61,.916,.15),.246,.27);
    cylinder(arm,'joint',side*.589,.907,.15,.307,.23,'x');
    cylinder(arm,'ochre',side*.716,.907,.15,.194,.041,'x');
    cylinder(arm,'graphite',side*.745,.907,.15,.087,.025,'x');
    link(tool,'joint',end,point(side*.708,.774,.439),.208,.202);
    link(tool,'chrome',point(side*.617,.942,.197),point(side*.698,.838,.434),.062,.062,true);
    plate(tool,'ochre',side*.707,.737,.441,.322,.275,.385,.071,.035);
    block(tool,'iron',side*.709,.615,.518,.302,.119,.308);
    block(tool,'sand',side*.707,.836,.511,.281,.072,.25);
    for(let i=0;i<3;i++)
      block(tool,'graphite',side*.707+(i-1)*.094,.880,.511,.039,.017,.197,0,side*.25);
    const exterior=side*.868;
    block(tool,'iron',exterior,.733,.448,.012,.167,.225);
    block(tool,'ochre',exterior+side*.009,.735,.446,.008,.107,.176);
    for(const stripe of [-1,1])
      block(tool,'graphite',exterior+side*.014,.735,.446+stripe*.045,.005,.106,.026,-.37);
    for(const z of [.344,.548])cylinder(tool,'chrome',exterior+side*.009,.783,z,.024,.014,'x');
    if(side<0){
      for(let i=0;i<2;i++)block(tool,'chrome',side*.707+(i-.5)*.151,.603,.684,.102,.139,.212,-.14);
    }else{
      block(tool,'joint',side*.707,.647,.691,.282,.16,.20);
      block(tool,'chrome',side*.707,.658,.795,.304,.137,.054);
      for(const cut of [-1,0,1])block(tool,'joint',side*.707+cut*.083,.657,.824,.015,.079,.009);
    }
  }

  // Six independently articulated hydraulic outriggers; the original foot
  // contacts and skin joint centres remain the centres of the new landing pads.
  for(const side of [-1,1])for(const [row,depth] of [['front',1],['middle',0],['rear',-1]]){
    const prefix='leg_'+(side<0?'L':'R')+'_'+row+'_';
    const hip=prefix+'hip',mid=prefix+'mid',shin=prefix+'shin',foot=prefix+'claw';
    const a=frames.get(hip).centre,b=frames.get(mid).centre,c=frames.get(shin).centre,f=frames.get(foot).centre;
    const knee=c.clone().add(point(side*.127,.027,depth*.065));
    const ankle=f.clone().add(point(side*.110,.010,depth*.057));
    const sole=point(ankle.x,.045,ankle.z+depth*.018);
    link(hip,'joint',a,b.clone().add(point(side*.07,.03,depth*.033)),.18,.16);
    link(mid,'sand',b,knee,.205,.18);
    cylinder(shin,'graphite',knee.x,knee.y,knee.z,.184,.171,'x');
    cylinder(shin,'ochre',knee.x+side*.089,knee.y,knee.z,.127,.025,'x');
    link(shin,'joint',knee,ankle,.110,.123);
    link(shin,'chrome',knee.clone().add(point(side*.062,-.04,0)),ankle.clone().add(point(side*.073,.04,0)),.049,.049,true);
    link(shin,'sand',knee.clone().lerp(ankle,.19),knee.clone().lerp(ankle,.54),.177,.165);
    plate(foot,'graphite',sole.x,sole.y,sole.z,.201,.085,.246,.04,.019);
    plate(foot,'side',sole.x,sole.y+.045,sole.z,.164,.072,.205,.035,.016);
  }

  const geometry=new T.BufferGeometry();
  geometry.name='重型清道夫·铸炉蟹壳';
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('foundryEdge',new T.Float32BufferAttribute(edgeUVs,2));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.setIndex(indices[0].concat(indices[1]));
  geometry.addGroup(0,indices[0].length,0);geometry.addGroup(indices[0].length,indices[1].length,1);
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  cube.dispose();drum.dispose();
  const materials=[new T.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:.22,flatShading:true}),
    new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})];
  return {geometry,materials,finish:createFoundryFinish(materials[0]),height,users:0};
}

export function createOverseerChassis(object) {
  const skin=object.getObjectByName('SKM_ThunderSpider');
  if(!skin?.isSkinnedMesh)return null;
  object.parent?.updateWorldMatrix(true,false);object.updateMatrixWorld(true);
  const originalGeometry=skin.geometry,originalMaterial=skin.material;
  let shell=cache.get(originalGeometry);
  if(!shell){shell=makeShell(object,skin);cache.set(originalGeometry,shell);}
  shell.users++;skin.geometry=shell.geometry;skin.material=shell.materials;
  skin.boundingBox=null;skin.boundingSphere=null;
  const head=object.getObjectByName('head_sensor');
  const siphonSocket=new T.Object3D();siphonSocket.name='Overseer_ExtractorOutlet';
  siphonSocket.position.copy(head.worldToLocal(object.localToWorld(point(0,.792,.753))));
  head.add(siphonSocket);
  let disposed=false;
  return {height:shell.height,siphonSocket,dispose(){
    if(disposed)return;disposed=true;siphonSocket.removeFromParent();
    skin.geometry=originalGeometry;skin.material=originalMaterial;
    skin.boundingBox=null;skin.boundingSphere=null;
    if(--shell.users===0){
      shell.geometry.dispose();shell.finish.dispose();for(const material of shell.materials)material.dispose();
      cache.delete(originalGeometry);
    }
  }};
}
