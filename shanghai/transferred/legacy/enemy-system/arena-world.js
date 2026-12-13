import {dressTerrace} from './tide-terrace.js';
import * as T from 'three';

export function createArenaWorld(){
  const scene=new T.Scene();scene.userData.court=true;dressTerrace(scene,false);scene.name='七街 · 问星台';
  scene.background=new T.Color('#382d58');scene.fog=new T.Fog('#382d58',28,116);
  const colliders=[],walkSurfaces=[],spawn=new T.Vector3(0,0,14);
  const fieldPosition=new T.Vector3(0,0,-6),chamberPosition=new T.Vector3(15,0,-15);
  const bounds={minX:-23,maxX:23,minZ:-24,maxZ:27};
  const materials={
    floor:new T.ShaderMaterial({uniforms:{time:{value:0}}}),
    concrete:new T.MeshStandardMaterial({color:'#303b59',roughness:.8}),
    dark:new T.MeshStandardMaterial({color:'#293b4a',roughness:.7}),
    mint:new T.MeshBasicMaterial({color:'#79e3d5'}),
    amber:new T.MeshBasicMaterial({color:'#edbf80'}),
  };
  materials.floor.userData.effectFamily="observatory";
  function box(mat,x,y,z,sx,sy,sz,solid=false){
    const mesh=new T.Mesh(new T.BoxGeometry(sx,sy,sz),materials[mat]);
    mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=mat!=='mint'&&mat!=='amber';scene.add(mesh);
    if(solid)colliders.push(new T.Box3(new T.Vector3(x-sx/2,y-sy/2,z-sz/2),new T.Vector3(x+sx/2,y+sy/2,z+sz/2)));
    return mesh;
  }
  box('floor',0,-.28,1.5,48,.56,54);
  for(const x of [-23.5,23.5])box('concrete',x,1.25,1.5,1,2.5,54,true);
  for(const z of [-25,28])box('concrete',0,1.25,z,48,2.5,1,true);
  for(const x of [-23,23])box('mint',x,2.52,1.5,.08,.07,52);
  box('mint',0,.018,9,19,.018,.09);
  box('amber',0,.02,-18,36,.02,.09);
  // Two solid shelters make LOS, safe inner rings and lateral escape testable.
  for(const x of [-7,7]){
    box('concrete',x,.95,-1.5,2.6,1.9,3.6,true);
    box('dark',x,1.93,-1.5,2.8,.08,3.8);
    box('amber',x,1.98,-1.5,2.5,.035,.1);
  }
  // Low, non-solid fixtures keep the pursuit route and all attack tests open.
  const conduit=new T.Group(),chamber=new T.Group();
  conduit.name='地脉导管';conduit.position.copy(fieldPosition);
  chamber.name='抽取舱测试点';chamber.position.copy(chamberPosition);scene.add(conduit,chamber);
  function markerBox(group,mat,x,y,z,sx,sy,sz){group.add(box(mat,x,y,z,sx,sy,sz));}
  function markerLabel(group,text,colour,width){
    if(typeof document==='undefined')return;
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=96;
    const context=canvas.getContext('2d');context.fillStyle='#152933ee';context.fillRect(0,0,640,96);
    context.font='bold 40px system-ui';context.fillStyle=colour;context.textAlign='center';context.fillText(text,320,62);
    const label=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),depthWrite:false}));
    label.position.set(0,.72,0);label.scale.set(width,width*96/640,1);group.add(label);
  }
  markerBox(conduit,'dark',0,.06,0,2.24,.12,2.24);
  markerBox(conduit,'concrete',0,.14,0,1.28,.16,1.28);
  markerBox(conduit,'mint',0,.23,0,.64,.04,.64);
  const conduitRing=new T.Mesh(new T.RingGeometry(1.3,1.46,12),materials.mint);
  conduitRing.rotation.x=-Math.PI/2;conduitRing.position.y=.025;conduit.add(conduitRing);
  for(const sign of [-1,1]){
    markerBox(conduit,'mint',sign*.96,.13,0,.16,.04,1.28);
    markerBox(conduit,'mint',0,.13,sign*.96,1.28,.04,.16);
  }
  markerLabel(conduit,'地脉导管 · E 停用','#79e3d5',3.8);
  markerBox(chamber,'dark',0,.06,0,3.2,.12,3.2);
  for(const sign of [-1,1]){
    markerBox(chamber,'amber',sign*1.5,.14,0,.12,.08,3.2);
    markerBox(chamber,'amber',0,.14,sign*1.5,3.2,.08,.12);
  }
  markerBox(chamber,'amber',0,.13,0,.12,.04,1.28);
  markerBox(chamber,'amber',0,.13,0,1.28,.04,.12);
  markerLabel(chamber,'抽取舱 · 虹吸终点','#edbf80',4);
  function setScenario(type){conduit.visible=type==='RampantMutant';chamber.visible=type==='Overseer';}
  setScenario(null);
  for(const x of [-19,19])for(const z of [-20,22]){
    box('dark',x,2.75,z,.32,5.5,.32,true);
    box('amber',x,5.55,z,2,.16,.5);
    const lamp=new T.PointLight('#f1d4a7',14,19,2);lamp.position.set(x,5,z);scene.add(lamp);
  }
  const hemi=new T.HemisphereLight('#8cc8ff','#9472aa',2.0);scene.add(hemi);
  const key=new T.DirectionalLight('#ffcd92',2.7);key.position.set(-12,22,14);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-28,right:28,top:30,bottom:-30,near:.5,far:65});
  key.shadow.bias=-.00025;key.shadow.normalBias=.025;scene.add(key,key.target);
  return {updateDetail(_p,dt=0){materials.floor.uniforms.time.value+=dt;},scene,colliders,cameraColliders:colliders,walkSurfaces,spawn,bounds,materials,
    enemySpawn:new T.Vector3(0,0,-4),fieldPosition,chamberPosition,setScenario,
    reinforcementEntry:new T.Vector3(-16,0,4),
    ground:()=>0,isPlayable:(x,z)=>x>bounds.minX&&x<bounds.maxX&&z>bounds.minZ&&z<bounds.maxZ,
    solidsNear:()=>colliders,
  };
}

export function moveArenaEnemy(world,position,dx,dz,radius=.48,height=1.75){
  const parts=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
  const blocked=(x,z)=>world.colliders.some(box=>box.max.y>position.y+.06&&box.min.y<position.y+height&&
    Math.hypot(Math.max(box.min.x-x,0,x-box.max.x),Math.max(box.min.z-z,0,z-box.max.z))<radius);
  for(let i=0;i<parts;i++){
    const x=T.MathUtils.clamp(position.x+dx/parts,world.bounds.minX+radius,world.bounds.maxX-radius);
    if(!blocked(x,position.z))position.x=x;
    const z=T.MathUtils.clamp(position.z+dz/parts,world.bounds.minZ+radius,world.bounds.maxZ-radius);
    if(!blocked(position.x,z))position.z=z;
    position.y=world.ground?.(position.x,position.z)??0;
  }
  return position;
}
